import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Toaster, toast } from "sonner";
import * as XLSX from "xlsx";
import {
  IconAdjustmentsHorizontal,
  IconBell,
  IconCommand,
  IconCompass,
  IconDownload,
  IconHome,
  IconLogout,
  IconMap,
  IconMenu2,
  IconMusic,
  IconPalette,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSettings,
  IconCamera,
  IconSparkles,
  IconTicket,
  IconUpload,
  IconUser,
  IconUserPlus,
  IconUsers,
  IconX,
} from "@tabler/icons-react";

import type {
  ArtistMeta,
  BucketItem,
  Concert,
  EventMeta,
  FilterState,
  MainTab,
  PublicProfileSettings,
  PublicProfileSummary,
  StreamingProvider,
  ThemeId,
  TravelInfo,
  TripExpense,
  UpcomingConcert,
  UserSettings,
} from "./types";

import { INITIAL_CONCERTS, INITIAL_COORDS, INITIAL_EVENTS_META } from "./data/initialData";
import { getSupabase, isSupabaseConfigured, resolveSignedUrl } from "./lib/supabase";
import { THEME_PROFILES } from "./lib/themes";
import { geocodeCityOnline, getCityCoords, sanitizeSlug } from "./lib/geo";
import { hapticTap } from "./lib/haptics";
import { kindToLabel } from "./lib/concertKind";
import {
  type ExtendedMediaItem,
  type NotificationItem,
  type VisibilityLevel,
  fetchMyNotifications,
  isVideoFile,
  markAllNotificationsRead,
  normalizeVisibility,
  tagFriendsOnConcert,
  visibilityLabel,
} from "./lib/socialPhase3";

import { AuthScreen } from "./components/AuthScreen";
import { StartView } from "./components/StartView";
import { MapView, type MapAudienceMode } from "./components/MapView";
import { AddView } from "./components/AddView";
import { EventsView, type BulkEventUpdatePayload } from "./components/EventsView";
import { FriendsView } from "./components/FriendsView";
import { ProfileView } from "./components/ProfileView";
import { CommandPalette } from "./components/CommandPalette";
import { WrappedStudioSheet } from "./components/WrappedStudioSheet";
import { SplitwiseSheet } from "./components/SplitwiseSheet";
import { ConcertMatchSheet, type MatchData } from "./components/ConcertMatchSheet";
import { OnboardingSheet } from "./components/OnboardingSheet";
import { NotificationsSheet } from "./components/NotificationsSheet";
import { BottomSheet } from "./components/ui/BottomSheet";
import { GlassTabBar } from "./components/ui/LiquidGlass";
import { LoadingScreen } from "./components/ui/LoadingScreen";
import { FestLifeLogo } from "./components/ui/FestLifeLogo";
import { Ticket3DSheet } from "./components/Ticket3DSheet";
import { FriendshipCardSheet } from "./components/FriendshipCardSheet";
import { LiveCameraSheet, type LiveCameraPreset } from "./components/LiveCameraSheet";
import { ConcertDetailSheet } from "./components/ConcertDetailSheet";
import { RadarView } from "./components/RadarView";
import { SetlistSmartImport } from "./components/SetlistSmartImport";
import {
  type EnrichedRadarEvent,
  type RadarEventItem,
  type StoredSetlist,
  type UserGeoLocation,
  detectUserGpsLocation,
  enrichRadarEvents,
  fetchConcertRadar,
  selectBalancedRecommendations,
} from "./lib/radarAndSetlist";

const STORAGE_KEY = "festivals_life_concerts_v6";
const UPCOMING_KEY = "festivals_life_upcoming_v6";
const META_KEY = "festivals_life_events_meta_v6";
const BUCKET_KEY = "festivals_life_bucket_v6";
const EXPENSES_KEY = "festivals_life_expenses_v6";
const TRAVEL_KEY = "festivals_life_travel_v6";
const SETTINGS_KEY = "festivals_life_settings_v6";
const COORDS_KEY = "festivals_life_coords_v6";
const ARTIST_META_CACHE_KEY = "festivals_life_artists_meta_v2";
const STREAMING_PROV_KEY = "festivals_life_streaming_prov_v1";
const THEME_KEY = "festivals_life_theme_v6";
const AVATAR_LOCAL_KEY = "festivals_life_avatar_v1";
const DEF_VIS_LOCAL_KEY = "festivals_life_default_visibility_v1";
const DEF_CUR_LOCAL_KEY = "festivals_life_default_currency_v1";

const EMPTY_FILTERS: FilterState = { search: "", year: "", genre: "", who: "", crew: "" };

type AppTab = MainTab | "friends";

export default function App() {
  const [storageMode, setStorageMode] = useState<"loading" | "auth" | "supabase" | "offline" | "public">("loading");
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [viewerUserForPublic, setViewerUserForPublic] = useState<any>(null);
  const [isFollowingCurrentPublic, setIsFollowingCurrentPublic] = useState(false);

  const [theme, setThemeState] = useState<ThemeId>(() => {
    const saved = localStorage.getItem(THEME_KEY) as ThemeId | null;
    return saved && THEME_PROFILES[saved] ? saved : "dark";
  });
  const [streamingProvider, setStreamingProviderState] = useState<StreamingProvider>(() => {
    return (localStorage.getItem(STREAMING_PROV_KEY) as StreamingProvider) || "spotify";
  });
  const [avatarUrl, setAvatarUrl] = useState<string>(() => localStorage.getItem(AVATAR_LOCAL_KEY) || "");
  const [defaultVisibility, setDefaultVisibility] = useState<VisibilityLevel>(() =>
    normalizeVisibility(localStorage.getItem(DEF_VIS_LOCAL_KEY))
  );
  const [defaultCurrency, setDefaultCurrency] = useState<string>(
    () => (localStorage.getItem(DEF_CUR_LOCAL_KEY) || "PLN").toUpperCase()
  );

  const [activeTab, setActiveTab] = useState<AppTab>("start");
  const [addSubTab, setAddSubTab] = useState<"concert" | "upcoming" | "database">("concert");
  const [focusedEventKey, setFocusedEventKey] = useState<string | null>(null);

  const [allConcerts, setAllConcerts] = useState<Concert[]>([]);
  const [upcomingConcerts, setUpcomingConcerts] = useState<UpcomingConcert[]>([]);
  const [eventsMeta, setEventsMeta] = useState<Record<string, EventMeta>>({ ...INITIAL_EVENTS_META });
  const [bucketList, setBucketList] = useState<BucketItem[]>([]);
  const [tripExpenses, setTripExpenses] = useState<TripExpense[]>([]);
  const [crewCovers, setCrewCovers] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem("festivals_life_crew_covers_v1") || "{}"); } catch { return {}; } });
  const [mapAudience, setMapAudience] = useState<MapAudienceMode>("me");
  const [ticketConcert, setTicketConcert] = useState<Concert | null>(null);
  const [detailConcert, setDetailConcert] = useState<Concert | null>(null);
  const [mapSectionMode, setMapSectionMode] = useState<"archive" | "radar">("archive");
  const [pendingSetlist, setPendingSetlist] = useState<StoredSetlist | null>(null);
  const [userGeoLocation, setUserGeoLocation] = useState<UserGeoLocation | null>(null);
  const [radarRawEvents, setRadarRawEvents] = useState<RadarEventItem[]>([]);
  const [radarLoading, setRadarLoading] = useState(false);
  const radarAutoLoadedRef = useRef(false);
  const [friendshipUsername, setFriendshipUsername] = useState<string | null>(null);
  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const [liveCameraPreset, setLiveCameraPreset] = useState<LiveCameraPreset | null>(null);
  const openLiveCamera = (preset?: LiveCameraPreset) => { setLiveCameraPreset(preset || null); setLiveCameraOpen(true); };
  const [travelMeta, setTravelMeta] = useState<Record<string, TravelInfo>>(() => {
    try { return JSON.parse(localStorage.getItem(TRAVEL_KEY) || "{}"); } catch { return {}; }
  });
  const [settings, setSettings] = useState<UserSettings>({
    hometown: "Poznań",
    hometown_coords: [52.4064, 16.9252],
  });
  const [cityCoords, setCityCoords] = useState<Record<string, [number, number]>>(() => {
    try { return { ...INITIAL_COORDS, ...JSON.parse(localStorage.getItem(COORDS_KEY) || "{}") }; } catch { return { ...INITIAL_COORDS }; }
  });
  const [artistsMetaCache, setArtistsMetaCache] = useState<Record<string, ArtistMeta>>(() => {
    try { return JSON.parse(localStorage.getItem(ARTIST_META_CACHE_KEY) || "{}"); } catch { return {}; }
  });
  const [publicProfile, setPublicProfile] = useState<PublicProfileSettings>({
    username: "",
    display_name: "",
    bio: "",
    is_public: false,
  });
  const [followingList, setFollowingList] = useState<PublicProfileSummary[]>([]);

  // Powiadomienia (Faza 3)
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [splitwiseKey, setSplitwiseKey] = useState<string | null>(null);
  const [matchData, setMatchData] = useState<MatchData | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  const [editingConcert, setEditingConcert] = useState<Concert | null>(null);
  const [prefillConcert, setPrefillConcert] = useState<Partial<Concert> | null>(null);
  const [playingPreviewArtist, setPlayingPreviewArtist] = useState("");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const bootedRef = useRef(false);
  const artistsMetaCacheRef = useRef(artistsMetaCache);
  artistsMetaCacheRef.current = artistsMetaCache;

  const isPublicView = storageMode === "public";

    useEffect(() => {
    const origAlert = window.alert;
    window.alert = (msg?: any) => {
      const text = String(msg ?? "");
      if (/błąd|nie udało|brak|error/i.test(text)) toast.error(text);
      else toast.info(text);
    };
    return () => {
      window.alert = origAlert;
    };
  }, []);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.is_read || n.action_status === "pending").length,
    [notifications]
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_PROFILES[theme].bg);
  }, [theme]);

  const applyTheme = useCallback(
    (next: ThemeId) => {
      if (!THEME_PROFILES[next]) return;
      setThemeState(next);
      hapticTap(true);
      const sb = getSupabase();
      if (storageMode === "supabase" && sb && currentUser) {
        sb.from("profiles").update({ theme: next }).eq("id", currentUser.id).then(() => {});
      }
    },
    [storageMode, currentUser]
  );

  const saveStreamingProvider = useCallback((prov: StreamingProvider) => {
    setStreamingProviderState(prov);
    localStorage.setItem(STREAMING_PROV_KEY, prov);
    toast.success(`Platforma muzyczna: ${prov.toUpperCase()}`);
  }, []);

  const hydrateFollowing = useCallback(async (ids: string[]) => {
    const sb = getSupabase();
    if (!ids.length || !sb) {
      setFollowingList([]);
      return;
    }
    const { data } = await sb.rpc("list_public_profiles", { p_ids: ids });
    setFollowingList((data || []) as PublicProfileSummary[]);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (storageMode !== "supabase") return;
    setNotifLoading(true);
    try {
      const list = await fetchMyNotifications(40);
      setNotifications(list);
    } finally {
      setNotifLoading(false);
    }
  }, [storageMode]);

  useEffect(() => {
    if (storageMode !== "supabase" || !currentUser?.id) return;
    const sb = getSupabase();
    if (!sb) return;

    refreshNotifications();

    const channel = sb
      .channel(`notif-${currentUser.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${currentUser.id}`,
        },
        () => {
          refreshNotifications();
          toast.info("Masz nowe powiadomienie w FEST LIFE!");
        }
      )
      .subscribe();

    return () => {
      sb.removeChannel(channel);
    };
  }, [storageMode, currentUser?.id, refreshNotifications]);

  const syncArtistsFromEdge = useCallback(
    async (concertsSource: Concert[], manual = false) => {
      const sb = getSupabase();
      if (!sb) return;
      const currentCache = artistsMetaCacheRef.current;
      const byArt: Record<string, number> = {};
      concertsSource.forEach((c) => {
        if (c.artysta) byArt[c.artysta] = (byArt[c.artysta] || 0) + 1;
      });
      const topNames = Object.entries(byArt)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 24)
        .map((e) => e[0]);
      if (!topNames.length) return;

      const missing = manual
        ? topNames
        : topNames.filter((n) => !currentCache[n.trim().toLowerCase()]?.image_url);
      if (!missing.length) return;
      if (manual) toast.info(`Synchronizuję zdjęcia (${missing.length} artystów)...`);

      try {
        let toInvoke = missing;
        const nextCache = { ...currentCache };
        if (!manual) {
          const keys = missing.map((n) => n.trim().toLowerCase());
          const { data: cachedRows } = await sb.from("artists_cache").select("*").in("artist_key", keys);
          (cachedRows || []).forEach((r: any) => {
            if (r.image_url) nextCache[r.artist_key] = r;
          });
          toInvoke = missing.filter((n) => !nextCache[n.trim().toLowerCase()]?.image_url);
        }

        if (toInvoke.length) {
          const { data: fnData, error: fnErr } = await sb.functions.invoke("fetch-artist-meta", {
            body: { artists: toInvoke, force: manual },
          });
          if (fnErr) throw fnErr;
          if (fnData?.results) {
            Object.entries(fnData.results).forEach(([k, val]: any) => {
              nextCache[k] = val;
            });
          }
        }
        setArtistsMetaCache(nextCache);
        try { localStorage.setItem(ARTIST_META_CACHE_KEY, JSON.stringify(nextCache)); } catch (_) {}
        if (manual) toast.success("Zaktualizowano zdjęcia artystów!");
      } catch (err: any) {
        if (manual) toast.error("Błąd synchronizacji: " + err.message);
      }
    },
    []
  );

  const loadUserFromSupabase = useCallback(
    async (user: any, checkOnboard = false) => {
      const sb = getSupabase();
      if (!sb) return;
      setCurrentUser(user);
      setStorageMode("supabase");

      const [profR, citiesR, conR, upR, metaR, blR, expR, artCacheR, folR] = await Promise.all([
        sb.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        sb.from("cities_cache").select("*"),
        sb.from("concerts").select("*").order("data", { ascending: true }),
        sb.from("upcoming_concerts").select("*").order("data", { ascending: true }),
        sb.from("events_meta").select("*"),
        sb.from("bucket_list").select("*").order("created_at", { ascending: false }),
        sb.from("trip_expenses").select("*").order("created_at", { ascending: false }),
        sb.from("artists_cache").select("*"),
        sb.from("follows").select("following_id").eq("follower_id", user.id),
      ]);

      let loadedUsername = "";
      if (profR.data) {
        setSettings({
          hometown: profR.data.hometown || "Poznań",
          hometown_coords: [profR.data.hometown_lat ?? 52.4064, profR.data.hometown_lng ?? 16.9252],
        });
        loadedUsername = profR.data.username || "";
        setPublicProfile({
          id: profR.data.id,
          username: loadedUsername,
          display_name: profR.data.display_name || "",
          bio: profR.data.bio || "",
          is_public: !!profR.data.is_public,
        });
        const av = profR.data.avatar_url || "";
        setAvatarUrl(av);
        if (av) localStorage.setItem(AVATAR_LOCAL_KEY, av);
        else localStorage.removeItem(AVATAR_LOCAL_KEY);

        if (profR.data.default_visibility) {
          const dv = normalizeVisibility(profR.data.default_visibility);
          setDefaultVisibility(dv);
          localStorage.setItem(DEF_VIS_LOCAL_KEY, dv);
        }
        if (profR.data.default_currency) {
          const dc = String(profR.data.default_currency).toUpperCase();
          setDefaultCurrency(dc);
          localStorage.setItem(DEF_CUR_LOCAL_KEY, dc);
        }
        if (profR.data.theme && THEME_PROFILES[profR.data.theme as ThemeId]) {
          setThemeState(profR.data.theme as ThemeId);
        }
      }

      if (citiesR.data?.length) {
        const merged = { ...INITIAL_COORDS };
        citiesR.data.forEach((r: any) => { merged[r.city] = [r.lat, r.lng]; });
        setCityCoords(merged);
      }

      const loadedConcerts: Concert[] = (conR.data || []).map((r: any) => ({
        ...r,
        cena: r.cena != null ? String(r.cena) : "",
      }));
      setAllConcerts(loadedConcerts);
      setUpcomingConcerts(
        (upR.data || []).map((r: any) => ({ ...r, cena: r.cena != null ? String(r.cena) : "" }))
      );
      setBucketList((blR.data || []) as BucketItem[]);
      setTripExpenses((expR.data || []) as TripExpense[]);

      await hydrateFollowing((folR.data || []).map((x: any) => x.following_id));

      if (artCacheR.data?.length) {
        setArtistsMetaCache((prev) => {
          const next = { ...prev };
          artCacheR.data.forEach((r: any) => {
            if (r.artist_key && r.image_url) next[r.artist_key] = r;
          });
          try { localStorage.setItem(ARTIST_META_CACHE_KEY, JSON.stringify(next)); } catch (_) {}
          return next;
        });
      }

      const nextMeta: Record<string, EventMeta> = { ...INITIAL_EVENTS_META };
      for (const row of metaR.data || []) {
        const poster = row.poster_path ? await resolveSignedUrl("event-media", row.poster_path) : "";
        const photos = Array.isArray(row.photos) ? [...row.photos] : [];
        for (const ph of photos) {
          if (ph.path && !ph.url) ph.url = await resolveSignedUrl("event-media", ph.path);
        }
        nextMeta[row.event_key] = {
          poster_path: row.poster_path || "",
          poster,
          photos,
          lineup: Array.isArray(row.lineup) ? row.lineup : [],
        };
      }
      setEventsMeta(nextMeta);

      if (checkOnboard && !loadedUsername && loadedConcerts.length === 0) {
        setOnboardingOpen(true);
      }
      syncArtistsFromEdge(loadedConcerts, false);
    },
    [hydrateFollowing, syncArtistsFromEdge]
  );

  const loadPublicProfileBySlug = useCallback(async (slug: string): Promise<boolean> => {
    const sb = getSupabase();
    if (!sb) return false;
    try {
      const { data, error } = await sb.rpc("get_public_profile", { p_username: slug });
      if (error || !data?.profile) {
        toast.error(`Nie znaleziono publicznego profilu @${slug}`);
        return false;
      }
      const prof = data.profile;
      setStorageMode("public");
      setPublicProfile({
        id: prof.id,
        username: prof.username || slug,
        display_name: prof.display_name || "",
        bio: prof.bio || "",
        is_public: true,
      });
      setSettings({
        hometown: prof.hometown || "Poznań",
        hometown_coords: [prof.hometown_lat ?? 52.4064, prof.hometown_lng ?? 16.9252],
      });
      if (prof.theme && THEME_PROFILES[prof.theme as ThemeId]) {
        setThemeState(prof.theme as ThemeId);
      }
      if (data.cities?.length) {
        const merged = { ...INITIAL_COORDS };
        data.cities.forEach((r: any) => { merged[r.city] = [r.lat, r.lng]; });
        setCityCoords(merged);
      }
      if (data.artists?.length) {
        const next: Record<string, ArtistMeta> = {};
        data.artists.forEach((r: any) => {
          if (r.artist_key && r.image_url) next[r.artist_key] = r;
        });
        setArtistsMetaCache(next);
      }

      const nextPublicMeta: Record<string, EventMeta> = { ...INITIAL_EVENTS_META };
      for (const row of data.events_media || []) {
        const poster = row.poster_path ? await resolveSignedUrl("event-media", row.poster_path) : "";
        const photos = Array.isArray(row.photos) ? [...row.photos] : [];
        for (const ph of photos) {
          if (ph.path && !ph.url) ph.url = await resolveSignedUrl("event-media", ph.path);
        }
        nextPublicMeta[row.event_key] = {
          poster_path: row.poster_path || "",
          poster,
          photos,
          lineup: Array.isArray(row.lineup) ? row.lineup : [],
        };
      }
      setEventsMeta(nextPublicMeta);

      setAllConcerts(data.concerts || []);
      setUpcomingConcerts([]);
      setBucketList([]);
      setTripExpenses([]);

      const { data: sess } = await sb.auth.getSession();
      if (sess?.session?.user) {
        setViewerUserForPublic(sess.session.user);
        if (prof.id && prof.id !== sess.session.user.id) {
          const { data: fCheck } = await sb
            .from("follows")
            .select("following_id")
            .eq("follower_id", sess.session.user.id)
            .eq("following_id", prof.id)
            .maybeSingle();
          setIsFollowingCurrentPublic(!!fCheck);
        }
      }
      return true;
    } catch (_) {
      return false;
    }
  }, []);

  const enterOfflineDemo = useCallback(() => {
    setStorageMode("offline");
    const savedCon = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") || [...INITIAL_CONCERTS];
    setAllConcerts(savedCon);
    setUpcomingConcerts(JSON.parse(localStorage.getItem(UPCOMING_KEY) || "[]"));
    setEventsMeta({ ...INITIAL_EVENTS_META, ...JSON.parse(localStorage.getItem(META_KEY) || "{}") });
    setBucketList(JSON.parse(localStorage.getItem(BUCKET_KEY) || "[]"));
    setTripExpenses(JSON.parse(localStorage.getItem(EXPENSES_KEY) || "[]"));
    const savedSet = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
    if (savedSet) setSettings(savedSet);
  }, []);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;

    const boot = async () => {
      const slug = new URLSearchParams(location.search).get("u")?.trim().toLowerCase() || "";
      if (slug && isSupabaseConfigured()) {
        const ok = await loadPublicProfileBySlug(slug);
        if (ok) return;
      }
      if (isSupabaseConfigured()) {
        const sb = getSupabase()!;
        const { data } = await sb.auth.getSession();
        if (data?.session?.user) {
          await loadUserFromSupabase(data.session.user, false);
        } else {
          setStorageMode("auth");
        }
        return;
      }
      enterOfflineDemo();
    };
    boot();
  }, [enterOfflineDemo, loadPublicProfileBySlug, loadUserFromSupabase]);

  const filteredConcerts = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return allConcerts.filter((c) => {
      if (filters.year && String(c.rok) !== filters.year) return false;
      if (filters.genre && c.gatunek !== filters.genre) return false;
      if (filters.who && c.kto !== filters.who) return false;
      if (filters.crew && c.z_kim !== filters.crew) return false;
      if (q) {
        const hay = `${c.artysta} ${c.event} ${c.miasto} ${c.kraj} ${c.miejsce} ${c.gatunek} ${c.z_kim} ${c.uwagi}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allConcerts, filters]);

  const activeFilterParts = useMemo(() => {
    const parts: string[] = [];
    if (filters.search.trim()) parts.push(`„${filters.search.trim()}”`);
    if (filters.year) parts.push(`Rok: ${filters.year}`);
    if (filters.genre) parts.push(`Gatunek: ${filters.genre}`);
    if (filters.who) parts.push(`Kto: ${filters.who}`);
    if (filters.crew) parts.push(`Ekipa: ${filters.crew}`);
    return parts;
  }, [filters]);

  const filterOptions = useMemo(() => ({
    years: [...new Set(allConcerts.map((c) => c.rok).filter(Boolean) as number[])].sort((a, b) => b - a),
    genres: [...new Set(allConcerts.map((c) => c.gatunek).filter(Boolean))].sort(),
    whos: [...new Set(allConcerts.map((c) => c.kto).filter(Boolean))].sort(),
    crews: [...new Set(allConcerts.map((c) => c.z_kim).filter(Boolean))].sort(),
  }), [allConcerts]);

  const togglePreview = (artistName: string, url: string) => {
    const player = audioRef.current;
    if (!player || !url) return;
    if (playingPreviewArtist === artistName && !player.paused) {
      player.pause();
      player.currentTime = 0;
      setPlayingPreviewArtist("");
      return;
    }
    setPlayingPreviewArtist(artistName);
    player.src = url;
    player.play().catch(() => {});
    toast.info(`Odsłuch 30s: ${artistName}`);
  };

  const ensureCityCoords = async (city: string, country = ""): Promise<[number, number] | null> => {
    const ex = getCityCoords(city, cityCoords);
    if (ex) return ex;
    const coords = await geocodeCityOnline(city, country);
    if (!coords) return null;
    const next = { ...cityCoords, [city]: coords };
    setCityCoords(next);
    localStorage.setItem(COORDS_KEY, JSON.stringify(next));
    const sb = getSupabase();
    if (storageMode === "supabase" && sb) {
      await sb.from("cities_cache").upsert({ city, country, lat: coords[0], lng: coords[1] }, { onConflict: "city" });
    }
    return coords;
  };

  // Awatar użytkownika (bucket avatars w Supabase lub localStorage offline)
  const handleUploadAvatar = async (file: File) => {
    if (file.size > 6 * 1024 * 1024) {
      toast.error("Zdjęcie awatara nie może być większe niż 6 MB.");
      return;
    }
    const sb = getSupabase();
    if (storageMode === "supabase" && sb && currentUser) {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const path = `${currentUser.id}/avatar_${Date.now()}.${ext}`;
      const { error } = await sb.storage.from("avatars").upload(path, file, {
        upsert: true,
        contentType: file.type || undefined,
      });
      if (error) {
        toast.error("Nie udało się zapisać awatara: " + error.message);
        return;
      }
      const { data: pub } = sb.storage.from("avatars").getPublicUrl(path);
      const url = pub?.publicUrl || "";
      await sb.from("profiles").upsert({
        id: currentUser.id,
        avatar_url: url,
        updated_at: new Date().toISOString(),
      });
      setAvatarUrl(url);
      localStorage.setItem(AVATAR_LOCAL_KEY, url);
      toast.success("Zaktualizowano awatar!");
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        setAvatarUrl(dataUrl);
        try { localStorage.setItem(AVATAR_LOCAL_KEY, dataUrl); } catch (_) {}
        toast.success("Zaktualizowano awatar!");
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarUrl("");
    localStorage.removeItem(AVATAR_LOCAL_KEY);
    const sb = getSupabase();
    if (storageMode === "supabase" && sb && currentUser) {
      await sb.from("profiles").upsert({
        id: currentUser.id,
        avatar_url: "",
        updated_at: new Date().toISOString(),
      });
    }
    toast.info("Usunięto awatar.");
  };

  const handleDefaultVisibilityChange = async (vis: VisibilityLevel) => {
    setDefaultVisibility(vis);
    localStorage.setItem(DEF_VIS_LOCAL_KEY, vis);
    const sb = getSupabase();
    if (storageMode === "supabase" && sb && currentUser) {
      await sb.from("profiles").upsert({
        id: currentUser.id,
        default_visibility: vis,
        updated_at: new Date().toISOString(),
      });
    }
    toast.success(`Domyślna widoczność: ${visibilityLabel(vis)}`);
  };

  const handleDefaultCurrencyChange = async (cur: string) => {
    const clean = (cur || "PLN").trim().toUpperCase();
    setDefaultCurrency(clean);
    localStorage.setItem(DEF_CUR_LOCAL_KEY, clean);
    const sb = getSupabase();
    if (storageMode === "supabase" && sb && currentUser) {
      await sb.from("profiles").upsert({
        id: currentUser.id,
        default_currency: clean,
        updated_at: new Date().toISOString(),
      });
    }
    toast.success(`Domyślna waluta biletów: ${clean}`);
  };

  const saveConcert = async (
    rec: Omit<Concert, "id"> & { visibility?: VisibilityLevel; waluta?: string },
    id?: number,
    taggedFriendIds?: string[]
  ) => {
    if (rec.miasto) await ensureCityCoords(rec.miasto, rec.kraj);
    const sb = getSupabase();
    let savedId = id;

    if (id) {
      if (storageMode === "supabase" && sb) {
        const { error } = await sb.from("concerts").update(rec as any).eq("id", id);
        if (error) { toast.error(error.message); return; }
      }
      const next = allConcerts.map((c) => (c.id === id ? ({ ...rec, id } as Concert) : c));
      setAllConcerts(next);
      if (storageMode === "offline") localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      toast.success("Zaktualizowano koncert!");
    } else {
      let newId = Math.max(0, ...allConcerts.map((c) => c.id || 0)) + 1;
      const recToInsert = pendingSetlist ? { ...rec, setlist: pendingSetlist } : rec;
      if (storageMode === "supabase" && sb && currentUser) {
        const { data, error } = await sb
          .from("concerts")
          .insert({ ...recToInsert, user_id: currentUser.id } as any)
          .select()
          .single();
        if (error) { toast.error(error.message); return; }
        newId = data.id;
      }
      savedId = newId;
      const next = [...allConcerts, { ...recToInsert, id: newId } as Concert];
      setAllConcerts(next);
      if (pendingSetlist) setPendingSetlist(null);
      if (storageMode === "offline") localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      toast.success("Dodano koncert do historii!");
      syncArtistsFromEdge(next, false);
    }

    if (storageMode === "supabase" && savedId && taggedFriendIds?.length) {
      try {
        const count = await tagFriendsOnConcert(savedId, taggedFriendIds);
        if (count > 0) {
          toast.success(`Wysłano powiadomienie do oznaczonych znajomych (${count})!`);
        }
      } catch (err: any) {
        toast.error("Nie udało się oznaczyć znajomych: " + (err?.message || ""));
      }
    }
  };

  // Grupowa edycja całego eventu (wszystkie koncerty + przeniesienie plakatu, zdjęć i rozliczeń)
  const handleBulkUpdateEvent = async (
    oldEventKey: string,
    concertsInEvent: Concert[],
    updates: BulkEventUpdatePayload
  ) => {
    if (updates.miasto) await ensureCityCoords(updates.miasto, updates.kraj);
    const kindLabel = kindToLabel(updates.kind);
    const ids = concertsInEvent.map((c) => c.id);
    const idSet = new Set(ids);
    const sb = getSupabase();

    if (storageMode === "supabase" && sb && ids.length) {
      const { error } = await sb
        .from("concerts")
        .update({
          event: updates.event,
          rok: updates.rok,
          miejsce: updates.miejsce,
          miasto: updates.miasto,
          kraj: updates.kraj,
          z_kim: updates.z_kim,
          podgatunek: kindLabel,
        } as any)
        .in("id", ids);
      if (error) {
        toast.error("Nie udało się zaktualizować eventu: " + error.message);
        return;
      }
    }

    const nextConcerts = allConcerts.map((c) =>
      idSet.has(c.id)
        ? {
            ...c,
            event: updates.event,
            rok: updates.rok,
            miejsce: updates.miejsce,
            miasto: updates.miasto,
            kraj: updates.kraj,
            z_kim: updates.z_kim,
            podgatunek: kindLabel,
          }
        : c
    );
    setAllConcerts(nextConcerts);
    if (storageMode === "offline") localStorage.setItem(STORAGE_KEY, JSON.stringify(nextConcerts));

    const newEventKey = `${updates.event || "Koncert"}|${updates.rok || "?"}`;
    if (newEventKey !== oldEventKey) {
      const oldMeta = eventsMeta[oldEventKey];
      if (oldMeta) {
        const targetMeta = eventsMeta[newEventKey];
        const mergedMeta: EventMeta = {
          poster_path: targetMeta?.poster_path || oldMeta.poster_path || "",
          poster: targetMeta?.poster || oldMeta.poster || "",
          photos: [...(targetMeta?.photos || []), ...(oldMeta.photos || [])],
          lineup: [...new Set([...(targetMeta?.lineup || []), ...(oldMeta.lineup || [])])],
        };
        const nextMeta = { ...eventsMeta, [newEventKey]: mergedMeta };
        delete nextMeta[oldEventKey];
        setEventsMeta(nextMeta);

        if (storageMode === "supabase" && sb && currentUser) {
          await sb.from("events_meta").upsert(
            {
              user_id: currentUser.id,
              event_key: newEventKey,
              poster_path: mergedMeta.poster_path || "",
              photos: ((mergedMeta.photos || []) as ExtendedMediaItem[]).map((p) => ({
                path: p.path || "",
                url: p.path ? "" : p.url,
                added_at: p.added_at,
                media_type: p.media_type || "image",
                visibility: normalizeVisibility(p.visibility),
              })),
              lineup: mergedMeta.lineup || [],
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id,event_key" }
          );
          await sb
            .from("events_meta")
            .delete()
            .eq("user_id", currentUser.id)
            .eq("event_key", oldEventKey);
        } else {
          localStorage.setItem(META_KEY, JSON.stringify(nextMeta));
        }
      }

      if (tripExpenses.some((x) => x.event_key === oldEventKey)) {
        const nextExp = tripExpenses.map((x) =>
          x.event_key === oldEventKey ? { ...x, event_key: newEventKey } : x
        );
        setTripExpenses(nextExp);
        if (storageMode === "supabase" && sb && currentUser) {
          await sb
            .from("trip_expenses")
            .update({ event_key: newEventKey })
            .eq("user_id", currentUser.id)
            .eq("event_key", oldEventKey);
        } else {
          localStorage.setItem(EXPENSES_KEY, JSON.stringify(nextExp));
        }
      }
    }

    toast.success(`Zaktualizowano cały event (${ids.length} konc.)!`);
  };

  const handleSaveConcertSetlist = async (concertId: number, setlist: StoredSetlist) => {
    const sb = getSupabase();
    if (storageMode === "supabase" && sb) {
      const { error } = await sb.from("concerts").update({ setlist } as any).eq("id", concertId);
      if (error) { toast.error("Nie udało się zapisać setlisty: " + error.message); return; }
    }
    const next = allConcerts.map((c) => (c.id === concertId ? ({ ...c, setlist } as any) : c));
    setAllConcerts(next);
    setDetailConcert((prev) => (prev && prev.id === concertId ? ({ ...prev, setlist } as any) : prev));
    if (storageMode === "offline") localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    toast.success("Zapisano pełną setlistę przy koncercie!");
  };

  const deleteConcert = async (id: number) => {
    if (!confirm("Usunąć ten koncert?")) return;
    const sb = getSupabase();
    if (storageMode === "supabase" && sb) await sb.from("concerts").delete().eq("id", id);
    const next = allConcerts.filter((c) => c.id !== id);
    setAllConcerts(next);
    if (storageMode === "offline") localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    toast.success("Usunięto koncert.");
  };

  const saveUpcoming = async (
    item: Omit<UpcomingConcert, "id"> & { visibility?: VisibilityLevel; waluta?: string },
    ticketFile: File | null,
    hotel: string,
    transport: string,
    stayOnTab = false
  ) => {
    const sb = getSupabase();
    let ticketPath = item.ticket_file_path || "";
    if (ticketFile && storageMode === "supabase" && sb && currentUser) {
      const ext = (ticketFile.name.split(".").pop() || "pdf").toLowerCase();
      ticketPath = `${currentUser.id}/ticket_${Date.now()}.${ext}`;
      await sb.storage.from("tickets").upload(ticketPath, ticketFile);
    }
    if (item.miasto) await ensureCityCoords(item.miasto, item.kraj);

    const payload = { ...item, ticket_file_path: ticketPath };
    let newId = Math.max(0, ...upcomingConcerts.map((x) => x.id || 0)) + 1;
    if (storageMode === "supabase" && sb && currentUser) {
      const { data, error } = await sb
        .from("upcoming_concerts")
        .insert({ ...payload, user_id: currentUser.id } as any)
        .select()
        .single();
      if (error) { toast.error(error.message); return; }
      newId = data.id;
    }
    const next = [...upcomingConcerts, { ...payload, id: newId } as UpcomingConcert];
    setUpcomingConcerts(next);
    if (storageMode === "offline") localStorage.setItem(UPCOMING_KEY, JSON.stringify(next));
    if (hotel || transport) {
      const nextTm = { ...travelMeta, [String(newId)]: { hotel, transport } };
      setTravelMeta(nextTm);
      localStorage.setItem(TRAVEL_KEY, JSON.stringify(nextTm));
    }
    toast.success("Zapisano nadchodzący wyjazd!");
    if (!stayOnTab) setActiveTab("start");
  };

  const favoriteRadarArtists = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of allConcerts) {
      if (c.artysta) counts.set(c.artysta, (counts.get(c.artysta) || 0) + 1);
    }
    const topSeen = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([a]) => a);
    const fromBucket = bucketList.slice(0, 4).map((b) => b.artist);
    return [...new Set([...fromBucket, ...topSeen])].slice(0, 8);
  }, [allConcerts, bucketList]);

  const refreshRadarWithGps = useCallback(
    async (force = false) => {
      if (storageMode !== "supabase") return;
      setRadarLoading(true);
      try {
        const loc = await detectUserGpsLocation(
          cityCoords,
          settings.hometown || "Poznań",
          settings.hometown_coords
        );
        setUserGeoLocation(loc);
        const res = await fetchConcertRadar({
          city: "",
          lat: loc.lat,
          lng: loc.lng,
          radiusKm: 250,
          favoriteArtists: favoriteRadarArtists,
          force,
        });
        setRadarRawEvents(res.events || []);
      } catch {
        // cichy fallback
      } finally {
        setRadarLoading(false);
      }
    },
    [storageMode, cityCoords, settings.hometown, settings.hometown_coords, favoriteRadarArtists]
  );

  useEffect(() => {
    if (storageMode !== "supabase" || radarAutoLoadedRef.current) return;
    radarAutoLoadedRef.current = true;
    refreshRadarWithGps(false);
  }, [storageMode, refreshRadarWithGps]);

  const enrichedRadarEvents = useMemo<EnrichedRadarEvent[]>(() => {
    const coords: [number, number] = userGeoLocation
      ? [userGeoLocation.lat, userGeoLocation.lng]
      : settings.hometown_coords || [52.4064, 16.9252];
    return enrichRadarEvents(radarRawEvents, allConcerts, bucketList, coords, cityCoords);
  }, [radarRawEvents, allConcerts, bucketList, userGeoLocation, settings.hometown_coords, cityCoords]);

  const balancedRadarRecommendations = useMemo(
    () => selectBalancedRecommendations(enrichedRadarEvents, 8),
    [enrichedRadarEvents]
  );

  const addRadarEventToUpcoming = async (ev: RadarEventItem) => {
    const yr = parseInt((ev.date || "").slice(0, 4), 10) || new Date().getFullYear();
    await saveUpcoming(
      {
        rok: yr,
        event: ev.title || ev.artist,
        artysta: ev.artist || ev.title,
        data: ev.date || "",
        dzien: "",
        godzina: ev.time || "",
        miejsce: ev.venue || "",
        miasto: ev.city || "",
        kraj: ev.country || "Polska",
        gatunek: ev.genre || "",
        z_kim: "",
        cena: ev.priceMin != null ? String(ev.priceMin) : "",
        waluta: (ev.currency || defaultCurrency || "PLN").toUpperCase(),
        uwagi: `Źródło: ${ev.sourceLabel}${ev.ticketUrl ? ` • ${ev.ticketUrl}` : ""}`,
        ticket_file_path: "",
        ticket_url: ev.ticketUrl || "",
        visibility: defaultVisibility,
      } as any,
      null,
      "",
      "",
      true
    );
  };

  const completeUpcoming = async (id: number) => {
    const u = upcomingConcerts.find((x) => x.id === id);
    if (!u || !confirm(`Przenieść „${u.artysta}” do historii?`)) return;
    await saveConcert({
      rok: u.rok, event: u.event, artysta: u.artysta, data: u.data, dzien: u.dzien,
      godzina: u.godzina, scena: "", miejsce: u.miejsce, miasto: u.miasto, district: "",
      kraj: u.kraj, gatunek: u.gatunek, podgatunek: "", kto: "Razem", z_kim: u.z_kim,
      ocena: 0, cena: u.cena !== "" && u.cena != null ? Number(u.cena) : null,
      waluta: ((u as any).waluta || defaultCurrency || "PLN").toUpperCase(),
      uwagi: u.uwagi,
      visibility: normalizeVisibility((u as any).visibility),
    });
    const sb = getSupabase();
    if (storageMode === "supabase" && sb) await sb.from("upcoming_concerts").delete().eq("id", id);
    const nextUp = upcomingConcerts.filter((x) => x.id !== id);
    setUpcomingConcerts(nextUp);
    if (storageMode === "offline") localStorage.setItem(UPCOMING_KEY, JSON.stringify(nextUp));
  };

  const deleteUpcoming = async (id: number) => {
    if (!confirm("Usunąć z planów?")) return;
    const sb = getSupabase();
    if (storageMode === "supabase" && sb) await sb.from("upcoming_concerts").delete().eq("id", id);
    const nextUp = upcomingConcerts.filter((x) => x.id !== id);
    setUpcomingConcerts(nextUp);
    if (storageMode === "offline") localStorage.setItem(UPCOMING_KEY, JSON.stringify(nextUp));
    toast.success("Usunięto plan wyjazdu.");
  };

  const persistEventMeta = async (key: string, meta: EventMeta) => {
    const next = { ...eventsMeta, [key]: meta };
    setEventsMeta(next);
    const sb = getSupabase();
    if (storageMode === "supabase" && sb && currentUser) {
      await sb.from("events_meta").upsert(
        {
          user_id: currentUser.id,
          event_key: key,
          poster_path: meta.poster_path || "",
          photos: ((meta.photos || []) as ExtendedMediaItem[]).map((p) => ({
            path: p.path || "",
            url: p.path ? "" : p.url,
            added_at: p.added_at,
            media_type: p.media_type || "image",
            visibility: normalizeVisibility(p.visibility),
          })),
          lineup: meta.lineup || [],
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,event_key" }
      );
    } else {
      localStorage.setItem(META_KEY, JSON.stringify(next));
    }
  };

  const uploadMediaFile = async (
    file: File,
    prefix: string
  ): Promise<{ path: string; url: string; media_type: "image" | "video" }> => {
    const isVid = isVideoFile(file);
    if (file.size > 48 * 1024 * 1024) {
      throw new Error(`Plik „${file.name}” jest większy niż 48 MB.`);
    }
    const sb = getSupabase();
    if (storageMode === "supabase" && sb && currentUser) {
      const fallbackExt = isVid ? "mp4" : "jpg";
      const ext = (file.name.split(".").pop() || fallbackExt).toLowerCase();
      const path = `${currentUser.id}/${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await sb.storage.from("event-media").upload(path, file, {
        contentType: file.type || undefined,
      });
      if (error) throw error;
      return {
        path,
        url: await resolveSignedUrl("event-media", path),
        media_type: isVid ? "video" : "image",
      };
    }
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () =>
        res({ path: "", url: String(r.result || ""), media_type: isVid ? "video" : "image" });
      r.onerror = rej;
      r.readAsDataURL(file);
    });
  };

  const handleUploadCrewCover = async (crewName: string, file: File) => {
    const u = await uploadMediaFile(file, "crew");
    const next = { ...crewCovers, [crewName]: u.url };
    setCrewCovers(next);
    localStorage.setItem("festivals_life_crew_covers_v1", JSON.stringify(next));
    const sb = getSupabase();
    if (storageMode === "supabase" && sb && currentUser) {
      await sb.from("crew_covers").upsert(
        {
          user_id: currentUser.id,
          crew_name: crewName,
          cover_path: u.path,
          cover_url: u.url,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,crew_name" }
      );
    }
    toast.success("Zaktualizowano zdjęcie w tle ekipy!");
  };

  const handleRemoveCrewCover = async (crewName: string) => {
    const next = { ...crewCovers };
    delete next[crewName];
    setCrewCovers(next);
    localStorage.setItem("festivals_life_crew_covers_v1", JSON.stringify(next));
    const sb = getSupabase();
    if (storageMode === "supabase" && sb && currentUser) {
      await sb.from("crew_covers").delete().eq("user_id", currentUser.id).eq("crew_name", crewName);
    }
    toast.info("Usunięto zdjęcie w tle ekipy.");
  };

  const handleUploadEventPhotos = async (
    ek: string,
    files: File[],
    visibility: VisibilityLevel = "friends"
  ) => {
    toast.info(`Zapisuję pliki (${files.length})...`);
    const cur = eventsMeta[ek] || { poster: "", poster_path: "", photos: [], lineup: [] };
    const photos = [...((cur.photos || []) as ExtendedMediaItem[])];
    try {
      for (const f of files) {
        const u = await uploadMediaFile(f, isVideoFile(f) ? "video" : "photo");
        photos.push({
          path: u.path,
          url: u.url,
          added_at: new Date().toISOString(),
          media_type: u.media_type,
          visibility,
        });
      }
      await persistEventMeta(ek, { ...cur, photos: photos as any });
      toast.success(`Zapisano pliki (${visibilityLabel(visibility)})!`);
    } catch (err: any) {
      toast.error(err?.message || "Nie udało się zapisać pliku.");
    }
  };

  const handleUpdateMediaVisibility = async (
    ek: string,
    idx: number,
    visibility: VisibilityLevel
  ) => {
    const cur = eventsMeta[ek];
    if (!cur?.photos) return;
    const nextPhotos = (cur.photos as ExtendedMediaItem[]).map((p, i) =>
      i === idx ? { ...p, visibility } : p
    );
    await persistEventMeta(ek, { ...cur, photos: nextPhotos as any });
    toast.success(`Widoczność pliku: ${visibilityLabel(visibility)}`);
  };

  const addExpense = async (row: { event_key: string; title: string; amount_pln: number; paid_by: string }) => {
    const sb = getSupabase();
    if (storageMode === "supabase" && sb && currentUser) {
      const { data } = await sb.from("trip_expenses").insert({ ...row, user_id: currentUser.id }).select().single();
      if (data) setTripExpenses((prev) => [data, ...prev]);
    } else {
      const next = [{ ...row, id: Date.now() }, ...tripExpenses];
      setTripExpenses(next);
      localStorage.setItem(EXPENSES_KEY, JSON.stringify(next));
    }
    toast.success("Dodano wydatek!");
  };

  const deleteExpense = async (id: number) => {
    const sb = getSupabase();
    if (storageMode === "supabase" && sb) await sb.from("trip_expenses").delete().eq("id", id);
    const next = tripExpenses.filter((x) => x.id !== id);
    setTripExpenses(next);
    if (storageMode === "offline") localStorage.setItem(EXPENSES_KEY, JSON.stringify(next));
  };

  const openConcertMatchByUsername = async (username: string) => {
    const sb = getSupabase();
    if (!sb) return;
    toast.info(`Obliczam Concert Match z @${username}...`);
    const { data } = await sb.rpc("get_public_profile", { p_username: username });
    if (!data?.profile) {
      toast.error("Nie udało się pobrać profilu.");
      return;
    }
    setMatchData({
      nameA: publicProfile.display_name || "Ty",
      listA: allConcerts,
      nameB: data.profile.display_name || `@${data.profile.username}`,
      listB: data.concerts || [],
    });
  };

  const openConcertMatchForCurrentPublic = async () => {
    const sb = getSupabase();
    if (!sb || !viewerUserForPublic) return;
    const { data: myConcerts } = await sb
      .from("concerts")
      .select("artysta,event,rok,kraj,miasto")
      .eq("user_id", viewerUserForPublic.id);
    setMatchData({
      nameA: "Ty",
      listA: (myConcerts || []) as Partial<Concert>[],
      nameB: publicProfile.display_name || `@${publicProfile.username}`,
      listB: allConcerts,
    });
  };

  const toggleFollowCurrentPublic = async () => {
    const sb = getSupabase();
    if (!sb || !viewerUserForPublic || !publicProfile.id) return;
    if (isFollowingCurrentPublic) {
      await sb.from("follows").delete().eq("follower_id", viewerUserForPublic.id).eq("following_id", publicProfile.id);
      setIsFollowingCurrentPublic(false);
      toast.info(`Przestałeś obserwować @${publicProfile.username}`);
    } else {
      await sb.from("follows").insert({ follower_id: viewerUserForPublic.id, following_id: publicProfile.id });
      setIsFollowingCurrentPublic(true);
      toast.success(`Obserwujesz @${publicProfile.username}!`);
    }
  };

  const searchPublicProfiles = async (q: string): Promise<PublicProfileSummary[]> => {
    const sb = getSupabase();
    if (!sb) return [];
    const { data } = await sb.rpc("search_public_profiles", { p_query: q });
    return ((data || []) as PublicProfileSummary[]).filter(
      (r) => !currentUser || r.id !== currentUser.id
    );
  };

  const followUser = async (targetId: string) => {
    const sb = getSupabase();
    if (!sb || !currentUser) return;
    await sb.from("follows").insert({ follower_id: currentUser.id, following_id: targetId });
    const { data: folR } = await sb.from("follows").select("following_id").eq("follower_id", currentUser.id);
    await hydrateFollowing((folR || []).map((x: any) => x.following_id));
    toast.success("Dodano do obserwowanych!");
  };

  const unfollowUser = async (targetId: string) => {
    const sb = getSupabase();
    if (!sb || !currentUser) return;
    await sb.from("follows").delete().eq("follower_id", currentUser.id).eq("following_id", targetId);
    setFollowingList((prev) => prev.filter((x) => x.id !== targetId));
    toast.info("Usunięto z obserwowanych.");
  };

  const exportXLSX = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(allConcerts), "Koncerty");
    XLSX.writeFile(wb, `Fest_Life_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success("Wyeksportowano Excel (.xlsx)!");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      let imported: any[] = [];
      if (file.name.toLowerCase().endsWith(".json")) {
        imported = JSON.parse(await file.text());
      } else {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf);
        const ws = wb.Sheets[wb.SheetNames[0]];
        imported = XLSX.utils.sheet_to_json(ws);
      }
      if (imported.length && storageMode === "supabase" && currentUser) {
        const sb = getSupabase()!;
        const rows = imported.map(({ id, ...r }) => ({
          ...r,
          user_id: currentUser.id,
          data: r.data || null,
          cena: r.cena !== "" && r.cena != null ? Number(r.cena) : null,
        }));
        const { data } = await sb.from("concerts").insert(rows).select();
        setAllConcerts((prev) => [...prev, ...((data || []) as Concert[])]);
        toast.success(`Zaimportowano ${rows.length} koncertów!`);
      } else if (imported.length) {
        const next = [...allConcerts, ...imported.map((r, i) => ({ ...r, id: Date.now() + i }))];
        setAllConcerts(next);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        toast.success(`Zaimportowano ${imported.length} koncertów!`);
      }
    } catch (err: any) {
      toast.error("Błąd importu: " + err.message);
    }
    e.target.value = "";
  };

  const openStreamingPlaylist = () => {
    const artists = [...new Set(filteredConcerts.map((c) => c.artysta).filter(Boolean))].slice(0, 6);
    const q = encodeURIComponent(artists.join(" "));
    if (streamingProvider === "spotify") window.open(`https://open.spotify.com/search/${q}`, "_blank");
    else if (streamingProvider === "apple") window.open(`https://music.apple.com/pl/search?term=${q}`, "_blank");
    else if (streamingProvider === "youtube") window.open(`https://music.youtube.com/search?q=${q}`, "_blank");
    else window.open(`https://listen.tidal.com/search?q=${q}`, "_blank");
  };

  const handleLogout = async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    setCurrentUser(null);
    setNotifications([]);
    setAvatarUrl("");
    localStorage.removeItem(AVATAR_LOCAL_KEY);
    setStorageMode("auth");
  };

  const navItems: { id: AppTab; label: string; icon: React.ReactNode; privateOnly?: boolean }[] = [
    { id: "start", label: "Start", icon: <IconHome size={18} stroke={1.75} /> },
    { id: "map", label: "Mapa", icon: <IconMap size={18} stroke={1.75} /> },
    { id: "add", label: "Dodaj", icon: <IconPlus size={18} stroke={1.9} />, privateOnly: true },
    { id: "events", label: "Eventy", icon: <IconTicket size={18} stroke={1.75} /> },
    { id: "friends", label: "Znajomi", icon: <IconUsers size={18} stroke={1.75} />, privateOnly: true },
  ];

  const visibleNavItems = isPublicView ? navItems.filter((n) => !n.privateOnly) : navItems;

  const goHomeReset = () => {
    hapticTap(true);
    setFilters(EMPTY_FILTERS);
    setActiveTab("start");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const switchTab = (tab: AppTab) => {
    hapticTap(true);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const profileInitials = (
    publicProfile.display_name ||
    publicProfile.username ||
    currentUser?.email ||
    "FL"
  )
    .slice(0, 2)
    .toUpperCase();

  if (storageMode === "loading") {
    return <LoadingScreen theme={theme} />;
  }

  if (storageMode === "auth") {
    return (
      <>
        <Toaster richColors position="bottom-right" theme={THEME_PROFILES[theme].isDarkMap ? "dark" : "light"} />
        <AuthScreen
          onSuccess={(user) => loadUserFromSupabase(user, true)}
          onOfflineDemo={enterOfflineDemo}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-24 text-[var(--text)] md:pb-12">
      <Toaster richColors position="bottom-right" theme={THEME_PROFILES[theme].isDarkMap ? "dark" : "light"} />
      <audio ref={audioRef} onEnded={() => setPlayingPreviewArtist("")} />
      <input
        ref={importInputRef}
        type="file"
        accept=".xlsx,.xls,.json"
        className="hidden"
        onChange={handleImportFile}
      />

      <div className="lg-island-scrim" aria-hidden />
      <div className="fl-app-shell mx-auto max-w-[1320px] px-3.5 sm:px-6">
        {/* TOPBAR */}
        <header className="fl-sticky-header mb-4 flex items-center justify-between gap-2.5">
                    <button
            type="button"
            onClick={goHomeReset}
            className="flex min-w-0 items-center gap-2.5 text-left"
            title="Wróć na Start i wyczyść filtry"
          >
            <FestLifeLogo size={30} />
            <h1 className="whitespace-nowrap font-display text-[15px] font-extrabold tracking-[0.04em] sm:text-base">
              FEST LIFE
            </h1>
          </button>

          {/* Desktop Center Nav Pill */}
          <nav className="hidden items-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1 md:flex">
            {visibleNavItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => (item.id === "start" ? goHomeReset() : switchTab(item.id))}
                  className={`relative flex items-center gap-2 rounded-xl px-4 py-2 font-display text-xs font-bold transition ${
                    active ? "text-[var(--accent-ink)]" : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktopNavPill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-[var(--accent)]"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right Action Cluster: Spotlight + Dzwoneczek + Awatar + Menu */}
                    <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCmdkOpen(true)}
              className="grid h-9 w-9 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] transition-colors hover:bg-[var(--surface-2)]"
              title="Szybkie wyszukiwanie (Ctrl+K / ⌘K)"
              aria-label="Szukaj"
            >
              <IconSearch size={16} stroke={1.8} />
            </button>

            {!isPublicView && storageMode === "supabase" && (
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(true);
                  refreshNotifications();
                }}
                className="relative grid h-9 w-9 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] transition-colors hover:bg-[var(--surface-2)]"
                title="Powiadomienia i zaproszenia"
                aria-label="Powiadomienia"
              >
                <IconBell size={16} stroke={1.8} />
                {unreadNotifCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-[var(--accent)] px-1 font-mono text-[10px] font-bold text-[var(--accent-ink,#fff)]">
                    {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                  </span>
                )}
              </button>
            )}

            {!isPublicView && (
              <button
                type="button"
                onClick={() => switchTab("me")}
                className={`grid h-9 w-9 place-items-center overflow-hidden rounded-full border font-display text-xs font-extrabold transition-colors ${
                  activeTab === "me"
                    ? "border-[var(--accent)] ring-2 ring-[var(--accent)]"
                    : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)]"
                }`}
                title="Mój profil i ustawienia"
                aria-label="Mój profil i ustawienia"
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Awatar" className="h-full w-full object-cover" />
                ) : (
                  profileInitials || <IconUser size={16} />
                )}
              </button>
            )}

            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="grid h-9 w-9 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] transition-colors hover:bg-[var(--surface-2)]"
                  aria-label="Menu"
                  title="Menu"
                >
                  <IconMenu2 size={17} stroke={1.8} />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={8}
                  className="z-[1500] w-64 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-2 shadow-2xl"
                >
                  {!isPublicView && (
                    <DropdownMenu.Item
                      onSelect={() => { setAddSubTab("concert"); switchTab("add"); }}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-ink)] outline-none"
                    >
                      <IconPlus size={15} stroke={2} /> Dodaj koncert
                    </DropdownMenu.Item>
                  )}

                  {!isPublicView && (
                    <DropdownMenu.Item
                      onSelect={() => switchTab("me")}
                      className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-[var(--surface-2)]"
                    >
                      <IconSettings size={15} stroke={1.75} /> Mój profil i ustawienia
                    </DropdownMenu.Item>
                  )}

                                    <DropdownMenu.Item
                    onSelect={() => setWrappedOpen(true)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-[var(--surface-2)]"
                  >
                    <IconSparkles size={15} stroke={1.75} /> Wrapped Studio 9:16
                  </DropdownMenu.Item>

                  {!isPublicView && (
                    <DropdownMenu.Item
                      onSelect={() => openLiveCamera()}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-[var(--surface-2)]"
                    >
                      <IconCamera size={15} stroke={1.75} /> Aparat Live (pod sceną)
                    </DropdownMenu.Item>
                  )}

                  <DropdownMenu.Item
                    onSelect={openStreamingPlaylist}
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-[var(--surface-2)]"
                  >
                    <IconMusic size={15} stroke={1.75} /> Playlista ({streamingProvider})
                  </DropdownMenu.Item>

                  {!isPublicView && storageMode === "supabase" && (
                    <DropdownMenu.Item
                      onSelect={() => syncArtistsFromEdge(allConcerts, true)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-[var(--surface-2)]"
                    >
                      <IconRefresh size={15} stroke={1.75} /> Synchronizuj zdjęcia artystów
                    </DropdownMenu.Item>
                  )}

                  <DropdownMenu.Separator className="my-1.5 h-px bg-[var(--border)]" />
                  <div className="px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Motyw
                  </div>
                  <div className="grid grid-cols-2 gap-1 px-1 pb-1">
                    {(Object.keys(THEME_PROFILES) as ThemeId[]).map((tid) => (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => applyTheme(tid)}
                        className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold ${
                          theme === tid
                            ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                            : "bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        <IconPalette size={12} stroke={1.75} />
                        <span className="truncate">{THEME_PROFILES[tid].label.split(" ")[0]}</span>
                      </button>
                    ))}
                  </div>

                  {!isPublicView && (
                    <>
                      <DropdownMenu.Separator className="my-1.5 h-px bg-[var(--border)]" />
                      <DropdownMenu.Item
                        onSelect={exportXLSX}
                        className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-[var(--surface-2)]"
                      >
                        <IconDownload size={15} stroke={1.75} /> Eksport Excel (.xlsx)
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        onSelect={() => importInputRef.current?.click()}
                        className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium outline-none hover:bg-[var(--surface-2)]"
                      >
                        <IconUpload size={15} stroke={1.75} /> Import (.xlsx / .json)
                      </DropdownMenu.Item>
                      {storageMode === "supabase" && (
                        <DropdownMenu.Item
                          onSelect={handleLogout}
                          className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-red-400 outline-none hover:bg-red-500/10"
                        >
                          <IconLogout size={15} stroke={1.75} /> Wyloguj się
                        </DropdownMenu.Item>
                      )}
                    </>
                  )}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </header>

        {/* PUBLIC PROFILE BANNER */}
        {isPublicView && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3">
            <div>
              <div className="font-display text-sm font-extrabold">
                {publicProfile.display_name || `@${publicProfile.username}`}{" "}
                <span className="font-mono text-xs text-[var(--accent)]">@{publicProfile.username}</span>
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                {publicProfile.bio || `Statystyki koncertowe z ${settings.hometown}`}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {viewerUserForPublic && publicProfile.id && publicProfile.id !== viewerUserForPublic.id && (
                <button type="button" onClick={toggleFollowCurrentPublic} className="fl-btn !text-xs">
                  <IconUserPlus size={14} stroke={1.75} />
                  {isFollowingCurrentPublic ? "Obserwujesz ✓" : "Obserwuj"}
                </button>
              )}
              {viewerUserForPublic && (
                <button type="button" onClick={openConcertMatchForCurrentPublic} className="fl-btn !text-xs">
                  Concert Match
                </button>
              )}
              <button type="button" onClick={() => setWrappedOpen(true)} className="fl-btn !text-xs">
                Wrapped
              </button>
              <button
                type="button"
                onClick={() => { location.href = location.origin + location.pathname; }}
                className="fl-btn fl-btn-primary !text-xs"
              >
                Moje konto / Zaloguj
              </button>
            </div>
          </div>
        )}

        {/* COMPACT SEARCH & FILTER BAR */}
        {activeTab !== "me" && activeTab !== "friends" && (
          <div className="mb-4 space-y-2">
            <div className="flex gap-2">
              <div className="relative flex flex-1 items-center">
                <IconSearch size={16} stroke={1.75} className="pointer-events-none absolute left-3.5 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={filters.search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                  placeholder="Szukaj artysty, festiwalu, miasta, ekipy..."
                  className="fl-input w-full !pl-10 !pr-9"
                />
                {filters.search && (
                  <button
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, search: "" }))}
                    className="absolute right-2.5 rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
                    aria-label="Wyczyść frazę"
                  >
                    <IconX size={14} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setFilterSheetOpen(true)}
                className={`fl-btn ${activeFilterParts.length ? "!border-[var(--accent)]" : ""}`}
              >
                <IconAdjustmentsHorizontal size={16} stroke={1.75} />
                <span className="hidden sm:inline">Filtry</span>
                {activeFilterParts.length > 0 && (
                  <span className="rounded-full bg-[var(--accent)] px-1.5 font-mono text-[10px] font-bold text-[var(--accent-ink)]">
                    {activeFilterParts.length}
                  </span>
                )}
              </button>
            </div>

            {activeFilterParts.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[var(--text-muted)]">Filtr:</span>
                  <strong>{activeFilterParts.join(" • ")}</strong>
                  <span className="font-mono text-[11px] text-[var(--accent)]">({filteredConcerts.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFilters(EMPTY_FILTERS)}
                  className="fl-btn fl-btn-primary !px-2.5 !py-1 !text-[11px]"
                >
                  Widok ogólny
                </button>
              </div>
            )}
          </div>
        )}

        {/* MAIN VIEW */}
        <AnimatePresence mode="wait">
          <motion.main
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === "start" && (
              <StartView
                allConcerts={allConcerts}
                filteredConcerts={filteredConcerts}
                upcomingConcerts={upcomingConcerts}
                travelMeta={travelMeta}
                eventsMeta={eventsMeta}
                artistsMetaCache={artistsMetaCache}
                settings={settings}
                cityCoords={cityCoords}
                theme={theme}
                streamingProvider={streamingProvider}
                playingPreviewArtist={playingPreviewArtist}
                hasActiveFilters={activeFilterParts.length > 0}
                isPublicView={isPublicView}
                onSelectArtist={(artist: string) => setFilters((f) => ({ ...f, search: artist }))}
                onResetFilters={() => setFilters(EMPTY_FILTERS)}
                onOpenWrapped={() => setWrappedOpen(true)}
                onSaveConcert={saveConcert}
                onEditConcert={(c: Concert) => {
                  setEditingConcert(c);
                  setAddSubTab("concert");
                  switchTab("add");
                }}
                onUploadEventPhotos={handleUploadEventPhotos}
                onUploadCrewCover={async (crewName: string, file: File) => { const u = await uploadMediaFile(file, "crew"); const next = { ...crewCovers, [crewName]: u.url }; setCrewCovers(next); localStorage.setItem("festivals_life_crew_covers_v1", JSON.stringify(next)); const sb = getSupabase(); if (storageMode === "supabase" && sb && currentUser) { await sb.from("crew_covers").upsert({ user_id: currentUser.id, crew_name: crewName, cover_path: u.path, cover_url: u.url, updated_at: new Date().toISOString() }, { onConflict: "user_id,crew_name" }); } toast.success("Zaktualizowano zdjęcie w tle ekipy!"); }}
                onRemoveCrewCover={async (crewName: string) => { const next = { ...crewCovers }; delete next[crewName]; setCrewCovers(next); localStorage.setItem("festivals_life_crew_covers_v1", JSON.stringify(next)); const sb = getSupabase(); if (storageMode === "supabase" && sb && currentUser) { await sb.from("crew_covers").delete().eq("user_id", currentUser.id).eq("crew_name", crewName); } toast.info("Usunięto zdjęcie w tle ekipy."); }}
                onOpenEvent={(eventKey: string) => {
                  setFocusedEventKey(eventKey);
                  switchTab("events");
                }}
                onQuickSearch={(val: string) => setFilters((f) => ({ ...f, search: val }))}
                onQuickFilter={(key: keyof FilterState, val: string) =>
                  setFilters((f) => ({ ...f, [key]: f[key] === val ? "" : val }))
                }
                onTogglePreview={togglePreview}
                onOpenStreamingPlaylist={openStreamingPlaylist}
                onOpenTicket={async (path: string) => {
                  const u = await resolveSignedUrl("tickets", path);
                  if (u) window.open(u, "_blank");
                }}
                onCompleteUpcoming={completeUpcoming}
                onDeleteUpcoming={deleteUpcoming}
                radarRecommendations={balancedRadarRecommendations}
                radarLoading={radarLoading}
                userGeoLocation={userGeoLocation}
                onRefreshRadarGps={() => refreshRadarWithGps(true)}
                onOpenFullRadar={() => { setMapSectionMode("radar"); switchTab("map"); }}
                onAddRadarToUpcoming={addRadarEventToUpcoming}
                onGoAddUpcoming={() => { setAddSubTab("upcoming"); switchTab("add"); }}
              />
            )}

                        {activeTab === "map" && (
              <div className="space-y-4">
                {!isPublicView && (
                  <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5">
                    <button
                      type="button"
                      onClick={() => setMapSectionMode("archive")}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors ${
                        mapSectionMode === "archive"
                          ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      <IconMap size={15} /> Mapa Archiwum
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapSectionMode("radar")}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors ${
                        mapSectionMode === "radar"
                          ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      <IconCompass size={15} /> Radar PL
                    </button>
                  </div>
                )}

                {mapSectionMode === "archive" || isPublicView ? (
                  <MapView
                    concerts={filteredConcerts}
                    settings={settings}
                    cityCoords={cityCoords}
                    theme={theme}
                    isPublicView={isPublicView}
                    audienceMode={mapAudience}
                    onAudienceModeChange={setMapAudience}
                    radarEvents={enrichedRadarEvents}
                    radarLoading={radarLoading}
                    userGeoLocation={userGeoLocation}
                    onRefreshRadarGps={() => refreshRadarWithGps(true)}
                    onAddRadarToUpcoming={addRadarEventToUpcoming}
                  />
                ) : (
                  <RadarView
                    allConcerts={allConcerts}
                    bucketList={bucketList}
                    settings={settings}
                    isCloud={storageMode === "supabase"}
                    onAddToUpcoming={async (ev) => {
                      const yr = parseInt((ev.date || "").slice(0, 4), 10) || new Date().getFullYear();
                      await saveUpcoming(
                        {
                          rok: yr,
                          event: ev.title || ev.artist,
                          artysta: ev.artist || ev.title,
                          data: ev.date || "",
                          dzien: "",
                          godzina: ev.time || "",
                          miejsce: ev.venue || "",
                          miasto: ev.city || "",
                          kraj: ev.country || "Polska",
                          gatunek: ev.genre || "",
                          z_kim: "",
                          cena: ev.priceMin != null ? String(ev.priceMin) : "",
                          waluta: (ev.currency || defaultCurrency || "PLN").toUpperCase(),
                          uwagi: `Źródło: ${ev.sourceLabel}${ev.ticketUrl ? ` • ${ev.ticketUrl}` : ""}`,
                          ticket_file_path: "",
                          ticket_url: ev.ticketUrl || "",
                          visibility: defaultVisibility,
                        } as any,
                        null,
                        "",
                        ""
                      );
                    }}
                  />
                )}
              </div>
            )}

                        {activeTab === "add" && !isPublicView && (
              <div className="space-y-4">
                {addSubTab === "concert" && !editingConcert && (
                  <SetlistSmartImport
                    isCloud={storageMode === "supabase"}
                    attachedSetlist={pendingSetlist}
                    onClearAttached={() => setPendingSetlist(null)}
                    onApplySetlist={(item) => {
                      setPrefillConcert({
                        artysta: item.artist,
                        data: item.date,
                        rok: item.year,
                        miejsce: item.venue,
                        miasto: item.city,
                        kraj: item.country || "Polska",
                        event: item.tour || "",
                      });
                      setPendingSetlist({
                        id: item.id,
                        url: item.url,
                        tour: item.tour,
                        sets: item.sets,
                      });
                    }}
                  />
                )}
                <AddView
                  subTab={addSubTab}
                  onSubTabChange={setAddSubTab}
                  allConcerts={allConcerts}
                  filteredConcerts={filteredConcerts}
                  eventsMeta={eventsMeta}
                  artistsMetaCache={artistsMetaCache}
                  followingList={followingList}
                  defaultCurrency={defaultCurrency}
                  defaultVisibility={defaultVisibility}
                  editingConcert={editingConcert}
                  prefillConcert={prefillConcert}
                  onClearEditing={() => { setEditingConcert(null); setPrefillConcert(null); setPendingSetlist(null); }}
                  onSaveConcert={saveConcert}
                  onDeleteConcert={deleteConcert}
                  onEditConcert={(c) => { setEditingConcert(c); setAddSubTab("concert"); }}
                  onSaveUpcoming={saveUpcoming}
                />
              </div>
            )}

            {activeTab === "events" && (
              <EventsView crewCovers={crewCovers} onOpenTicket={setTicketConcert} onOpenLiveCamera={openLiveCamera} onOpenConcertDetail={setDetailConcert}
                allConcerts={allConcerts}
                filteredConcerts={filteredConcerts}
                eventsMeta={eventsMeta}
                tripExpenses={tripExpenses}
                settings={settings}
                cityCoords={cityCoords}
                isPublicView={isPublicView}
                focusedEventKey={focusedEventKey}
                onClearFocusedEvent={() => setFocusedEventKey(null)}
                onQuickAddFromLineup={(ek, artist) => {
                  const [ev, yr] = ek.split("|");
                  const sample = allConcerts.find((c) => `${c.event}|${c.rok}` === ek);
                  setEditingConcert(null);
                  setPrefillConcert({
                    event: ev,
                    rok: Number(yr) || sample?.rok || null,
                    artysta: artist,
                    data: sample?.data || "",
                    dzien: sample?.dzien || "",
                    miejsce: sample?.miejsce || "",
                    miasto: sample?.miasto || "",
                    kraj: sample?.kraj || "Polska",
                    z_kim: sample?.z_kim || "",
                  });
                  setAddSubTab("concert");
                  switchTab("add");
                }}
                onUploadEventPhotos={handleUploadEventPhotos}
                onUpdateMediaVisibility={handleUpdateMediaVisibility}
                onUploadEventPoster={async (ek, file) => {
                  toast.info("Zapisuję plakat...");
                  const cur = eventsMeta[ek] || { poster: "", poster_path: "", photos: [], lineup: [] };
                  const u = await uploadMediaFile(file, "poster");
                  await persistEventMeta(ek, { ...cur, poster: u.url, poster_path: u.path });
                  toast.success("Zapisano plakat!");
                }}
                onRemovePoster={async (ek) => {
                  if (!confirm("Usunąć plakat?")) return;
                  const cur = eventsMeta[ek] || {};
                  await persistEventMeta(ek, { ...cur, poster: "", poster_path: "" });
                }}
                onUploadCrewCover={handleUploadCrewCover}
                onRemoveCrewCover={handleRemoveCrewCover}
                onRemovePhoto={async (ek, idx) => {
                  if (!confirm("Usunąć plik?")) return;
                  const cur = eventsMeta[ek] || {};
                  const photos = (cur.photos || []).filter((_, i) => i !== idx);
                  await persistEventMeta(ek, { ...cur, photos });
                }}
                onSaveLineup={async (ek, lineup) => {
                  const cur = eventsMeta[ek] || {};
                  await persistEventMeta(ek, { ...cur, lineup });
                  toast.success("Zapisano line-up!");
                }}
                onOpenSplitwise={(ek) => setSplitwiseKey(ek)}
                onSaveConcert={saveConcert}
                onBulkUpdateEvent={handleBulkUpdateEvent}
                onEditConcert={(c) => { setEditingConcert(c); setAddSubTab("concert"); switchTab("add"); }}
                onDeleteConcert={deleteConcert}
                onFilterByCrew={(crew) => { setFilters((f) => ({ ...f, crew })); switchTab("start"); }}
              />
            )}

            {activeTab === "friends" && !isPublicView && (
              <FriendsView
                isCloud={storageMode === "supabase"}
                currentUserId={currentUser?.id || ""}
                currentUsername={publicProfile.username}
                currentDisplayName={publicProfile.display_name}
                allConcerts={allConcerts}
                followingList={followingList}
                artistsMetaCache={artistsMetaCache}
                onSearchProfiles={searchPublicProfiles}
                onFollow={followUser}
                onUnfollow={unfollowUser}
                onOpenConcertMatch={openConcertMatchByUsername}
                onOpenFriendshipCard={setFriendshipUsername}
                eventsMeta={eventsMeta}
                defaultVisibility={defaultVisibility}
                onUploadEventPhotos={handleUploadEventPhotos}
                onOpenLiveCamera={openLiveCamera}
                onOpenSettings={() => switchTab("me")}
              />
            )}

            {activeTab === "me" && !isPublicView && (
              <ProfileView onOpenTicket={setTicketConcert}
                userEmail={currentUser?.email || ""}
                isCloud={storageMode === "supabase"}
                avatarUrl={avatarUrl}
                defaultVisibility={defaultVisibility}
                defaultCurrency={defaultCurrency}
                settings={settings}
                cityCoords={cityCoords}
                eventsMeta={eventsMeta}
                tripExpenses={tripExpenses}
                theme={theme}
                streamingProvider={streamingProvider}
                publicProfile={publicProfile}
                followingList={followingList}
                bucketList={bucketList}
                allConcerts={allConcerts}
                artistsMetaCache={artistsMetaCache}
                onUploadAvatar={handleUploadAvatar}
                onRemoveAvatar={handleRemoveAvatar}
                onDefaultVisibilityChange={handleDefaultVisibilityChange}
                onDefaultCurrencyChange={handleDefaultCurrencyChange}
                onSaveHometown={async (city) => {
                  const trimmed = city.trim();
                  if (!trimmed) return;
                  toast.info(`Szukam współrzędnych dla ${trimmed}...`);
                  const coords = await ensureCityCoords(trimmed);
                  if (!coords) { toast.error("Nie znaleziono miasta."); return; }
                  const nextSet: UserSettings = { hometown: trimmed, hometown_coords: coords };
                  setSettings(nextSet);
                  const sb = getSupabase();
                  if (storageMode === "supabase" && sb && currentUser) {
                    await sb.from("profiles").upsert({
                      id: currentUser.id,
                      hometown: trimmed,
                      hometown_lat: coords[0],
                      hometown_lng: coords[1],
                      updated_at: new Date().toISOString(),
                    });
                  } else {
                    localStorage.setItem(SETTINGS_KEY, JSON.stringify(nextSet));
                  }
                  toast.success(`Hometown ustawiony: ${trimmed}!`);
                }}
                onThemeChange={applyTheme}
                onStreamingChange={saveStreamingProvider}
                onSyncArtists={() => syncArtistsFromEdge(allConcerts, true)}
                onSavePublicProfile={async (p) => {
                  const slug = sanitizeSlug(p.username);
                  if (p.is_public && slug.length < 3) {
                    toast.error("Nick musi mieć co najmniej 3 znaki.");
                    return;
                  }
                  const nextP = { ...p, username: slug };
                  setPublicProfile(nextP);
                  const sb = getSupabase();
                  if (storageMode === "supabase" && sb && currentUser) {
                    const { error } = await sb.from("profiles").upsert({
                      id: currentUser.id,
                      username: slug || null,
                      display_name: p.display_name,
                      bio: p.bio,
                      is_public: p.is_public,
                      updated_at: new Date().toISOString(),
                    });
                    if (error) {
                      toast.error(error.message.includes("unique") ? "Ten nick jest już zajęty!" : error.message);
                      return;
                    }
                    toast.success(p.is_public ? "Profil publiczny aktywny!" : "Zapisano (profil prywatny).");
                  }
                }}
                onSearchProfiles={searchPublicProfiles}
                onFollow={followUser}
                onUnfollow={unfollowUser}
                onOpenConcertMatch={openConcertMatchByUsername}
                onAddBucket={async (artist, notes) => {
                  const sb = getSupabase();
                  if (storageMode === "supabase" && sb && currentUser) {
                    const { data } = await sb.from("bucket_list").insert({ user_id: currentUser.id, artist, notes }).select().single();
                    if (data) setBucketList((prev) => [data as BucketItem, ...prev]);
                  } else {
                    const next = [{ id: Date.now(), artist, notes, seen: false }, ...bucketList];
                    setBucketList(next);
                    localStorage.setItem(BUCKET_KEY, JSON.stringify(next));
                  }
                  toast.success("Dodano do Bucket List!");
                }}
                onDeleteBucket={async (id) => {
                  const sb = getSupabase();
                  if (storageMode === "supabase" && sb) await sb.from("bucket_list").delete().eq("id", id);
                  const next = bucketList.filter((b) => b.id !== id);
                  setBucketList(next);
                  if (storageMode === "offline") localStorage.setItem(BUCKET_KEY, JSON.stringify(next));
                }}
                onOpenWrapped={() => setWrappedOpen(true)}
                onExportXLSX={exportXLSX}
                onTriggerImport={() => importInputRef.current?.click()}
                onLogout={handleLogout}
              />
            )}
          </motion.main>
        </AnimatePresence>
      </div>

            {/* FLOATING LIQUID GLASS MOBILE TAB BAR */}
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-[1400] flex justify-center px-3 pb-safe md:hidden">
        <GlassTabBar
          className="pointer-events-auto w-full max-w-[420px]"
          value={activeTab}
          onValueChange={(val) => (val === "start" ? goHomeReset() : switchTab(val as AppTab))}
          items={visibleNavItems.map((item) => ({
            value: item.id,
            label: item.label,
            icon: item.icon,
          }))}
        />
      </div>

      {/* VAUL BOTTOM SHEET: FILTERS */}
      <BottomSheet
        open={filterSheetOpen}
        onOpenChange={setFilterSheetOpen}
        title="Filtry koncertów"
        description={`Pokazywanie ${filteredConcerts.length} z ${allConcerts.length} koncertów`}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Rok</label>
            <select
              className="fl-input w-full"
              value={filters.year}
              onChange={(e) => setFilters((f) => ({ ...f, year: e.target.value }))}
            >
              <option value="">Wszystkie lata</option>
              {filterOptions.years.map((y) => (
                <option key={y} value={String(y)}>{y}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Gatunek</label>
            <select
              className="fl-input w-full"
              value={filters.genre}
              onChange={(e) => setFilters((f) => ({ ...f, genre: e.target.value }))}
            >
              <option value="">Wszystkie gatunki</option>
              {filterOptions.genres.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          {!isPublicView && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Kto</label>
                <select
                  className="fl-input w-full"
                  value={filters.who}
                  onChange={(e) => setFilters((f) => ({ ...f, who: e.target.value }))}
                >
                  <option value="">Wszyscy</option>
                  {filterOptions.whos.map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Z kim (Ekipa)</label>
                <select
                  className="fl-input w-full"
                  value={filters.crew}
                  onChange={(e) => setFilters((f) => ({ ...f, crew: e.target.value }))}
                >
                  <option value="">Wszystkie ekipy</option>
                  {filterOptions.crews.map((cr) => (
                    <option key={cr} value={cr}>{cr}</option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} className="fl-btn">
              Resetuj filtry
            </button>
            <button type="button" onClick={() => setFilterSheetOpen(false)} className="fl-btn fl-btn-primary">
              Pokaż ({filteredConcerts.length})
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* VAUL BOTTOM SHEET: POWIADOMIENIA */}
      <NotificationsSheet
        open={notifOpen}
        onOpenChange={setNotifOpen}
        notifications={notifications}
        loading={notifLoading}
        onRefresh={refreshNotifications}
        onMarkAllRead={async () => {
          if (!currentUser?.id) return;
          await markAllNotificationsRead(currentUser.id);
          setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
        }}
        onDataChanged={async () => {
          if (currentUser) await loadUserFromSupabase(currentUser, false);
        }}
      />

      <CommandPalette
        open={cmdkOpen}
        onOpenChange={setCmdkOpen}
        concerts={allConcerts}
        isPublicView={isPublicView}
        onSelectSearch={(q) => { setFilters((f) => ({ ...f, search: q })); setActiveTab("start"); }}
        onNavigate={switchTab}
        onOpenWrapped={() => setWrappedOpen(true)}
        onResetFilters={() => setFilters(EMPTY_FILTERS)}
        onSetTheme={applyTheme}
      />

            <ConcertDetailSheet
        open={!!detailConcert}
        onOpenChange={(o) => !o && setDetailConcert(null)}
        concert={detailConcert}
        artistsMetaCache={artistsMetaCache}
        streamingProvider={streamingProvider}
        isPublicView={isPublicView}
        isCloud={storageMode === "supabase"}
        onSaveSetlist={handleSaveConcertSetlist}
        onEdit={(c) => {
          setEditingConcert(c);
          setAddSubTab("concert");
          switchTab("add");
        }}
        onOpenTicket={setTicketConcert}
        onOpenLiveCamera={openLiveCamera}
        onDelete={deleteConcert}
      />

      <LiveCameraSheet
        open={liveCameraOpen}
        onOpenChange={setLiveCameraOpen}
        allConcerts={allConcerts}
        preset={liveCameraPreset}
        isCloud={storageMode === "supabase"}
        defaultVisibility={defaultVisibility}
        onSaveToGallery={async (eventKey, file, visibility) => {
          await handleUploadEventPhotos(eventKey, [file], visibility);
        }}
      />
      <Ticket3DSheet open={!!ticketConcert} onOpenChange={(o) => !o && setTicketConcert(null)} concert={ticketConcert} allConcerts={allConcerts} eventsMeta={eventsMeta} artistsMetaCache={artistsMetaCache} isCloud={storageMode === "supabase"} />
      <FriendshipCardSheet open={!!friendshipUsername} onOpenChange={(o) => !o && setFriendshipUsername(null)} friendUsername={friendshipUsername} settings={settings} cityCoords={cityCoords} />
      <WrappedStudioSheet
        open={wrappedOpen}
        onOpenChange={setWrappedOpen}
        allConcerts={allConcerts}
        settings={settings}
        cityCoords={cityCoords}
        theme={theme}
      />

      <SplitwiseSheet
        eventKey={splitwiseKey}
        onClose={() => setSplitwiseKey(null)}
        allConcerts={allConcerts}
        tripExpenses={tripExpenses}
        onAddExpense={addExpense}
        onDeleteExpense={deleteExpense}
      />

      <ConcertMatchSheet data={matchData} onClose={() => setMatchData(null)} />

      <OnboardingSheet
        open={onboardingOpen}
        onOpenChange={setOnboardingOpen}
        initialHometown={settings.hometown}
        initialTheme={theme}
        initialStreaming={streamingProvider}
        onThemeChange={applyTheme}
        onStreamingChange={saveStreamingProvider}
        onComplete={async (ob) => {
          const slug = sanitizeSlug(ob.username);
          const coords = (await ensureCityCoords(ob.hometown)) || settings.hometown_coords;
          setSettings({ hometown: ob.hometown || "Poznań", hometown_coords: coords });
          setPublicProfile({ username: slug, display_name: ob.display_name, bio: "", is_public: ob.is_public });
          const sb = getSupabase();
          if (sb && currentUser) {
            const { error } = await sb.from("profiles").upsert({
              id: currentUser.id,
              username: slug || null,
              display_name: ob.display_name,
              hometown: ob.hometown || "Poznań",
              hometown_lat: coords[0],
              hometown_lng: coords[1],
              theme,
              is_public: ob.is_public,
              updated_at: new Date().toISOString(),
            });
            if (error?.message.includes("unique")) {
              toast.error("Ten nick jest już zajęty — wybierz inny.");
              return false;
            }
          }
          toast.success("Profil skonfigurowany!");
          return true;
        }}
        onGoAddFirst={() => { setAddSubTab("concert"); switchTab("add"); }}
        onTriggerImport={() => importInputRef.current?.click()}
      />
    </div>
  );
}