import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  IconArrowUpRight,
  IconCalendarEvent,
  IconCrown,
  IconFlame,
  IconHeart,
  IconMapPin,
  IconMessageCircle,
  IconMusic,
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
import { getSupabase } from "../lib/supabase";
import { BottomSheet } from "./ui/BottomSheet";
import { SegmentedControl } from "./ui/SmoothControls";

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
  hometown: string;
  is_me?: boolean;
  artysta: string;
  event: string;
  rok: number | null;
  data: string | null;
  miasto: string;
  kraj: string;
  gatunek: string;
  ocena: number;
  reactions?: ReactionSummary[];
  comments?: CommentItem[];
}

interface LeaderboardRow {
  user_id: string;
  username: string;
  display_name: string;
  hometown: string;
  is_me: boolean;
  concerts_count: number;
  artists_count: number;
  cities_count: number;
  countries_count: number;
  events_count: number;
}

interface LoadedFriendProfile {
  profile: {
    id: string;
    username: string;
    display_name: string;
    bio: string;
    hometown: string;
  };
  concerts: Concert[];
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

  const [previewProfile, setPreviewProfile] = useState<LoadedFriendProfile | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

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

  const handleToggleReaction = async (item: FeedItem, reaction: ReactionKey) => {
    const sb = getSupabase();
    if (!sb || !currentUserId) return;

    const existing = (item.reactions || []).find((r) => r.reaction === reaction);
    const alreadyReacted = !!existing?.reacted_by_me;

    // Optymistyczna aktualizacja UI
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
    try {
      const { data, error } = await sb.rpc("get_public_profile", { p_username: username });
      if (error || !data?.profile) {
        toast.error(`Nie udało się załadować profilu @${username}`);
        return;
      }
      setPreviewProfile({
        profile: data.profile,
        concerts: (data.concerts || []) as Concert[],
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const previewStats = useMemo(() => {
    if (!previewProfile) return null;
    const list = previewProfile.concerts;
    const artists = new Map<string, number>();
    const cities = new Set<string>();
    const countries = new Set<string>();
    list.forEach((c) => {
      if (c.artysta) artists.set(c.artysta, (artists.get(c.artysta) || 0) + 1);
      if (c.miasto) cities.add(c.miasto.toLowerCase());
      if (c.kraj) countries.add(c.kraj.toLowerCase());
    });
    const topArtists = Array.from(artists.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const recent = [...list]
      .sort((a, b) => String(b.data || b.rok || "").localeCompare(String(a.data || a.rok || "")))
      .slice(0, 10);
    return {
      total: list.length,
      uniqueArtists: artists.size,
      uniqueCities: cities.size,
      uniqueCountries: countries.size,
      topArtists,
      recent,
    };
  }, [previewProfile]);

  if (!isCloud) {
    return (
      <div className="fl-surface rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <IconUsers size={34} className="mx-auto text-[var(--accent)]" />
        <h2 className="mt-3 font-display text-lg font-bold">Społeczność wymaga konta w chmurze</h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-muted)]">
          Zaloguj się przez Supabase, aby obserwować znajomych, reagować na ich koncerty i porównywać statystyki w rankingu.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="fl-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div>
          <h2 className="font-display text-lg font-extrabold tracking-tight">Społeczność & Znajomi</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Obserwujesz <strong className="text-[var(--text)]">{followingList.length}</strong>{" "}
            {followingList.length === 1 ? "osobę" : "osób"}
            {currentUsername ? ` • Twój nick: @${currentUsername}` : " • Ustaw swój @nick w profilu"}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="fl-btn !text-xs"
          title="Ustawienia mojego profilu, Hometown, Motyw, Bucket List"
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

      {/* 1. FEED AKTYWNOŚCI + REAKCJE + KOMENTARZE */}
      {subTab === "feed" && (
        <div className="space-y-3">
          {followingList.length === 0 && (
            <div className="fl-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3 text-xs">
              <span className="text-[var(--text-muted)]">
                Widzisz na razie własne ostatnie koncerty — zaobserwuj znajomych, aby śledzić ich aktywność i reagować na wyjazdy.
              </span>
              <button
                type="button"
                onClick={() => setSubTab("profiles")}
                className="fl-btn fl-btn-primary !px-3 !py-1 !text-xs shrink-0"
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
              const commentsExpanded = !!openComments[cardKey];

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
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] font-display text-xs font-extrabold">
                        {(item.display_name || item.username || "FL").slice(0, 2).toUpperCase()}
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
                          {item.hometown ? ` • ${item.hometown}` : ""}
                        </div>
                      </div>
                    </button>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isUpcoming
                          ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                          : "bg-[var(--surface-2)] text-[var(--text-muted)]"
                      }`}
                    >
                      {isUpcoming ? "W planach" : "Na żywo"}
                    </span>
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
                  </div>

                  {/* Pasek reakcji (Kudosy) + Komentarze + Concert Match */}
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
                      <div className="flex items-center gap-1.5">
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

                  {/* Rozwijana sekcja komentarzy */}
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
                          placeholder="Dodaj krótki komentarz (np. Też byłem pod sceną!)..."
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

      {/* 2. PROFILE I WYSZUKIWARKA */}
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
                            @{prof.username} {prof.hometown ? `• ${prof.hometown}` : ""}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openFriendDrawer(prof.username)}
                          className="fl-btn !px-2.5 !py-1 !text-xs"
                        >
                          Podgląd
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
                          @{f.username} {f.hometown ? `• ${f.hometown}` : ""}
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

      {/* Szuflada Vaul: Podgląd profilu znajomego */}
      <BottomSheet
        open={!!previewProfile}
        onOpenChange={(o) => !o && setPreviewProfile(null)}
        title={previewProfile?.profile.display_name || `@${previewProfile?.profile.username || ""}`}
        description={
          previewProfile
            ? `@${previewProfile.profile.username}${
                previewProfile.profile.hometown ? ` • ${previewProfile.profile.hometown}` : ""
              }`
            : ""
        }
        maxWidthClass="max-w-xl"
      >
        {previewProfile && previewStats && (
          <div className="space-y-4">
            {previewProfile.profile.bio && (
              <p className="text-xs text-[var(--text-muted)]">{previewProfile.profile.bio}</p>
            )}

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

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const u = previewProfile.profile.username;
                  setPreviewProfile(null);
                  onOpenConcertMatch(u);
                }}
                className="fl-btn fl-btn-primary flex-1 justify-center !text-xs"
              >
                <IconTrophy size={14} /> Concert Match 1v1
              </button>
              <a
                href={`${location.origin}${location.pathname}?u=${encodeURIComponent(
                  previewProfile.profile.username
                )}`}
                className="fl-btn flex-1 justify-center !text-xs"
              >
                Pełna mapa <IconArrowUpRight size={14} />
              </a>
            </div>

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

            <div>
              <h4 className="mb-2 font-display text-xs font-bold text-[var(--text-muted)]">
                Ostatnie koncerty
              </h4>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {previewStats.recent.map((c, idx) => (
                  <div
                    key={c.id ?? idx}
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
        )}
      </BottomSheet>
    </div>
  );
};