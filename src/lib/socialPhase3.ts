import { getSupabase } from "./supabase";

export type VisibilityLevel = "public" | "friends" | "private";

export interface ExtendedMediaItem {
  path?: string;
  url: string;
  added_at?: string;
  media_type?: "image" | "video";
  visibility?: VisibilityLevel;
}

export interface NotificationItem {
  id: number;
  type: "concert_tag" | "join_request" | "join_approved" | "join_declined" | "tag_accepted" | string;
  payload: Record<string, any>;
  is_read: boolean;
  created_at: string;
  actor_username: string;
  actor_display_name: string;
  action_status: "pending" | "accepted" | "declined" | null;
}

export function normalizeVisibility(val: unknown): VisibilityLevel {
  if (val === "friends" || val === "private" || val === "public") return val;
  return "public";
}

export function nextVisibility(current: VisibilityLevel): VisibilityLevel {
  if (current === "public") return "friends";
  if (current === "friends") return "private";
  return "public";
}

export function visibilityLabel(v: VisibilityLevel): string {
  if (v === "friends") return "Znajomi";
  if (v === "private") return "Tylko ja";
  return "Publiczny";
}

export function isVideoFile(file: File): boolean {
  return file.type.startsWith("video/") || /\.(mp4|mov|webm|m4v|ogg)$/i.test(file.name);
}

export function isVideoMedia(item: { media_type?: string; path?: string; url?: string }): boolean {
  if (item.media_type === "video") return true;
  const target = `${item.path || ""} ${item.url || ""}`;
  return /\.(mp4|mov|webm|m4v)(\?|$)/i.test(target) || target.startsWith("data:video/");
}

export async function tagFriendsOnConcert(concertId: number, friendIds: string[]): Promise<number> {
  const sb = getSupabase();
  if (!sb || !friendIds.length) return 0;
  const { data, error } = await sb.rpc("tag_friends_on_concert", {
    p_concert_id: concertId,
    p_friend_ids: friendIds,
  });
  if (error) throw error;
  return Number(data || 0);
}

export async function acceptConcertTag(tagId: number, visibility: VisibilityLevel): Promise<number> {
  const sb = getSupabase();
  if (!sb) throw new Error("Brak połączenia z bazą");
  const { data, error } = await sb.rpc("accept_concert_tag", {
    p_tag_id: tagId,
    p_visibility: visibility,
  });
  if (error) throw error;
  return Number(data || 0);
}

export async function declineConcertTag(tagId: number): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error("Brak połączenia z bazą");
  const { error } = await sb.rpc("decline_concert_tag", { p_tag_id: tagId });
  if (error) throw error;
}

export async function requestConcertJoin(
  sourceConcertId: number,
  withOwner: boolean,
  visibility: VisibilityLevel
): Promise<number> {
  const sb = getSupabase();
  if (!sb) throw new Error("Brak połączenia z bazą");
  const { data, error } = await sb.rpc("request_concert_join", {
    p_source_concert_id: sourceConcertId,
    p_with_owner: withOwner,
    p_visibility: visibility,
  });
  if (error) throw error;
  return Number(data || 0);
}

export async function respondConcertJoinRequest(
  requestId: number,
  accept: boolean
): Promise<number | null> {
  const sb = getSupabase();
  if (!sb) throw new Error("Brak połączenia z bazą");
  const { data, error } = await sb.rpc("respond_concert_join_request", {
    p_request_id: requestId,
    p_accept: accept,
  });
  if (error) throw error;
  return data != null ? Number(data) : null;
}

export async function fetchMyNotifications(limit = 30): Promise<NotificationItem[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc("get_my_notifications", { p_limit: limit });
  if (error || !Array.isArray(data)) return [];
  return data as NotificationItem[];
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb || !userId) return;
  await sb.from("notifications").update({ is_read: true }).eq("user_id", userId).eq("is_read", false);
}