import React, { useEffect, useMemo, useState } from "react";
import {
  IconBuildingStadium,
  IconCalendarEvent,
  IconChevronRight,
  IconMapPin,
  IconMusic,
  IconRoute,
  IconSearch,
  IconSparkles,
  IconStarFilled,
  IconTicket,
  IconWorld,
} from "@tabler/icons-react";
import type { EventMeta } from "../types";
import type { ResolvedArtist } from "../lib/artistResolver";
import { getCityCoords, haversineKm } from "../lib/geo";
import { type ConcertKind, getConcertKind } from "../lib/concertKind";
import { BottomSheet } from "./ui/BottomSheet";

export type KpiModalType = "concerts" | "artists" | "events" | "places" | "routes";

interface KpiExplorerSheetProps {
  openType: KpiModalType | null;
  onClose: () => void;
  concerts: any[];
  allConcerts: any[];
  eventsMeta?: Record<string, EventMeta>;
  typeOverrides?: Record<string, ConcertKind>;
  artistsCache: Record<string, ResolvedArtist>;
  cityCoords?: Record<string, [number, number]>;
  hometown: string;
  homeCoords: [number, number];
  onOpenArtist: (artistName: string) => void;
  onOpenEvent?: (eventKey: string) => void;
  onQuickSearch?: (query: string) => void;
}

const EXTRA_CITIES: Record<string, [number, number]> = {
  warszawa: [52.2297, 21.0122],
  krakow: [50.0647, 19.945],
  poznan: [52.4064, 16.9252],
  wroclaw: [51.1079, 17.0385],
  gdansk: [54.352, 18.6466],
  gdynia: [54.5189, 18.5305],
  sopot: [54.4416, 18.5601],
  katowice: [50.2649, 19.0238],
  chorzow: [50.2975, 18.9546],
  lodz: [51.7592, 19.456],
  szczecin: [53.4285, 14.5528],
  bydgoszcz: [53.1235, 18.0084],
  torun: [53.0138, 18.5984],
  lublin: [51.2465, 22.5684],
  bialystok: [53.1325, 23.1688],
  rzeszow: [50.0412, 21.9991],
  olsztyn: [53.7784, 20.4801],
  gliwice: [50.2945, 18.6714],
  czaplinek: [53.5567, 16.2333],
  broczyno: [53.5311, 16.265],
  kostrzyn: [52.5878, 14.6644],
  "kostrzyn nad odra": [52.5878, 14.6644],
  jarocin: [51.9727, 17.5026],
  ostroda: [53.6967, 19.9647],
  cieszanow: [50.2583, 23.1333],
  berlin: [52.52, 13.405],
  praga: [50.0755, 14.4378],
  prague: [50.0755, 14.4378],
  wieden: [48.2082, 16.3738],
  vienna: [48.2082, 16.3738],
  budapeszt: [47.4979, 19.0402],
  budapest: [47.4979, 19.0402],
  split: [43.5081, 16.4402],
  singapur: [1.3521, 103.8198],
  singapore: [1.3521, 103.8198],
  londyn: [51.5072, -0.1276],
  london: [51.5072, -0.1276],
  paryz: [48.8566, 2.3522],
  paris: [48.8566, 2.3522],
  amsterdam: [52.3676, 4.9041],
  werchter: [50.9706, 4.685],
  roskilde: [55.6415, 12.0803],
  ostrava: [49.8209, 18.2625],
  ostrawa: [49.8209, 18.2625],
  "hradec kralove": [50.2104, 15.8252],
  trencin: [48.8945, 18.0444],
  nickelsdorf: [47.9394, 17.0686],
};

function resolveCoords(
  city: string,
  cityCoords?: Record<string, [number, number]>
): [number, number] | null {
  if (!city) return null;
  const fromGeo = getCityCoords(city, cityCoords || {});
  if (fromGeo && (fromGeo[0] !== 0 || fromGeo[1] !== 0)) return fromGeo;
  const norm = city
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l");
  return EXTRA_CITIES[norm] || null;
}

export const KpiExplorerSheet: React.FC<KpiExplorerSheetProps> = ({
  openType,
  onClose,
  concerts,
  allConcerts,
  eventsMeta,
  typeOverrides,
  artistsCache,
  cityCoords,
  hometown,
  homeCoords,
  onOpenArtist,
  onOpenEvent,
  onQuickSearch,
}) => {
  const [query, setQuery] = useState("");
  const [placesTab, setPlacesTab] = useState<"cities" | "countries">("cities");
  const [routeSort, setRouteSort] = useState<"longest" | "newest">("longest");
  const [artistSort, setArtistSort] = useState<"count" | "alpha" | "km">("count");

  useEffect(() => {
    setQuery("");
  }, [openType]);

  const q = query.trim().toLowerCase();

  // 1. Baza koncertów
  const sortedConcerts = useMemo(() => {
    return [...concerts]
      .filter((c) =>
        !q
          ? true
          : `${c.artysta || ""} ${c.event || ""} ${c.miasto || ""} ${c.miejsce || ""} ${c.data || c.rok || ""}`
              .toLowerCase()
              .includes(q)
      )
      .sort((a, b) =>
        `${b.data || b.rok || ""} ${b.godzina || ""}`.localeCompare(
          `${a.data || a.rok || ""} ${a.godzina || ""}`
        )
      );
  }, [concerts, q]);

  // 2. Baza artystów
  const artistsList = useMemo(() => {
    const map = new Map<
      string,
      { name: string; count: number; km: number; lastDate: string; cities: Set<string> }
    >();
    for (const c of concerts) {
      const name = String(c.artysta || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const coords = resolveCoords(c.miasto || "", cityCoords);
      let rtKm = 0;
      if (coords) {
        const d = Math.round(haversineKm(homeCoords[0], homeCoords[1], coords[0], coords[1]));
        if (d > 15) rtKm = d * 2;
      }
      const prev = map.get(key) || {
        name,
        count: 0,
        km: 0,
        lastDate: "",
        cities: new Set<string>(),
      };
      prev.count += 1;
      prev.km += rtKm;
      const dt = String(c.data || c.rok || "");
      if (dt > prev.lastDate) prev.lastDate = dt;
      if (c.miasto) prev.cities.add(c.miasto);
      map.set(key, prev);
    }

    return Array.from(map.values())
      .filter((a) => (!q ? true : a.name.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (artistSort === "alpha") return a.name.localeCompare(b.name, "pl");
        if (artistSort === "km") return b.km - a.km || b.count - a.count;
        return b.count - a.count || a.name.localeCompare(b.name, "pl");
      });
  }, [concerts, cityCoords, homeCoords, q, artistSort]);

  // 3. Baza festiwali i eventów
  const eventsList = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        event: string;
        rok: string;
        data: string;
        miasto: string;
        kraj: string;
        miejsce: string;
        count: number;
        artists: string[];
        kind: ConcertKind;
      }
    >();
    for (const c of concerts) {
      const ev = String(c.event || "").trim() || "Koncert";
      const yr = String(c.rok || (c.data ? String(c.data).slice(0, 4) : "?"));
      const key = `${ev}|${yr}`;
      const cKind = getConcertKind(c, typeOverrides, eventsMeta, allConcerts);
      const prev = map.get(key) || {
        key,
        event: ev,
        rok: yr,
        data: String(c.data || ""),
        miasto: String(c.miasto || ""),
        kraj: String(c.kraj || ""),
        miejsce: String(c.miejsce || ""),
        count: 0,
        artists: [],
        kind: cKind,
      };
      prev.count += 1;
      if (cKind === "festival") prev.kind = "festival";
      if (c.artysta && !prev.artists.includes(c.artysta)) prev.artists.push(c.artysta);
      if (c.data && c.data > prev.data) prev.data = c.data;
      map.set(key, prev);
    }

    return Array.from(map.values())
      .filter((e) =>
        !q
          ? true
          : `${e.event} ${e.rok} ${e.miasto} ${e.kraj} ${e.artists.join(" ")}`
              .toLowerCase()
              .includes(q)
      )
      .sort((a, b) => (b.data || b.rok).localeCompare(a.data || a.rok));
  }, [concerts, allConcerts, eventsMeta, typeOverrides, q]);

  // 4. Baza miast i krajów
  const { citiesList, countriesList } = useMemo(() => {
    const cMap = new Map<
      string,
      { city: string; country: string; count: number; events: Set<string>; oneWayKm: number | null }
    >();
    const coMap = new Map<
      string,
      { country: string; count: number; cities: Set<string>; events: Set<string> }
    >();

    for (const c of concerts) {
      const city = String(c.miasto || "").trim();
      const country = String(c.kraj || "").trim();
      const evKey = `${c.event || "Koncert"}|${c.rok || "?"}`;

      if (city) {
        const ck = city.toLowerCase();
        const coords = resolveCoords(city, cityCoords);
        const oneWay = coords
          ? Math.round(haversineKm(homeCoords[0], homeCoords[1], coords[0], coords[1]))
          : null;
        const prev = cMap.get(ck) || {
          city,
          country,
          count: 0,
          events: new Set<string>(),
          oneWayKm: oneWay,
        };
        prev.count += 1;
        prev.events.add(evKey);
        if (!prev.country && country) prev.country = country;
        cMap.set(ck, prev);
      }

      if (country) {
        const cok = country.toLowerCase();
        const prev = coMap.get(cok) || {
          country,
          count: 0,
          cities: new Set<string>(),
          events: new Set<string>(),
        };
        prev.count += 1;
        if (city) prev.cities.add(city);
        prev.events.add(evKey);
        coMap.set(cok, prev);
      }
    }

    return {
      citiesList: Array.from(cMap.values())
        .filter((x) => (!q ? true : `${x.city} ${x.country}`.toLowerCase().includes(q)))
        .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city, "pl")),
      countriesList: Array.from(coMap.values())
        .filter((x) => (!q ? true : x.country.toLowerCase().includes(q)))
        .sort((a, b) => b.count - a.count || a.country.localeCompare(b.country, "pl")),
    };
  }, [concerts, cityCoords, homeCoords, q]);

  // 5. Trasy i muzyczne kilometry (wyjazdy na festiwale i koncerty)
  const routesData = useMemo(() => {
    const tripMap = new Map<
      string,
      {
        key: string;
        event: string;
        eventKey: string;
        city: string;
        country: string;
        date: string;
        rok: string;
        oneWayKm: number;
        roundTripKm: number;
        concertsCount: number;
        artists: string[];
      }
    >();

    for (const c of concerts) {
      const city = String(c.miasto || "").trim();
      const coords = resolveCoords(city, cityCoords);
      if (!coords) continue;
      const oneWay = Math.round(haversineKm(homeCoords[0], homeCoords[1], coords[0], coords[1]));
      if (oneWay <= 15) continue;

      const yr = String(c.rok || (c.data ? String(c.data).slice(0, 4) : ""));
      const ev = String(c.event || "").trim() || c.artysta || "Koncert";
      const tripKey = `${yr}|${c.event || ""}|${city.toLowerCase()}`;
      const existing = tripMap.get(tripKey);
      if (existing) {
        existing.concertsCount += 1;
        if (c.artysta && !existing.artists.includes(c.artysta)) existing.artists.push(c.artysta);
        if (c.data && (!existing.date || c.data < existing.date)) existing.date = c.data;
      } else {
        tripMap.set(tripKey, {
          key: tripKey,
          event: ev,
          eventKey: `${String(c.event || "Koncert")}|${yr || "?"}`,
          city,
          country: String(c.kraj || ""),
          date: String(c.data || ""),
          rok: yr,
          oneWayKm: oneWay,
          roundTripKm: oneWay * 2,
          concertsCount: 1,
          artists: c.artysta ? [c.artysta] : [],
        });
      }
    }

    const allTrips = Array.from(tripMap.values());
    const totalKm = allTrips.reduce((s, t) => s + t.roundTripKm, 0);
    const farthest = [...allTrips].sort((a, b) => b.oneWayKm - a.oneWayKm)[0] || null;

    const filtered = allTrips
      .filter((t) =>
        !q
          ? true
          : `${t.event} ${t.city} ${t.country} ${t.rok} ${t.artists.join(" ")}`
              .toLowerCase()
              .includes(q)
      )
      .sort((a, b) =>
        routeSort === "longest"
          ? b.roundTripKm - a.roundTripKm || (b.date || b.rok).localeCompare(a.date || a.rok)
          : (b.date || b.rok).localeCompare(a.date || a.rok)
      );

    return { totalKm, tripsCount: allTrips.length, farthest, trips: filtered };
  }, [concerts, cityCoords, homeCoords, q, routeSort]);

  const headerMeta: Record<KpiModalType, { title: string; desc: string; placeholder: string }> = {
    concerts: {
      title: `Baza koncertów (${concerts.length})`,
      desc: "Pełna lista występów na żywo — kliknij, aby otworzyć profil artysty",
      placeholder: "Szukaj artysty, festiwalu, miasta lub roku...",
    },
    artists: {
      title: `Baza artystów (${artistsList.length})`,
      desc: "Wszyscy widziani wykonawcy — kliknij, aby otworzyć dossier i statystyki",
      placeholder: "Szukaj artysty...",
    },
    events: {
      title: `Festiwale i eventy (${eventsList.length})`,
      desc: "Wszystkie odwiedzone wydarzenia — kliknij, aby przejść do karty eventu",
      placeholder: "Szukaj festiwalu, trasy, miasta lub artysty...",
    },
    places: {
      title: `Miasta i kraje (${citiesList.length} / ${countriesList.length})`,
      desc: "Kliknij miasto lub kraj, aby przefiltrować statystyki",
      placeholder: "Szukaj miasta lub kraju...",
    },
    routes: {
      title: `Muzyczne kilometry (${routesData.totalKm.toLocaleString("pl-PL")} km)`,
      desc: `Wszystkie trasy wyjazdowe tam i z powrotem z bazy: ${hometown}`,
      placeholder: "Szukaj trasy, festiwalu, miasta lub artysty...",
    },
  };

  const currentMeta = openType ? headerMeta[openType] : null;

  return (
    <BottomSheet
      open={Boolean(openType)}
      onOpenChange={(o) => !o && onClose()}
      title={currentMeta?.title || ""}
      description={currentMeta?.desc || ""}
      maxWidthClass="max-w-2xl"
    >
      {openType && currentMeta && (
        <div className="space-y-3.5 pb-6">
          {/* Wyszukiwarka */}
          <div className="relative">
            <IconSearch
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={currentMeta.placeholder}
              className="fl-input w-full !rounded-full !pl-10 text-xs"
            />
          </div>

          {/* 1. KONCERTY */}
          {openType === "concerts" && (
            <div className="max-h-[58vh] space-y-2 overflow-y-auto pr-1">
              {sortedConcerts.map((c, idx) => (
                <button
                  key={c.id ?? idx}
                  type="button"
                  onClick={() => {
                    onClose();
                    if (c.artysta) onOpenArtist(c.artysta);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[var(--border-strong)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-display text-sm font-bold">
                      <IconMusic size={13} className="shrink-0 text-[var(--accent)]" />
                      <span className="truncate">{c.artysta}</span>
                      {Number(c.ocena) > 0 && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[10px]">
                          {c.ocena} <IconStarFilled size={10} className="text-amber-400" />
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                      {c.event || "Koncert"}
                      {c.miejsce ? ` • ${c.miejsce}` : ""}
                      {c.miasto ? `, ${c.miasto}` : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                    <span>{c.data || c.rok}</span>
                    <IconChevronRight size={14} />
                  </div>
                </button>
              ))}
              {sortedConcerts.length === 0 && (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">Brak pasujących koncertów.</p>
              )}
            </div>
          )}

          {/* 2. ARTYŚCI */}
          {openType === "artists" && (
            <>
              <div className="grid grid-cols-3 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1">
                {(
                  [
                    { id: "count", label: "Najczęściej" },
                    { id: "km", label: "Najwięcej km" },
                    { id: "alpha", label: "Alfabetycznie A–Z" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setArtistSort(opt.id)}
                    className={`rounded-full py-1 text-[11px] font-semibold transition-colors ${
                      artistSort === opt.id
                        ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="max-h-[54vh] space-y-2 overflow-y-auto pr-1">
                {artistsList.map((a, idx) => {
                  const meta = artistsCache[a.name.toLowerCase()];
                  return (
                    <button
                      key={a.name}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenArtist(a.name);
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 px-3 py-2 text-left text-xs transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                          {meta?.image_url ? (
                            <img src={meta.image_url} alt={a.name} className="h-full w-full object-cover" />
                          ) : (
                            <div className="grid h-full w-full place-items-center font-display text-xs font-bold text-[var(--text-muted)]">
                              {a.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-display text-sm font-bold">
                            <span className="font-mono text-[10px] text-[var(--text-muted)]">#{idx + 1}</span>
                            <span className="truncate">{a.name}</span>
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                            {a.cities.size} {a.cities.size === 1 ? "miasto" : "miast"}
                            {a.km > 0 ? ` • ${a.km.toLocaleString("pl-PL")} km` : ""}
                            {a.lastDate ? ` • ost. ${a.lastDate}` : ""}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="tabular-nums rounded-full bg-[var(--surface)] px-2.5 py-0.5 font-mono text-xs font-bold">
                          {a.count}×
                        </span>
                        <IconChevronRight size={14} className="text-[var(--text-muted)]" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* 3. FESTIWALE I EVENTY */}
          {openType === "events" && (
            <div className="max-h-[58vh] space-y-2 overflow-y-auto pr-1">
              {eventsList.map((ev) => (
                <button
                  key={ev.key}
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onOpenEvent) onOpenEvent(ev.key);
                    else if (onQuickSearch) onQuickSearch(ev.event);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[var(--border-strong)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-display text-sm font-bold">
                      {ev.kind === "festival" ? (
                        <IconSparkles size={13} className="shrink-0 text-[var(--accent)]" />
                      ) : (
                        <IconTicket size={13} className="shrink-0 text-[var(--text-muted)]" />
                      )}
                      <span className="truncate">{ev.event}</span>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--accent)]">{ev.rok}</span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                      {ev.miejsce ? `${ev.miejsce}, ` : ""}
                      {ev.miasto || "—"}
                      {ev.kraj && ev.kraj !== "Polska" ? `, ${ev.kraj}` : ""}
                      {ev.artists.length > 0 ? ` • ${ev.artists.slice(0, 3).join(", ")}` : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="tabular-nums rounded-full bg-[var(--surface)] px-2 py-0.5 font-mono text-[11px] font-bold">
                      {ev.count} set.
                    </span>
                    <IconChevronRight size={14} className="text-[var(--text-muted)]" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* 4. MIASTA I KRAJE */}
          {openType === "places" && (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1">
                <button
                  type="button"
                  onClick={() => setPlacesTab("cities")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-bold transition-colors ${
                    placesTab === "cities"
                      ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <IconBuildingStadium size={14} /> Miasta ({citiesList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPlacesTab("countries")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-bold transition-colors ${
                    placesTab === "countries"
                      ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <IconWorld size={14} /> Kraje ({countriesList.length})
                </button>
              </div>

              <div className="max-h-[54vh] space-y-2 overflow-y-auto pr-1">
                {placesTab === "cities"
                  ? citiesList.map((c) => (
                      <button
                        key={c.city}
                        type="button"
                        onClick={() => {
                          onClose();
                          onQuickSearch?.(c.city);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[var(--border-strong)]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-display text-sm font-bold">
                            <IconMapPin size={13} className="shrink-0 text-[var(--accent)]" />
                            <span className="truncate">{c.city}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                            {c.country || "—"} • {c.events.size} {c.events.size === 1 ? "event" : "eventów"}
                            {c.oneWayKm != null && c.oneWayKm > 15
                              ? ` • ${c.oneWayKm.toLocaleString("pl-PL")} km od ${hometown}`
                              : " • Baza lokalna"}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="tabular-nums rounded-full bg-[var(--surface)] px-2.5 py-0.5 font-mono text-xs font-bold">
                            {c.count}
                          </span>
                          <IconChevronRight size={14} className="text-[var(--text-muted)]" />
                        </div>
                      </button>
                    ))
                  : countriesList.map((co) => (
                      <button
                        key={co.country}
                        type="button"
                        onClick={() => {
                          onClose();
                          onQuickSearch?.(co.country);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[var(--border-strong)]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-display text-sm font-bold">
                            <IconWorld size={13} className="shrink-0 text-[var(--accent)]" />
                            <span className="truncate">{co.country}</span>
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                            {co.cities.size} {co.cities.size === 1 ? "miasto" : "miast"} (
                            {[...co.cities].slice(0, 4).join(", ")})
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="tabular-nums rounded-full bg-[var(--surface)] px-2.5 py-0.5 font-mono text-xs font-bold">
                            {co.count}
                          </span>
                          <IconChevronRight size={14} className="text-[var(--text-muted)]" />
                        </div>
                      </button>
                    ))}
              </div>
            </>
          )}

          {/* 5. MUZYCZNE KILOMETRY — TRASY WYJAZDOWE */}
          {openType === "routes" && (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                  <div className="tabular-nums whitespace-nowrap font-display text-sm font-extrabold sm:text-base">
                    {routesData.tripsCount}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">Tras wyjazdowych</div>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                  <div className="tabular-nums whitespace-nowrap font-display text-sm font-extrabold sm:text-base">
                    {routesData.totalKm.toLocaleString("pl-PL")} km
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">Łącznie (tam i z powr.)</div>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                  <div className="truncate font-display text-xs font-extrabold leading-6 sm:text-sm">
                    {routesData.farthest ? routesData.farthest.city : "—"}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {routesData.farthest
                      ? `Rekord (${routesData.farthest.oneWayKm.toLocaleString("pl-PL")} km)`
                      : "Najdalsza trasa"}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1">
                <button
                  type="button"
                  onClick={() => setRouteSort("longest")}
                  className={`rounded-full py-1 text-[11px] font-semibold transition-colors ${
                    routeSort === "longest"
                      ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  Najdłuższe trasy
                </button>
                <button
                  type="button"
                  onClick={() => setRouteSort("newest")}
                  className={`rounded-full py-1 text-[11px] font-semibold transition-colors ${
                    routeSort === "newest"
                      ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  Chronologicznie (najnowsze)
                </button>
              </div>

              <div className="max-h-[48vh] space-y-2 overflow-y-auto pr-1">
                {routesData.trips.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => {
                      onClose();
                      if (onOpenEvent) onOpenEvent(t.eventKey);
                      else onQuickSearch?.(t.city);
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[var(--border-strong)]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-display text-sm font-bold">
                        <IconRoute size={14} className="shrink-0 text-[var(--accent)]" />
                        <span className="truncate">
                          {hometown} → {t.city}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                        {t.event}
                        {t.country && t.country !== "Polska" ? ` (${t.country})` : ""}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <IconCalendarEvent size={10} /> {t.date || t.rok || "—"}
                        </span>
                        <span>• {t.concertsCount} {t.concertsCount === 1 ? "koncert" : "konc."}</span>
                        <span className="font-mono">({t.oneWayKm.toLocaleString("pl-PL")} km × 2)</span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="tabular-nums whitespace-nowrap font-display text-sm font-extrabold text-[var(--accent)]">
                        {t.roundTripKm.toLocaleString("pl-PL")} km
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">tam i z powr.</div>
                    </div>
                  </button>
                ))}
                {routesData.trips.length === 0 && (
                  <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                    Brak wyjazdów oddalonych o ponad 15 km od {hometown}.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </BottomSheet>
  );
};