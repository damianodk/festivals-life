import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import {
  IconPlayerPlay,
  IconPlayerPause,
  IconSparkles,
  IconRefresh,
  IconTrophy,
  IconClockHour4,
  IconArrowUpRight,
  IconCheck,
  IconX,
  IconMusic,
  IconAlertCircle,
  IconEdit,
  IconFilterOff,
  IconCalendarEvent,
} from "@tabler/icons-react";
import {
  type ResolvedArtist,
  loadLocalArtistCache,
  resolveArtistsBatch,
} from "../lib/artistResolver";
import { getCityCoords, haversineKm } from "../lib/geo";
import { downloadUpcomingIcs } from "../lib/icsExport";
import {
  type ConcertKind,
  getConcertKind,
  kindToLabel,
  loadTypeOverrides,
  saveConcertKindLocal,
} from "../lib/concertKind";
import type { EventMeta } from "../types";
import { ArtistDossierSheet } from "./ArtistDossierSheet";
import { KpiExplorerSheet, type KpiModalType } from "./KpiExplorerSheet";
import { KindToggle } from "./ui/SmoothControls";
import { InfoTip } from "./ui/InfoTip";
import { RadarRecommendationsStrip } from "./RadarRecommendationsStrip";
import {
  FriendOverlapBadge,
  matchUpcomingFriends,
  useFriendsOverlap,
} from "./ui/FriendOverlapBadge";

const MONTH_LABELS = [
  "Sty", "Lut", "Mar", "Kwi", "Maj", "Cze",
  "Lip", "Sie", "Wrz", "Paź", "Lis", "Gru",
];

const MONTH_FULL_PL = [
  "Styczeń", "Luty", "Marzec", "Kwiecień", "Maj", "Czerwiec",
  "Lipiec", "Sierpień", "Wrzesień", "Październik", "Listopad", "Grudzień",
];

const PIE_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];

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

function resolveCoordsTuple(
  city: string,
  cityCoords?: Record<string, [number, number]>
): [number, number] | null {
  if (!city) return null;
  const fromGeo = getCityCoords(city, cityCoords || {});
  if (fromGeo && fromGeo.length === 2 && (fromGeo[0] !== 0 || fromGeo[1] !== 0)) {
    return fromGeo;
  }
  const norm = city
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l");
  return EXTRA_CITIES[norm] || null;
}

function buildQuizOptions(correct: string, pool: string[], maxOptions = 4): string[] {
  const cleanCorrect = correct.trim();
  if (!cleanCorrect) return [];
  const seen = new Set<string>([cleanCorrect.toLowerCase()]);
  const distractors: string[] = [];
  for (const item of pool) {
    const clean = String(item || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      distractors.push(clean);
      if (distractors.length >= maxOptions - 1) break;
    }
  }
  if (distractors.length === 0) return [];
  return [cleanCorrect, ...distractors].sort((a, b) => a.localeCompare(b, "pl"));
}

const StableChartBox: React.FC<{
  height?: number;
  children: (width: number) => React.ReactNode;
}> = ({ height = 220, children }) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(360);

  useLayoutEffect(() => {
    const measure = () => {
      if (!boxRef.current) return;
      const w = Math.floor(boxRef.current.getBoundingClientRect().width);
      if (w > 60) {
        setWidth((prev) => (Math.abs(w - prev) >= 8 ? w : prev));
      }
    };
    measure();

    let timer: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(measure, 220);
    };
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div ref={boxRef} style={{ width: "100%", height, minWidth: 0, overflow: "hidden" }}>
      {children(width)}
    </div>
  );
};

export const StartView: React.FC<any> = (props) => {
  const rawConcerts: any[] = Array.isArray(props.filteredConcerts)
    ? props.filteredConcerts
    : Array.isArray(props.concerts)
    ? props.concerts
    : Array.isArray(props.allConcerts)
    ? props.allConcerts
    : [];

  const concertsSig = `${rawConcerts.length}:${rawConcerts[0]?.id ?? ""}:${
    rawConcerts[rawConcerts.length - 1]?.id ?? ""
  }:${props.activeArtist || props.artistFilter || ""}:${props.hasActiveFilters ? "1" : "0"}`;
  const stableConcertsRef = useRef<{ sig: string; list: any[] }>({
    sig: "",
    list: rawConcerts,
  });
  if (stableConcertsRef.current.sig !== concertsSig) {
    stableConcertsRef.current = { sig: concertsSig, list: rawConcerts };
  }
  const concerts = stableConcertsRef.current.list;

  const allConcerts: any[] = Array.isArray(props.allConcerts) ? props.allConcerts : concerts;
  const upcoming: any[] = Array.isArray(props.upcomingConcerts)
    ? props.upcomingConcerts
    : Array.isArray(props.upcoming)
    ? props.upcoming
    : [];

  const eventsMeta: Record<string, EventMeta> | undefined = props.eventsMeta;
  const parentArtistsCache = props.artistsCache || props.artistsMetaCache || props.artists;
  const cityCoords: Record<string, [number, number]> | undefined =
    props.cityCoords || props.citiesCache;

  const homeCoords: [number, number] = useMemo(() => {
    if (
      Array.isArray(props.settings?.hometown_coords) &&
      props.settings.hometown_coords.length === 2
    ) {
      return [
        Number(props.settings.hometown_coords[0]),
        Number(props.settings.hometown_coords[1]),
      ];
    }
    if (Number(props.profile?.hometown_lat) && Number(props.profile?.hometown_lng)) {
      return [Number(props.profile.hometown_lat), Number(props.profile.hometown_lng)];
    }
    return [52.4064, 16.9252];
  }, [props.settings?.hometown_coords, props.profile?.hometown_lat, props.profile?.hometown_lng]);

  const activeArtist = props.activeArtist || props.artistFilter || "";
  const hasActiveFilters = Boolean(props.hasActiveFilters || props.hasActiveFilter || activeArtist);
  const onSelectArtist = props.onSelectArtist || props.onQuickSearch || props.setArtistFilter;
  const onResetFilters = props.onResetFilters || props.resetFilters;
  const onOpenWrapped = props.onOpenWrapped || props.setWrappedOpen || props.onShowWrapped;
  const streamingPlatform =
    props.streamingProvider ||
    props.streamingPlatform ||
    props.settings?.streaming_platform ||
    "spotify";

  const friendsOverlap = useFriendsOverlap(!props.isPublicView);

  const [localCache, setLocalCache] = useState<Record<string, ResolvedArtist>>(() => ({
    ...loadLocalArtistCache(),
    ...(parentArtistsCache || {}),
  }));
  const [typeOverrides, setTypeOverrides] = useState<Record<string, ConcertKind>>(() =>
    loadTypeOverrides()
  );
  const [typeEditorOpen, setTypeEditorOpen] = useState(false);
  const [typeSearch, setTypeSearch] = useState("");
  const [, setDataRevision] = useState(0);

  const [dossierArtist, setDossierArtist] = useState<string | null>(null);
  const [activeKpiModal, setActiveKpiModal] = useState<KpiModalType | null>(null);
  const [topArtistsVisible, setTopArtistsVisible] = useState<number>(8);
  const [playingArtist, setPlayingArtist] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [memorySeed, setMemorySeed] = useState<number>(0);
  const [quizIndex, setQuizIndex] = useState<number>(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [quizScore, setQuizScore] = useState<number>(0);
  const [quizFinished, setQuizFinished] = useState<boolean>(false);

  useEffect(() => {
    const handler = () => {
      setTypeOverrides(loadTypeOverrides());
      setDataRevision((r) => r + 1);
    };
    window.addEventListener("festlife:concert-updated", handler);
    return () => window.removeEventListener("festlife:concert-updated", handler);
  }, []);

  const lastSyncedCacheSig = useRef<string>("");
  useEffect(() => {
    if (!parentArtistsCache || typeof parentArtistsCache !== "object") return;
    const keys = Object.keys(parentArtistsCache);
    if (!keys.length) return;
    const sig = `${keys.length}:${keys[0]}:${keys[keys.length - 1]}`;
    if (sig === lastSyncedCacheSig.current) return;
    lastSyncedCacheSig.current = sig;
    setLocalCache((prev) => ({ ...prev, ...parentArtistsCache }));
  }, [parentArtistsCache]);

  const resolvedBatchSig = useRef<string>("");
  useEffect(() => {
    if (!concerts.length) return;
    const countMap = new Map<string, number>();
    for (const c of concerts) {
      const a = (c.artysta || "").trim();
      if (a) countMap.set(a, (countMap.get(a) || 0) + 1);
    }
    const sortedArtists = Array.from(countMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);

    const sig = `${sortedArtists.length}:${sortedArtists.slice(0, 5).join("|")}`;
    if (sig === resolvedBatchSig.current) return;
    resolvedBatchSig.current = sig;

    let pendingMerged: Record<string, ResolvedArtist> | null = null;
    const flushTimer = setInterval(() => {
      if (pendingMerged) {
        const snapshot = pendingMerged;
        pendingMerged = null;
        setLocalCache(snapshot);
      }
    }, 2500);

    resolveArtistsBatch(sortedArtists, localCache, (merged) => {
      pendingMerged = merged;
    });

    return () => {
      clearInterval(flushTimer);
      if (pendingMerged) setLocalCache(pendingMerged);
    };
  }, [concerts]);

  useEffect(() => {
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  const handleToggleConcertKind = async (concert: any, nextKind: ConcertKind) => {
    const nextMap = saveConcertKindLocal(concert, nextKind);
    setTypeOverrides(nextMap);

    if (props.onSaveConcert && concert.id !== undefined && concert.id !== null) {
      const { id, ...rest } = concert;
      await props.onSaveConcert({ ...rest, podgatunek: kindToLabel(nextKind) }, id);
    }
  };

  const togglePreview = (artistName: string, previewUrl?: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!previewUrl) return;
    if (playingArtist === artistName && audioRef.current) {
      audioRef.current.pause();
      setPlayingArtist(null);
      return;
    }
    if (audioRef.current) audioRef.current.pause();
    const audio = new Audio(previewUrl);
    audioRef.current = audio;
    audio.onended = () => setPlayingArtist(null);
    audio
      .play()
      .then(() => setPlayingArtist(artistName))
      .catch(() => setPlayingArtist(null));
  };

  const stats = useMemo(() => {
    const artistCounts = new Map<string, { name: string; count: number; km: number }>();
    const cityCounts = new Map<string, number>();
    const countryCounts = new Map<string, number>();
    const eventCounts = new Map<string, number>();
    const eventSet = new Set<string>();
    const yearCounts = new Map<string, number>();
    const genreCounts = new Map<string, number>();
    const dayCounts = new Map<string, number>();
    const crewCounts = new Map<string, number>();
    const monthCounts = new Array<number>(12).fill(0);
    const ratingCounts = new Map<number, number>([
      [5, 0], [4, 0], [3, 0], [2, 0], [1, 0],
    ]);

    const countedTrips = new Set<string>();
    let festivalCount = 0;
    let soloCount = 0;
    let totalKm = 0;
    let farthestCity: { city: string; country: string; km: number } | null = null;
    const allCityDistances: { city: string; km: number }[] = [];
    const seenDistCities = new Set<string>();

    concerts.forEach((c) => {
      const art = (c.artysta || "").trim();
      const city = (c.miasto || "").trim();
      const country = (c.kraj || "").trim();
      const rawDate = String(c.data || "");
      const yr = String(c.rok || (rawDate.length >= 4 ? rawDate.slice(0, 4) : ""));
      const ev = (c.event || "").trim();
      const crew = (c.z_kim || "").trim();
      const rating = Math.round(Number(c.ocena) || 0);

      if (city) cityCounts.set(city, (cityCounts.get(city) || 0) + 1);
      if (country) countryCounts.set(country, (countryCounts.get(country) || 0) + 1);
      if (ev) {
        eventSet.add(ev);
        const evLabel = yr ? `${ev} (${yr})` : ev;
        eventCounts.set(evLabel, (eventCounts.get(evLabel) || 0) + 1);
      }
      if (yr) yearCounts.set(yr, (yearCounts.get(yr) || 0) + 1);
      if (crew) crewCounts.set(crew, (crewCounts.get(crew) || 0) + 1);

      // Dzień tygodnia
      const rawDay = String(c.dzien || "").trim().toLowerCase();
      if (rawDay) {
        const niceDay = rawDay.charAt(0).toUpperCase() + rawDay.slice(1);
        dayCounts.set(niceDay, (dayCounts.get(niceDay) || 0) + 1);
      } else if (/^\d{4}-\d{2}-\d{2}/.test(rawDate)) {
        const dObj = new Date(rawDate.slice(0, 10) + "T12:00:00");
        if (!isNaN(dObj.getTime())) {
          const daysPl = ["Niedziela", "Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota"];
          const dn = daysPl[dObj.getDay()];
          dayCounts.set(dn, (dayCounts.get(dn) || 0) + 1);
        }
      }

      // Gatunki
      const artistMeta = art ? localCache[art.toLowerCase()] : undefined;
      const rawGenres: string[] = [];
      const concertGenreField = c.gatunek || c.genre || c.kategoria || c.styl;
      if (Array.isArray(concertGenreField)) {
        rawGenres.push(...concertGenreField.map(String));
      } else if (typeof concertGenreField === "string" && concertGenreField.trim()) {
        rawGenres.push(...concertGenreField.split(/[,;/]+/));
      } else if (Array.isArray(c.genres) && c.genres.length) {
        rawGenres.push(...c.genres.map(String));
      } else if (artistMeta?.genres?.length) {
        rawGenres.push(artistMeta.genres[0]);
      }

      for (const g of rawGenres) {
        const cleanG = g.trim();
        if (cleanG && cleanG.toLowerCase() !== "inne" && cleanG.toLowerCase() !== "other") {
          const normalizedG = cleanG.charAt(0).toUpperCase() + cleanG.slice(1);
          genreCounts.set(normalizedG, (genreCounts.get(normalizedG) || 0) + 1);
        }
      }

      const monthMatch = rawDate.match(/^\d{4}-(\d{2})/);
      if (monthMatch) {
        const mIdx = Number(monthMatch[1]) - 1;
        if (mIdx >= 0 && mIdx < 12) monthCounts[mIdx] += 1;
      }

      const kind = getConcertKind(c, typeOverrides, eventsMeta, allConcerts);
      if (kind === "festival") festivalCount += 1;
      else soloCount += 1;

      if (rating >= 1 && rating <= 5) {
        ratingCounts.set(rating, (ratingCounts.get(rating) || 0) + 1);
      }

      const coords = resolveCoordsTuple(city, cityCoords);
      let roundTripKm = 0;
      if (coords) {
        const oneWay = Math.round(haversineKm(homeCoords[0], homeCoords[1], coords[0], coords[1]));
        if (city && !seenDistCities.has(city.toLowerCase())) {
          seenDistCities.add(city.toLowerCase());
          allCityDistances.push({ city, km: oneWay });
        }
        if (!farthestCity || oneWay > farthestCity.km) {
          farthestCity = { city, country, km: oneWay };
        }
        if (oneWay > 15) roundTripKm = oneWay * 2;
      }

      const tripKey = `${yr}|${ev}|${city.toLowerCase()}`;
      if (roundTripKm > 0 && !countedTrips.has(tripKey)) {
        countedTrips.add(tripKey);
        totalKm += roundTripKm;
      }

      if (art) {
        const key = art.toLowerCase();
        const prev = artistCounts.get(key) || { name: art, count: 0, km: 0 };
        prev.count += 1;
        prev.km += roundTripKm;
        artistCounts.set(key, prev);
      }
    });

    const topArtists = Array.from(artistCounts.values()).sort((a, b) => b.count - a.count);
    const topKmArtist = [...topArtists].sort((a, b) => b.km - a.km)[0];

    const yearSeries = Array.from(yearCounts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([rok, koncerty]) => ({ rok, koncerty }));

    const monthSeries = MONTH_LABELS.map((miesiac, idx) => ({
      miesiac,
      koncerty: monthCounts[idx],
    }));

    const typeSeries = [
      { name: "Koncerty solowe", value: soloCount },
      { name: "Festiwale", value: festivalCount },
    ].filter((d) => d.value > 0);

    const citySeries = Array.from(cityCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([miasto, liczba]) => ({ miasto, liczba }));

    const genreSeries = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([gatunek, liczba]) => ({ gatunek, liczba }));

    const ratingSeries = [5, 4, 3, 2, 1].map((stars) => ({
      ocena: `${stars} ★`,
      liczba: ratingCounts.get(stars) || 0,
    }));

    const soloToFestRatio =
      festivalCount > 0 ? (soloCount / festivalCount).toFixed(1) : `${soloCount}`;

    const topEvents = Array.from(eventCounts.entries()).sort((a, b) => b[1] - a[1]);
    const topDays = Array.from(dayCounts.entries()).sort((a, b) => b[1] - a[1]);
    const topCrews = Array.from(crewCounts.entries()).sort((a, b) => b[1] - a[1]);
    const topForeignCountries = Array.from(countryCounts.entries())
      .filter(([c]) => c.toLowerCase() !== "polska")
      .sort((a, b) => b[1] - a[1]);

    return {
      totalConcerts: concerts.length,
      uniqueArtists: artistCounts.size,
      uniqueCities: cityCounts.size,
      uniqueCountries: countryCounts.size,
      uniqueEvents: eventSet.size,
      totalKm,
      soloCount,
      festivalCount,
      soloToFestRatio,
      topArtists,
      topKmArtist,
      yearSeries,
      monthSeries,
      monthCounts,
      typeSeries,
      citySeries,
      genreSeries,
      ratingSeries,
      topEvents,
      topDays,
      topCrews,
      topForeignCountries,
      farthestCity,
      allCityDistances: allCityDistances.sort((a, b) => b.km - a.km),
      hasRatings: Array.from(ratingCounts.values()).some((v) => v > 0),
    };
  }, [concerts, allConcerts, eventsMeta, cityCoords, homeCoords, localCache, typeOverrides]);

  const badgeMilestone = useMemo(() => {
    const n = stats.totalConcerts;
    const steps = [10, 25, 50, 100, 150, 200, 250, 300, 500];
    const next = steps.find((s) => s > n) || n + 50;
    const prev = [...steps].reverse().find((s) => s <= n) || 0;
    const pct = Math.min(100, Math.round(((n - prev) / Math.max(1, next - prev)) * 100));
    return { current: n, next, pct, remaining: next - n };
  }, [stats.totalConcerts]);

  const timeMachineConcert = useMemo(() => {
    if (!concerts.length) return null;
    const today = new Date();
    const mmdd = `${String(today.getMonth() + 1).padStart(2, "0")}-${String(
      today.getDate()
    ).padStart(2, "0")}`;

    if (memorySeed === 0) {
      const exactDay = concerts.find((c: any) => String(c.data || "").endsWith(mmdd));
      if (exactDay) return { concert: exactDay, isAnniversary: true };
    }
    const idx = Math.abs(today.getDate() * 7 + memorySeed * 13) % concerts.length;
    return { concert: concerts[idx], isAnniversary: false };
  }, [concerts, memorySeed]);

  // Rozbudowany Quiz — do 12 dynamicznych pytań z własnej historii użytkownika
  const quizQuestions = useMemo(() => {
    const qs: { question: string; options: string[]; answer: string; hint?: string }[] = [];

    // 1. Król Sceny
    if (stats.topArtists.length >= 2) {
      const top = stats.topArtists[0];
      const opts = buildQuizOptions(top.name, stats.topArtists.slice(1, 8).map((a) => a.name));
      if (opts.length >= 2) {
        qs.push({
          question: "Którego artystę widziałeś na żywo najwięcej razy?",
          options: opts,
          answer: top.name,
          hint: `${top.count}× na żywo`,
        });
      }
    }

    // 2. Rekordowy rok
    if (stats.yearSeries.length >= 2) {
      const sortedYears = [...stats.yearSeries].sort((a, b) => b.koncerty - a.koncerty);
      const bestYear = sortedYears[0];
      const opts = buildQuizOptions(bestYear.rok, sortedYears.slice(1, 6).map((y) => y.rok));
      if (opts.length >= 2) {
        qs.push({
          question: "W którym roku zaliczyłeś swój absolutny rekord koncertowy?",
          options: opts,
          answer: bestYear.rok,
          hint: `${bestYear.koncerty} koncertów w tym roku`,
        });
      }
    }

    // 3. Najwięcej kilometrów za artystą
    if (stats.topKmArtist && stats.topKmArtist.km > 0 && stats.topArtists.length >= 2) {
      const opts = buildQuizOptions(
        stats.topKmArtist.name,
        stats.topArtists.map((a) => a.name)
      );
      if (opts.length >= 2) {
        qs.push({
          question: "Za którym artystą przejechałeś łącznie najwięcej kilometrów?",
          options: opts,
          answer: stats.topKmArtist.name,
          hint: `${stats.topKmArtist.km.toLocaleString("pl-PL")} km`,
        });
      }
    }

    // 4. Top miasto koncertowe
    if (stats.citySeries.length >= 2) {
      const topCity = stats.citySeries[0];
      const opts = buildQuizOptions(
        topCity.miasto,
        stats.citySeries.slice(1).map((c) => c.miasto)
      );
      if (opts.length >= 2) {
        qs.push({
          question: "W którym mieście zaliczyłeś najwięcej występów na żywo?",
          options: opts,
          answer: topCity.miasto,
          hint: `${topCity.liczba} koncertów`,
        });
      }
    }

    // 5. Pierwszy zapisany koncert
    const datedConcerts = [...concerts]
      .filter((c) => c.artysta && (c.data || c.rok))
      .sort((a, b) => String(a.data || a.rok).localeCompare(String(b.data || b.rok)));
    if (datedConcerts.length >= 4) {
      const first = datedConcerts[0];
      const opts = buildQuizOptions(
        first.artysta,
        [...stats.topArtists.map((a) => a.name), ...datedConcerts.slice(1, 10).map((c) => c.artysta)]
      );
      if (opts.length >= 2) {
        qs.push({
          question: "Który artysta otwiera całą Twoją zapisaną historię koncertową?",
          options: opts,
          answer: first.artysta,
          hint: `${first.data || first.rok}${first.miasto ? ` • ${first.miasto}` : ""}`,
        });
      }
    }

    // 6. Najczęstszy gatunek muzyczny
    if (stats.genreSeries.length >= 2) {
      const topG = stats.genreSeries[0];
      const opts = buildQuizOptions(topG.gatunek, stats.genreSeries.slice(1).map((g) => g.gatunek));
      if (opts.length >= 2) {
        qs.push({
          question: "Jaki gatunek muzyczny dominuje na Twoich wyjazdach?",
          options: opts,
          answer: topG.gatunek,
          hint: `${topG.liczba} koncertów`,
        });
      }
    }

    // 7. Największy maraton festiwalowy / eventowy
    if (stats.topEvents.length >= 2 && stats.topEvents[0][1] >= 2) {
      const [bestEv, bestEvCount] = stats.topEvents[0];
      const opts = buildQuizOptions(bestEv, stats.topEvents.slice(1, 8).map((e) => e[0]));
      if (opts.length >= 2) {
        qs.push({
          question: "Na którym wydarzeniu widziałeś najwięcej występów podczas jednej edycji?",
          options: opts,
          answer: bestEv,
          hint: `${bestEvCount} występów`,
        });
      }
    }

    // 8. Najdalsza podróż koncertowa
    if (stats.farthestCity && stats.farthestCity.km > 100 && stats.allCityDistances.length >= 3) {
      const opts = buildQuizOptions(
        stats.farthestCity.city,
        stats.allCityDistances.slice(1, 8).map((c) => c.city)
      );
      if (opts.length >= 2) {
        qs.push({
          question: "Które miasto było Twoją najdalszą podróżą koncertową od bazy?",
          options: opts,
          answer: stats.farthestCity.city,
          hint: `${stats.farthestCity.km.toLocaleString("pl-PL")} km w jedną stronę`,
        });
      }
    }

    // 9. Szczytowy miesiąc sezonu
    const rankedMonths = stats.monthCounts
      .map((cnt, idx) => ({ name: MONTH_FULL_PL[idx], cnt }))
      .filter((m) => m.cnt > 0)
      .sort((a, b) => b.cnt - a.cnt);
    if (rankedMonths.length >= 3) {
      const bestM = rankedMonths[0];
      const opts = buildQuizOptions(bestM.name, rankedMonths.slice(1, 6).map((m) => m.name));
      if (opts.length >= 2) {
        qs.push({
          question: "W którym miesiącu roku najczęściej stoisz pod sceną?",
          options: opts,
          answer: bestM.name,
          hint: `${bestM.cnt} koncertów łącznie`,
        });
      }
    }

    // 10. Ulubiony dzień tygodnia
    if (stats.topDays.length >= 3) {
      const [bestDay, bestDayCnt] = stats.topDays[0];
      const opts = buildQuizOptions(bestDay, stats.topDays.slice(1, 6).map((d) => d[0]));
      if (opts.length >= 2) {
        qs.push({
          question: "W jaki dzień tygodnia najczęściej chodzisz na koncerty?",
          options: opts,
          answer: bestDay,
          hint: `${bestDayCnt} razy`,
        });
      }
    }

    // 11. Najwierniejsza ekipa
    if (stats.topCrews.length >= 2) {
      const [bestCrew, bestCrewCnt] = stats.topCrews[0];
      const opts = buildQuizOptions(bestCrew, stats.topCrews.slice(1, 6).map((c) => c[0]));
      if (opts.length >= 2) {
        qs.push({
          question: "Z kim przeżyłeś najwięcej wspólnych występów na żywo?",
          options: opts,
          answer: bestCrew,
          hint: `${bestCrewCnt} wspólnych koncertów`,
        });
      }
    }

    // 12. Najczęstszy zagraniczny kraj
    if (stats.topForeignCountries.length >= 2) {
      const [topForeign, topForeignCnt] = stats.topForeignCountries[0];
      const opts = buildQuizOptions(
        topForeign,
        stats.topForeignCountries.slice(1, 6).map((c) => c[0])
      );
      if (opts.length >= 2) {
        qs.push({
          question: "Który zagraniczny kraj odwiedzałeś koncertowo najczęściej?",
          options: opts,
          answer: topForeign,
          hint: `${topForeignCnt} koncertów`,
        });
      }
    }

    return qs;
  }, [concerts, stats]);

  const currentQuestion =
    !quizFinished && quizQuestions.length > 0 && quizIndex < quizQuestions.length
      ? quizQuestions[quizIndex]
      : null;

  const handleNextQuestion = () => {
    setSelectedAnswer(null);
    if (quizIndex + 1 >= quizQuestions.length) {
      setQuizFinished(true);
    } else {
      setQuizIndex((i) => i + 1);
    }
  };

  const handleRestartQuiz = () => {
    setQuizIndex(0);
    setQuizScore(0);
    setSelectedAnswer(null);
    setQuizFinished(false);
  };

  const quizPct = quizQuestions.length
    ? Math.round((quizScore / quizQuestions.length) * 100)
    : 0;
  const quizRank =
    quizPct >= 90
      ? "Absolutna Encyklopedia Sceny"
      : quizPct >= 70
      ? "Koncertowy Weteran"
      : quizPct >= 50
      ? "Stały Bywalec Festiwali"
      : "Czas odświeżyć wspomnienia!";

  const heroArtist = stats.topArtists[0];
  const heroMeta = heroArtist ? localCache[heroArtist.name.toLowerCase()] : undefined;
  const isFiltered = Boolean(activeArtist || hasActiveFilters);

  const tooltipStyle = {
    backgroundColor: "var(--tooltip-bg)",
    border: "1px solid var(--tooltip-border)",
    borderRadius: "12px",
    fontSize: "12px",
    color: "var(--tooltip-text)",
  };

  const filteredConcertsForEditor = useMemo(() => {
    const q = typeSearch.trim().toLowerCase();
    return concerts
      .filter((c) => {
        if (!q) return true;
        return (
          String(c.artysta || "").toLowerCase().includes(q) ||
          String(c.event || "").toLowerCase().includes(q) ||
          String(c.miasto || "").toLowerCase().includes(q) ||
          String(c.data || c.rok || "").toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [concerts, typeSearch]);

  if (!concerts.length) {
    return (
      <div className="fl-surface rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <IconAlertCircle size={32} className="mx-auto text-[var(--accent)]" />
        <h2 className="mt-3 font-display text-lg font-bold">
          {allConcerts.length > 0
            ? "Brak koncertów dla wybranego filtra"
            : "Brak załadowanych koncertów na tym koncie"}
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-[var(--text-muted)]">
          {allConcerts.length > 0
            ? "Wyczyść aktywne filtry, aby przywrócić pełne statystyki."
            : "Jeśli Twoje koncerty były przypisane do drugiego konta w Supabase, wyloguj się w ustawieniach profilu i zaloguj na właściwy adres."}
        </p>
        {allConcerts.length > 0 && onResetFilters && (
          <button onClick={onResetFilters} className="fl-btn fl-btn-primary mt-4 !text-xs">
            Wyczyść filtry
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {isFiltered && (
        <div className="fl-surface flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3">
          <div className="min-w-0 text-xs">
            <span className="text-[var(--text-muted)]">Aktywny filtr widoku: </span>
            <strong className="font-semibold text-[var(--accent)]">
              {activeArtist || "Wybrane wydarzenia"}
            </strong>
          </div>
          {onResetFilters && (
            <button onClick={onResetFilters} className="fl-btn !px-3 !py-1 !text-xs shrink-0">
              <IconFilterOff size={13} /> Pokaż cały raport
            </button>
          )}
        </div>
      )}

      {/* 1. Hero Card — Numer #1 z ziarnistym gradientem Otera */}
      {heroArtist && (
        <section className="fl-surface otera-hero relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 sm:gap-5">
              <button
                type="button"
                onClick={() => setDossierArtist(heroArtist.name)}
                className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)] sm:h-28 sm:w-28"
              >
                {heroMeta?.image_url ? (
                  <img
                    src={heroMeta.image_url}
                    alt={heroArtist.name}
                    className="artist-portrait h-full w-full"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-display text-2xl font-bold opacity-50">
                    {heroArtist.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </button>

              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-2)]/85 px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)] backdrop-blur-sm">
                  <IconTrophy size={13} className="text-[var(--accent)]" />
                  <span>{isFiltered ? "Wybrany artysta" : "Twój Numer #1 na żywo"}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDossierArtist(heroArtist.name)}
                  className="mt-1.5 block text-left font-display text-2xl font-extrabold tracking-tight hover:underline sm:text-4xl"
                >
                  {heroArtist.name}
                </button>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Widziany <strong className="font-semibold text-[var(--text)]">{heroArtist.count}×</strong>
                  {" · "}
                  <strong className="font-semibold text-[var(--text)]">
                    {heroArtist.km.toLocaleString("pl-PL")} km
                  </strong>{" "}
                  trasy
                </p>

                <div className="mt-3 flex flex-nowrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDossierArtist(heroArtist.name)}
                    className="fl-btn fl-btn-primary !rounded-full !px-3.5 !py-1.5 !text-xs"
                  >
                    Profil <IconArrowUpRight size={14} />
                  </button>
                  {heroMeta?.preview_url && (
                    <button
                      type="button"
                      onClick={(e) => togglePreview(heroArtist.name, heroMeta.preview_url, e)}
                      className="fl-btn !rounded-full !px-3 !py-1.5 !text-xs"
                    >
                      {playingArtist === heroArtist.name ? (
                        <>
                          <IconPlayerPause size={14} /> Pauza
                        </>
                      ) : (
                        <>
                          <IconPlayerPlay size={14} /> Posłuchaj 30s
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            
          </div>
        </section>
      )}

            {/* 2. Skalibrowane KPI — klikalne kafelki otwierające pełne bazy i trasy */}
      <section className="fl-kpi-grid grid grid-cols-2 gap-3 sm:grid-cols-5">
        <button
          type="button"
          onClick={() => setActiveKpiModal("concerts")}
          className="fl-surface group cursor-pointer rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition-all hover:border-[var(--border-strong)] active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Koncerty</span>
            <IconArrowUpRight size={13} className="opacity-40 transition-opacity group-hover:opacity-100" />
          </div>
          <div className="tabular-nums mt-1 font-display text-2xl font-extrabold sm:text-3xl">
            {stats.totalConcerts}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveKpiModal("artists")}
          className="fl-surface group cursor-pointer rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition-all hover:border-[var(--border-strong)] active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Artyści</span>
            <IconArrowUpRight size={13} className="opacity-40 transition-opacity group-hover:opacity-100" />
          </div>
          <div className="tabular-nums mt-1 font-display text-2xl font-extrabold sm:text-3xl">
            {stats.uniqueArtists}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveKpiModal("events")}
          className="fl-surface group cursor-pointer rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition-all hover:border-[var(--border-strong)] active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Festiwale i eventy</span>
            <IconArrowUpRight size={13} className="opacity-40 transition-opacity group-hover:opacity-100" />
          </div>
          <div className="tabular-nums mt-1 font-display text-2xl font-extrabold sm:text-3xl">
            {stats.uniqueEvents}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveKpiModal("places")}
          className="fl-surface group cursor-pointer rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition-all hover:border-[var(--border-strong)] active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Miasta / Kraje</span>
            <IconArrowUpRight size={13} className="opacity-40 transition-opacity group-hover:opacity-100" />
          </div>
          <div className="tabular-nums mt-1 font-display text-2xl font-extrabold sm:text-3xl">
            {stats.uniqueCities}{" "}
            <span className="text-base font-normal text-[var(--text-muted)]">
              / {stats.uniqueCountries}
            </span>
          </div>
        </button>

        <div
          role="button"
          tabIndex={0}
          onClick={() => setActiveKpiModal("routes")}
          onKeyDown={(e) => e.key === "Enter" && setActiveKpiModal("routes")}
          className="fl-surface group col-span-2 cursor-pointer rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition-all hover:border-[var(--border-strong)] active:scale-[0.99] sm:col-span-1"
        >
          <div className="flex items-center justify-between gap-1.5 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-1.5">
              <span>Muzyczne kilometry</span>
              <span onClick={(e) => e.stopPropagation()}>
                <InfoTip
                  title="Muzyczne kilometry"
                  description="Szacowany dystans w obie strony (tam i z powrotem) liczony w linii prostej od Twojego Hometown do każdego miasta koncertowego oddalonego o ponad 15 km. Wiele koncertów na jednym festiwalu liczone jest jako jeden wyjazd."
                />
              </span>
            </div>
            <IconArrowUpRight size={13} className="shrink-0 opacity-40 transition-opacity group-hover:opacity-100" />
          </div>
          <div className="tabular-nums mt-1 font-display text-2xl font-extrabold sm:text-3xl">
            {stats.totalKm.toLocaleString("pl-PL")}{" "}
            <span className="text-sm font-normal text-[var(--text-muted)]">km</span>
          </div>
        </div>
      </section>

      {/* 3. Pasek postępu */}
      <section className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium">
            Kolejny próg: <strong>{badgeMilestone.next} koncertów</strong>
          </span>
          <span className="tabular-nums text-[var(--text-muted)]">
            Brakuje {badgeMilestone.remaining} ({badgeMilestone.pct}%)
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
          <div
            className="h-full rounded-full bg-[var(--accent)]"
            style={{ width: `${badgeMilestone.pct}%` }}
          />
        </div>
      </section>

      {/* 3.5 Propozycje nadchodzących koncertów (GPS + gust + odkrycia w okolicy) */}
      {!isFiltered && !props.isPublicView && props.onRefreshRadarGps && (
        <RadarRecommendationsStrip
          recommendations={props.radarRecommendations || []}
          loading={Boolean(props.radarLoading)}
          userLocation={props.userGeoLocation || null}
          onRefreshGps={props.onRefreshRadarGps}
          onOpenFullRadar={props.onOpenFullRadar || (() => {})}
          onAddToUpcoming={props.onAddRadarToUpcoming || (async () => {})}
        />
      )}

      {/* 4. Galeria Top Artyści */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Twoi Top Artyści</h2>
          <span className="text-xs text-[var(--text-muted)]">
            Kliknij kartę, aby otworzyć profil i zdjęcia
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.topArtists.slice(0, topArtistsVisible).map((item, idx) => {
            const meta = localCache[item.name.toLowerCase()];
            const isThisPlaying = playingArtist === item.name;
            return (
              <div
                key={item.name}
                onClick={() => setDossierArtist(item.name)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && setDossierArtist(item.name)}
                className="fl-surface group cursor-pointer overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
              >
                <div className="relative aspect-square w-full overflow-hidden bg-[var(--surface-2)]">
                  {meta?.image_url ? (
                    <img
                      src={meta.image_url}
                      alt={item.name}
                      loading="lazy"
                      className="artist-portrait h-full w-full"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 opacity-45">
                      <IconMusic size={24} stroke={1.5} />
                      <span className="font-display text-lg font-bold">
                        {item.name.slice(0, 2).toUpperCase()}
                      </span>
                    </div>
                  )}

                  <span className="tabular-nums absolute left-2.5 top-2.5 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-bold text-white">
                    #{idx + 1}
                  </span>

                  {meta?.preview_url && (
                    <button
                      type="button"
                      onClick={(e) => togglePreview(item.name, meta.preview_url, e)}
                      aria-label={`Odsłuchaj ${item.name}`}
                      className="absolute bottom-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink,#fff)] shadow-md"
                    >
                      {isThisPlaying ? <IconPlayerPause size={15} /> : <IconPlayerPlay size={15} />}
                    </button>
                  )}
                </div>

                <div className="p-3">
                  <div className="truncate font-display text-sm font-bold">{item.name}</div>
                  <div className="tabular-nums mt-0.5 text-xs text-[var(--text-muted)]">
                    {item.count}{" "}
                    {item.count === 1 ? "koncert" : item.count < 5 ? "koncerty" : "koncertów"}
                    {item.km > 0 ? ` · ${item.km.toLocaleString("pl-PL")} km` : ""}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {stats.topArtists.length > 8 && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {topArtistsVisible < stats.topArtists.length && (
              <>
                <button
                  type="button"
                  onClick={() => setTopArtistsVisible((n) => Math.min(stats.topArtists.length, n + 8))}
                  className="fl-btn !rounded-full !px-4 !py-1.5 !text-xs"
                >
                  Pokaż więcej artystów (+{Math.min(8, stats.topArtists.length - topArtistsVisible)})
                </button>
                <button
                  type="button"
                  onClick={() => setTopArtistsVisible(stats.topArtists.length)}
                  className="fl-btn !rounded-full !px-3.5 !py-1.5 !text-xs text-[var(--text-muted)]"
                >
                  Pokaż wszystkich ({stats.topArtists.length})
                </button>
              </>
            )}
            {topArtistsVisible > 8 && (
              <button
                type="button"
                onClick={() => setTopArtistsVisible(8)}
                className="fl-btn !rounded-full !px-3.5 !py-1.5 !text-xs text-[var(--text-muted)]"
              >
                Zwiń do TOP 8
              </button>
            )}
          </div>
        )}
      </section>

      {/* 5. Wehikuł Czasu + Rozbudowany Quiz Koncertowy */}
      {!isFiltered && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {timeMachineConcert?.concert && (
            <div className="fl-surface flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]">
                    <IconClockHour4 size={15} />
                    {timeMachineConcert.isAnniversary ? "Rocznica koncertowa!" : "Wehikuł czasu"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMemorySeed((s) => s + 1)}
                    className="fl-btn !rounded-full !px-2.5 !py-1 !text-[11px]"
                  >
                    <IconRefresh size={12} /> Losuj
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setDossierArtist(timeMachineConcert.concert.artysta)}
                  className="mt-3 block text-left font-display text-xl font-bold hover:underline"
                >
                  {timeMachineConcert.concert.artysta}
                </button>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  {timeMachineConcert.concert.event || timeMachineConcert.concert.miejsce} ·{" "}
                  {timeMachineConcert.concert.miasto}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs text-[var(--text-muted)]">
                <span>
                  Data: {timeMachineConcert.concert.data || timeMachineConcert.concert.rok}
                </span>
                <button
                  type="button"
                  onClick={() => setDossierArtist(timeMachineConcert.concert.artysta)}
                  className="font-semibold text-[var(--accent)]"
                >
                  Zobacz wspomnienie →
                </button>
              </div>
            </div>
          )}

          {quizQuestions.length > 0 && (
            <div className="fl-surface flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
              {quizFinished ? (
                <div className="flex flex-1 flex-col items-center justify-center py-2 text-center">
                  <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--accent)] text-[var(--accent-ink,#fff)]">
                    <IconTrophy size={24} stroke={1.8} />
                  </div>
                  <h3 className="mt-3 font-display text-lg font-extrabold">
                    Odpowiedziałeś na wszystkie pytania!
                  </h3>
                  <p className="mt-1 text-xs font-semibold text-[var(--accent)]">{quizRank}</p>
                  <div className="tabular-nums mt-2 font-display text-2xl font-extrabold">
                    {quizScore} / {quizQuestions.length}{" "}
                    <span className="text-sm font-normal text-[var(--text-muted)]">({quizPct}%)</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRestartQuiz}
                    className="fl-btn fl-btn-primary mt-4 !rounded-full !px-4 !py-1.5 !text-xs"
                  >
                    <IconRefresh size={14} /> Zagraj ponownie
                  </button>
                </div>
              ) : currentQuestion ? (
                <>
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--accent)]">
                        Quiz z Twojej historii ({quizIndex + 1}/{quizQuestions.length})
                      </span>
                      <span className="tabular-nums text-[var(--text-muted)]">
                        Wynik: {quizScore} pkt
                      </span>
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all"
                        style={{
                          width: `${Math.round(
                            ((quizIndex + (selectedAnswer ? 1 : 0)) / quizQuestions.length) * 100
                          )}%`,
                        }}
                      />
                    </div>

                    <h3 className="mt-3 font-display text-base font-bold leading-snug">
                      {currentQuestion.question}
                    </h3>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {currentQuestion.options.map((opt) => {
                        const isPicked = selectedAnswer === opt;
                        const isCorrect = opt === currentQuestion.answer;
                        let cls =
                          "rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-2 text-left text-xs font-medium hover:opacity-90";
                        if (selectedAnswer) {
                          if (isCorrect) {
                            cls =
                              "rounded-xl border border-emerald-500/60 bg-emerald-500/15 px-3 py-2 text-left text-xs font-semibold text-emerald-500";
                          } else if (isPicked) {
                            cls =
                              "rounded-xl border border-rose-500/60 bg-rose-500/15 px-3 py-2 text-left text-xs font-semibold text-rose-500";
                          }
                        }
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={Boolean(selectedAnswer)}
                            onClick={() => {
                              setSelectedAnswer(opt);
                              if (opt === currentQuestion.answer) setQuizScore((s) => s + 1);
                            }}
                            className={cls}
                          >
                            <span className="flex items-center justify-between gap-1">
                              <span className="truncate">{opt}</span>
                              {selectedAnswer && isCorrect && <IconCheck size={14} className="shrink-0" />}
                              {selectedAnswer && isPicked && !isCorrect && (
                                <IconX size={14} className="shrink-0" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {selectedAnswer && (
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-xs">
                      <span className="truncate text-[var(--text-muted)]">
                        {currentQuestion.hint ? `Fakt: ${currentQuestion.hint}` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={handleNextQuestion}
                        className="shrink-0 font-semibold text-[var(--accent)] hover:underline"
                      >
                        {quizIndex + 1 >= quizQuestions.length
                          ? "Zobacz wynik →"
                          : "Następne pytanie →"}
                      </button>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          )}
        </section>
      )}

      {/* 6. Nadchodzące koncerty */}
      {!isFiltered && upcoming.length > 0 && (
        <section className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="font-display text-base font-bold">
            Nadchodzące wyjazdy ({upcoming.length})
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {upcoming.slice(0, 4).map((u: any, idx: number) => (
              <div
                key={u.id || idx}
                className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{u.artysta || u.event}</div>
                  <div className="truncate text-xs text-[var(--text-muted)]">
                    {u.event ? `${u.event} · ` : ""}
                    {u.miasto} · {u.data}
                  </div>
                  {!props.isPublicView && (
                    <FriendOverlapBadge
                      friends={matchUpcomingFriends(friendsOverlap, u.event, u.artysta, u.rok)}
                      prefix="Jedzie też"
                    />
                  )}
                </div>
                <div className="ml-2 flex shrink-0 flex-col items-end gap-1.5"><span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-semibold">{u.status_biletu || u.status || "Plan"}</span><button type="button" onClick={() => downloadUpcomingIcs(u, props.travelMeta?.[String(u.id)])} className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)] hover:opacity-85" title="Dodaj do Apple / Google Calendar"><IconCalendarEvent size={11} /> .ics</button></div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 7. Hall of Fame */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div
          onClick={() => heroArtist && setDossierArtist(heroArtist.name)}
          className="fl-surface cursor-pointer rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
        >
          <div className="text-xs text-[var(--text-muted)]">Król Sceny</div>
          <div className="mt-1 truncate font-display text-lg font-bold">
            {heroArtist?.name || "—"}
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            {heroArtist ? `${heroArtist.count} koncertów` : ""}
          </div>
        </div>

        <div
          onClick={() => stats.topKmArtist && setDossierArtist(stats.topKmArtist.name)}
          className="fl-surface cursor-pointer rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
        >
          <div className="text-xs text-[var(--text-muted)]">Liczba kilometrów za artystą</div>
          <div className="mt-1 truncate font-display text-lg font-bold">
            {stats.topKmArtist?.name || "—"}
          </div>
          <div className="tabular-nums text-xs text-[var(--text-muted)]">
            {stats.topKmArtist ? `${stats.topKmArtist.km.toLocaleString("pl-PL")} km` : ""}
          </div>
        </div>

        <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Rekordowy Rok</div>
          <div className="tabular-nums mt-1 font-display text-lg font-bold">
            {[...stats.yearSeries].sort((a, b) => b.koncerty - a.koncerty)[0]?.rok || "—"}
          </div>
          <div className="tabular-nums text-xs text-[var(--text-muted)]">
            {[...stats.yearSeries].sort((a, b) => b.koncerty - a.koncerty)[0]
              ? `${[...stats.yearSeries].sort((a, b) => b.koncerty - a.koncerty)[0].koncerty} koncertów`
              : ""}
          </div>
        </div>
      </section>

      {/* 8. Pełny zestaw wykresów — 100% dopasowane do aktywnego motywu */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Analityka koncertowa</h2>
          <span className="text-xs text-[var(--text-muted)]">
            Wszystkie Twoje statystyki na jednym ekranie
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Wykres 1: Koncerty solowe vs Festiwale */}
          <div className="fl-surface min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="mb-1 flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5"><h3 className="font-display text-sm font-bold">Koncerty solowe vs Festiwale</h3><InfoTip title="Koncerty solowe vs Festiwale" description="Porównanie liczby występów dedykowanych jednemu artyście z setami widzianymi w ramach festiwali. Rodzaj każdego wydarzenia możesz poprawić przyciskiem Uzupełnij." /></div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Stosunek koncertów dedykowanych jednemu artyście do występów festiwalowych (
                  <strong className="text-[var(--text)]">{stats.soloToFestRatio} : 1</strong>)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTypeEditorOpen((v) => !v)}
                className="fl-btn !rounded-full !px-2.5 !py-1 !text-[11px] shrink-0"
              >
                <IconEdit size={12} /> {typeEditorOpen ? "Zamknij" : "Uzupełnij"}
              </button>
            </div>

            <div className="mt-2 flex flex-col items-center gap-4 sm:flex-row">
              <div className="w-full sm:w-1/2">
                <StableChartBox height={195}>
                  {(w) => (
                    <PieChart width={w} height={195}>
                      <Pie
                        data={stats.typeSeries}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={46}
                        outerRadius={74}
                        paddingAngle={3}
                        isAnimationActive={false}
                      >
                        {stats.typeSeries.map((_, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={PIE_COLORS[index % PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} />
                    </PieChart>
                  )}
                </StableChartBox>
              </div>

              <div className="w-full space-y-2.5 sm:w-1/2">
                {[
                  {
                    label: "Koncert solowy",
                    sub: "Dedykowany jednemu artyście",
                    value: stats.soloCount,
                    color: PIE_COLORS[0],
                  },
                  {
                    label: "Festiwal",
                    sub: "Występ w ramach festiwalu",
                    value: stats.festivalCount,
                    color: PIE_COLORS[1],
                  },
                ].map((entry) => {
                  const pct = Math.round(
                    (entry.value / Math.max(1, stats.totalConcerts)) * 100
                  );
                  return (
                    <div
                      key={entry.label}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-semibold">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: entry.color }}
                          />
                          {entry.label}
                        </span>
                        <span className="tabular-nums font-bold">
                          {entry.value} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-0.5 pl-4 text-[11px] text-[var(--text-muted)]">
                        {entry.sub}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {typeEditorOpen && (
              <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <input
                  type="text"
                  value={typeSearch}
                  onChange={(e) => setTypeSearch(e.target.value)}
                  placeholder="Szukaj artysty, wydarzenia lub miasta..."
                  className="fl-input w-full !py-1.5 text-xs"
                />
                <div className="mt-2 max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {filteredConcertsForEditor.map((c, idx) => {
                    const kind = getConcertKind(c, typeOverrides, eventsMeta, allConcerts);
                    return (
                      <div
                        key={c.id ?? idx}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{c.artysta}</div>
                          <div className="truncate text-[11px] text-[var(--text-muted)]">
                            {c.event || c.miejsce || c.miasto} · {c.data || c.rok}
                          </div>
                        </div>
                        <KindToggle
                          variant="compact"
                          value={kind}
                          onChange={(next) => handleToggleConcertKind(c, next)}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Wykres 2: Top Gatunki muzyczne */}
          <div className="fl-surface min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h3 className="mb-3 font-display text-sm font-bold">Top gatunki muzyczne</h3>
            {stats.genreSeries.length > 0 ? (
              <StableChartBox height={220}>
                {(w) => (
                  <BarChart width={w} height={220} data={stats.genreSeries} layout="vertical">
                    <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: "currentColor" }} />
                    <YAxis
                      dataKey="gatunek"
                      type="category"
                      tick={{ fontSize: 11, fill: "currentColor" }}
                      width={105}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="liczba"
                      name="Koncerty"
                      fill="var(--chart-1)"
                      radius={[0, 6, 6, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                )}
              </StableChartBox>
            ) : (
              <div className="flex h-[220px] items-center justify-center text-center text-xs text-[var(--text-muted)]">
                Uzupełnij gatunki w zakładce Dodaj lub otwórz profil artysty
              </div>
            )}
          </div>

          {/* Wykres 3: Koncerty w kolejnych latach */}
          {stats.yearSeries.length > 0 && (
            <div className="fl-surface min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <h3 className="mb-3 font-display text-sm font-bold">Koncerty w kolejnych latach</h3>
              <StableChartBox height={220}>
                {(w) => (
                  <AreaChart width={w} height={220} data={stats.yearSeries}>
                    <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                    <XAxis dataKey="rok" tick={{ fontSize: 11, fill: "currentColor" }} />
                    <YAxis tick={{ fontSize: 11, fill: "currentColor" }} width={28} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Area
                      type="monotone"
                      dataKey="koncerty"
                      name="Koncerty"
                      stroke="var(--chart-1)"
                      fill="var(--chart-1)"
                      fillOpacity={0.22}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                )}
              </StableChartBox>
            </div>
          )}

          {/* Wykres 4: Sezonowość (Miesiące) */}
          <div className="fl-surface min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h3 className="mb-3 font-display text-sm font-bold">
              Sezonowość — koncerty według miesięcy
            </h3>
            <StableChartBox height={220}>
              {(w) => (
                <BarChart width={w} height={220} data={stats.monthSeries}>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="miesiac" tick={{ fontSize: 11, fill: "currentColor" }} />
                  <YAxis tick={{ fontSize: 11, fill: "currentColor" }} width={28} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar
                    dataKey="koncerty"
                    name="Koncerty"
                    fill="var(--chart-1)"
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              )}
            </StableChartBox>
          </div>

          {/* Wykres 5: Top Miasta */}
          {stats.citySeries.length > 0 && (
            <div className="fl-surface min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <h3 className="mb-3 font-display text-sm font-bold">Top miasta koncertowe</h3>
              <StableChartBox height={220}>
                {(w) => (
                  <BarChart width={w} height={220} data={stats.citySeries} layout="vertical">
                    <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: "currentColor" }} />
                    <YAxis
                      dataKey="miasto"
                      type="category"
                      tick={{ fontSize: 11, fill: "currentColor" }}
                      width={95}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="liczba"
                      name="Koncerty"
                      fill="var(--chart-2)"
                      radius={[0, 6, 6, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                )}
              </StableChartBox>
            </div>
          )}

          {/* Wykres 6: Rozkład ocen */}
          {stats.hasRatings && (
            <div className="fl-surface min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <h3 className="mb-3 font-display text-sm font-bold">Rozkład Twoich ocen (1–5 ★)</h3>
              <StableChartBox height={220}>
                {(w) => (
                  <BarChart width={w} height={220} data={stats.ratingSeries}>
                    <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                    <XAxis dataKey="ocena" tick={{ fontSize: 11, fill: "currentColor" }} />
                    <YAxis tick={{ fontSize: 11, fill: "currentColor" }} width={28} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="liczba"
                      name="Liczba koncertów"
                      fill="var(--chart-4)"
                      radius={[6, 6, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                )}
              </StableChartBox>
            </div>
          )}
        </div>
      </section>

      <KpiExplorerSheet
        openType={activeKpiModal}
        onClose={() => setActiveKpiModal(null)}
        concerts={concerts}
        allConcerts={allConcerts}
        eventsMeta={eventsMeta}
        typeOverrides={typeOverrides}
        artistsCache={localCache}
        cityCoords={cityCoords}
        hometown={props.settings?.hometown || "Poznań"}
        homeCoords={homeCoords}
        onOpenArtist={(name) => setDossierArtist(name)}
        onOpenEvent={props.onOpenEvent}
        onQuickSearch={onSelectArtist}
      />

      <ArtistDossierSheet
        artistName={dossierArtist}
        onClose={() => setDossierArtist(null)}
        concerts={allConcerts}
        artistMeta={dossierArtist ? localCache[dossierArtist.toLowerCase()] : undefined}
        artistsCache={localCache}
        onUpdateCache={setLocalCache}
        onSelectArtistFilter={onSelectArtist}
        onOpenOtherArtist={(other) => setDossierArtist(other)}
        streamingPlatform={streamingPlatform}
        eventsMeta={eventsMeta}
        onSaveConcert={props.onSaveConcert}
        onEditConcert={props.onEditConcert}
        onUploadEventPhotos={props.onUploadEventPhotos}
        onOpenEvent={props.onOpenEvent}
        onConcertSaved={() => setDataRevision((r) => r + 1)}
      />
    </div>
  );
};

export default StartView;