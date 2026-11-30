import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  IconArrowUpRight,
  IconAward,
  IconCalendarEvent,
  IconCheck,
  IconClock,
  IconCrown,
  IconFlame,
  IconHeart,
  IconLayoutGrid,
  IconList,
  IconMapPin,
  IconMessageCircle,
  IconMusic,
  IconPlayerPlay,
  IconRefresh,
  IconSearch,
  IconSend,
  IconSettings,
  IconStarFilled,
  IconTrash,
  IconTrophy,
  IconUserCheck,
  IconUserMinus,
  IconUserPlus,
  IconUsers,
} from "@tabler/icons-react";
import type { Concert, PublicProfileSummary } from "../types";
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
import { PassportCard } from "./PassportCard";

interface FriendsViewProps {
  isCloud: boolean;
  currentUserId: string;
  currentUsername: string;
  currentDisplayName: string;
  allConcerts: Concert[];
  followingList: PublicProfileSummary[];
  onSearchProfiles: (q: string) => Promise<PublicProfileSummary[]>;
  onFollow: (targetId: string) => Promise<void>;
  onUnfollow: (targetId: string) => Promise<void>;
  onOpenConcertMatch: (username: string) => Promise<void>;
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

interface JoinDialogTarget {
  concertId: number;
  artysta: string;
  event: string;
  ownerLabel: string;
}

const REACTION_DEFS: { key: ReactionKey; label: string; icon: React.ReactNode }[] = [
  { key: "fire", label: "Ogień", icon: <IconFlame size={14} stroke={1.85} /> },
  { key: "heart", label: "Super", icon: <IconHeart size={14} stroke={1.85} /> },
  { key: "music", label: "Zazdroszczę", icon: <IconMusic size={14} stroke={1.85} /> },
];

export const FriendsView: React.FC<FriendsViewProps> = ({
  isCloud,
  currentUserId,
  currentUsername,
  currentDisplayName,
  followingList,
  onSearchProfiles,
  onFollow,
  onUnfollow,
  onOpenConcertMatch,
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

  // Profil znajomego (Strava / Instagram style)
  const [previewProfile, setPreviewProfile] = useState<LoadedFriendProfile | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [profileTab, setProfileTab] = useState<ProfileDrawerTab>("overview");
  const [profileConcertQuery, setProfileConcertQuery] = useState("");
  const [mediaLightbox, setMediaLightbox] = useState<{
    url: string;
    title: string;
    isVideo: boolean;
  } | null>(null);

  // Okno wysyłania prośby "Też byłem na tym koncercie"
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
        toast.error("Nie udało się zaktualizować reakcji.");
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
        toast.error("Nie udało się zapisać reakcji.");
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
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-500">
          <IconCheck size={12} /> Byliście razem
        </span>
      );
    }
    if (status === "pending") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]">
          <IconClock size={12} /> Prośba wysłana
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => {
          setJoinWithOwner(true);
          setJoinVisibility("public");
          setJoinTarget({ concertId, artysta, event, ownerLabel });
        }}
        className="fl-btn !px-2.5 !py-1 !text-[11px]"
        title="Poproś o dodanie tego koncertu do swojego profilu"
      >
        <IconUserPlus size={12} /> Też byłem
      </button>
    );
  };

  if (!isCloud) {
    return (
      <div className="fl-surface rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <IconUsers size={34} className="mx-auto text-[var(--accent)]" />
        <h2 className="mt-3 font-display text-lg font-bold">Społeczność wymaga konta w chmurze</h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-muted)]">
          Zaloguj się przez Supabase, aby obserwować znajomych, reagować na ich koncerty i łączyć wspólne wyjazdy.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="fl-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-extrabold tracking-tight">Społeczność & Znajomi</h2>
          <p className="truncate text-xs text-[var(--text-muted)]">
            Obserwujesz <strong className="text-[var(--text)]">{followingList.length}</strong>{" "}
            {followingList.length === 1 ? "osobę" : "osób"}
            {currentUsername ? ` • @${currentUsername}` : " • Ustaw swój @nick w profilu"}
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
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          layoutGroup="friends-subtabs"
          value={subTab}
          onChange={(val) => setSubTab(val as "feed" | "profiles" | "leaderboard")}
          options={[
            { id: "feed", label: "Aktywność" },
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

      {/* 1. FEED AKTYWNOŚCI */}
      {subTab === "feed" && (
        <div className="space-y-3">
          {followingList.length === 0 && (
            <div className="fl-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3 text-xs">
              <span className="text-[var(--text-muted)]">
                Widzisz na razie własne ostatnie koncerty — zaobserwuj znajomych, aby śledzić ich aktywność i dołączać do wspólnych koncertów.
              </span>
              <button
                type="button"
                onClick={() => setSubTab("profiles")}
                className="fl-btn fl-btn-primary shrink-0 !px-3 !py-1 !text-xs"
              >
                <IconSearch size={13} /> Znajdź znajomych
              </button>
            </div>
          )}

          {feedLoading && feed.length === 0 ? (
            <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--text-muted)]">
              Ładowanie aktywności...
            </div>
          ) : feed.length === 0 ? (
            <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
              <IconFlame size={30} className="mx-auto text-[var(--accent)]" />
              <h3 className="mt-2 font-display text-base font-bold">Brak wpisów na feedzie</h3>
              <p className="mx-auto mt-1 max-w-sm text-xs text-[var(--text-muted)]">
                Dodaj koncert albo zaobserwuj znajomych, aby pojawiła się tutaj Wasza historia.
              </p>
            </div>
          ) : (
            feed.map((item) => {
              const cardKey = `${item.entry_type}-${item.user_id}-${item.item_id}`;
              const isUpcoming = item.entry_type === "upcoming";
              const comments = item.comments || [];
              const companions = item.companions || [];
              const commentsExpanded = !!openComments[cardKey];
              const vis = normalizeVisibility(item.visibility);

              return (
                <article
                  key={cardKey}
                  className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      disabled={item.is_me || !item.username}
                      onClick={() => !item.is_me && item.username && openFriendDrawer(item.username)}
                      className="flex min-w-0 items-center gap-3 text-left"
                    >
                      <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] font-display text-xs font-extrabold">
                        {item.avatar_url ? (
                          <img src={item.avatar_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          (item.display_name || item.username || "FL").slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 truncate text-sm font-bold">
                          <span className={!item.is_me && item.username ? "hover:underline" : ""}>
                            {item.display_name}
                          </span>
                          {item.is_me && (
                            <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                              Ty
                            </span>
                          )}
                        </div>
                        <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                          {item.username ? `@${item.username}` : "Twój profil"}
                        </div>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {(item.is_me || vis === "friends") && <VisibilityBadge size="xs" value={vis} />}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isUpcoming
                            ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                            : "bg-[var(--surface-2)] text-[var(--text-muted)]"
                        }`}
                      >
                        {isUpcoming ? "W planach" : "Na żywo"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-display text-base font-extrabold leading-tight">
                          {item.artysta}
                        </div>
                        <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {item.event || "Koncert"}
                          {item.gatunek ? ` · ${item.gatunek}` : ""}
                        </div>
                      </div>
                      {item.ocena > 0 && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs font-bold">
                          {item.ocena} <IconStarFilled size={12} className="text-amber-400" />
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                      {item.miasto && (
                        <span className="inline-flex items-center gap-1">
                          <IconMapPin size={13} /> {item.miasto}
                          {item.kraj ? `, ${item.kraj}` : ""}
                        </span>
                      )}
                      {(item.data || item.rok) && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <IconCalendarEvent size={13} /> {item.data || item.rok}
                        </span>
                      )}
                    </div>

                    {companions.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                        <IconUsers size={12} className="text-[var(--accent)]" />
                        <span>Razem z:</span>
                        {companions.map((nick) => (
                          <span
                            key={nick}
                            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text)]"
                          >
                            {nick}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Pasek reakcji + Komentarze + Też byłem + Profil/Match */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {REACTION_DEFS.map((rd) => {
                        const hit = (item.reactions || []).find((r) => r.reaction === rd.key);
                        const active = !!hit?.reacted_by_me;
                        const cnt = hit?.count || 0;
                        return (
                          <button
                            key={rd.key}
                            type="button"
                            onClick={() => handleToggleReaction(item, rd.key)}
                            title={rd.label}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              active
                                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                                : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
                            }`}
                          >
                            {rd.icon}
                            {cnt > 0 && <span className="tabular-nums font-mono text-[11px]">{cnt}</span>}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() =>
                          setOpenComments((prev) => ({ ...prev, [cardKey]: !prev[cardKey] }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          commentsExpanded
                            ? "border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]"
                            : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        <IconMessageCircle size={14} stroke={1.85} />
                        <span className="tabular-nums font-mono text-[11px]">{comments.length}</span>
                      </button>
                    </div>

                    {!item.is_me && item.username && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isUpcoming &&
                          renderJoinButton(
                            item.item_id,
                            item.artysta,
                            item.event,
                            item.display_name || `@${item.username}`,
                            item.my_join_status
                          )}
                        <button
                          type="button"
                          disabled={previewLoading}
                          onClick={() => openFriendDrawer(item.username)}
                          className="fl-btn !px-2.5 !py-1 !text-[11px]"
                        >
                          Profil
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenConcertMatch(item.username)}
                          className="fl-btn fl-btn-primary !px-2.5 !py-1 !text-[11px]"
                        >
                          Match 1v1
                        </button>
                      </div>
                    )}
                  </div>

                  {commentsExpanded && (
                    <div className="mt-3 space-y-2.5 border-t border-[var(--border)] pt-3">
                      {comments.length > 0 ? (
                        <div className="space-y-2">
                          {comments.map((cm) => (
                            <div
                              key={cm.id}
                              className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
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
                          placeholder="Dodaj krótki komentarz..."
                          className="fl-input min-w-0 flex-1 !py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={
                            submittingCommentKey === cardKey ||
                            !(commentDrafts[cardKey] || "").trim()
                          }
                          className="fl-btn fl-btn-primary !px-3 !py-1.5 !text-xs disabled:opacity-40"
                          aria-label="Wyślij komentarz"
                        >
                          <IconSend size={14} />
                        </button>
                      </form>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* 2. PROFILE I WYSZUKIWARKA (bez przycinanego Hometown) */}
      {subTab === "profiles" && (
        <div className="space-y-4">
          <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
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
                  className="fl-input w-full !pl-9 text-xs"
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
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3"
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
          </div>

          <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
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
                  <div
                    key={f.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5"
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
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. RANKING (LEADERBOARD) */}
      {subTab === "leaderboard" && (
        <div className="fl-surface space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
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
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              Przeliczanie rankingu...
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
        </div>
      )}

      {/* =================================================================== */}
      {/* SZUFLADA VAUL: ROZBUDOWANY PROFIL UŻYTKOWNIKA (STRAVA / INSTAGRAM)  */}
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
            {/* Nagłówek profilu z dużym awatarem i akcjami */}
            <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 sm:flex-row sm:items-center sm:justify-between">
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

            {/* 4 kafelki KPI */}
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: "Koncerty", val: previewStats.total },
                { label: "Artyści", val: previewStats.uniqueArtists },
                { label: "Miasta", val: previewStats.uniqueCities },
                { label: "Kraje", val: previewStats.uniqueCountries },
              ].map((k) => (
                <div
                  key={k.label}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-center"
                >
                  <div className="tabular-nums font-display text-lg font-extrabold">{k.val}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">{k.label}</div>
                </div>
              ))}
            </div>

            {/* 4 zakładki profilu (Przegląd / Koncerty / Media / Paszport) */}
            <div className="grid grid-cols-4 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-1">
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
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition-colors sm:flex-row sm:gap-1.5 sm:text-xs ${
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

            {/* TAB 1: PRZEGLĄD */}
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
                      Ostatnia aktywność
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
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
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

            {/* TAB 2: PEŁNA LISTA KONCERTÓW */}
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
                    className="fl-input w-full !pl-8 !py-1.5 text-xs"
                  />
                </div>

                <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                  {filteredProfileConcerts.map((c, idx) => (
                    <div
                      key={c.id ?? idx}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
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

            {/* TAB 3: SIATKA MEDIÓW (INSTAGRAM GRID) */}
            {profileTab === "media" && (
              previewProfile.sharedMedia.length > 0 ? (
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
              )
            )}

            {/* TAB 4: PASZPORT ODZNAK ZNAJOMEGO */}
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

      {/* Szuflada Vaul: Prośba o dodanie koncertu znajomego ("Też byłem") */}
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
              Wyślemy prośbę do <strong className="text-[var(--text)]">{joinTarget.ownerLabel}</strong>. Po zatwierdzeniu koncert ze wszystkimi szczegółami automatycznie dopisze się do Twojego profilu.
            </p>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <input
                type="checkbox"
                checked={joinWithOwner}
                onChange={(e) => setJoinWithOwner(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <div>
                <div className="font-semibold text-[var(--text)]">
                  Zaznacz, że byliśmy na tym koncercie razem
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Po akceptacji na obu profilach pojawi się informacja o wspólnym wyjściu oraz wspólna galeria.
                </div>
              </div>
            </label>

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

      {/* Lightbox dla zdjęć i filmów znajomego */}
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