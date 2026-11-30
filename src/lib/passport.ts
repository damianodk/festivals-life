import type { Concert, EventMeta, UserSettings } from "../types";
import { getCityCoords, haversineKm } from "./geo";
import { getConcertKind } from "./concertKind";

export type StampCategory = "volume" | "travel" | "loyalty" | "culture";

export interface PassportStamp {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  category: StampCategory;
  unlocked: boolean;
  progress: number;
  target: number;
  metricLabel: string;
  unlockedDetail?: string;
}

export function computePassportStamps(
  concerts: Concert[],
  eventsMeta?: Record<string, EventMeta>,
  settings?: UserSettings,
  cityCoords?: Record<string, [number, number]>
): PassportStamp[] {
  const total = concerts.length;
  const artistMap = new Map<string, { name: string; count: number }>();
  const citySet = new Set<string>();
  const countrySet = new Set<string>();
  const genreSet = new Set<string>();
  const yearMap = new Map<number, number>();
  const eventCounts = new Map<string, { name: string; count: number }>();
  const crewSet = new Set<string>();

  let festSets = 0;
  let soloSets = 0;
  let fiveStars = 0;
  let foreignCount = 0;
  let totalKm = 0;
  let maxSingleDist = 0;
  let farthestCity = "";
  const countedTrips = new Set<string>();
  const home = settings?.hometown_coords || [52.4064, 16.9252];

  for (const c of concerts) {
    const art = (c.artysta || "").trim();
    if (art) {
      const k = art.toLowerCase();
      const ex = artistMap.get(k) || { name: art, count: 0 };
      ex.count += 1;
      artistMap.set(k, ex);
    }

    const city = (c.miasto || "").trim();
    if (city) citySet.add(city.toLowerCase());

    const country = (c.kraj || "").trim();
    if (country) {
      countrySet.add(country.toLowerCase());
      if (country.toLowerCase() !== "polska") foreignCount += 1;
    }

    const genre = (c.gatunek || "").trim();
    if (genre) genreSet.add(genre.toLowerCase());

    if (c.rok) yearMap.set(c.rok, (yearMap.get(c.rok) || 0) + 1);

    const ev = (c.event || "").trim();
    if (ev) {
      const ek = `${ev.toLowerCase()}|${c.rok || ""}`;
      const ex = eventCounts.get(ek) || { name: c.rok ? `${ev} ${c.rok}` : ev, count: 0 };
      ex.count += 1;
      eventCounts.set(ek, ex);
    }

    if (c.z_kim && c.z_kim.trim()) crewSet.add(c.z_kim.trim().toLowerCase());
    if (Number(c.ocena) === 5) fiveStars += 1;

    const kind = getConcertKind(c, undefined, eventsMeta, concerts);
    if (kind === "festival") festSets += 1;
    else soloSets += 1;

    if (city && cityCoords) {
      const coords = getCityCoords(city, cityCoords);
      if (coords) {
        const d = Math.round(haversineKm(home[0], home[1], coords[0], coords[1]));
        if (d > maxSingleDist) {
          maxSingleDist = d;
          farthestCity = city;
        }
        const tk = `${c.rok}|${ev}|${city.toLowerCase()}`;
        if (d > 15 && !countedTrips.has(tk)) {
          countedTrips.add(tk);
          totalKm += d * 2;
        }
      }
    }
  }

  const topArtist = [...artistMap.values()].sort((a, b) => b.count - a.count)[0];
  const topEvent = [...eventCounts.values()].sort((a, b) => b.count - a.count)[0];
  const bestYearCount = Math.max(0, ...yearMap.values());
  const yearsCount = yearMap.size;

  const make = (
    id: string,
    code: string,
    title: string,
    subtitle: string,
    category: StampCategory,
    progress: number,
    target: number,
    unit: string,
    detail?: string
  ): PassportStamp => ({
    id,
    code,
    title,
    subtitle,
    category,
    unlocked: progress >= target,
    progress: Math.min(progress, target),
    target,
    metricLabel: `${Math.min(progress, target)}/${target} ${unit}`,
    unlockedDetail: progress >= target ? detail : undefined,
  });

  return [
    make("first-gig", "ENT-01", "Pierwszy Bilet", "Zapisz swój pierwszy koncert", "volume", total, 1, "konc."),
    make("club-25", "VOL-25", "Stały Bywalec", "25 zaliczonych występów na żywo", "volume", total, 25, "konc."),
    make("centurion", "CEN-100", "Klub Setki", "100 koncertów w archiwum", "volume", total, 100, "konc."),
    make("legend-250", "ARC-250", "Archiwista Sceny", "250 występów na żywo", "volume", total, 250, "konc."),
    make("hot-season", "YR-20", "Gorący Sezon", "20 koncertów w jednym roku", "volume", bestYearCount, 20, "w roku"),
    make("veteran-5y", "TIM-05", "Weteran Sceny", "Aktywność w co najmniej 5 różnych latach", "volume", yearsCount, 5, "lat"),

    make("explorer-50", "ART-50", "Odkrywca", "50 unikalnych artystów na żywo", "culture", artistMap.size, 50, "art."),
    make("curator-100", "ART-100", "Kurator Dźwięku", "100 unikalnych artystów", "culture", artistMap.size, 100, "art."),
    make("polymath", "GEN-08", "Otwarta Głowa", "8 różnych gatunków muzycznych", "culture", genreSet.size, 8, "gat."),
    make("fest-marathon", "MAR-10", "Maratończyk", "10+ występów na jednej edycji festiwalu", "culture", topEvent?.count || 0, 10, "setów", topEvent?.name),
    make("solo-purist", "SOL-20", "Klubowy Purysta", "20 koncertów solowych", "culture", soloSets, 20, "sol."),
    make("fest-soul", "FST-30", "Festiwalowa Dusza", "30 występów na festiwalach", "culture", festSets, 30, "fest."),

    make("loyal-5", "LOY-05", "Wierny Fan", "5× na żywo u tego samego artysty", "loyalty", topArtist?.count || 0, 5, "razy", topArtist?.name),
    make("devotee-10", "LOY-10", "Pierwszy Rząd", "10× na żywo u tego samego artysty", "loyalty", topArtist?.count || 0, 10, "razy", topArtist?.name),
    make("critic-5", "STR-10", "Koneser 5/5", "10 koncertów z najwyższą oceną", "loyalty", fiveStars, 10, "ocen"),

    make("city-10", "CTY-10", "W Trasie", "Koncerty w 10 różnych miastach", "travel", citySet.size, 10, "miast"),
    make("globetrotter", "GLB-05", "Globetrotter", "Muzyka na żywo w 5 krajach", "travel", countrySet.size, 5, "krajów"),
    make("long-haul", "DST-1K", "Daleki Zasięg", "Wyjazd ponad 1000 km od bazy", "travel", maxSingleDist, 1000, "km", farthestCity || undefined),
    make("odometer-10k", "KM-10K", "10 000 km Dźwięku", "Łączny dystans tras koncertowych", "travel", totalKm, 10000, "km"),
    make("abroad-10", "INT-10", "Bez Granic", "10 koncertów poza Polską", "travel", foreignCount, 10, "zagr."),
  ];
}