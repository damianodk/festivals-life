import React, { useEffect, useState } from "react";
import { IconUsers } from "@tabler/icons-react";
import { getSupabase } from "../../lib/supabase";

export interface FriendOverlapRow {
  event_norm: string;
  rok_str: string;
  artist_norm: string;
  username: string;
  display_name: string;
}

export interface FriendsOverlapData {
  past: FriendOverlapRow[];
  upcoming: FriendOverlapRow[];
}

let cachedOverlap: FriendsOverlapData | null = null;
let inflightPromise: Promise<FriendsOverlapData> | null = null;

async function fetchOverlap(force = false): Promise<FriendsOverlapData> {
  if (!force && cachedOverlap) return cachedOverlap;
  if (!force && inflightPromise) return inflightPromise;

  const sb = getSupabase();
  if (!sb) return { past: [], upcoming: [] };

  inflightPromise = (async () => {
    try {
      const { data, error } = await sb.rpc("get_friends_overlap");
      if (!error && data) {
        cachedOverlap = {
          past: Array.isArray(data.past) ? data.past : [],
          upcoming: Array.isArray(data.upcoming) ? data.upcoming : [],
        };
        return cachedOverlap;
      }
    } catch {
      // ignore if user not logged in or RPC not deployed yet
    } finally {
      inflightPromise = null;
    }
    return { past: [], upcoming: [] };
  })();

  return inflightPromise;
}

export function useFriendsOverlap(enabled = true): FriendsOverlapData {
  const [data, setData] = useState<FriendsOverlapData>(
    () => cachedOverlap || { past: [], upcoming: [] }
  );

  useEffect(() => {
    if (!enabled) return;
    let mounted = true;
    fetchOverlap(false).then((res) => {
      if (mounted) setData(res);
    });

    const onRefresh = () => {
      cachedOverlap = null;
      fetchOverlap(true).then((res) => {
        if (mounted) setData(res);
      });
    };
    window.addEventListener("festlife:follows-updated", onRefresh);
    return () => {
      mounted = false;
      window.removeEventListener("festlife:follows-updated", onRefresh);
    };
  }, [enabled]);

  return data;
}

export function matchPastFriends(
  overlap: FriendsOverlapData,
  eventName: string,
  rok: number | string | null | undefined
): { username: string; display_name: string }[] {
  const ev = (eventName || "").trim().toLowerCase();
  const yr = String(rok || "").trim();
  if (!ev || !overlap.past.length) return [];

  const seen = new Map<string, { username: string; display_name: string }>();
  for (const r of overlap.past) {
    if (r.event_norm === ev && (!yr || !r.rok_str || r.rok_str === yr)) {
      if (!seen.has(r.username)) {
        seen.set(r.username, { username: r.username, display_name: r.display_name });
      }
    }
  }
  return Array.from(seen.values());
}

export function matchUpcomingFriends(
  overlap: FriendsOverlapData,
  eventName: string,
  artistName: string,
  rok: number | string | null | undefined
): { username: string; display_name: string }[] {
  const ev = (eventName || "").trim().toLowerCase();
  const art = (artistName || "").trim().toLowerCase();
  const yr = String(rok || "").trim();
  if (!overlap.upcoming.length) return [];

  const seen = new Map<string, { username: string; display_name: string }>();
  for (const r of overlap.upcoming) {
    const sameEvent = Boolean(ev && r.event_norm === ev && (!yr || !r.rok_str || r.rok_str === yr));
    const sameArtist = Boolean(art && r.artist_norm === art);
    if ((sameEvent || sameArtist) && !seen.has(r.username)) {
      seen.set(r.username, { username: r.username, display_name: r.display_name });
    }
  }
  return Array.from(seen.values());
}

export const FriendOverlapBadge: React.FC<{
  friends: { username: string; display_name: string }[];
  prefix: "Byli też" | "Jedzie też";
}> = ({ friends, prefix }) => {
  if (!friends.length) return null;

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent)]">
        <IconUsers size={12} />
        {prefix}:
      </span>
      <div className="flex flex-wrap items-center gap-1">
        {friends.slice(0, 4).map((f) => (
          <a
            key={f.username}
            href={`${location.origin}${location.pathname}?u=${encodeURIComponent(f.username)}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text)] hover:border-[var(--accent)]"
          >
            @{f.username}
          </a>
        ))}
        {friends.length > 4 && (
          <span className="text-[10px] text-[var(--text-muted)]">+{friends.length - 4}</span>
        )}
      </div>
    </div>
  );
};