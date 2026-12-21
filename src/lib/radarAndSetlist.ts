import type { BucketItem, Concert, StreamingProvider } from "../types";
import { getSupabase } from "./supabase";
import { getCityCoords, haversineKm } from "./geo";

export interface SetlistSong {
  name: string;
  cover?: string;
  info?: string;
  tape?: boolean;
}

export interface SetlistSection {
  name: string;
  encore?: boolean;
  songs: SetlistSong[];
}

export interface StoredSetlist {
  id: string;
  url: string;
  tour?: string;
  sets: SetlistSection[];
}

export interface SetlistSearchItem {
  id: string;
  artist: string;
  date: string;
  year: number | null;
  venue: string;
  city: string;
  country: string;
  tour: string;
  url: string;
  songsCount: number;
  sets: SetlistSection[];
}

export interface RadarEventItem {
  id: string;
  source: "gogiga" | "kiedykoncert" | "ticketmaster" | "musicbrainz" | "bandsintown";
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

export interface RadarSourceStatus {
  id: string;
  label: string;
  active: boolean;
  count: number;
}

export interface UserGeoLocation {
  lat: number;
  lng: number;
  city: string;
  isGps: boolean;
}

export type RecommendationReason = "bucket" | "seen" | "genre" | "discovery";

export interface EnrichedRadarEvent extends RadarEventItem {
  inBucketList: boolean;
  seenCount: number;
  matchesTopGenre: boolean;
  distanceKm: number | null;
  resolvedLat: number | null;
  resolvedLng: number | null;
  reason: RecommendationReason;
  matchScore: number;
}

function norm(s?: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function findNearestCityName(
  lat: number,
  lng: number,
  cityCoords: Record<string, [number, number]>,
  fallback = "Polska"
): string {
  let bestCity = fallback;
  let bestDist = Infinity;
  for (const [name, coords] of Object.entries(cityCoords)) {
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const d = haversineKm(lat, lng, coords[0], coords[1]);
    if (d < bestDist) {
      bestDist = d;
      bestCity = name;
    }
  }
  return bestDist <= 180 ? bestCity : fallback;
}

export function detectUserGpsLocation(
  cityCoords: Record<string, [number, number]>,
  fallbackCity: string,
  fallbackCoords?: [number, number]
): Promise<UserGeoLocation> {
  const fallback: UserGeoLocation = {
    lat: fallbackCoords?.[0] ?? 52.4064,
    lng: fallbackCoords?.[1] ?? 16.9252,
    city: fallbackCity || "Poznań",
    isGps: false,
  };

  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve(fallback);
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const nearest = findNearestCityName(lat, lng, cityCoords, fallback.city);
        resolve({ lat, lng, city: nearest, isGps: true });
      },
      () => resolve(fallback),
      { enableHighAccuracy: false, timeout: 6500, maximumAge: 10 * 60 * 1000 }
    );
  });
}

export async function searchSetlistsOnline(params: {
  artistName?: string;
  cityName?: string;
  year?: string;
  setlistUrl?: string;
}): Promise<{ results: SetlistSearchItem[]; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { results: [], error: "Wymagane połączenie z Supabase." };
  const { data, error } = await sb.functions.invoke("setlist-proxy", { body: params });
  if (error) return { results: [], error: error.message };
  return {
    results: Array.isArray(data?.results) ? (data.results as SetlistSearchItem[]) : [],
    error: data?.error,
  };
}

export async function fetchConcertRadar(params: {
  city?: string;
  keyword?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  favoriteArtists?: string[];
  force?: boolean;
}): Promise<{ events: RadarEventItem[]; sources: RadarSourceStatus[]; cached?: boolean; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { events: [], sources: [], error: "Wymagane połączenie z Supabase." };
  const { data, error } = await sb.functions.invoke("concert-radar", { body: params });
  if (error) return { events: [], sources: [], error: error.message };
  return {
    events: Array.isArray(data?.events) ? (data.events as RadarEventItem[]) : [],
    sources: Array.isArray(data?.sources) ? (data.sources as RadarSourceStatus[]) : [],
    cached: Boolean(data?.cached),
    error: data?.error,
  };
}

export function enrichRadarEvents(
  events: RadarEventItem[],
  allConcerts: Concert[],
  bucketList: BucketItem[],
  userCoords?: [number, number] | null,
  cityCoords?: Record<string, [number, number]>
): EnrichedRadarEvent[] {
  const bucketSet = new Set(bucketList.map((b) => norm(b.artist)).filter(Boolean));
  const seenCounts = new Map<string, number>();
  const genreCounts = new Map<string, number>();

  for (const c of allConcerts) {
    const ak = norm(c.artysta);
    if (ak) seenCounts.set(ak, (seenCounts.get(ak) || 0) + 1);
    const gk = norm(c.gatunek);
    if (gk) genreCounts.set(gk, (genreCounts.get(gk) || 0) + 1);
  }

  const topGenres = new Set(
    [...genreCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([g]) => g)
  );

  return events.map((ev) => {
    const hay = norm(`${ev.artist} ${ev.title}`);
    let inBucketList = false;
    for (const b of bucketSet) {
      if (b.length >= 2 && hay.includes(b)) {
        inBucketList = true;
        break;
      }
    }

    let seenCount = seenCounts.get(norm(ev.artist)) || 0;
    if (!seenCount) {
      for (const [ak, cnt] of seenCounts.entries()) {
        if (ak.length >= 3 && hay.includes(ak)) {
          seenCount = cnt;
          break;
        }
      }
    }

    const evGenre = norm(ev.genre);
    const matchesTopGenre = Boolean(
      evGenre && [...topGenres].some((g) => evGenre.includes(g) || g.includes(evGenre))
    );

    const fallbackCityCoords =
      ev.city && cityCoords ? getCityCoords(ev.city, cityCoords) : null;
    const resolvedLat = ev.lat ?? fallbackCityCoords?.[0] ?? null;
    const resolvedLng = ev.lng ?? fallbackCityCoords?.[1] ?? null;

    const distanceKm =
      userCoords && resolvedLat != null && resolvedLng != null
        ? Math.round(haversineKm(userCoords[0], userCoords[1], resolvedLat, resolvedLng))
        : null;

    const proximityBonus =
      distanceKm == null
        ? 0
        : distanceKm <= 60
        ? 30
        : distanceKm <= 160
        ? 18
        : distanceKm <= 300
        ? 8
        : 0;

    const reason: RecommendationReason = inBucketList
      ? "bucket"
      : seenCount > 0
      ? "seen"
      : matchesTopGenre
      ? "genre"
      : "discovery";

    const matchScore =
      (inBucketList ? 100 : 0) +
      (seenCount > 0 ? 45 + Math.min(20, seenCount * 4) : 0) +
      (matchesTopGenre ? 22 : 0) +
      proximityBonus;

    return {
      ...ev,
      inBucketList,
      seenCount,
      matchesTopGenre,
      distanceKm,
      resolvedLat,
      resolvedLng,
      reason,
      matchScore,
    };
  });
}

// Mieszanka: ~65% pod gust (Bucket List / widziani / gatunki) + ~35% odkrycia z okolicy
export function selectBalancedRecommendations(
  enriched: EnrichedRadarEvent[],
  limit = 6
): EnrichedRadarEvent[] {
  const taste = enriched
    .filter((e) => e.reason !== "discovery")
    .sort((a, b) => b.matchScore - a.matchScore || a.date.localeCompare(b.date));

  const discovery = enriched
    .filter((e) => e.reason === "discovery")
    .sort((a, b) => {
      const da = a.distanceKm ?? 9999;
      const db = b.distanceKm ?? 9999;
      if (da !== db) return da - db;
      return a.date.localeCompare(b.date);
    });

  const maxDiscovery = Math.max(1, Math.floor(limit * 0.35));
  const pickedDiscovery = discovery.slice(0, maxDiscovery);
  const pickedTaste = taste.slice(0, limit - pickedDiscovery.length);

  const combined = [...pickedTaste, ...pickedDiscovery];
  if (combined.length < limit) {
    const used = new Set(combined.map((x) => x.id));
    for (const item of [...taste, ...discovery]) {
      if (combined.length >= limit) break;
      if (!used.has(item.id)) {
        combined.push(item);
        used.add(item.id);
      }
    }
  }
  return combined.slice(0, limit);
}

export function getPolishTicketSearchLinks(artistOrTitle: string, city?: string) {
  const q = encodeURIComponent(`${artistOrTitle} ${city || ""}`.trim());
  const qOnly = encodeURIComponent(artistOrTitle.trim());
  return [
    { id: "ebilet", label: "eBilet", url: `https://www.ebilet.pl/szukaj?q=${qOnly}` },
    { id: "going", label: "Going.", url: `https://goingapp.pl/szukaj?q=${qOnly}` },
    { id: "eventim", label: "Eventim", url: `https://www.eventim.pl/search/?searchterm=${qOnly}` },
    { id: "kupbilecik", label: "KupBilecik", url: `https://www.kupbilecik.pl/szukaj/?q=${q}` },
    { id: "stage24", label: "Stage24", url: `https://stage24.pl/events?q=${qOnly}` },
    { id: "alebilet", label: "AleBilet", url: `https://www.alebilet.pl/szukaj?q=${qOnly}` },
  ];
}

export function buildSongStreamUrl(
  artist: string,
  song: string,
  provider: StreamingProvider
): string {
  const q = encodeURIComponent(`${artist} ${song}`.trim());
  if (provider === "apple") return `https://music.apple.com/pl/search?term=${q}`;
  if (provider === "youtube") return `https://music.youtube.com/search?q=${q}`;
  if (provider === "tidal") return `https://listen.tidal.com/search?q=${q}`;
  return `https://open.spotify.com/search/${q}`;
}

export function downloadRadarIcs(ev: RadarEventItem) {
  const cleanDate = (ev.date || "").replace(/-/g, "");
  if (cleanDate.length !== 8) return;
  const startTime = (ev.time || "20:00").replace(":", "") + "00";
  const dtStart = `${cleanDate}T${startTime}`;
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FEST LIFE//Radar Koncertowy//PL",
    "BEGIN:VEVENT",
    `UID:${ev.id}@festlife`,
    `DTSTART:${dtStart}`,
    `SUMMARY:${ev.title || ev.artist}`,
    `LOCATION:${[ev.venue, ev.city, ev.country].filter(Boolean).join(", ")}`,
    `DESCRIPTION:Źródło: ${ev.sourceLabel}${ev.ticketUrl ? `\\nBilety: ${ev.ticketUrl}` : ""}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Fest_Life_${(ev.artist || "Koncert").replace(/[^a-z0-9]+/gi, "_")}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}