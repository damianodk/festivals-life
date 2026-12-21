import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  IconArrowUpRight,
  IconAward,
  IconCalendarEvent,
  IconCamera,
  IconCheck,
  IconClock,
  IconCrown,
  IconDots,
  IconFlame,
  IconHeart,
  IconLayoutGrid,
  IconList,
  IconMapPin,
  IconMessageCircle,
  IconMusic,
  IconPhoto,
  IconPlayerPlay,
  IconRefresh,
  IconSearch,
  IconSend,
  IconSettings,
  IconStarFilled,
  IconTicket,
  IconTrash,
  IconTrophy,
  IconUserCheck,
  IconUserMinus,
  IconUserPlus,
  IconUsers,
  IconVideo,
} from "@tabler/icons-react";
import type { ArtistMeta, Concert, EventMeta, PublicProfileSummary } from "../types";
import { getSupabase, resolveSignedUrl } from "../lib/supabase";
import {
  type ExtendedMediaItem,
  type VisibilityLevel,
  isVideoMedia,
  normalizeVisibility,
  requestConcertJoin,
} from "../lib/socialPhase3";
import { BottomSheet } from "./ui/BottomSheet";
import { SegmentedControl } from "./ui/SmoothControls";
import { VisibilityBadge, VisibilityPicker } from "./ui/VisibilityPicker";
import { Glass, GlassSpinner, GlassSwitch } from "./ui/LiquidGlass";
import { PassportCard } from "./PassportCard";

interface FriendsViewProps {
  isCloud: boolean;
  currentUserId: string;
  currentUsername: string;
  currentDisplayName: string;
  allConcerts: Concert[];
  followingList: PublicProfileSummary[];
  artistsMetaCache?: Record<string, ArtistMeta>;
  eventsMeta?: Record<string, EventMeta>;
  defaultVisibility?: VisibilityLevel;
  onSearchProfiles: (q: string) => Promise<PublicProfileSummary[]>;
  onFollow: (targetId: string) => Promise<void>;
  onUnfollow: (targetId: string) => Promise<void>;
  onOpenConcertMatch: (username: string) => Promise<void>;
  onOpenFriendshipCard?: (username: string) => void;
  onUploadEventPhotos?: (
    eventKey: string,
    files: File[],
    visibility?: VisibilityLevel
  ) => Promise<void>;
  onOpenLiveCamera?: (preset?: {
    eventKey?: string;
    artysta?: string;
    event?: string;
    miejsce?: string;
    miasto?: string;
    data?: string;
    rok?: number | null;
  }) => void;
  onOpenSettings: () => void;
}

type ReactionKey = "fire" | "heart" | "music";
type JoinStatus = "none" | "pending" | "accepted" | "declined";
type ProfileDrawerTab = "overview" | "concerts" | "media" | "passport";

interface ReactionSummary {
  reaction: ReactionKey;
  count: number;
  reacted_by_me: boolean;
}

interface CommentItem {
  id: number;
  user_id: string;
  username: string;
  display_name: string;
  body: string;
  created_at: string;
}

interface FeedItem {
  entry_type: "concert" | "upcoming";
  item_id: number;
  user_id: string;
  username: string;
  display_name: string;
  hometown?: string;
  avatar_url?: string;
  is_me?: boolean;
  artysta: string;
  event: string;
  rok: number | null;
  data: string | null;
  miasto: string;
  kraj: string;
  gatunek: string;
  ocena: number;
  visibility?: VisibilityLevel;
  my_join_status?: JoinStatus;
  companions?: string[];
  reactions?: ReactionSummary[];
  comments?: CommentItem[];
}

interface LeaderboardRow {
  user_id: string;
  username: string;
  display_name: string;
  hometown?: string;
  avatar_url?: string;
  is_me: boolean;
  concerts_count: number;
  artists_count: number;
  cities_count: number;
  countries_count: number;
  events_count: number;
}

interface FriendConcertItem extends Concert {
  visibility?: VisibilityLevel;
  my_join_status?: JoinStatus;
}

interface FriendSharedMedia extends ExtendedMediaItem {
  event_key: string;
}

interface LoadedFriendProfile {
  profile: {
    id: string;
    username: string;
    display_name: string;
    bio: string;
    hometown?: string;
    avatar_url?: string;
  };
  concerts: FriendConcertItem[];
  sharedMedia: FriendSharedMedia[];
}

interface EventGalleryPhoto {
  url: string;
  path?: string;
  media_type?: "image" | "video";
  ownerLabel: string;
  isMine?: boolean;
}

interface OpenedFriendEvent {
  eventKey: string;
  eventName: string;
  rok: number | null;
  data: string;
  miasto: string;
  kraj: string;
  miejsce: string;
  ownerUserId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  ownerAvatarUrl?: string;
  isMe: boolean;
  isUpcoming?: boolean;
  primaryConcertId?: number;
  primaryArtist: string;
  primaryJoinStatus?: JoinStatus;
  posterUrl: string;
  concerts: FriendConcertItem[];
  remoteMedia: EventGalleryPhoto[];
}

interface JoinDialogTarget {
  concertId: number;
  artysta: string;
  event: string;
  ownerLabel: string;
}

const ForwardArrowIcon = () => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M15 14l5-5-5-5" />
    <path d="M4 20v-7a4 4 0 0 1 4-4h12" />
  </svg>
);

function formatFeedMetaDate(data?: string | null, rok?: number | null): string {
  if (data) {
    const parsed = new Date(data);
    if (!Number.isNaN(parsed.getTime())) {
      const diffDays = Math.round((Date.now() - parsed.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays === 0) return "dzisiaj";
      if (diffDays === 1) return "wczoraj";
      if (diffDays > 1 && diffDays <= 14) return `${diffDays} dni temu`;
      if (diffDays < 0 && diffDays >= -30) return `za ${Math.abs(diffDays)} dni`;
      return parsed.toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" });
    }
    return data;
  }
  return rok ? String(rok) : "";
}

export const FriendsView: React.FC<FriendsViewProps> = ({
  isCloud,
  currentUserId,
  currentUsername,
  currentDisplayName,
  allConcerts,
  followingList,
  artistsMetaCache = {},
  eventsMeta = {},
  defaultVisibility = "friends",
  onSearchProfiles,
  onFollow,
  onUnfollow,
  onOpenConcertMatch,
  onOpenFriendshipCard,
  onUploadEventPhotos,
  onOpenLiveCamera,
  onOpenSettings,
}) => {
  const [subTab, setSubTab] = useState<"feed" | "profiles" | "leaderboard">("feed");

  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [submittingCommentKey, setSubmittingCommentKey] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PublicProfileSummary[]>([]);
  const [searching, setSearching] = useState(false);

  const currentYear = new Date().getFullYear();
  const [lbYear, setLbYear] = useState<number | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [lbLoading, setLbLoading] = useState(false);

  const [previewProfile, setPreviewProfile] = useState<LoadedFriendProfile | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [profileTab, setProfileTab] = useState<ProfileDrawerTab>("overview");
  const [profileConcertQuery, setProfileConcertQuery] = useState("");

  // Pełny podgląd wydarzenia znajomego + galeria + dodawanie zdjęć
  const [openedEvent, setOpenedEvent] = useState<OpenedFriendEvent | null>(null);
  const [eventLoading, setEventLoading] = useState(false);
  const [eventUploadVis, setEventUploadVis] = useState<VisibilityLevel>(
    defaultVisibility === "private" ? "friends" : defaultVisibility
  );
  const [uploadingEventMedia, setUploadingEventMedia] = useState(false);
  const friendEventMediaInputRef = useRef<HTMLInputElement | null>(null);

  const [mediaLightbox, setMediaLightbox] = useState<{
    url: string;
    title: string;
    isVideo: boolean;
  } | null>(null);

  const [joinTarget, setJoinTarget] = useState<JoinDialogTarget | null>(null);
  const [joinWithOwner, setJoinWithOwner] = useState(true);
  const [joinVisibility, setJoinVisibility] = useState<VisibilityLevel>("public");
  const [sendingJoin, setSendingJoin] = useState(false);

  const followingIds = useMemo(() => new Set(followingList.map((f) => f.id)), [followingList]);

  const loadFeed = useCallback(async () => {
    const sb = getSupabase();
    if (!isCloud || !sb) return;
    setFeedLoading(true);
    try {
      const { data, error } = await sb.rpc("get_friends_feed", { p_limit: 40 });
      if (!error && Array.isArray(data)) {
        setFeed(data as FeedItem[]);
      }
    } finally {
      setFeedLoading(false);
    }
  }, [isCloud]);

  const loadLeaderboard = useCallback(
    async (year: number | null) => {
      const sb = getSupabase();
      if (!isCloud || !sb) return;
      setLbLoading(true);
      try {
        const { data, error } = await sb.rpc("get_friends_leaderboard", { p_year: year });
        if (!error && Array.isArray(data)) {
          setLeaderboard(data as LeaderboardRow[]);
        }
      } finally {
        setLbLoading(false);
      }
    },
    [isCloud]
  );

  useEffect(() => {
    if (subTab === "feed") loadFeed();
    if (subTab === "leaderboard") loadLeaderboard(lbYear);
  }, [subTab, lbYear, followingList.length, loadFeed, loadLeaderboard]);

  const handleFollowWrap = async (targetId: string) => {
    await onFollow(targetId);
    window.dispatchEvent(new Event("festlife:follows-updated"));
  };

  const handleUnfollowWrap = async (targetId: string) => {
    await onUnfollow(targetId);
    window.dispatchEvent(new Event("festlife:follows-updated"));
  };

  // Otwieranie pełnej strony wydarzenia znajomego (lub własnego z tablicy) wraz ze zdjęciami
  const openFriendEventDetail = useCallback(
    async (params: {
      ownerUserId: string;
      ownerUsername: string;
      ownerDisplayName: string;
      ownerAvatarUrl?: string;
      isMe: boolean;
      eventName: string;
      rok: number | null;
      data?: string | null;
      miasto?: string;
      kraj?: string;
      miejsce?: string;
      artist: string;
      concertId?: number;
      joinStatus?: JoinStatus;
      isUpcoming?: boolean;
    }) => {
      const cleanEvent = (params.eventName || "").trim() || "Koncert";
      const yr = params.rok || (params.data ? parseInt(params.data.slice(0, 4), 10) || null : null);
      const eventKey = `${cleanEvent}|${yr || "?"}`;

      setOpenedEvent({
        eventKey,
        eventName: cleanEvent === "Koncert" ? params.artist || "Koncert" : cleanEvent,
        rok: yr,
        data: params.data || "",
        miasto: params.miasto || "",
        kraj: params.kraj || "",
        miejsce: params.miejsce || "",
        ownerUserId: params.ownerUserId,
        ownerUsername: params.ownerUsername,
        ownerDisplayName: params.ownerDisplayName || (params.ownerUsername ? `@${params.ownerUsername}` : "Użytkownik"),
        ownerAvatarUrl: params.ownerAvatarUrl,
        isMe: params.isMe,
        isUpcoming: params.isUpcoming,
        primaryConcertId: params.concertId,
        primaryArtist: params.artist,
        primaryJoinStatus: params.joinStatus,
        posterUrl: "",
        concerts: [],
        remoteMedia: [],
      });
      setEventLoading(true);

      try {
        let matchedConcerts: FriendConcertItem[] = [];
        let posterUrl = "";
        const remoteMedia: EventGalleryPhoto[] = [];

        const sb = getSupabase();

        if (params.isMe) {
          matchedConcerts = allConcerts.filter((c) => {
            const k = `${(c.event || "").trim() || "Koncert"}|${c.rok || "?"}`;
            if (cleanEvent !== "Koncert") return k.toLowerCase() === eventKey.toLowerCase();
            return c.id === params.concertId;
          });
          const myMeta = eventsMeta[eventKey];
          if (myMeta?.poster) posterUrl = myMeta.poster;
        } else if (sb && params.ownerUsername) {
          const { data } = await sb.rpc("get_public_profile", {
            p_username: params.ownerUsername,
          });
          if (data) {
            const friendConcerts = (data.concerts || []) as FriendConcertItem[];
            matchedConcerts = friendConcerts.filter((c) => {
              const k = `${(c.event || "").trim() || "Koncert"}|${c.rok || "?"}`;
              if (cleanEvent !== "Koncert") return k.toLowerCase() === eventKey.toLowerCase();
              return (
                c.id === params.concertId ||
                ((c.artysta || "").toLowerCase() === (params.artist || "").toLowerCase() &&
                  (c.rok || null) === yr)
              );
            });

            const rawMediaList = Array.isArray(data.events_media) ? data.events_media : [];
            const em = rawMediaList.find(
              (row: any) => String(row.event_key || "").toLowerCase() === eventKey.toLowerCase()
            );
            if (em) {
              if (em.poster_path) {
                posterUrl = await resolveSignedUrl("event-media", em.poster_path);
              }
              const photos = Array.isArray(em.photos) ? em.photos : [];
              for (const ph of photos) {
                let url = ph.url || "";
                if (!url && ph.path) {
                  url = await resolveSignedUrl("event-media", ph.path);
                }
                if (url) {
                  remoteMedia.push({
                    url,
                    path: ph.path,
                    media_type: isVideoMedia(ph) ? "video" : "image",
                    ownerLabel: params.ownerUsername
                      ? `@${params.ownerUsername}`
                      : params.ownerDisplayName,
                  });
                }
              }
            }
          }
        }

        // Dołącz zdjęcia ze wspólnej galerii (potwierdzeni znajomi z tego wydarzenia)
        if (sb) {
          const { data: sharedRows } = await sb.rpc("get_shared_event_media", {
            p_event_key: eventKey,
          });
          if (Array.isArray(sharedRows)) {
            for (const row of sharedRows) {
              let url = row.url || "";
              if (!url && row.path) {
                url = await resolveSignedUrl("event-media", row.path);
              }
              if (url) {
                remoteMedia.push({
                  url,
                  path: row.path,
                  media_type: isVideoMedia(row) ? "video" : "image",
                  ownerLabel: row.username ? `@${row.username}` : row.display_name || "Znajomy",
                  isMine: row.user_id === currentUserId,
                });
              }
            }
          }
        }

        const firstSample = matchedConcerts[0];
        setOpenedEvent((prev) =>
          prev && prev.eventKey === eventKey
            ? {
                ...prev,
                data: prev.data || firstSample?.data || "",
                miasto: prev.miasto || firstSample?.miasto || "",
                kraj: prev.kraj || firstSample?.kraj || "",
                miejsce: prev.miejsce || firstSample?.miejsce || "",
                posterUrl,
                concerts: matchedConcerts,
                remoteMedia,
              }
            : prev
        );
      } finally {
        setEventLoading(false);
      }
    },
    [allConcerts, currentUserId, eventsMeta]
  );

  // Połączona galeria otwartego wydarzenia (zdjęcia znajomego + wspólne + moje świeżo dodane)
  const openedEventGallery = useMemo<EventGalleryPhoto[]>(() => {
    if (!openedEvent) return [];
    const seen = new Set<string>();
    const combined: EventGalleryPhoto[] = [];

    const addUnique = (item: EventGalleryPhoto) => {
      const key = item.path || item.url;
      if (!key || seen.has(key)) return;
      seen.add(key);
      combined.push(item);
    };

    // Najpierw moje zdjęcia z tego eventKey (żeby nowo dodane od razu były widoczne)
    const myLocalMeta = eventsMeta[openedEvent.eventKey];
    const myPhotos = (myLocalMeta?.photos || []) as ExtendedMediaItem[];
    for (const ph of myPhotos) {
      if (!ph.url) continue;
      addUnique({
        url: ph.url,
        path: ph.path,
        media_type: isVideoMedia(ph) ? "video" : "image",
        ownerLabel: "Ty",
        isMine: true,
      });
    }

    for (const rm of openedEvent.remoteMedia) {
      addUnique(rm);
    }

    return combined;
  }, [openedEvent, eventsMeta]);

  const handleSubmitJoinRequest = async () => {
    if (!joinTarget) return;
    setSendingJoin(true);
    try {
      await requestConcertJoin(joinTarget.concertId, joinWithOwner, joinVisibility);
      toast.success("Wysłano prośbę o dodanie koncertu do Twojego profilu!");

      setFeed((prev) =>
        prev.map((row) =>
          row.entry_type === "concert" && row.item_id === joinTarget.concertId
            ? { ...row, my_join_status: "pending" }
            : row
        )
      );
      setPreviewProfile((prev) =>
        prev
          ? {
              ...prev,
              concerts: prev.concerts.map((c) =>
                c.id === joinTarget.concertId ? { ...c, my_join_status: "pending" } : c
              ),
            }
          : null
      );
      setOpenedEvent((prev) =>
        prev
          ? {
              ...prev,
              primaryJoinStatus:
                prev.primaryConcertId === joinTarget.concertId ? "pending" : prev.primaryJoinStatus,
              concerts: prev.concerts.map((c) =>
                c.id === joinTarget.concertId ? { ...c, my_join_status: "pending" } : c
              ),
            }
          : null
      );
      setJoinTarget(null);
    } catch (err: any) {
      toast.error(err?.message || "Nie udało się wysłać prośby.");
    } finally {
      setSendingJoin(false);
    }
  };

  const handleToggleReaction = async (item: FeedItem, reaction: ReactionKey) => {
    const sb = getSupabase();
    if (!sb || !currentUserId) return;

    const existing = (item.reactions || []).find((r) => r.reaction === reaction);
    const alreadyReacted = !!existing?.reacted_by_me;

    setFeed((prev) =>
      prev.map((row) => {
        if (row.entry_type !== item.entry_type || row.item_id !== item.item_id) return row;
        const list = [...(row.reactions || [])];
        const idx = list.findIndex((r) => r.reaction === reaction);
        if (alreadyReacted) {
          if (idx >= 0) {
            const nextCount = list[idx].count - 1;
            if (nextCount <= 0) list.splice(idx, 1);
            else list[idx] = { ...list[idx], count: nextCount, reacted_by_me: false };
          }
        } else {
          if (idx >= 0) {
            list[idx] = { ...list[idx], count: list[idx].count + 1, reacted_by_me: true };
          } else {
            list.push({ reaction, count: 1, reacted_by_me: true });
          }
        }
        return { ...row, reactions: list };
      })
    );

    if (alreadyReacted) {
      const { error } = await sb
        .from("concert_reactions")
        .delete()
        .eq("target_type", item.entry_type)
        .eq("target_id", item.item_id)
        .eq("user_id", currentUserId)
        .eq("reaction", reaction);
      if (error) {
        toast.error("Nie udało się zaktualizować polubienia.");
        loadFeed();
      }
    } else {
      const { error } = await sb.from("concert_reactions").insert({
        target_type: item.entry_type,
        target_id: item.item_id,
        user_id: currentUserId,
        reaction,
      });
      if (error) {
        toast.error("Nie udało się zapisać polubienia.");
        loadFeed();
      }
    }
  };

  const handleAddComment = async (item: FeedItem, cardKey: string) => {
    const sb = getSupabase();
    const text = (commentDrafts[cardKey] || "").trim();
    if (!sb || !currentUserId || !text) return;

    setSubmittingCommentKey(cardKey);
    try {
      const { data, error } = await sb
        .from("concert_comments")
        .insert({
          target_type: item.entry_type,
          target_id: item.item_id,
          user_id: currentUserId,
          body: text,
        })
        .select()
        .single();

      if (error) {
        toast.error("Nie udało się dodać komentarza: " + error.message);
        return;
      }

      const newComment: CommentItem = {
        id: data.id,
        user_id: currentUserId,
        username: currentUsername,
        display_name: currentDisplayName || (currentUsername ? `@${currentUsername}` : "Ty"),
        body: text,
        created_at: data.created_at || new Date().toISOString(),
      };

      setFeed((prev) =>
        prev.map((row) =>
          row.entry_type === item.entry_type && row.item_id === item.item_id
            ? { ...row, comments: [...(row.comments || []), newComment] }
            : row
        )
      );
      setCommentDrafts((prev) => ({ ...prev, [cardKey]: "" }));
    } finally {
      setSubmittingCommentKey(null);
    }
  };

  const handleDeleteComment = async (item: FeedItem, commentId: number) => {
    const sb = getSupabase();
    if (!sb) return;
    setFeed((prev) =>
      prev.map((row) =>
        row.entry_type === item.entry_type && row.item_id === item.item_id
          ? { ...row, comments: (row.comments || []).filter((c) => c.id !== commentId) }
          : row
      )
    );
    await sb.from("concert_comments").delete().eq("id", commentId);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    try {
      const rows = await onSearchProfiles(q);
      setSearchResults(rows);
      if (!rows.length) toast.info("Nie znaleziono publicznych profili dla tej frazy.");
    } finally {
      setSearching(false);
    }
  };

  const openFriendDrawer = async (username: string) => {
    const sb = getSupabase();
    if (!sb || !username) return;
    setPreviewLoading(true);
    setProfileTab("overview");
    setProfileConcertQuery("");
    try {
      const { data, error } = await sb.rpc("get_public_profile", { p_username: username });
      if (error || !data?.profile) {
        toast.error(`Nie udało się załadować profilu @${username}`);
        return;
      }

      const sharedMedia: FriendSharedMedia[] = [];
      const rawMediaList = Array.isArray(data.events_media) ? data.events_media : [];
      for (const em of rawMediaList) {
        const photos = Array.isArray(em.photos) ? em.photos : [];
        for (const ph of photos) {
          let resolvedUrl = ph.url || "";
          if (!resolvedUrl && ph.path) {
            resolvedUrl = await resolveSignedUrl("event-media", ph.path);
          }
          if (resolvedUrl) {
            sharedMedia.push({
              ...ph,
              url: resolvedUrl,
              event_key: em.event_key || "Wydarzenie",
            });
          }
          if (sharedMedia.length >= 36) break;
        }
        if (sharedMedia.length >= 36) break;
      }

      setPreviewProfile({
        profile: data.profile,
        concerts: (data.concerts || []) as FriendConcertItem[],
        sharedMedia,
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const previewStats = useMemo(() => {
    if (!previewProfile) return null;
    const list = previewProfile.concerts;
    const artists = new Map<string, number>();
    const cities = new Map<string, number>();
    const countries = new Set<string>();
    list.forEach((c) => {
      if (c.artysta) artists.set(c.artysta, (artists.get(c.artysta) || 0) + 1);
      if (c.miasto) cities.set(c.miasto, (cities.get(c.miasto) || 0) + 1);
      if (c.kraj) countries.add(c.kraj.toLowerCase());
    });
    const topArtists = Array.from(artists.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const topCities = Array.from(cities.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const sortedConcerts = [...list].sort((a, b) =>
      String(b.data || b.rok || "").localeCompare(String(a.data || a.rok || ""))
    );
    return {
      total: list.length,
      uniqueArtists: artists.size,
      uniqueCities: cities.size,
      uniqueCountries: countries.size,
      topArtists,
      topCities,
      sortedConcerts,
    };
  }, [previewProfile]);

  const filteredProfileConcerts = useMemo(() => {
    if (!previewStats) return [];
    const q = profileConcertQuery.trim().toLowerCase();
    if (!q) return previewStats.sortedConcerts;
    return previewStats.sortedConcerts.filter((c) =>
      `${c.artysta} ${c.event} ${c.miasto} ${c.kraj} ${c.data || c.rok}`
        .toLowerCase()
        .includes(q)
    );
  }, [previewStats, profileConcertQuery]);

  const renderJoinButton = (
    concertId: number,
    artysta: string,
    event: string,
    ownerLabel: string,
    status: JoinStatus | undefined
  ) => {
    if (status === "accepted") {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-500">
          <IconCheck size={12} /> Byliście razem
        </span>
      );
    }
    if (status === "pending") {
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]">
          <IconClock size={12} /> Prośba wysłana
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setJoinWithOwner(true);
          setJoinVisibility("public");
          setJoinTarget({ concertId, artysta, event, ownerLabel });
        }}
        className="fl-btn shrink-0 !px-2.5 !py-1 !text-[11px]"
        title="Poproś o dodanie tego koncertu do swojego profilu"
      >
        <IconUserPlus size={12} /> Też byłem
      </button>
    );
  };

  if (!isCloud) {
    return (
      <Glass variant="regular" className="rounded-3xl p-6 text-center">
        <IconUsers size={34} className="mx-auto text-[var(--accent)]" />
        <h2 className="mt-3 font-display text-lg font-bold">Społeczność wymaga konta w chmurze</h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-muted)]">
          Zaloguj się przez Supabase, aby obserwować znajomych, reagować na ich koncerty i łączyć wspólne wyjazdy.
        </p>
      </Glass>
    );
  }

  return (
    <div className="space-y-4 pb-8">
      <input
        ref={friendEventMediaInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={async (e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = "";
          if (!files.length || !openedEvent || !onUploadEventPhotos) return;
          setUploadingEventMedia(true);
          try {
            await onUploadEventPhotos(openedEvent.eventKey, files, eventUploadVis);
          } finally {
            setUploadingEventMedia(false);
          }
        }}
      />

      {/* Górny pasek sekcji Explore */}
      <Glass variant="regular" className="flex flex-wrap items-center justify-between gap-3 rounded-3xl px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-extrabold tracking-tight">Explore & Znajomi</h2>
          <p className="truncate text-xs text-[var(--text-muted)]">
            Obserwujesz <strong className="text-[var(--text)]">{followingList.length}</strong>{" "}
            {followingList.length === 1 ? "osobę" : "osób"}
            {currentUsername ? ` • @${currentUsername}` : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="fl-btn shrink-0 !text-xs"
          title="Ustawienia mojego profilu, Finanse, Paszport"
        >
          <IconSettings size={15} stroke={1.75} />
          Mój profil
        </button>
      </Glass>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          layoutGroup="friends-subtabs"
          value={subTab}
          onChange={(val) => setSubTab(val as "feed" | "profiles" | "leaderboard")}
          options={[
            { id: "feed", label: "Tablica" },
            { id: "profiles", label: `Znajomi (${followingList.length})` },
            { id: "leaderboard", label: "Ranking" },
          ]}
        />

        {subTab === "feed" && (
          <button
            type="button"
            onClick={loadFeed}
            disabled={feedLoading}
            className="fl-btn !px-3 !py-1.5 !text-xs"
          >
            <IconRefresh size={14} className={feedLoading ? "animate-spin" : ""} /> Odśwież
          </button>
        )}
      </div>

      {/* =================================================================== */}
      {/* 1. TABLICA W STYLU EXPLORE (kliknięcie karty otwiera cały event!)    */}
      {/* =================================================================== */}
      {subTab === "feed" && (
        <div className="mx-auto max-w-xl space-y-5">
          {followingList.length === 0 && (
            <Glass
              variant="clear"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs"
            >
              <span className="text-[var(--text-muted)]">
                Zaobserwuj znajomych, aby na tablicy pojawiały się ich koncerty i wspólne wyjazdy.
              </span>
              <button
                type="button"
                onClick={() => setSubTab("profiles")}
                className="fl-btn fl-btn-primary shrink-0 !px-3 !py-1 !text-xs"
              >
                <IconSearch size={13} /> Znajdź znajomych
              </button>
            </Glass>
          )}

          {feedLoading && feed.length === 0 ? (
            <Glass variant="regular" className="flex flex-col items-center gap-3 rounded-3xl p-10 text-xs text-[var(--text-muted)]">
              <GlassSpinner size="md" />
              <span>Ładowanie tablicy...</span>
            </Glass>
          ) : feed.length === 0 ? (
            <Glass variant="regular" className="rounded-3xl p-10 text-center">
              <IconFlame size={30} className="mx-auto text-[var(--accent)]" />
              <h3 className="mt-2 font-display text-base font-bold">Brak wpisów na tablicy</h3>
              <p className="mx-auto mt-1 max-w-sm text-xs text-[var(--text-muted)]">
                Dodaj pierwszy koncert albo zaobserwuj znajomych, aby zobaczyć ich aktywność.
              </p>
            </Glass>
          ) : (
            feed.map((item) => {
              const cardKey = `${item.entry_type}-${item.user_id}-${item.item_id}`;
              const isUpcoming = item.entry_type === "upcoming";
              const comments = item.comments || [];
              const companions = item.companions || [];
              const commentsExpanded = !!openComments[cardKey];
              const vis = normalizeVisibility(item.visibility);

              const heartEntry = (item.reactions || []).find((r) => r.reaction === "heart");
              const totalLikes = (item.reactions || []).reduce((acc, r) => acc + r.count, 0);
              const likedByMe = !!heartEntry?.reacted_by_me;

              const artistMeta = artistsMetaCache[(item.artysta || "").trim().toLowerCase()];
              const coverImg = artistMeta?.image_url || "";
              const dateLabel = formatFeedMetaDate(item.data, item.rok);

              const captionText = isUpcoming
                ? `W planach koncert ${item.artysta}${item.event ? ` (${item.event})` : ""}${
                    item.miasto ? ` w mieście ${item.miasto}` : ""
                  }.`
                : companions.length > 0
                ? `${item.artysta}${item.event ? ` podczas ${item.event}` : ""} — razem z ${companions.join(", ")}.`
                : `${item.artysta}${item.event ? ` na ${item.event}` : ""}${
                    item.gatunek ? ` · ${item.gatunek}` : ""
                  }.`;

              const openThisEvent = () =>
                openFriendEventDetail({
                  ownerUserId: item.user_id,
                  ownerUsername: item.username,
                  ownerDisplayName: item.display_name,
                  ownerAvatarUrl: item.avatar_url,
                  isMe: Boolean(item.is_me),
                  eventName: item.event,
                  rok: item.rok,
                  data: item.data,
                  miasto: item.miasto,
                  kraj: item.kraj,
                  artist: item.artysta,
                  concertId: item.entry_type === "concert" ? item.item_id : undefined,
                  joinStatus: item.my_join_status,
                  isUpcoming,
                });

              return (
                <article
                  key={cardKey}
                  className="space-y-3 border-b border-[var(--border)] pb-5 last:border-b-0"
                >
                  {/* Wiersz autora */}
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <button
                      type="button"
                      disabled={item.is_me || !item.username}
                      onClick={() => !item.is_me && item.username && openFriendDrawer(item.username)}
                      className="flex min-w-0 items-center gap-2.5 text-left"
                    >
                      <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--lg-border-strong,var(--border-strong))] bg-[var(--surface-2)] font-display text-xs font-extrabold">
                        {item.avatar_url ? (
                          <img src={item.avatar_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          (item.display_name || item.username || "FL").slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span
                          className={`truncate text-sm font-bold ${
                            !item.is_me && item.username ? "hover:underline" : ""
                          }`}
                        >
                          {item.display_name}
                        </span>
                        {item.is_me && (
                          <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                            Ty
                          </span>
                        )}
                        {dateLabel && (
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            {dateLabel}
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {(item.is_me || vis === "friends") && <VisibilityBadge size="xs" value={vis} />}
                      {!item.is_me && item.username && (
                        <button
                          type="button"
                          disabled={previewLoading}
                          onClick={() => openFriendDrawer(item.username)}
                          className="grid h-8 w-8 place-items-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                          title="Zobacz profil użytkownika"
                          aria-label="Profil użytkownika"
                        >
                          <IconDots size={18} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Opis */}
                  <p className="px-0.5 text-[13.5px] leading-relaxed text-[var(--text)]/90">
                    {captionText}
                  </p>

                  {/* DUŻA KARTA WIZUALNA — kliknięcie otwiera pełny podgląd wydarzenia + galerię */}
                  <div
                    onClick={openThisEvent}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && openThisEvent()}
                    className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-[28px] border border-[var(--lg-border,var(--border))] bg-[#121318] shadow-lg sm:aspect-[16/11]"
                  >
                    {coverImg ? (
                      <>
                        <img
                          src={coverImg}
                          alt={item.artysta}
                          className="h-full w-full object-cover object-center transition-transform duration-500 hover:scale-[1.02]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-black/82 via-black/48 to-black/15" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />
                      </>
                    ) : (
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            "radial-gradient(circle at 82% 20%, rgba(255,255,255,0.14), transparent 52%), radial-gradient(circle at 18% 85%, rgba(255,77,109,0.22), transparent 55%), linear-gradient(145deg, #161820 0%, #0d0e13 100%)",
                        }}
                      >
                        <div className="pointer-events-none absolute -right-4 bottom-2 select-none font-display text-[110px] font-extrabold leading-none text-white/[0.05]">
                          {(item.artysta || "FL").slice(0, 2).toUpperCase()}
                        </div>
                      </div>
                    )}

                    <div className="relative z-10 flex h-full flex-col justify-between p-5 sm:p-6">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-white/90 backdrop-blur-md">
                          {isUpcoming ? "W planach" : "Live"}
                          {item.rok ? ` • ${item.rok}` : ""}
                        </span>

                        <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/45 px-2.5 py-1 text-[10px] font-semibold text-white/90 backdrop-blur-md">
                          <IconPhoto size={12} /> Zobacz event
                        </span>
                      </div>

                      <div className="my-auto max-w-[82%] space-y-3.5 py-2">
                        <div>
                          <div className="font-display text-2xl font-extrabold leading-tight tracking-tight text-white drop-shadow-sm sm:text-3xl">
                            {item.artysta}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-white/70">Artysta</div>
                        </div>

                        {item.event && (
                          <div>
                            <div className="truncate font-mono text-base font-bold text-white/95 sm:text-lg">
                              {item.event}
                            </div>
                            <div className="font-mono text-[11px] text-white/70">Wydarzenie</div>
                          </div>
                        )}

                        {item.miasto && (
                          <div>
                            <div className="truncate font-mono text-base font-bold text-white/95 sm:text-lg">
                              {item.miasto}
                              {item.kraj && item.kraj !== "Polska" ? `, ${item.kraj}` : ""}
                            </div>
                            <div className="font-mono text-[11px] text-white/70">Lokalizacja</div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-end justify-between gap-2">
                        {item.ocena > 0 ? (
                          <div className="inline-flex items-center gap-1.5 rounded-2xl border border-white/25 bg-white/15 px-3.5 py-2 text-white shadow-lg backdrop-blur-md">
                            <span className="tabular-nums font-display text-lg font-extrabold leading-none">
                              {item.ocena}
                            </span>
                            <IconStarFilled size={15} className="text-amber-300" />
                            <span className="font-mono text-[10px] uppercase tracking-wider text-white/80">
                              / 5
                            </span>
                          </div>
                        ) : (
                          <div />
                        )}

                        {companions.length > 0 && (
                          <span className="rounded-full border border-white/15 bg-black/45 px-2.5 py-1 font-mono text-[10px] text-white/85 backdrop-blur-md">
                            +{companions.length} razem
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Pasek interakcji pod kartą */}
                  <div className="flex items-center justify-between gap-3 px-1 pt-0.5">
                    <div className="flex items-center gap-4 sm:gap-5">
                      <button
                        type="button"
                        onClick={() => handleToggleReaction(item, "heart")}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-transform active:scale-90 ${
                          likedByMe
                            ? "text-[#ff3b30]"
                            : "text-[var(--text-muted)] hover:text-[var(--text)]"
                        }`}
                        aria-label="Polub wpis"
                      >
                        <IconHeart
                          size={19}
                          fill={likedByMe ? "currentColor" : "none"}
                          stroke={1.85}
                        />
                        <span className="tabular-nums font-mono text-xs">{totalLikes}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenComments((prev) => ({ ...prev, [cardKey]: !prev[cardKey] }))
                        }
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                          commentsExpanded
                            ? "text-[var(--text)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text)]"
                        }`}
                        aria-label="Komentarze"
                      >
                        <IconMessageCircle size={19} stroke={1.8} />
                        <span className="tabular-nums font-mono text-xs">{comments.length}</span>
                      </button>

                      {!item.is_me && !isUpcoming && item.username ? (
                        item.my_join_status === "accepted" ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-500">
                            <IconCheck size={15} /> Byliście razem
                          </span>
                        ) : item.my_join_status === "pending" ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
                            <IconClock size={15} /> Wysłano
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setJoinWithOwner(true);
                              setJoinVisibility("public");
                              setJoinTarget({
                                concertId: item.item_id,
                                artysta: item.artysta,
                                event: item.event,
                                ownerLabel: item.display_name || `@${item.username}`,
                              });
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
                            title="Też byłem na tym koncercie — dodaj do mojego profilu"
                          >
                            <ForwardArrowIcon />
                            <span className="font-mono text-[11px]">Też byłem</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={openThisEvent}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
                          title="Otwórz stronę wydarzenia i galerię"
                        >
                          <IconTicket size={17} />
                          <span className="font-mono text-[11px]">Event</span>
                        </button>
                      )}
                    </div>

                    {!item.is_me && item.username && (
                      <button
                        type="button"
                        onClick={openThisEvent}
                        className="fl-btn !px-3 !py-1 !text-[11px]"
                      >
                        Otwórz event
                      </button>
                    )}
                  </div>

                  {/* Rozwijana sekcja komentarzy */}
                  {commentsExpanded && (
                    <Glass variant="clear" className="space-y-2.5 rounded-2xl p-3">
                      {comments.length > 0 ? (
                        <div className="space-y-2">
                          {comments.map((cm) => (
                            <div
                              key={cm.id}
                              className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold">{cm.display_name}</span>
                                  {cm.username && (
                                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                      @{cm.username}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 break-words text-[var(--text)]">{cm.body}</p>
                              </div>
                              {cm.user_id === currentUserId && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(item, cm.id)}
                                  className="shrink-0 rounded-lg p-1 text-[var(--text-muted)] hover:text-red-400"
                                  title="Usuń komentarz"
                                >
                                  <IconTrash size={13} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Brak komentarzy — napisz pierwszy!
                        </p>
                      )}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleAddComment(item, cardKey);
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          maxLength={500}
                          value={commentDrafts[cardKey] || ""}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({ ...prev, [cardKey]: e.target.value }))
                          }
                          placeholder="Dodaj komentarz..."
                          className="fl-input min-w-0 flex-1 !rounded-full !py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={
                            submittingCommentKey === cardKey ||
                            !(commentDrafts[cardKey] || "").trim()
                          }
                          className="fl-btn fl-btn-primary !px-3.5 !py-1.5 !text-xs disabled:opacity-40"
                          aria-label="Wyślij komentarz"
                        >
                          <IconSend size={14} />
                        </button>
                      </form>
                    </Glass>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* 2. PROFILE I WYSZUKIWARKA */}
      {subTab === "profiles" && (
        <div className="space-y-4">
          <Glass variant="regular" className="rounded-3xl p-4">
            <h3 className="mb-2.5 font-display text-sm font-bold">Szukaj fanów koncertów</h3>
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <IconSearch
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Wpisz @nick lub imię znajomego..."
                  className="fl-input w-full !rounded-full !pl-9 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={searching || !searchQuery.trim()}
                className="fl-btn fl-btn-primary !text-xs"
              >
                {searching ? "Szukam..." : "Szukaj"}
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="mt-3 space-y-2">
                {searchResults.map((prof) => {
                  const isFol = followingIds.has(prof.id);
                  return (
                    <div
                      key={prof.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3"
                    >
                      <button
                        type="button"
                        onClick={() => openFriendDrawer(prof.username)}
                        className="flex min-w-0 items-center gap-2.5 text-left"
                      >
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--surface)] font-display text-xs font-extrabold">
                          {(prof.display_name || prof.username).slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold hover:underline">
                            {prof.display_name || `@${prof.username}`}
                          </div>
                          <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                            @{prof.username}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openFriendDrawer(prof.username)}
                          className="fl-btn !px-2.5 !py-1 !text-xs"
                        >
                          Profil
                        </button>
                        {isFol ? (
                          <button
                            type="button"
                            onClick={() => handleUnfollowWrap(prof.id)}
                            className="fl-btn !px-2.5 !py-1 !text-xs"
                          >
                            <IconUserCheck size={14} /> Obserwujesz
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleFollowWrap(prof.id)}
                            className="fl-btn fl-btn-primary !px-2.5 !py-1 !text-xs"
                          >
                            <IconUserPlus size={14} /> Obserwuj
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Glass>

          <Glass variant="regular" className="rounded-3xl p-4">
            <h3 className="mb-3 font-display text-sm font-bold">
              Obserwowani znajomi ({followingList.length})
            </h3>

            {followingList.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                Nikogo jeszcze nie obserwujesz. Wyszukaj znajomego powyżej!
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {followingList.map((f) => (
                  <Glass
                    key={f.id}
                    variant="clear"
                    className="flex flex-col justify-between gap-3 rounded-2xl p-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => openFriendDrawer(f.username)}
                      className="flex items-center gap-3 text-left"
                    >
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] font-display text-sm font-extrabold">
                        {(f.display_name || f.username).slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-display text-sm font-bold hover:underline">
                          {f.display_name || `@${f.username}`}
                        </div>
                        <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                          @{f.username}
                        </div>
                      </div>
                    </button>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => openFriendDrawer(f.username)}
                        className="fl-btn flex-1 justify-center !py-1.5 !text-xs"
                      >
                        Profil
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenConcertMatch(f.username)}
                        className="fl-btn fl-btn-primary flex-1 justify-center !py-1.5 !text-xs"
                      >
                        Match 1v1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUnfollowWrap(f.id)}
                        className="fl-btn fl-btn-danger !p-1.5"
                        title="Przestań obserwować"
                      >
                        <IconUserMinus size={14} />
                      </button>
                    </div>
                  </Glass>
                ))}
              </div>
            )}
          </Glass>
        </div>
      )}

      {/* 3. RANKING (LEADERBOARD) */}
      {subTab === "leaderboard" && (
        <Glass variant="regular" className="space-y-4 rounded-3xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold">Ranking koncertowy ekipy</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Porównanie Twoich wyników z obserwowanymi znajomymi
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[null, currentYear, currentYear - 1, currentYear - 2].map((yr) => (
                <button
                  key={yr ?? "all"}
                  type="button"
                  onClick={() => setLbYear(yr)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    lbYear === yr
                      ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                      : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {yr === null ? "Wszystkie lata" : yr}
                </button>
              ))}
            </div>
          </div>

          {lbLoading ? (
            <div className="flex flex-col items-center gap-2 py-8 text-xs text-[var(--text-muted)]">
              <GlassSpinner size="md" />
              <span>Przeliczanie rankingu...</span>
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              Brak danych do rankingu.
            </div>
          ) : (
            <div className="space-y-2">
              {leaderboard.map((row, idx) => (
                <div
                  key={row.user_id}
                  onClick={() => !row.is_me && row.username && openFriendDrawer(row.username)}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                    row.is_me
                      ? "border-[var(--accent)] bg-[var(--surface-2)]"
                      : "cursor-pointer border-[var(--border)] bg-[var(--surface-2)]/60 hover:bg-[var(--surface-2)]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl font-display text-sm font-extrabold ${
                        idx === 0
                          ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                          : "bg-[var(--surface)] text-[var(--text-muted)]"
                      }`}
                    >
                      {idx === 0 ? <IconCrown size={17} /> : `#${idx + 1}`}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 truncate text-sm font-bold">
                        <span className="truncate">{row.display_name}</span>
                        {row.is_me && (
                          <span className="rounded-full bg-[var(--accent)]/20 px-2 py-0.5 text-[10px] font-bold text-[var(--accent)]">
                            Ty
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-[var(--text-muted)]">
                        {row.artists_count} artystów • {row.cities_count} miast • {row.countries_count} krajów
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div className="tabular-nums font-display text-xl font-extrabold">
                      {row.concerts_count}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">koncertów</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Glass>
      )}

      {/* =================================================================== */}
      {/* SZUFLADA VAUL: PEŁNA STRONA WYDARZENIA ZNAJOMEGO + GALERIA + UPLOAD */}
      {/* =================================================================== */}
      <BottomSheet
        open={!!openedEvent}
        onOpenChange={(o) => !o && setOpenedEvent(null)}
        title={
          openedEvent
            ? `${openedEvent.eventName}${openedEvent.rok ? ` (${openedEvent.rok})` : ""}`
            : "Wydarzenie"
        }
        description={
          openedEvent
            ? `${openedEvent.miejsce ? `${openedEvent.miejsce} • ` : ""}${openedEvent.miasto || "—"}${
                openedEvent.kraj ? `, ${openedEvent.kraj}` : ""
              }`
            : ""
        }
        maxWidthClass="max-w-2xl"
      >
        {openedEvent && (
          <div className="space-y-4 pb-6">
            {/* Baner wydarzenia z autorem i plakatem / tłem */}
            <div className="fl-surface otera-hero flex flex-col gap-3.5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                {openedEvent.posterUrl ? (
                  <img
                    src={openedEvent.posterUrl}
                    alt={openedEvent.eventName}
                    onClick={() =>
                      setMediaLightbox({
                        url: openedEvent.posterUrl,
                        title: `Plakat: ${openedEvent.eventName}`,
                        isVideo: false,
                      })
                    }
                    className="h-20 w-14 shrink-0 cursor-pointer rounded-xl border border-[var(--border-strong)] object-cover shadow-sm"
                  />
                ) : (
                  <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)] font-display text-base font-extrabold">
                    {openedEvent.ownerAvatarUrl ? (
                      <img src={openedEvent.ownerAvatarUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      openedEvent.ownerDisplayName.slice(0, 2).toUpperCase()
                    )}
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--text)]">
                      {openedEvent.isMe ? "Twoje wydarzenie" : `Wydarzenie: ${openedEvent.ownerDisplayName}`}
                    </span>
                    {!openedEvent.isMe && openedEvent.ownerUsername && (
                      <button
                        type="button"
                        onClick={() => {
                          const u = openedEvent.ownerUsername;
                          setOpenedEvent(null);
                          openFriendDrawer(u);
                        }}
                        className="font-mono text-[var(--accent)] hover:underline"
                      >
                        @{openedEvent.ownerUsername}
                      </button>
                    )}
                  </div>

                  <h3 className="mt-0.5 font-display text-lg font-extrabold leading-tight">
                    {openedEvent.eventName}
                  </h3>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[var(--text-muted)]">
                    {(openedEvent.data || openedEvent.rok) && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <IconCalendarEvent size={13} /> {openedEvent.data || openedEvent.rok}
                      </span>
                    )}
                    {(openedEvent.miejsce || openedEvent.miasto) && (
                      <span className="inline-flex items-center gap-1 truncate">
                        <IconMapPin size={13} />
                        {openedEvent.miejsce ? `${openedEvent.miejsce}, ` : ""}
                        {openedEvent.miasto}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {!openedEvent.isMe &&
                  !openedEvent.isUpcoming &&
                  openedEvent.primaryConcertId &&
                  renderJoinButton(
                    openedEvent.primaryConcertId,
                    openedEvent.primaryArtist,
                    openedEvent.eventName,
                    openedEvent.ownerDisplayName,
                    openedEvent.primaryJoinStatus
                  )}

                {!openedEvent.isMe && openedEvent.ownerUsername && (
                  <button
                    type="button"
                    onClick={() => {
                      const u = openedEvent.ownerUsername;
                      setOpenedEvent(null);
                      onOpenConcertMatch(u);
                    }}
                    className="fl-btn !px-2.5 !py-1 !text-[11px]"
                  >
                    <IconTrophy size={13} /> Match 1v1
                  </button>
                )}
              </div>
            </div>

            {/* GALERIA ZDJĘĆ I FILMÓW + BEZPOŚREDNIE DODAWANIE ZDJĘĆ DO WYDARZENIA */}
            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/55 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-display text-xs font-extrabold">
                  <IconPhoto size={15} className="text-[var(--accent)]" />
                  <span>Galeria wydarzenia ({openedEventGallery.length})</span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {onUploadEventPhotos && (
                    <button
                      type="button"
                      disabled={uploadingEventMedia}
                      onClick={() => friendEventMediaInputRef.current?.click()}
                      className="fl-btn fl-btn-primary !px-3 !py-1.5 !text-[11px]"
                    >
                      <IconVideo size={14} />
                      {uploadingEventMedia ? "Wysyłanie..." : "+ Dodaj zdjęcia / filmy"}
                    </button>
                  )}
                  {onOpenLiveCamera && (
                    <button
                      type="button"
                      onClick={() => {
                        const ev = openedEvent;
                        setOpenedEvent(null);
                        onOpenLiveCamera({
                          eventKey: ev.eventKey,
                          artysta: ev.primaryArtist,
                          event: ev.eventName,
                          miejsce: ev.miejsce,
                          miasto: ev.miasto,
                          data: ev.data,
                          rok: ev.rok,
                        });
                      }}
                      className="fl-btn !px-2.5 !py-1.5 !text-[11px]"
                    >
                      <IconCamera size={14} /> Aparat Live
                    </button>
                  )}
                </div>
              </div>

              {onUploadEventPhotos && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/80 p-2.5">
                  <VisibilityPicker
                    compact
                    label="Widoczność dodawanych przez Ciebie zdjęć:"
                    value={eventUploadVis}
                    onChange={setEventUploadVis}
                  />
                </div>
              )}

              {eventLoading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-[var(--text-muted)]">
                  <GlassSpinner size="sm" />
                  <span>Ładowanie galerii i koncertów wydarzenia...</span>
                </div>
              ) : openedEventGallery.length > 0 ? (
                <div className="grid grid-cols-3 gap-2">
                  {openedEventGallery.map((ph, idx) => {
                    const isVid = ph.media_type === "video" || isVideoMedia(ph);
                    return (
                      <button
                        key={`${ph.path || ph.url.slice(0, 28)}_${idx}`}
                        type="button"
                        onClick={() =>
                          setMediaLightbox({
                            url: ph.url,
                            title: `${openedEvent.eventName} • ${ph.ownerLabel}`,
                            isVideo: isVid,
                          })
                        }
                        className="group relative aspect-square w-full overflow-hidden rounded-xl border border-[var(--border)] bg-black/40"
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
                              <IconPlayerPlay size={22} />
                            </span>
                          </>
                        ) : (
                          <img
                            src={ph.url}
                            alt=""
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        )}
                        <span className="absolute bottom-1 left-1 max-w-[90%] truncate rounded-full bg-black/70 px-2 py-0.5 font-mono text-[9px] font-semibold text-white backdrop-blur-sm">
                          {ph.ownerLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                  Brak jeszcze zdjęć i filmów z tego wydarzenia — dodaj pierwsze przyciskiem powyżej!
                </p>
              )}

              {!openedEvent.isMe && (
                <p className="text-[10.5px] leading-relaxed text-[var(--text-muted)]">
                  Dodane zdjęcia zapisują się w tym wydarzeniu. Jeśli klikniesz <strong>Też byłem</strong> (z opcją „Byliśmy razem”), Twoje zdjęcia automatycznie pojawią się także we wspólnej galerii u znajomego.
                </p>
              )}
            </div>

            {/* LISTA KONCERTÓW NA TYM WYDARZENIU */}
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-display font-bold">
                  Koncerty na tym wydarzeniu ({openedEvent.concerts.length || 1})
                </span>
              </div>

              {openedEvent.concerts.length > 0 ? (
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {[...openedEvent.concerts]
                    .sort((a, b) =>
                      `${a.data || ""} ${a.godzina || ""}`.localeCompare(
                        `${b.data || ""} ${b.godzina || ""}`
                      )
                    )
                    .map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold">
                            <IconMusic size={13} className="shrink-0 text-[var(--accent)]" />
                            <span className="truncate">{c.artysta}</span>
                            {Number(c.ocena) > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px]">
                                {c.ocena} <IconStarFilled size={11} className="text-amber-400" />
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[11px] text-[var(--text-muted)]">
                            <span className="font-mono">
                              {c.data || c.rok}
                              {c.godzina ? ` · ${c.godzina}` : ""}
                            </span>
                            {c.scena && <span>• {c.scena}</span>}
                          </div>
                        </div>

                        {!openedEvent.isMe &&
                          renderJoinButton(
                            c.id,
                            c.artysta,
                            c.event || openedEvent.eventName,
                            openedEvent.ownerDisplayName,
                            c.my_join_status
                          )}
                      </div>
                    ))}
                </div>
              ) : (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <IconMusic size={13} className="text-[var(--accent)]" />
                    <span>{openedEvent.primaryArtist}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {openedEvent.data || openedEvent.rok} • {openedEvent.miasto || "—"}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* =================================================================== */}
      {/* SZUFLADA VAUL: ROZBUDOWANY PROFIL UŻYTKOWNIKA                        */}
      {/* =================================================================== */}
      <BottomSheet
        open={!!previewProfile}
        onOpenChange={(o) => !o && setPreviewProfile(null)}
        title={previewProfile?.profile.display_name || `@${previewProfile?.profile.username || ""}`}
        description={previewProfile ? `@${previewProfile.profile.username}` : ""}
        maxWidthClass="max-w-2xl"
      >
        {previewProfile && previewStats && (
          <div className="space-y-4 pb-6">
            <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-[var(--border-strong)] bg-[var(--surface)] shadow-sm">
                  {previewProfile.profile.avatar_url ? (
                    <img
                      src={previewProfile.profile.avatar_url}
                      alt={previewProfile.profile.display_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center font-display text-lg font-extrabold">
                      {(previewProfile.profile.display_name || previewProfile.profile.username)
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="truncate font-display text-lg font-extrabold leading-tight">
                    {previewProfile.profile.display_name || `@${previewProfile.profile.username}`}
                  </div>
                  <div className="font-mono text-xs text-[var(--accent)]">
                    @{previewProfile.profile.username}
                  </div>
                  {previewProfile.profile.bio && (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {previewProfile.profile.bio}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {previewProfile.profile.id !== currentUserId &&
                  (followingIds.has(previewProfile.profile.id) ? (
                    <button
                      type="button"
                      onClick={() => handleUnfollowWrap(previewProfile.profile.id)}
                      className="fl-btn !px-3 !py-1.5 !text-xs"
                    >
                      <IconUserCheck size={14} /> Obserwujesz
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleFollowWrap(previewProfile.profile.id)}
                      className="fl-btn fl-btn-primary !px-3 !py-1.5 !text-xs"
                    >
                      <IconUserPlus size={14} /> Obserwuj
                    </button>
                  ))}

                <button
                  type="button"
                  onClick={() => {
                    const u = previewProfile.profile.username;
                    setPreviewProfile(null);
                    onOpenConcertMatch(u);
                  }}
                  className="fl-btn fl-btn-primary !px-3 !py-1.5 !text-xs"
                >
                  <IconTrophy size={14} /> Match 1v1
                </button>
                {onOpenFriendshipCard && previewProfile.profile.id !== currentUserId && (
                  <button
                    type="button"
                    onClick={() => {
                      const u = previewProfile.profile.username;
                      setPreviewProfile(null);
                      onOpenFriendshipCard(u);
                    }}
                    className="fl-btn !px-3 !py-1.5 !text-xs"
                  >
                    <IconUsers size={14} /> Karta Przyjaźni
                  </button>
                )}

                <a
                  href={`${location.origin}${location.pathname}?u=${encodeURIComponent(
                    previewProfile.profile.username
                  )}`}
                  className="fl-btn !px-3 !py-1.5 !text-xs"
                >
                  Mapa <IconArrowUpRight size={14} />
                </a>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[
                { label: "Koncerty", val: previewStats.total },
                { label: "Artyści", val: previewStats.uniqueArtists },
                { label: "Miasta", val: previewStats.uniqueCities },
                { label: "Kraje", val: previewStats.uniqueCountries },
              ].map((k) => (
                <div
                  key={k.label}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/75 p-2.5 text-center"
                >
                  <div className="tabular-nums whitespace-nowrap font-display text-base font-extrabold sm:text-lg">
                    {k.val}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">{k.label}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1">
              {(
                [
                  { id: "overview", label: "Przegląd", icon: <IconFlame size={14} /> },
                  { id: "concerts", label: "Koncerty", icon: <IconList size={14} /> },
                  { id: "media", label: "Media", icon: <IconLayoutGrid size={14} /> },
                  { id: "passport", label: "Paszport", icon: <IconAward size={14} /> },
                ] as { id: ProfileDrawerTab; label: string; icon: React.ReactNode }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setProfileTab(t.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold transition-colors sm:flex-row sm:gap-1.5 sm:text-xs ${
                    profileTab === t.id
                      ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            {profileTab === "overview" && (
              <div className="space-y-4">
                {previewStats.topArtists.length > 0 && (
                  <div>
                    <h4 className="mb-2 font-display text-xs font-bold text-[var(--text-muted)]">
                      Top Artyści na żywo
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {previewStats.topArtists.map(([name, cnt]) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold"
                        >
                          <IconMusic size={12} className="text-[var(--accent)]" />
                          {name}
                          <span className="tabular-nums font-mono text-[11px] text-[var(--text-muted)]">
                            {cnt}×
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {previewStats.topCities.length > 0 && (
                  <div>
                    <h4 className="mb-2 font-display text-xs font-bold text-[var(--text-muted)]">
                      Najczęstsze miasta
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {previewStats.topCities.map(([city, cnt]) => (
                        <span
                          key={city}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-xs"
                        >
                          <IconMapPin size={12} className="text-[var(--accent)]" />
                          {city}
                          <span className="tabular-nums font-mono text-[11px] text-[var(--text-muted)]">
                            {cnt}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="font-display text-xs font-bold text-[var(--text-muted)]">
                      Ostatnia aktywność (kliknij, aby wejść w event)
                    </h4>
                    <button
                      type="button"
                      onClick={() => setProfileTab("concerts")}
                      className="text-xs font-semibold text-[var(--accent)] hover:underline"
                    >
                      Wszystkie ({previewStats.total}) →
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {previewStats.sortedConcerts.slice(0, 5).map((c, idx) => (
                      <div
                        key={c.id ?? idx}
                        onClick={() => {
                          const p = previewProfile.profile;
                          setPreviewProfile(null);
                          openFriendEventDetail({
                            ownerUserId: p.id,
                            ownerUsername: p.username,
                            ownerDisplayName: p.display_name || `@${p.username}`,
                            ownerAvatarUrl: p.avatar_url,
                            isMe: p.id === currentUserId,
                            eventName: c.event || "",
                            rok: c.rok,
                            data: c.data,
                            miasto: c.miasto,
                            kraj: c.kraj,
                            miejsce: c.miejsce,
                            artist: c.artysta,
                            concertId: c.id,
                            joinStatus: c.my_join_status,
                          });
                        }}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs transition-colors hover:border-[var(--border-strong)]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{c.artysta}</div>
                          <div className="truncate text-[11px] text-[var(--text-muted)]">
                            {c.event || "Koncert"} • {c.miasto} • {c.data || c.rok}
                          </div>
                        </div>
                        {previewProfile.profile.id !== currentUserId &&
                          renderJoinButton(
                            c.id,
                            c.artysta,
                            c.event || "",
                            previewProfile.profile.display_name || `@${previewProfile.profile.username}`,
                            c.my_join_status
                          )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {profileTab === "concerts" && (
              <div className="space-y-2.5">
                <div className="relative">
                  <IconSearch
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                  />
                  <input
                    type="text"
                    value={profileConcertQuery}
                    onChange={(e) => setProfileConcertQuery(e.target.value)}
                    placeholder="Szukaj w koncertach tego użytkownika..."
                    className="fl-input w-full !rounded-full !pl-8 !py-1.5 text-xs"
                  />
                </div>

                <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                  {filteredProfileConcerts.map((c, idx) => (
                    <div
                      key={c.id ?? idx}
                      onClick={() => {
                        const p = previewProfile.profile;
                        setPreviewProfile(null);
                        openFriendEventDetail({
                          ownerUserId: p.id,
                          ownerUsername: p.username,
                          ownerDisplayName: p.display_name || `@${p.username}`,
                          ownerAvatarUrl: p.avatar_url,
                          isMe: p.id === currentUserId,
                          eventName: c.event || "",
                          rok: c.rok,
                          data: c.data,
                          miasto: c.miasto,
                          kraj: c.kraj,
                          miejsce: c.miejsce,
                          artist: c.artysta,
                          concertId: c.id,
                          joinStatus: c.my_join_status,
                        });
                      }}
                      className="flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <span className="truncate">{c.artysta}</span>
                          {Number(c.ocena) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px]">
                              {c.ocena} <IconStarFilled size={10} className="text-amber-400" />
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {c.event || "Koncert"} • {c.miasto} • {c.data || c.rok}
                        </div>
                      </div>
                      {previewProfile.profile.id !== currentUserId &&
                        renderJoinButton(
                          c.id,
                          c.artysta,
                          c.event || "",
                          previewProfile.profile.display_name || `@${previewProfile.profile.username}`,
                          c.my_join_status
                        )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {profileTab === "media" &&
              (previewProfile.sharedMedia.length > 0 ? (
                <div className="grid grid-cols-3 gap-2">
                  {previewProfile.sharedMedia.map((m, idx) => {
                    const isVid = isVideoMedia(m);
                    return (
                      <button
                        key={`${m.url.slice(0, 24)}_${idx}`}
                        type="button"
                        onClick={() =>
                          setMediaLightbox({
                            url: m.url,
                            title: m.event_key.replace("|", " • "),
                            isVideo: isVid,
                          })
                        }
                        className="relative aspect-square w-full overflow-hidden rounded-xl border border-[var(--border)] bg-black/40"
                      >
                        {isVid ? (
                          <>
                            <video
                              src={m.url}
                              muted
                              playsInline
                              preload="metadata"
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute inset-0 grid place-items-center bg-black/30 text-white">
                              <IconPlayerPlay size={22} />
                            </span>
                          </>
                        ) : (
                          <img src={m.url} alt="" className="h-full w-full object-cover" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  Ten użytkownik nie udostępnił jeszcze żadnych zdjęć ani filmów.
                </p>
              ))}

            {profileTab === "passport" && (
              <PassportCard
                compact
                concerts={previewProfile.concerts}
                ownerLabel={
                  previewProfile.profile.display_name || `@${previewProfile.profile.username}`
                }
              />
            )}
          </div>
        )}
      </BottomSheet>

      {/* Szuflada Vaul: Prośba "Też byłem" */}
      <BottomSheet
        open={!!joinTarget}
        onOpenChange={(o) => !o && setJoinTarget(null)}
        title="Też byłeś na tym koncercie?"
        description={
          joinTarget
            ? `${joinTarget.artysta}${joinTarget.event ? ` • ${joinTarget.event}` : ""}`
            : ""
        }
        maxWidthClass="max-w-md"
      >
        {joinTarget && (
          <div className="space-y-4 text-xs">
            <p className="text-[var(--text-muted)]">
              Wyślemy prośbę do <strong className="text-[var(--text)]">{joinTarget.ownerLabel}</strong>. Po zatwierdzeniu koncert automatycznie dopisze się do Twojego profilu.
            </p>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 p-3.5">
              <div>
                <div className="font-semibold text-[var(--text)]">
                  Byliśmy na tym koncercie razem
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Odblokuje wspólną galerię zdjęć i oznaczenie na obu profilach.
                </div>
              </div>
              <GlassSwitch
                checked={joinWithOwner}
                onCheckedChange={setJoinWithOwner}
                aria-label="Byliśmy na tym koncercie razem"
              />
            </div>

            <VisibilityPicker
              label="Widoczność tego koncertu na Twoim profilu:"
              value={joinVisibility}
              onChange={setJoinVisibility}
            />

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setJoinTarget(null)} className="fl-btn">
                Anuluj
              </button>
              <button
                type="button"
                disabled={sendingJoin}
                onClick={handleSubmitJoinRequest}
                className="fl-btn fl-btn-primary"
              >
                {sendingJoin ? "Wysyłanie..." : "Wyślij prośbę"}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Lightbox mediów */}
      <BottomSheet
        open={!!mediaLightbox}
        onOpenChange={(o) => !o && setMediaLightbox(null)}
        title={mediaLightbox?.title || "Podgląd"}
        maxWidthClass="max-w-3xl"
      >
        {mediaLightbox &&
          (mediaLightbox.isVideo ? (
            <video
              src={mediaLightbox.url}
              controls
              autoPlay
              playsInline
              className="mx-auto max-h-[70vh] w-full rounded-2xl bg-black object-contain"
            />
          ) : (
            <img
              src={mediaLightbox.url}
              alt={mediaLightbox.title}
              className="mx-auto max-h-[70vh] w-auto rounded-2xl object-contain"
            />
          ))}
      </BottomSheet>
    </div>
  );
};