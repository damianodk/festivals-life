import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  IconArrowUpRight,
  IconCalendarEvent,
  IconCamera,
  IconCheck,
  IconChevronRight,
  IconEdit,
  IconExternalLink,
  IconListDetails,
  IconMapPin,
  IconMusic,
  IconPhoto,
  IconPlayerPlay,
  IconReceipt,
  IconRoute,
  IconSparkles,
  IconStarFilled,
  IconTicket,
  IconTrash,
  IconUsers,
  IconVideo,
} from "@tabler/icons-react";
import type { ClashSlot, Concert, EventMeta, TripExpense, UserSettings } from "../types";
import { getCityCoords, haversineKm, setlistSearchUrl, topEntry } from "../lib/geo";
import {
  type ConcertKind,
  getConcertKind,
  kindToLabel,
  saveConcertKindLocal,
} from "../lib/concertKind";
import {
  type ExtendedMediaItem,
  type VisibilityLevel,
  isVideoMedia,
  nextVisibility,
  normalizeVisibility,
} from "../lib/socialPhase3";
import { getSupabase, resolveSignedUrl } from "../lib/supabase";
import { COUNTRIES_LIST, mergeUniqueOptions } from "../lib/catalogs";
import { BottomSheet } from "./ui/BottomSheet";
import { KindToggle } from "./ui/SmoothControls";
import { VisibilityBadge, VisibilityPicker } from "./ui/VisibilityPicker";
import { ComboSelect } from "./ui/ComboSelect";
import { FriendOverlapBadge, matchPastFriends, useFriendsOverlap } from "./ui/FriendOverlapBadge";

export interface BulkEventUpdatePayload {
  event: string;
  rok: number | null;
  miejsce: string;
  miasto: string;
  kraj: string;
  z_kim: string;
  kind: ConcertKind;
}

interface SharedEventMediaItem {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url?: string;
  path?: string;
  url: string;
  media_type?: "image" | "video";
  visibility?: VisibilityLevel;
  added_at?: string;
}

interface EventsViewProps {
  allConcerts: Concert[];
  filteredConcerts: Concert[];
  eventsMeta: Record<string, EventMeta>;
  tripExpenses: TripExpense[];
  clashSlots?: ClashSlot[];
  crewCovers?: Record<string, string>;
  settings: UserSettings;
  cityCoords: Record<string, [number, number]>;
  isPublicView: boolean;
  focusedEventKey?: string | null;
  onClearFocusedEvent?: () => void;
  onQuickAddFromLineup: (eventKey: string, artist: string) => void;
  onUploadEventPhotos: (
    eventKey: string,
    files: File[],
    visibility?: VisibilityLevel
  ) => Promise<void>;
  onUpdateMediaVisibility?: (
    eventKey: string,
    idx: number,
    visibility: VisibilityLevel
  ) => Promise<void>;
  onUploadEventPoster: (eventKey: string, file: File) => Promise<void>;
  onRemovePoster: (eventKey: string) => Promise<void>;
  onRemovePhoto: (eventKey: string, idx: number) => Promise<void>;
  onUploadCrewCover?: (crewName: string, file: File) => Promise<void>;
  onRemoveCrewCover?: (crewName: string) => Promise<void>;
  onSaveLineup: (eventKey: string, lineup: string[]) => Promise<void>;
  onOpenSplitwise: (eventKey: string) => void;
  onSaveConcert?: (rec: Omit<Concert, "id">, id?: number) => Promise<void>;
  onBulkUpdateEvent?: (
    oldEventKey: string,
    concertsInEvent: Concert[],
    updates: BulkEventUpdatePayload
  ) => Promise<void>;
  onEditConcert: (c: Concert) => void;
  onOpenTicket?: (c: Concert) => void;
  onOpenConcertDetail?: (c: Concert) => void;
  onOpenLiveCamera?: (preset?: { eventKey?: string; artysta?: string; event?: string; miejsce?: string; miasto?: string; data?: string; rok?: number | null }) => void;
  onDeleteConcert: (id: number) => Promise<void>;
  onFilterByCrew: (crew: string) => void;
  onAddClashSlot?: (slot: ClashSlot) => void;
  onDeleteClashSlot?: (idx: number) => void;
}

export const EventsView: React.FC<EventsViewProps> = ({
  allConcerts,
  filteredConcerts,
  eventsMeta,
  tripExpenses,
  crewCovers = {},
  settings,
  cityCoords,
  isPublicView,
  focusedEventKey,
  onClearFocusedEvent,
  onQuickAddFromLineup,
  onUploadEventPhotos,
  onUpdateMediaVisibility,
  onUploadEventPoster,
  onRemovePoster,
  onRemovePhoto,
  onUploadCrewCover,
  onRemoveCrewCover,
  onSaveLineup,
  onOpenSplitwise,
  onSaveConcert,
  onBulkUpdateEvent,
  onEditConcert,
  onOpenTicket,
  onOpenConcertDetail,
  onOpenLiveCamera,
  onDeleteConcert,
  onFilterByCrew,
}) => {
  const [subTab, setSubTab] = useState<"cards" | "concerts" | "crew">("cards");
  const friendsOverlap = useFriendsOverlap(!isPublicView);

  const [eventKindFilter, setEventKindFilter] = useState<"all" | "festival" | "solo">("all");
  const [selectedEventKey, setSelectedEventKey] = useState<string>("");
  const [concertKindFilter, setConcertKindFilter] = useState<"all" | "festival" | "solo">("all");
  const [concertSort, setConcertSort] = useState<"newest" | "oldest" | "artist">("newest");

  const [savingKindId, setSavingKindId] = useState<number | null>(null);
  const [lineupEditKey, setLineupEditKey] = useState<string | null>(null);
  const [lineupText, setLineupText] = useState("");
  const [uploadVisibility, setUploadVisibility] = useState<VisibilityLevel>("friends");

  // Pełny podgląd i edycja wybranego eventu + Wspólna galeria
  const [openedEventKey, setOpenedEventKey] = useState<string | null>(null);
  const [editingEventMode, setEditingEventMode] = useState<boolean>(false);
  const [savingEventEdit, setSavingEventEdit] = useState<boolean>(false);
  const [eventMediaTab, setEventMediaTab] = useState<"mine" | "shared">("mine");
  const [sharedMedia, setSharedMedia] = useState<SharedEventMediaItem[]>([]);
  const [sharedMediaLoading, setSharedMediaLoading] = useState<boolean>(false);
  const [eventEditDraft, setEventEditDraft] = useState<{
    event: string;
    rok: string;
    miejsce: string;
    miasto: string;
    kraj: string;
    z_kim: string;
    kind: ConcertKind;
  } | null>(null);

  // Pełny podgląd Ekipy (ze zdjęciem w tle jak na FB)
  const [openedCrewName, setOpenedCrewName] = useState<string | null>(null);
  const [uploadingCrewCover, setUploadingCrewCover] = useState<boolean>(false);

  const [lightbox, setLightbox] = useState<{
    url: string;
    title: string;
    isVideo: boolean;
    eventKey?: string;
    photoIdx?: number;
    visibility?: VisibilityLevel;
  } | null>(null);

  const activeUploadKeyRef = useRef<string | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const posterInputRef = useRef<HTMLInputElement | null>(null);
  const crewCoverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focusedEventKey) return;
    setSubTab("cards");
    setEventKindFilter("all");
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`event-card-${focusedEventKey}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusedEventKey]);

  // Ładowanie Wspólnej galerii wydarzenia (znajomi, z którymi potwierdzono "Byliście razem")
  useEffect(() => {
    if (!openedEventKey || isPublicView) {
      setSharedMedia([]);
      return;
    }
    const sb = getSupabase();
    if (!sb) {
      setSharedMedia([]);
      return;
    }

    let cancelled = false;
    setSharedMediaLoading(true);
    setEventMediaTab("mine");

    (async () => {
      try {
        const { data, error } = await sb.rpc("get_shared_event_media", {
          p_event_key: openedEventKey,
        });
        if (cancelled || error || !Array.isArray(data)) {
          if (!cancelled) setSharedMedia([]);
          return;
        }
        const resolved: SharedEventMediaItem[] = [];
        for (const row of data) {
          let url = row.url || "";
          if (!url && row.path) {
            url = await resolveSignedUrl("event-media", row.path);
          }
          if (url) {
            resolved.push({ ...row, url });
          }
        }
        if (!cancelled) setSharedMedia(resolved);
      } finally {
        if (!cancelled) setSharedMediaLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [openedEventKey, isPublicView]);

  const countryOptions = useMemo(
    () =>
      mergeUniqueOptions(
        COUNTRIES_LIST,
        allConcerts.map((c) => c.kraj || "")
      ),
    [allConcerts]
  );

  const eventGroups = useMemo(() => {
    const map: Record<
      string,
      {
        key: string;
        rok: number;
        data: string;
        event: string;
        miasto: string;
        kraj: string;
        miejsce: string;
        crews: Set<string>;
        artists: string[];
        concerts: Concert[];
        sample: Concert;
        kind: ConcertKind;
      }
    > = {};
    filteredConcerts.forEach((c) => {
      const key = `${c.event || "Koncert"}|${c.rok || "?"}`;
      const cKind = getConcertKind(c, undefined, eventsMeta, allConcerts);
      if (!map[key]) {
        map[key] = {
          key,
          rok: c.rok || 0,
          data: c.data || "",
          event: c.event || "Koncert",
          miasto: c.miasto,
          kraj: c.kraj,
          miejsce: c.miejsce,
          crews: new Set(),
          artists: [],
          concerts: [],
          sample: c,
          kind: cKind,
        };
      } else if (cKind === "festival") {
        map[key].kind = "festival";
      }
      if (c.z_kim) map[key].crews.add(c.z_kim);
      map[key].artists.push(c.artysta);
      map[key].concerts.push(c);
    });
    return Object.values(map).sort((a, b) => (b.data || "").localeCompare(a.data || ""));
  }, [filteredConcerts, eventsMeta, allConcerts]);

  const visibleEventGroups = useMemo(() => {
    if (eventKindFilter === "all") return eventGroups;
    return eventGroups.filter((g) => g.kind === eventKindFilter);
  }, [eventGroups, eventKindFilter]);

  const visibleConcertsList = useMemo(() => {
    const list = filteredConcerts
      .filter(
        (c) => !selectedEventKey || `${c.event || "Koncert"}|${c.rok || "?"}` === selectedEventKey
      )
      .filter(
        (c) =>
          concertKindFilter === "all" ||
          getConcertKind(c, undefined, eventsMeta, allConcerts) === concertKindFilter
      );

    return [...list].sort((a, b) => {
      if (concertSort === "artist") {
        return (a.artysta || "").localeCompare(b.artysta || "", "pl");
      }
      const da = `${a.data || a.rok || ""} ${a.godzina || ""}`;
      const db = `${b.data || b.rok || ""} ${b.godzina || ""}`;
      return concertSort === "oldest" ? da.localeCompare(db) : db.localeCompare(da);
    });
  }, [filteredConcerts, selectedEventKey, concertKindFilter, concertSort, eventsMeta, allConcerts]);

  const openedGroup = useMemo(
    () => (openedEventKey ? eventGroups.find((g) => g.key === openedEventKey) || null : null),
    [openedEventKey, eventGroups]
  );

  const openEventDetails = (group: (typeof eventGroups)[number], startInEditMode = false) => {
    setOpenedEventKey(group.key);
    setEditingEventMode(startInEditMode);
    setEventEditDraft({
      event: group.event || "",
      rok: group.rok ? String(group.rok) : "",
      miejsce: group.miejsce || "",
      miasto: group.miasto || "",
      kraj: group.kraj || "Polska",
      z_kim: [...group.crews].join(", "),
      kind: group.kind,
    });
  };

  const handleSaveBulkEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openedGroup || !eventEditDraft) return;
    const cleanEvent = eventEditDraft.event.trim() || openedGroup.event;
    const parsedYear = parseInt(eventEditDraft.rok, 10) || openedGroup.rok || null;
    const payload: BulkEventUpdatePayload = {
      event: cleanEvent,
      rok: parsedYear,
      miejsce: eventEditDraft.miejsce.trim(),
      miasto: eventEditDraft.miasto.trim(),
      kraj: eventEditDraft.kraj.trim() || "Polska",
      z_kim: eventEditDraft.z_kim.trim(),
      kind: eventEditDraft.kind,
    };

    setSavingEventEdit(true);
    try {
      openedGroup.concerts.forEach((c) => {
        saveConcertKindLocal(
          { ...c, event: payload.event, rok: payload.rok, miasto: payload.miasto },
          payload.kind
        );
      });

      if (onBulkUpdateEvent) {
        await onBulkUpdateEvent(openedGroup.key, openedGroup.concerts, payload);
      } else if (onSaveConcert) {
        const kindLabel = kindToLabel(payload.kind);
        for (const c of openedGroup.concerts) {
          const { id, ...rest } = c;
          await onSaveConcert(
            {
              ...rest,
              event: payload.event,
              rok: payload.rok,
              miejsce: payload.miejsce,
              miasto: payload.miasto,
              kraj: payload.kraj,
              z_kim: payload.z_kim || rest.z_kim,
              podgatunek: kindLabel,
            },
            id
          );
        }
      }

      const nextKey = `${payload.event || "Koncert"}|${payload.rok || "?"}`;
      setOpenedEventKey(nextKey);
      setEditingEventMode(false);
    } finally {
      setSavingEventEdit(false);
    }
  };

  const crewProfiles = useMemo(() => {
    const home = settings.hometown_coords || [52.4064, 16.9252];
    const crews: Record<
      string,
      {
        name: string;
        count: number;
        events: Set<string>;
        genres: Record<string, number>;
        trips: Set<string>;
        concerts: Concert[];
        km: number;
      }
    > = {};
    allConcerts.forEach((c) => {
      const name = (c.z_kim || "").trim();
      if (!name) return;
      if (!crews[name]) {
        crews[name] = {
          name,
          count: 0,
          events: new Set(),
          genres: {},
          trips: new Set(),
          concerts: [],
          km: 0,
        };
      }
      crews[name].count++;
      crews[name].concerts.push(c);
      crews[name].events.add(`${c.event || "Koncert"}|${c.rok || "?"}`);
      if (c.gatunek) crews[name].genres[c.gatunek] = (crews[name].genres[c.gatunek] || 0) + 1;
      const coords = getCityCoords(c.miasto, cityCoords);
      const tk = `${c.rok}|${c.event}|${c.miasto}`;
      if (coords && !crews[name].trips.has(tk)) {
        crews[name].trips.add(tk);
        const d = haversineKm(home[0], home[1], coords[0], coords[1]);
        if (d > 15) crews[name].km += Math.round(d * 2);
      }
    });
    return Object.values(crews).sort((a, b) => b.count - a.count);
  }, [allConcerts, settings.hometown_coords, cityCoords]);

  const openedCrew = useMemo(
    () => (openedCrewName ? crewProfiles.find((cr) => cr.name === openedCrewName) || null : null),
    [openedCrewName, crewProfiles]
  );

  const getCoverForCrew = (name: string) =>
    crewCovers[name] || crewCovers[name.toLowerCase()] || "";

  const handleToggleRowKind = async (c: Concert) => {
    if (!onSaveConcert || savingKindId === c.id) return;
    setSavingKindId(c.id);
    try {
      const current = getConcertKind(c, undefined, eventsMeta, allConcerts);
      const nextKind: ConcertKind = current === "festival" ? "solo" : "festival";
      saveConcertKindLocal(c, nextKind);
      const { id, ...rest } = c;
      await onSaveConcert({ ...rest, podgatunek: kindToLabel(nextKind) }, id);
    } finally {
      setSavingKindId(null);
    }
  };

  const handleCycleMediaVis = async (
    eventKey: string,
    idx: number,
    current: VisibilityLevel,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    if (!onUpdateMediaVisibility) return;
    await onUpdateMediaVisibility(eventKey, idx, nextVisibility(current));
  };

  const openedMeta = openedGroup
    ? eventsMeta[openedGroup.key] || { poster: "", photos: [], lineup: [] }
    : null;
  const openedMedia = (openedMeta?.photos || []) as ExtendedMediaItem[];
  const openedUnseen = useMemo(() => {
    if (!openedGroup || !openedMeta) return [];
    const seen = new Set(openedGroup.artists.map((a) => a.toLowerCase()));
    return (openedMeta.lineup || []).filter((a) => !seen.has(a.toLowerCase()));
  }, [openedGroup, openedMeta]);

  return (
    <div className="space-y-4 pb-6">
      <input
        ref={mediaInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={async (e) => {
          const files = Array.from(e.target.files || []);
          if (files.length && activeUploadKeyRef.current) {
            await onUploadEventPhotos(activeUploadKeyRef.current, files, uploadVisibility);
          }
          e.target.value = "";
        }}
      />
      <input
        ref={posterInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f && activeUploadKeyRef.current) {
            await onUploadEventPoster(activeUploadKeyRef.current, f);
          }
          e.target.value = "";
        }}
      />
      <input
        ref={crewCoverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f || !openedCrewName || !onUploadCrewCover) return;
          setUploadingCrewCover(true);
          try {
            await onUploadCrewCover(openedCrewName, f);
          } finally {
            setUploadingCrewCover(false);
          }
        }}
      />

      {/* 1. Przełącznik 3 zakładek — zero przycinania tekstu "Koncerty" na telefonie */}
      {!isPublicView && (
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5">
          {(
            [
              { id: "cards", label: "Eventy", count: eventGroups.length, icon: <IconTicket size={15} /> },
              { id: "concerts", label: "Koncerty", count: filteredConcerts.length, icon: <IconMusic size={15} /> },
              { id: "crew", label: "Ekipa", count: crewProfiles.length, icon: <IconUsers size={15} /> },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-2 transition-all sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2.5 ${
                  active
                    ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)] shadow-sm"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                }`}
              >
                <div className="flex items-center gap-1 sm:contents">
                  <span className="shrink-0">{tab.icon}</span>
                  <span
                    className={`tabular-nums rounded-full px-1.5 py-0.5 font-mono text-[10px] sm:order-3 ${
                      active ? "bg-black/20 text-current" : "bg-[var(--surface-2)] text-[var(--text-muted)]"
                    }`}
                  >
                    {tab.count}
                  </span>
                </div>
                <span className="whitespace-nowrap text-[11px] font-bold sm:order-2 sm:text-xs">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {focusedEventKey && onClearFocusedEvent && (
        <div className="flex justify-end">
          <button type="button" onClick={onClearFocusedEvent} className="fl-btn !py-1 !text-xs">
            Wyczyść podświetlenie eventu ×
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* ZAKŁADKA 1: KARTY EVENTÓW                                            */}
      {/* =================================================================== */}
      {subTab === "cards" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
              {(
                [
                  { id: "all", label: `Wszystkie (${eventGroups.length})` },
                  {
                    id: "festival",
                    label: `Festiwale (${eventGroups.filter((g) => g.kind === "festival").length})`,
                  },
                  {
                    id: "solo",
                    label: `Solowe (${eventGroups.filter((g) => g.kind === "solo").length})`,
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setEventKindFilter(pill.id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                    eventKindFilter === pill.id
                      ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
            {!isPublicView && onOpenLiveCamera && (
              <button
                type="button"
                onClick={() => onOpenLiveCamera()}
                className="fl-btn fl-btn-primary !px-3 !py-1.5 !text-xs"
              >
                <IconCamera size={14} /> Aparat Live
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {visibleEventGroups.map((g) => {
              const meta = eventsMeta[g.key] || { poster: "", photos: [], lineup: [] };
              const mediaList = (meta.photos || []) as ExtendedMediaItem[];
              const fullL = meta.lineup || [];
              const isFocused = focusedEventKey === g.key;
              const isFest = g.kind === "festival";
              const expSum = tripExpenses
                .filter((x) => x.event_key === g.key)
                .reduce((s, x) => s + Number(x.amount_pln || 0), 0);
              const lineupPct = fullL.length
                ? Math.min(100, Math.round((g.artists.length / fullL.length) * 100))
                : 0;

              return (
                <article
                  id={`event-card-${g.key}`}
                  key={g.key}
                  onClick={() => openEventDetails(g, false)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && openEventDetails(g, false)}
                  className={`fl-surface group flex cursor-pointer flex-col justify-between gap-3.5 rounded-2xl border bg-[var(--surface)] p-4 transition-all hover:border-[var(--border-strong)] ${
                    isFocused
                      ? "border-[var(--accent)] ring-2 ring-[var(--accent)]"
                      : "border-[var(--border)]"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      {meta.poster ? (
                        <img
                          src={meta.poster}
                          alt={g.event}
                          className="h-14 w-11 shrink-0 rounded-xl border border-[var(--border)] object-cover"
                        />
                      ) : (
                        <div
                          className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl border ${
                            isFest
                              ? "border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]"
                              : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]"
                          }`}
                        >
                          {isFest ? <IconSparkles size={20} /> : <IconMusic size={20} />}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="break-words font-display text-base font-extrabold leading-tight group-hover:text-[var(--accent)]">
                            {g.event}
                          </h3>
                          <span className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[var(--accent)]">
                            {g.rok || "—"}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
                          <span className="inline-flex items-center gap-1 truncate">
                            <IconMapPin size={12} className="shrink-0" />
                            {g.miejsce ? `${g.miejsce} · ` : ""}
                            {g.miasto || "—"}
                          </span>
                          <span className="opacity-40">•</span>
                          <span className="text-[11px] font-medium">
                            {isFest ? "Festiwal" : "Solowy"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {!isPublicView && (
                      <FriendOverlapBadge
                        friends={matchPastFriends(friendsOverlap, g.event, g.rok)}
                        prefix="Byli też"
                      />
                    )}

                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                        <span className="shrink-0">
                          Artyści: <strong className="text-[var(--text)]">{g.artists.length}</strong>
                          {fullL.length > 0 ? ` / ${fullL.length}` : ""}
                        </span>
                        {g.crews.size > 0 && !isPublicView && (
                          <span className="truncate text-right">
                            z <strong className="text-[var(--text)]">{[...g.crews].join(", ")}</strong>
                          </span>
                        )}
                      </div>

                      {fullL.length > 0 && (
                        <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                          <div
                            className="h-full rounded-full bg-[var(--accent)]"
                            style={{ width: `${lineupPct}%` }}
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5">
                        {g.artists.slice(0, 5).map((a, i) => (
                          <span
                            key={`${a}-${i}`}
                            className="max-w-full truncate rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-semibold"
                          >
                            {a}
                          </span>
                        ))}
                        {g.artists.length > 5 && (
                          <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)]">
                            +{g.artists.length - 5}
                          </span>
                        )}
                      </div>
                    </div>

                    {mediaList.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        {mediaList.slice(0, 4).map((ph, idx) => {
                          const isVid = isVideoMedia(ph);
                          return (
                            <div
                              key={idx}
                              onClick={(e) => {
                                e.stopPropagation();
                                setLightbox({
                                  url: ph.url,
                                  title: `${g.event} • ${isVid ? "Film" : "Zdjęcie"} ${idx + 1}`,
                                  isVideo: isVid,
                                  eventKey: g.key,
                                  photoIdx: idx,
                                  visibility: normalizeVisibility(ph.visibility),
                                });
                              }}
                              className="relative h-12 w-12 overflow-hidden rounded-lg border border-[var(--border)] bg-black/40"
                            >
                              {isVid ? (
                                <>
                                  <video
                                    src={ph.url}
                                    muted
                                    playsInline
                                    preload="metadata"
                                    className="h-full w-full object-cover"
                                  />
                                  <span className="absolute inset-0 grid place-items-center bg-black/30 text-white">
                                    <IconPlayerPlay size={14} />
                                  </span>
                                </>
                              ) : (
                                <img src={ph.url} alt="" className="h-full w-full object-cover" />
                              )}
                            </div>
                          );
                        })}
                        {mediaList.length > 4 && (
                          <span className="grid h-12 w-12 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] font-mono text-xs font-bold text-[var(--text-muted)]">
                            +{mediaList.length - 4}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-[11px]">
                    <div className="flex items-center gap-2.5 text-[var(--text-muted)]">
                      {mediaList.length > 0 && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <IconPhoto size={13} /> {mediaList.length}
                        </span>
                      )}
                      {expSum > 0 && !isPublicView && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <IconReceipt size={13} /> {expSum} zł
                        </span>
                      )}
                      {mediaList.length === 0 && expSum === 0 && (
                        <span className="font-mono">{g.data || g.rok}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!isPublicView && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEventDetails(g, true);
                          }}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
                          title="Edytuj dane eventu"
                        >
                          Edytuj
                        </button>
                      )}
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--accent)]">
                        Szczegóły <IconChevronRight size={14} />
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ZAKŁADKA 2: BAZA KONCERTÓW                                           */}
      {/* =================================================================== */}
      {subTab === "concerts" && !isPublicView && (
        <div className="space-y-3">
          <div className="fl-surface space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1">
                {(
                  [
                    { id: "all", label: "Wszystkie" },
                    { id: "festival", label: "Festiwale" },
                    { id: "solo", label: "Solowe" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setConcertKindFilter(p.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                      concertKindFilter === p.id
                        ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                Wyników: <strong className="text-[var(--text)]">{visibleConcertsList.length}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_180px]">
              <select
                className="fl-input w-full text-xs"
                value={selectedEventKey}
                onChange={(e) => setSelectedEventKey(e.target.value)}
              >
                <option value="">Wszystkie eventy ({eventGroups.length})</option>
                {eventGroups.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.event} ({g.rok})
                  </option>
                ))}
              </select>

              <select
                className="fl-input w-full text-xs"
                value={concertSort}
                onChange={(e) => setConcertSort(e.target.value as "newest" | "oldest" | "artist")}
              >
                <option value="newest">Sortuj: Najnowsze</option>
                <option value="oldest">Sortuj: Najstarsze</option>
                <option value="artist">Sortuj: Artysta A–Z</option>
              </select>
            </div>
          </div>

          {visibleConcertsList.length === 0 ? (
            <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--text-muted)]">
              Brak koncertów dla wybranych kryteriów.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {visibleConcertsList.map((c) => {
                const kind = getConcertKind(c, undefined, eventsMeta, allConcerts);
                const isFest = kind === "festival";
                const vis = normalizeVisibility((c as any).visibility);
                const cur = ((c as any).waluta || "PLN").toUpperCase();

                return (
                  <div
                    key={c.id}
                    onClick={() => onOpenConcertDetail?.(c)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && onOpenConcertDetail?.(c)}
                    className="fl-surface group flex cursor-pointer flex-col justify-between gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 transition-colors hover:border-[var(--border-strong)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="truncate font-display text-sm font-extrabold group-hover:text-[var(--accent)]">
                            {c.artysta}
                          </h4>
                          {Number(c.ocena) > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-bold">
                              {c.ocena} <IconStarFilled size={10} className="text-amber-400" />
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                          {c.event || "Koncert"}
                          {c.scena ? ` • ${c.scena}` : ""}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!onSaveConcert || savingKindId === c.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleRowKind(c);
                        }}
                        title="Kliknij, aby przełączyć Solowy / Festiwal"
                        className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
                          isFest
                            ? "border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]"
                            : "border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        {isFest ? <IconSparkles size={10} /> : <IconMusic size={10} />}
                        {isFest ? "Festiwal" : "Solowy"}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <IconCalendarEvent size={12} />
                        {c.data || c.rok}
                        {c.godzina ? ` · ${c.godzina}` : ""}
                      </span>
                      {(c.miasto || c.miejsce) && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <IconMapPin size={12} />
                          {c.miejsce ? `${c.miejsce}, ` : ""}
                          {c.miasto}
                        </span>
                      )}
                      {c.cena !== "" && c.cena != null && (
                        <span className="font-mono font-semibold text-[var(--text)]">
                          {c.cena} {cur}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
                      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                        <span className="shrink-0 whitespace-nowrap">
                          <VisibilityBadge size="xs" value={vis} />
                        </span>
                        {c.z_kim && (
                          <span className="truncate text-[11px] text-[var(--text-muted)]">
                            z {c.z_kim}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {onOpenTicket && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenTicket(c);
                            }}
                            className="fl-btn !px-2 !py-1 !text-[10px]"
                            title="Bilet 3D"
                          >
                            <IconTicket size={12} /> 3D
                          </button>
                        )}
                        <a
                          href={setlistSearchUrl(c)}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="fl-btn !px-2 !py-1 !text-[10px]"
                        >
                          Setlist <IconExternalLink size={11} />
                        </a>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditConcert(c);
                          }}
                          className="fl-btn !p-1.5"
                          title="Edytuj koncert"
                        >
                          <IconEdit size={13} stroke={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteConcert(c.id);
                          }}
                          className="fl-btn fl-btn-danger !p-1.5"
                          title="Usuń koncert"
                        >
                          <IconTrash size={13} stroke={1.75} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* ZAKŁADKA 3: EKIPA (z cover photo w tle i pełnym podglądem po kliku) */}
      {/* =================================================================== */}
      {subTab === "crew" && !isPublicView && (
        <div className="space-y-3">
          {crewProfiles.length === 0 ? (
            <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--text-muted)]">
              Uzupełnij pole „Z kim?” przy swoich koncertach, aby zobaczyć profile swoich ekip.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
              {crewProfiles.map((cr) => {
                const favGenre = topEntry(cr.genres)[0] || "—";
                const expSum = tripExpenses
                  .filter((ex) => cr.events.has(ex.event_key))
                  .reduce((s, x) => s + Number(x.amount_pln || 0), 0);
                const coverUrl = getCoverForCrew(cr.name);
                const initials = cr.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0] || "")
                  .join("")
                  .toUpperCase();

                return (
                  <article
                    key={cr.name}
                    onClick={() => setOpenedCrewName(cr.name)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && setOpenedCrewName(cr.name)}
                    className="fl-surface group flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] transition-all hover:border-[var(--border-strong)]"
                  >
                    {/* Zdjęcie w tle ekipy (lub delikatny edytorski baner) */}
                    <div className="relative h-24 w-full overflow-hidden border-b border-[var(--border)] bg-[var(--surface-2)]">
                      {coverUrl ? (
                        <img
                          src={coverUrl}
                          alt={cr.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="otera-hero flex h-full w-full items-center justify-end px-4 opacity-80">
                          <span className="font-display text-3xl font-extrabold tracking-tight opacity-15">
                            {initials || "EK"}
                          </span>
                        </div>
                      )}
                      <span className="tabular-nums absolute right-2.5 top-2.5 rounded-full bg-black/65 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white backdrop-blur-sm">
                        {cr.count}×
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-3.5 p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="truncate font-display text-base font-extrabold group-hover:text-[var(--accent)]">
                            {cr.name}
                          </h4>
                          <IconChevronRight size={15} className="shrink-0 text-[var(--text-muted)]" />
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {cr.count} {cr.count === 1 ? "wspólny koncert" : "wspólnych koncertów"}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2">
                          <div className="tabular-nums font-display text-sm font-extrabold">
                            {cr.events.size}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">Eventy</div>
                        </div>
                        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2">
                          <div className="tabular-nums font-display text-sm font-extrabold">
                            {cr.km.toLocaleString("pl-PL")}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">km razem</div>
                        </div>
                        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2">
                          <div className="break-words font-display text-[11px] font-extrabold leading-tight">
                            {favGenre}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">Top gatunek</div>
                        </div>
                      </div>

                      {expSum > 0 && (
                        <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 px-3 py-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                            <IconRoute size={13} /> Wspólne rozliczenia
                          </span>
                          <strong className="tabular-nums font-mono">{expSum.toFixed(0)} PLN</strong>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SZUFLADA VAUL: PROFIL EKIPY ZE ZDJĘCIEM W TLE                        */}
      {/* =================================================================== */}
      <BottomSheet
        open={!!openedCrew}
        onOpenChange={(o) => !o && setOpenedCrewName(null)}
        title={openedCrew?.name || "Ekipa"}
        description={
          openedCrew
            ? `${openedCrew.count} wspólnych koncertów • ${openedCrew.events.size} wydarzeń • ${openedCrew.km.toLocaleString("pl-PL")} km`
            : ""
        }
        maxWidthClass="max-w-xl"
      >
        {openedCrew && (() => {
          const coverUrl = getCoverForCrew(openedCrew.name);
          const favGenre = topEntry(openedCrew.genres)[0] || "—";
          return (
            <div className="space-y-4 pb-6">
              {/* Zdjęcie w tle jak cover photo na FB */}
              <div onClick={() => onUploadCrewCover && crewCoverInputRef.current?.click()} className={`relative h-40 w-full overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)] sm:h-48 ${onUploadCrewCover ? "cursor-pointer" : ""}`}>
                {coverUrl ? (
                  <img
                    src={coverUrl}
                    alt={openedCrew.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="otera-hero flex h-full w-full flex-col items-center justify-center gap-1.5 text-center">
                    <IconCamera size={24} className="text-[var(--text-muted)]" />
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      Dodaj wspólne zdjęcie ekipy w tle
                    </span>
                  </div>
                )}

                {onUploadCrewCover && (
                  <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={uploadingCrewCover}
                      onClick={(e) => { e.stopPropagation(); crewCoverInputRef.current?.click(); }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md hover:bg-black/90"
                    >
                      <IconCamera size={14} />
                      {uploadingCrewCover
                        ? "Wysyłanie..."
                        : coverUrl
                        ? "Zmień zdjęcie w tle"
                        : "Dodaj zdjęcie w tle"}
                    </button>
                    {coverUrl && onRemoveCrewCover && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onRemoveCrewCover(openedCrew.name); }}
                        className="grid h-8 w-8 place-items-center rounded-full border border-white/20 bg-black/75 text-red-400 backdrop-blur-md hover:bg-black/90"
                        title="Usuń zdjęcie w tle"
                      >
                        <IconTrash size={14} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                  <div className="tabular-nums font-display text-lg font-extrabold">
                    {openedCrew.events.size}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">Eventy</div>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                  <div className="tabular-nums whitespace-nowrap font-display text-sm font-extrabold sm:text-base">
                    {openedCrew.km.toLocaleString("pl-PL")} km
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">Wspólny dystans</div>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                  <div className="break-words font-display text-xs font-extrabold leading-tight">
                    {favGenre}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">Top gatunek</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const n = openedCrew.name;
                  setOpenedCrewName(null);
                  onFilterByCrew(n);
                }}
                className="fl-btn fl-btn-primary w-full justify-center !text-xs"
              >
                Filtruj całą aplikację po ekipie „{openedCrew.name}” <IconArrowUpRight size={14} />
              </button>

              <div>
                <div className="mb-2 font-display text-xs font-bold text-[var(--text-muted)]">
                  Wspólna historia koncertowa ({openedCrew.concerts.length})
                </div>
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {[...openedCrew.concerts]
                    .sort((a, b) =>
                      String(b.data || b.rok || "").localeCompare(String(a.data || a.rok || ""))
                    )
                    .map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{c.artysta}</div>
                          <div className="truncate text-[11px] text-[var(--text-muted)]">
                            {c.event || "Koncert"} • {c.miasto}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                          {c.data || c.rok}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          );
        })()}
      </BottomSheet>

      {/* =================================================================== */}
      {/* SZUFLADA VAUL: PEŁNY PODGLĄD, WSPÓLNA GALERIA I EDYCJA EVENTU        */}
      {/* =================================================================== */}
      <BottomSheet
        open={!!openedGroup}
        onOpenChange={(o) => {
          if (!o) {
            setOpenedEventKey(null);
            setEditingEventMode(false);
          }
        }}
        title={openedGroup ? `${openedGroup.event} (${openedGroup.rok || "—"})` : "Wydarzenie"}
        description={
          openedGroup
            ? `${openedGroup.miejsce ? `${openedGroup.miejsce} • ` : ""}${openedGroup.miasto || "—"}, ${openedGroup.kraj}`
            : ""
        }
        maxWidthClass="max-w-2xl"
      >
        {openedGroup && openedMeta && (
          <div className="space-y-4 pb-6">
            <div className="flex flex-wrap items-center gap-1.5">
              {!isPublicView && (
                <>
                  <button
                    type="button"
                    onClick={() => setEditingEventMode((v) => !v)}
                    className={`fl-btn !px-3 !py-1.5 !text-xs ${editingEventMode ? "fl-btn-primary" : ""}`}
                  >
                    <IconEdit size={14} /> {editingEventMode ? "Zamknij edycję" : "Edytuj event"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      activeUploadKeyRef.current = openedGroup.key;
                      mediaInputRef.current?.click();
                    }}
                    className="fl-btn !px-3 !py-1.5 !text-xs"
                  >
                    <IconVideo size={14} /> + Zdjęcia / Filmy
                  </button>
                  {onOpenLiveCamera && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenedEventKey(null);
                        onOpenLiveCamera({
                          eventKey: openedGroup.key,
                          artysta: openedGroup.artists[0] || "",
                          event: openedGroup.event,
                          miejsce: openedGroup.miejsce,
                          miasto: openedGroup.miasto,
                          data: openedGroup.data,
                          rok: openedGroup.rok,
                        });
                      }}
                      className="fl-btn fl-btn-primary !px-3 !py-1.5 !text-xs"
                    >
                      <IconCamera size={14} /> <span>Aparat Live</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      activeUploadKeyRef.current = openedGroup.key;
                      posterInputRef.current?.click();
                    }}
                    className="fl-btn !px-3 !py-1.5 !text-xs"
                  >
                    + Plakat
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLineupEditKey(openedGroup.key);
                      setLineupText((openedMeta.lineup || []).join("\n"));
                    }}
                    className="fl-btn !px-3 !py-1.5 !text-xs"
                  >
                    <IconListDetails size={14} /> Line-up
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSplitwise(openedGroup.key)}
                    className="fl-btn !px-3 !py-1.5 !text-xs"
                  >
                    <IconReceipt size={14} /> Rozliczenie
                  </button>
                </>
              )}
              <a
                href={setlistSearchUrl(openedGroup.sample)}
                target="_blank"
                rel="noreferrer"
                className="fl-btn !px-3 !py-1.5 !text-xs"
              >
                Setlist.fm <IconExternalLink size={13} />
              </a>
            </div>

            {editingEventMode && eventEditDraft && !isPublicView && (
              <form
                onSubmit={handleSaveBulkEvent}
                className="space-y-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)] p-4"
              >
                <div className="text-xs font-semibold text-[var(--text)]">
                  Edycja całego wydarzenia (zaktualizuje wszystkie {openedGroup.concerts.length} koncerty)
                </div>

                <KindToggle
                  variant="cards"
                  value={eventEditDraft.kind}
                  onChange={(kind) => setEventEditDraft((d) => (d ? { ...d, kind } : d))}
                />

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                      Nazwa eventu / festiwalu *
                    </label>
                    <input
                      required
                      className="fl-input w-full text-xs"
                      value={eventEditDraft.event}
                      onChange={(e) =>
                        setEventEditDraft((d) => (d ? { ...d, event: e.target.value } : d))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Rok</label>
                    <input
                      type="number"
                      min={1990}
                      max={2100}
                      className="fl-input w-full text-xs"
                      value={eventEditDraft.rok}
                      onChange={(e) =>
                        setEventEditDraft((d) => (d ? { ...d, rok: e.target.value } : d))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                      Miejsce / Klub / Lotnisko
                    </label>
                    <input
                      className="fl-input w-full text-xs"
                      value={eventEditDraft.miejsce}
                      onChange={(e) =>
                        setEventEditDraft((d) => (d ? { ...d, miejsce: e.target.value } : d))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Miasto</label>
                    <input
                      className="fl-input w-full text-xs"
                      value={eventEditDraft.miasto}
                      onChange={(e) =>
                        setEventEditDraft((d) => (d ? { ...d, miasto: e.target.value } : d))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Kraj</label>
                    <ComboSelect
                      value={eventEditDraft.kraj}
                      onChange={(val) =>
                        setEventEditDraft((d) => (d ? { ...d, kraj: val } : d))
                      }
                      options={countryOptions}
                      placeholder="Wybierz kraj"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Ekipa (Z kim?)</label>
                    <input
                      className="fl-input w-full text-xs"
                      value={eventEditDraft.z_kim}
                      onChange={(e) =>
                        setEventEditDraft((d) => (d ? { ...d, z_kim: e.target.value } : d))
                      }
                      placeholder="np. Oliwki & Klopstegi"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingEventMode(false)}
                    className="fl-btn !text-xs"
                  >
                    Anuluj
                  </button>
                  <button
                    type="submit"
                    disabled={savingEventEdit}
                    className="fl-btn fl-btn-primary !text-xs"
                  >
                    <IconCheck size={14} />
                    {savingEventEdit ? "Zapisywanie..." : "Zapisz zmiany eventu"}
                  </button>
                </div>
              </form>
            )}

            {!isPublicView && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <VisibilityPicker
                  compact
                  label="Domyślna widoczność nowo dodawanych zdjęć i filmów:"
                  value={uploadVisibility}
                  onChange={setUploadVisibility}
                />
              </div>
            )}

            {/* Plakat */}
            {openedMeta.poster && (
              <div
                onClick={() =>
                  setLightbox({
                    url: openedMeta.poster!,
                    title: `Plakat: ${openedGroup.event}`,
                    isVideo: false,
                  })
                }
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5"
              >
                <img
                  src={openedMeta.poster}
                  alt={openedGroup.event}
                  className="h-16 w-12 rounded-lg object-cover"
                />
                <div className="flex-1 text-xs">
                  <div className="font-semibold">Plakat wydarzenia</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Kliknij, aby powiększyć</div>
                </div>
                {!isPublicView && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemovePoster(openedGroup.key);
                    }}
                    className="fl-btn fl-btn-danger !p-1.5"
                    title="Usuń plakat"
                  >
                    <IconTrash size={13} />
                  </button>
                )}
              </div>
            )}

            {/* Galeria: Moje media vs Wspólna galeria ze znajomymi */}
            <div className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setEventMediaTab("mine")}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      eventMediaTab === "mine"
                        ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    <IconPhoto size={12} /> Moje media ({openedMedia.length})
                  </button>
                  {!isPublicView && (
                    <button
                      type="button"
                      onClick={() => setEventMediaTab("shared")}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        eventMediaTab === "shared"
                          ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      <IconUsers size={12} /> Wspólna galeria ({sharedMedia.length})
                    </button>
                  )}
                </div>
              </div>

              {eventMediaTab === "mine" ? (
                openedMedia.length > 0 ? (
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {openedMedia.map((ph, idx) => {
                      const isVid = isVideoMedia(ph);
                      const vis = normalizeVisibility(ph.visibility);
                      return (
                        <div key={idx} className="flex flex-shrink-0 flex-col items-center gap-1">
                          <div
                            onClick={() =>
                              setLightbox({
                                url: ph.url,
                                title: `${openedGroup.event} • ${isVid ? "Film" : "Zdjęcie"} ${idx + 1}`,
                                isVideo: isVid,
                                eventKey: openedGroup.key,
                                photoIdx: idx,
                                visibility: vis,
                              })
                            }
                            className="relative h-20 w-20 cursor-pointer overflow-hidden rounded-xl border border-[var(--border)] bg-black/40"
                          >
                            {isVid ? (
                              <>
                                <video
                                  src={ph.url}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  className="h-full w-full object-cover"
                                />
                                <span className="absolute inset-0 grid place-items-center bg-black/30 text-white">
                                  <IconPlayerPlay size={20} />
                                </span>
                              </>
                            ) : (
                              <img src={ph.url} alt="" className="h-full w-full object-cover" />
                            )}

                            {!isPublicView && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemovePhoto(openedGroup.key, idx);
                                }}
                                className="absolute right-0.5 top-0.5 grid h-4 w-4 place-items-center rounded-full bg-red-500 text-[10px] text-white"
                                title="Usuń plik"
                              >
                                ×
                              </button>
                            )}
                          </div>

                          {!isPublicView && (
                            <VisibilityBadge
                              size="xs"
                              value={vis}
                              onClick={(e) => handleCycleMediaVis(openedGroup.key, idx, vis, e)}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="py-2 text-center text-[11px] text-[var(--text-muted)]">
                    Brak własnych zdjęć i filmów z tego wydarzenia.
                  </p>
                )
              ) : sharedMediaLoading ? (
                <p className="py-3 text-center text-[11px] text-[var(--text-muted)]">
                  Ładowanie wspólnej galerii...
                </p>
              ) : sharedMedia.length > 0 ? (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {sharedMedia.map((sm, idx) => {
                    const isVid = isVideoMedia(sm);
                    return (
                      <div key={`${sm.user_id}-${idx}`} className="flex flex-shrink-0 flex-col items-center gap-1">
                        <div
                          onClick={() =>
                            setLightbox({
                              url: sm.url,
                              title: `${openedGroup.event} • ${sm.display_name}`,
                              isVideo: isVid,
                            })
                          }
                          className="relative h-20 w-20 cursor-pointer overflow-hidden rounded-xl border border-[var(--border)] bg-black/40"
                        >
                          {isVid ? (
                            <>
                              <video
                                src={sm.url}
                                muted
                                playsInline
                                preload="metadata"
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute inset-0 grid place-items-center bg-black/30 text-white">
                                <IconPlayerPlay size={20} />
                              </span>
                            </>
                          ) : (
                            <img src={sm.url} alt="" className="h-full w-full object-cover" />
                          )}
                        </div>
                        <span className="max-w-[80px] truncate font-mono text-[10px] text-[var(--text-muted)]">
                          {sm.username ? `@${sm.username}` : sm.display_name}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="py-2 text-center text-[11px] text-[var(--text-muted)]">
                  Gdy potwierdzisz ze znajomym wspólny koncert („Byliście razem”), jego udostępnione zdjęcia i filmy z tego wydarzenia pojawią się tutaj automatycznie.
                </p>
              )}
            </div>

            {/* Lista wszystkich koncertów na tym wydarzeniu */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-display font-bold">
                  Koncerty na tym wydarzeniu ({openedGroup.concerts.length})
                </span>
                {!isPublicView && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenedEventKey(null);
                      onQuickAddFromLineup(openedGroup.key, "");
                    }}
                    className="font-semibold text-[var(--accent)] hover:underline"
                  >
                    + Dodaj artystę
                  </button>
                )}
              </div>
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {[...openedGroup.concerts]
                  .sort((a, b) =>
                    `${a.data || ""} ${a.godzina || ""}`.localeCompare(`${b.data || ""} ${b.godzina || ""}`)
                  )
                  .map((c) => (
                    <div
                      key={c.id}
                      onClick={() => {
                        setOpenedEventKey(null);
                        onOpenConcertDetail?.(c);
                      }}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <span className="truncate">{c.artysta}</span>
                          {Number(c.ocena) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px]">
                              {c.ocena} <IconStarFilled size={11} className="text-amber-400" />
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[11px] text-[var(--text-muted)]">
                          <span className="inline-flex items-center gap-1 font-mono">
                            <IconCalendarEvent size={12} /> {c.data || c.rok} {c.godzina}
                          </span>
                          {c.scena && (
                            <span className="inline-flex items-center gap-1">
                              <IconMapPin size={12} /> {c.scena}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {onOpenTicket && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenedEventKey(null);
                              onOpenTicket(c);
                            }}
                            className="fl-btn !px-2 !py-1 !text-[10px]"
                            title="Bilet 3D"
                          >
                            <IconTicket size={12} /> 3D
                          </button>
                        )}
                        <a
                          href={setlistSearchUrl(c)}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="fl-btn !px-2 !py-1 !text-[10px]"
                        >
                          Setlist
                        </a>
                        {!isPublicView && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenedEventKey(null);
                                onEditConcert(c);
                              }}
                              className="fl-btn !p-1.5"
                              title="Edytuj koncert"
                            >
                              <IconEdit size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteConcert(c.id);
                              }}
                              className="fl-btn fl-btn-danger !p-1.5"
                              title="Usuń koncert"
                            >
                              <IconTrash size={13} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {openedUnseen.length > 0 && !isPublicView && (
              <div>
                <div className="mb-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  Pozostali z line-upu (kliknij, aby dodać do widzianych)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {openedUnseen.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => {
                        setOpenedEventKey(null);
                        onQuickAddFromLineup(openedGroup.key, a);
                      }}
                      className="rounded-full border border-dashed border-[var(--border-strong)] px-2.5 py-1 text-[11px] text-[var(--text-muted)] hover:border-solid hover:text-[var(--text)]"
                    >
                      + {a}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Edytor Line-upu */}
      <BottomSheet
        open={!!lineupEditKey}
        onOpenChange={(o) => !o && setLineupEditKey(null)}
        title="Edytuj Line-up"
        description="Wpisz artystów — jeden w linii lub po przecinku"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3">
          <textarea
            rows={10}
            className="fl-input w-full font-mono text-xs"
            value={lineupText}
            onChange={(e) => setLineupText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLineupEditKey(null)} className="fl-btn">
              Anuluj
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!lineupEditKey) return;
                const list = [
                  ...new Set(
                    lineupText
                      .split(/[\n,;]+/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                  ),
                ];
                await onSaveLineup(lineupEditKey, list);
                setLineupEditKey(null);
              }}
              className="fl-btn fl-btn-primary"
            >
              Zapisz line-up
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Lightbox dla zdjęć i filmów + zmiana widoczności wybranego pliku */}
      <BottomSheet
        open={!!lightbox}
        onOpenChange={(o) => !o && setLightbox(null)}
        title={lightbox?.title || "Podgląd"}
        maxWidthClass="max-w-3xl"
      >
        {lightbox && (
          <div className="space-y-3">
            {lightbox.isVideo ? (
              <video
                src={lightbox.url}
                controls
                autoPlay
                playsInline
                className="mx-auto max-h-[65vh] w-full rounded-2xl bg-black object-contain"
              />
            ) : (
              <img
                src={lightbox.url}
                alt={lightbox.title}
                className="mx-auto max-h-[65vh] w-auto rounded-2xl object-contain"
              />
            )}

            {!isPublicView &&
              lightbox.eventKey &&
              lightbox.photoIdx !== undefined &&
              onUpdateMediaVisibility && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
                  <VisibilityPicker
                    compact
                    label="Kto może oglądać ten plik?"
                    value={lightbox.visibility || "public"}
                    onChange={async (nextVis) => {
                      await onUpdateMediaVisibility(lightbox.eventKey!, lightbox.photoIdx!, nextVis);
                      setLightbox((prev) => (prev ? { ...prev, visibility: nextVis } : null));
                    }}
                  />
                </div>
              )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
};