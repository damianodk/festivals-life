import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface RadarEvent {
  id: string;
  source: "ticketmaster" | "gogiga" | "musicbrainz" | "bandsintown";
  sourceLabel: string;
  title: string;
  artist: string;
  date: string;
  time: string;
  venue: string;
  city: string;
  country: string;
  lat: number | null;
  lng: number | null;
  genre: string;
  priceMin: number | null;
  currency: string;
  imageUrl: string;
  ticketUrl: string;
  sourceUrl: string;
}

function normKey(str: string): string {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function dedupeEvents(events: RadarEvent[]): RadarEvent[] {
  const map = new Map<string, RadarEvent>();
  const priority: Record<RadarEvent["source"], number> = {
    gogiga: 4,
    ticketmaster: 3,
    bandsintown: 2,
    musicbrainz: 1,
  };

  for (const ev of events) {
    if (!ev.date) continue;
    const key = `${normKey(ev.artist || ev.title)}|${ev.date}|${normKey(ev.city)}`;
    const prev = map.get(key);
    if (!prev || priority[ev.source] > priority[prev.source]) {
      map.set(key, {
        ...ev,
        lat: ev.lat ?? prev?.lat ?? null,
        lng: ev.lng ?? prev?.lng ?? null,
        imageUrl: ev.imageUrl || prev?.imageUrl || "",
        priceMin: ev.priceMin ?? prev?.priceMin ?? null,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

// 1. Ticketmaster Discovery API (darmowy klucz, countryCode=PL)
async function fetchTicketmaster(opts: {
  city?: string;
  keyword?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
}): Promise<{ events: RadarEvent[]; active: boolean }> {
  const key = Deno.env.get("TICKETMASTER_API_KEY") || "";
  if (!key) return { events: [], active: false };

  const params = new URLSearchParams({
    apikey: key,
    countryCode: "PL",
    classificationName: "music",
    sort: "date,asc",
    size: "60",
    startDateTime: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
  });

  if (opts.keyword) params.set("keyword", opts.keyword);
  if (opts.city && opts.city.toLowerCase() !== "polska") {
    params.set("city", opts.city);
  } else if (opts.lat && opts.lng && opts.radiusKm && opts.radiusKm < 600) {
    params.set("latlong", `${opts.lat.toFixed(4)},${opts.lng.toFixed(4)}`);
    params.set("radius", String(opts.radiusKm));
    params.set("unit", "km");
  }

  const resp = await fetch(
    `https://app.ticketmaster.com/discovery/v2/events.json?${params.toString()}`
  );
  if (!resp.ok) return { events: [], active: true };
  const data = await resp.json();
  const list = data?._embedded?.events || [];

  const events: RadarEvent[] = list.map((e: any) => {
    const venue = e._embedded?.venues?.[0];
    const attraction = e._embedded?.attractions?.[0];
    const img =
      (e.images || []).find((i: any) => i.ratio === "16_9" && i.width >= 600)?.url ||
      e.images?.[0]?.url ||
      "";
    const price = e.priceRanges?.[0];

    return {
      id: `tm_${e.id}`,
      source: "ticketmaster",
      sourceLabel: "Ticketmaster PL",
      title: String(e.name || ""),
      artist: String(attraction?.name || e.name || ""),
      date: String(e.dates?.start?.localDate || ""),
      time: String(e.dates?.start?.localTime || "").slice(0, 5),
      venue: String(venue?.name || ""),
      city: String(venue?.city?.name || ""),
      country: String(venue?.country?.name || "Polska"),
      lat: venue?.location?.latitude ? Number(venue.location.latitude) : null,
      lng: venue?.location?.longitude ? Number(venue.location.longitude) : null,
      genre: String(e.classifications?.[0]?.genre?.name || ""),
      priceMin: price?.min ? Number(price.min) : null,
      currency: String(price?.currency || "PLN"),
      imageUrl: img,
      ticketUrl: String(e.url || ""),
      sourceUrl: String(e.url || ""),
    };
  });

  return { events, active: true };
}

// 2. GoGiga.pl API (opcjonalny darmowy klucz read-only — Going., eBilet, KupBilecik, Stage24, AleBilet)
async function fetchGoGiga(opts: {
  city?: string;
  keyword?: string;
}): Promise<{ events: RadarEvent[]; active: boolean }> {
  const key = Deno.env.get("GOGIGA_API_KEY") || "";
  const baseUrl = (Deno.env.get("GOGIGA_API_URL") || "https://gogiga.pl/api/v1/concerts").replace(
    /\/$/,
    ""
  );
  if (!key) return { events: [], active: false };

  const params = new URLSearchParams({ limit: "60" });
  if (opts.city && opts.city.toLowerCase() !== "polska") params.set("city", opts.city);
  if (opts.keyword) params.set("q", opts.keyword);

  const resp = await fetch(`${baseUrl}?${params.toString()}`, {
    headers: {
      "x-api-key": key,
      Authorization: `Bearer ${key}`,
      Accept: "application/json",
    },
  });
  if (!resp.ok) return { events: [], active: true };
  const data = await resp.json();
  const rows = Array.isArray(data)
    ? data
    : Array.isArray(data.concerts)
    ? data.concerts
    : Array.isArray(data.items)
    ? data.items
    : Array.isArray(data.data)
    ? data.data
    : [];

  const events: RadarEvent[] = rows.map((r: any, idx: number) => {
    const slug = r.slug || r.id || idx;
    const gogigaUrl = r.url || `https://gogiga.pl/koncert/${slug}`;
    return {
      id: `gg_${r.id || idx}`,
      source: "gogiga",
      sourceLabel: "Źródło: GoGiga",
      title: String(r.title || r.name || r.artist || ""),
      artist: String(r.artist || r.artists?.[0]?.name || r.title || ""),
      date: String(r.date || r.start_date || "").slice(0, 10),
      time: String(r.time || r.start_time || "").slice(0, 5),
      venue: String(r.venue?.name || r.venue_name || r.club || ""),
      city: String(r.city?.name || r.city || r.venue?.city || ""),
      country: "Polska",
      lat: r.lat ?? r.venue?.lat ?? null,
      lng: r.lng ?? r.venue?.lng ?? null,
      genre: String(r.genre || r.genres?.[0] || ""),
      priceMin: r.price_from ? Number(r.price_from) : null,
      currency: "PLN",
      imageUrl: String(r.image_url || r.poster_url || ""),
      ticketUrl: String(r.ticket_url || gogigaUrl),
      sourceUrl: String(gogigaUrl),
    };
  });

  return { events, active: true };
}

// 3. MusicBrainz Events API (100% darmowe, BEZ klucza API — działa od razu!)
async function fetchMusicBrainz(opts: {
  city?: string;
  keyword?: string;
}): Promise<{ events: RadarEvent[]; active: boolean }> {
  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 365 * 86400 * 1000).toISOString().slice(0, 10);

  const queryParts: string[] = [`begin:[${today} TO ${nextYear}]`];
  if (opts.city && opts.city.toLowerCase() !== "polska") {
    queryParts.push(`area:"${opts.city.replace(/"/g, "")}"`);
  } else {
    queryParts.push(`area:"Poland"`);
  }
  if (opts.keyword) {
    queryParts.push(`(${opts.keyword.replace(/"/g, "")})`);
  }

  const url = `https://musicbrainz.org/ws/2/event?query=${encodeURIComponent(
    queryParts.join(" AND ")
  )}&fmt=json&limit=35`;

  const resp = await fetch(url, {
    headers: {
      "User-Agent": "FestLifePWA/1.0 (https://github.com/damianodk/festivals-life)",
      Accept: "application/json",
    },
  });
  if (!resp.ok) return { events: [], active: true };
  const data = await resp.json();
  const rows = Array.isArray(data.events) ? data.events : [];

  const events: RadarEvent[] = rows
    .filter((e: any) => e?.["life-span"]?.begin)
    .map((e: any) => {
      const rels = Array.isArray(e.relations) ? e.relations : [];
      const artistRel = rels.find((r: any) => r.artist?.name);
      const placeRel = rels.find((r: any) => r.place?.name);
      const areaRel = rels.find((r: any) => r.area?.name);

      const cityName =
        placeRel?.place?.area?.name ||
        areaRel?.area?.name ||
        (opts.city && opts.city.toLowerCase() !== "polska" ? opts.city : "Polska");

      return {
        id: `mb_${e.id}`,
        source: "musicbrainz",
        sourceLabel: "MusicBrainz",
        title: String(e.name || ""),
        artist: String(artistRel?.artist?.name || e.name || ""),
        date: String(e["life-span"].begin || "").slice(0, 10),
        time: String(e.time || "").slice(0, 5),
        venue: String(placeRel?.place?.name || ""),
        city: String(cityName),
        country: "Polska",
        lat: placeRel?.place?.coordinates?.latitude
          ? Number(placeRel.place.coordinates.latitude)
          : null,
        lng: placeRel?.place?.coordinates?.longitude
          ? Number(placeRel.place.coordinates.longitude)
          : null,
        genre: String(e.type || "Concert"),
        priceMin: null,
        currency: "PLN",
        imageUrl: "",
        ticketUrl: `https://musicbrainz.org/event/${e.id}`,
        sourceUrl: `https://musicbrainz.org/event/${e.id}`,
      };
    });

  return { events, active: true };
}

// 4. Bandsintown API (opcjonalny darmowy app_id — skanuje artystów z Bucket List / ulubionych w PL)
async function fetchBandsintownForArtists(
  artists: string[]
): Promise<{ events: RadarEvent[]; active: boolean }> {
  const appId = Deno.env.get("BANDSINTOWN_APP_ID") || "";
  if (!appId || !artists.length) return { events: [], active: Boolean(appId) };

  const unique = [...new Set(artists.map((a) => a.trim()).filter(Boolean))].slice(0, 8);
  const collected: RadarEvent[] = [];

  await Promise.all(
    unique.map(async (artist) => {
      try {
        const resp = await fetch(
          `https://rest.bandsintown.com/artists/${encodeURIComponent(
            artist
          )}/events?app_id=${encodeURIComponent(appId)}&date=upcoming`
        );
        if (!resp.ok) return;
        const rows = await resp.json();
        if (!Array.isArray(rows)) return;
        for (const r of rows) {
          const country = String(r.venue?.country || "");
          if (!/poland|polska/i.test(country)) continue;
          const dt = String(r.datetime || "");
          collected.push({
            id: `bit_${r.id}`,
            source: "bandsintown",
            sourceLabel: "Bandsintown",
            title: String(r.title || `${artist} — ${r.venue?.city || "Polska"}`),
            artist,
            date: dt.slice(0, 10),
            time: dt.slice(11, 16),
            venue: String(r.venue?.name || ""),
            city: String(r.venue?.city || ""),
            country: "Polska",
            lat: r.venue?.latitude ? Number(r.venue.latitude) : null,
            lng: r.venue?.longitude ? Number(r.venue.longitude) : null,
            genre: "",
            priceMin: null,
            currency: "PLN",
            imageUrl: "",
            ticketUrl: String(r.offers?.[0]?.url || r.url || ""),
            sourceUrl: String(r.url || ""),
          });
        }
      } catch {
        // pojedynczy timeout artysty nie blokuje reszty
      }
    })
  );

  return { events: collected, active: true };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const city = String(body.city || "").trim();
    const keyword = String(body.keyword || "").trim();
    const lat = typeof body.lat === "number" ? body.lat : undefined;
    const lng = typeof body.lng === "number" ? body.lng : undefined;
    const radiusKm = typeof body.radiusKm === "number" ? body.radiusKm : 150;
    const favoriteArtists: string[] = Array.isArray(body.favoriteArtists)
      ? body.favoriteArtists.slice(0, 8)
      : [];
    const force = Boolean(body.force);

    const cacheKey = `pl|${normKey(city || "all")}|${normKey(keyword)}|${radiusKm}|${normKey(
      favoriteArtists.join(",")
    )}`;

    const sbUrl = Deno.env.get("SUPABASE_URL") || "";
    const sbServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const sbAdmin = sbUrl && sbServiceKey ? createClient(sbUrl, sbServiceKey) : null;

    // 12-godzinny cache w Supabase
    if (sbAdmin && !force) {
      const { data: cached } = await sbAdmin
        .from("radar_cache")
        .select("payload, sources, updated_at")
        .eq("cache_key", cacheKey)
        .maybeSingle();

      if (cached?.updated_at) {
        const ageMs = Date.now() - new Date(cached.updated_at).getTime();
        if (ageMs < 12 * 60 * 60 * 1000 && Array.isArray(cached.payload)) {
          return new Response(
            JSON.stringify({
              events: cached.payload,
              sources: cached.sources || [],
              cached: true,
            }),
            { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
          );
        }
      }
    }

    const [tmRes, ggRes, mbRes, bitRes] = await Promise.all([
      fetchTicketmaster({ city, keyword, lat, lng, radiusKm }).catch(() => ({
        events: [],
        active: false,
      })),
      fetchGoGiga({ city, keyword }).catch(() => ({ events: [], active: false })),
      fetchMusicBrainz({ city, keyword }).catch(() => ({ events: [], active: false })),
      fetchBandsintownForArtists(favoriteArtists).catch(() => ({
        events: [],
        active: false,
      })),
    ]);

    const merged = dedupeEvents([
      ...ggRes.events,
      ...tmRes.events,
      ...bitRes.events,
      ...mbRes.events,
    ]);

    const sources = [
      { id: "ticketmaster", label: "Ticketmaster PL", active: tmRes.active, count: tmRes.events.length },
      { id: "gogiga", label: "GoGiga (eBilet / Going / KupBilecik / Stage24)", active: ggRes.active, count: ggRes.events.length },
      { id: "musicbrainz", label: "MusicBrainz PL", active: mbRes.active, count: mbRes.events.length },
      { id: "bandsintown", label: "Bandsintown (Lista Marzeń)", active: bitRes.active, count: bitRes.events.length },
    ];

    if (sbAdmin) {
      await sbAdmin.from("radar_cache").upsert(
        {
          cache_key: cacheKey,
          payload: merged,
          sources,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "cache_key" }
      );
    }

    return new Response(
      JSON.stringify({ events: merged, sources, cached: false }),
      { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err?.message || "Błąd concert-radar", events: [], sources: [] }),
      { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  }
});