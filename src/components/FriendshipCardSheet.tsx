import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  IconAward,
  IconCalendarEvent,
  IconDownload,
  IconMapPin,
  IconMusic,
  IconRoute,
  IconUsers,
} from "@tabler/icons-react";
import type { UserSettings } from "../types";
import { getSupabase } from "../lib/supabase";
import { getCityCoords, haversineKm } from "../lib/geo";
import { downloadCanvasPng } from "../lib/downloadImage";
import { BottomSheet } from "./ui/BottomSheet";
import { GlassSpinner } from "./ui/LiquidGlass";

interface FriendshipCardSheetProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  friendUsername: string | null;
  settings: UserSettings;
  cityCoords: Record<string, [number, number]>;
}

interface SharedConcertRow {
  id: number;
  artysta: string;
  event: string;
  rok: number | null;
  data: string | null;
  miasto: string;
  kraj: string;
  miejsce: string;
  is_confirmed: boolean;
}

interface FriendshipPayload {
  me: { username: string; display_name: string; avatar_url?: string };
  friend: { id: string; username: string; display_name: string; avatar_url?: string };
  shared_concerts: SharedConcertRow[];
}

function getFriendshipTier(count: number): { code: string; label: string } {
  if (count >= 25) return { code: "TIER IV", label: "Weterani Trasy" };
  if (count >= 12) return { code: "TIER III", label: "Stały Skład" };
  if (count >= 5) return { code: "TIER II", label: "Pierwszy Rząd" };
  if (count >= 1) return { code: "TIER I", label: "Wspólna Scena" };
  return { code: "NEW", label: "Czas na pierwszy koncert" };
}

export const FriendshipCardSheet: React.FC<FriendshipCardSheetProps> = ({
  open,
  onOpenChange,
  friendUsername,
  settings,
  cityCoords,
}) => {
  const [data, setData] = useState<FriendshipPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!open || !friendUsername) return;
    const sb = getSupabase();
    if (!sb) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const { data: rpcData, error } = await sb.rpc("get_friendship_card", {
          p_friend_username: friendUsername,
        });
        if (!cancelled) {
          if (error || !rpcData) {
            toast.error("Nie udało się załadować Karty Przyjaźni.");
            setData(null);
          } else {
            setData(rpcData as FriendshipPayload);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, friendUsername]);

  const stats = useMemo(() => {
    if (!data) return null;
    const list = data.shared_concerts || [];
    const events = new Set<string>();
    const artists = new Map<string, number>();
    const cities = new Map<string, number>();
    const countedTrips = new Set<string>();
    const home = settings.hometown_coords || [52.4064, 16.9252];
    let sharedKm = 0;

    for (const c of list) {
      if (c.event) events.add(`${c.event}|${c.rok || ""}`);
      if (c.artysta) artists.set(c.artysta, (artists.get(c.artysta) || 0) + 1);
      if (c.miasto) cities.set(c.miasto, (cities.get(c.miasto) || 0) + 1);

      const coords = getCityCoords(c.miasto, cityCoords);
      const tk = `${c.rok}|${c.event}|${(c.miasto || "").toLowerCase()}`;
      if (coords && !countedTrips.has(tk)) {
        countedTrips.add(tk);
        const d = haversineKm(home[0], home[1], coords[0], coords[1]);
        if (d > 15) sharedKm += Math.round(d * 2);
      }
    }

    const firstShared = list[0] || null;
    const topArtist = [...artists.entries()].sort((a, b) => b[1] - a[1])[0] || null;
    const topCity = [...cities.entries()].sort((a, b) => b[1] - a[1])[0] || null;
    const tier = getFriendshipTier(list.length);

    return {
      totalShared: list.length,
      eventsCount: events.size || (list.length > 0 ? 1 : 0),
      sharedKm,
      firstShared,
      topArtist,
      topCity,
      tier,
    };
  }, [data, settings.hometown_coords, cityCoords]);

  const handleExportStoriesPng = async () => {
    if (!data || !stats || exporting) return;
    setExporting(true);
    try {
      const W = 1080;
      const H = 1920;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Brak kontekstu 2D");

      const pad = 84;
      ctx.fillStyle = "#0b0d12";
      ctx.fillRect(0, 0, W, H);

      const glow = ctx.createRadialGradient(W * 0.5, H * 0.25, 40, W * 0.5, H * 0.25, 760);
      glow.addColorStop(0, "rgba(59,130,246,0.24)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(42, 42, W - 84, H - 84, 48);
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#60a5fa";
      ctx.font = "700 22px ui-monospace, monospace";
      ctx.fillText(`FEST LIFE  •  FRIENDSHIP CARD  •  ${stats.tier.code}`, W / 2, 130);

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 54px Syne, system-ui, sans-serif";
      ctx.fillText(`${data.me.display_name}  ×  ${data.friend.display_name}`, W / 2, 240);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 26px system-ui, sans-serif";
      ctx.fillText(stats.tier.label.toUpperCase(), W / 2, 306);

      // Wielka liczba wspólnych koncertów
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 180px Syne, system-ui, sans-serif";
      ctx.fillText(String(stats.totalShared), W / 2, 510);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 28px ui-monospace, monospace";
      ctx.fillText("WSPÓLNYCH KONCERTÓW", W / 2, 626);

      // 3 kafelki metryk
      const gap = 22;
      const tw = (W - pad * 2 - gap * 2) / 3;
      const ty = 720;
      const tiles = [
        { lbl: "WYDARZENIA", val: String(stats.eventsCount) },
        { lbl: "WSPÓLNE KM", val: `${stats.sharedKm.toLocaleString("pl-PL")}` },
        { lbl: "TOP MIASTO", val: stats.topCity ? stats.topCity[0].slice(0, 12) : "—" },
      ];
      tiles.forEach((t, i) => {
        const x = pad + i * (tw + gap);
        ctx.fillStyle = "#141822";
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x, ty, tw, 180, 28);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.fillStyle = "#94a3b8";
        ctx.font = "700 19px ui-monospace, monospace";
        ctx.fillText(t.lbl, x + tw / 2, ty + 48);

        ctx.fillStyle = "#ffffff";
        ctx.font = "800 42px Syne, system-ui, sans-serif";
        ctx.fillText(t.val, x + tw / 2, ty + 118);
      });

      // Karta: Od tego się zaczęło + Top Artysta
      ctx.fillStyle = "#141822";
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.roundRect(pad, 955, W - pad * 2, 340, 36);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.fillStyle = "#60a5fa";
      ctx.font = "700 22px ui-monospace, monospace";
      ctx.fillText("OD TEGO SIĘ ZACZĘŁO", pad + 44, 1020);

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 40px Syne, system-ui, sans-serif";
      ctx.fillText(
        stats.firstShared ? stats.firstShared.artysta.slice(0, 28) : "Jeszcze przed Wami",
        pad + 44,
        1084
      );
      ctx.fillStyle = "#94a3b8";
      ctx.font = "500 26px system-ui, sans-serif";
      ctx.fillText(
        stats.firstShared
          ? `${stats.firstShared.event || "Koncert"} • ${stats.firstShared.miasto} • ${stats.firstShared.data || stats.firstShared.rok}`
          : "Oznaczcie swój pierwszy wspólny koncert",
        pad + 44,
        1136
      );

      if (stats.topArtist) {
        ctx.fillStyle = "#60a5fa";
        ctx.font = "700 20px ui-monospace, monospace";
        ctx.fillText(
          `NAJCZĘSTSZY WSPÓLNY ARTYSTA: ${stats.topArtist[0].toUpperCase()} (${stats.topArtist[1]}×)`,
          pad + 44,
          1230
        );
      }

      // Stopka
      ctx.textAlign = "center";
      ctx.fillStyle = "#64748b";
      ctx.font = "600 22px ui-monospace, monospace";
      ctx.fillText("FEST LIFE  •  CONCERT PASSPORT", W / 2, H - 110);

      const safeF = (data.friend.username || "Friend").replace(/[^a-z0-9]+/gi, "_");
      const mode = await downloadCanvasPng(canvas, `Fest_Life_Friendship_${safeF}.png`);
      toast.success(
        mode === "shared"
          ? "Wybierz „Zachowaj obrazek” na liście udostępniania!"
          : "Zapisano Kartę Przyjaźni 9:16 (PNG)!"
      );
    } catch {
      toast.error("Nie udało się zapisać Karty Przyjaźni.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Karta Przyjaźni"
      description={data ? `${data.me.display_name} × ${data.friend.display_name}` : ""}
      maxWidthClass="max-w-lg"
    >
      {loading ? (
        <div className="flex flex-col items-center gap-3 py-12 text-xs text-[var(--text-muted)]">
          <GlassSpinner size="md" />
          <span>Liczenie wspólnej historii koncertowej...</span>
        </div>
      ) : data && stats ? (
        <div className="space-y-4 pb-6">
          {/* Główna karta */}
          <div className="fl-surface otera-hero rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 text-center">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
              {stats.tier.code} • {stats.tier.label}
            </div>

            <div className="mt-4 flex items-center justify-center gap-4">
              {[data.me, data.friend].map((person, idx) => (
                <div key={idx} className="flex flex-col items-center gap-1.5">
                  <div className="h-16 w-16 overflow-hidden rounded-full border-2 border-[var(--border-strong)] bg-[var(--surface-2)] shadow-md">
                    {person.avatar_url ? (
                      <img src={person.avatar_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full w-full place-items-center font-display text-base font-extrabold">
                        {(person.display_name || person.username || "FL").slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <span className="max-w-[110px] truncate text-xs font-bold">
                    {person.display_name}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4">
              <div className="tabular-nums font-display text-4xl font-extrabold leading-none">
                {stats.totalShared}
              </div>
              <div className="mt-1 font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Wspólnych koncertów
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/80 px-2 py-2">
                <div className="tabular-nums whitespace-nowrap font-display text-sm font-extrabold">
                  {stats.eventsCount}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">Wydarzenia</div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/80 px-2 py-2">
                <div className="tabular-nums whitespace-nowrap font-display text-sm font-extrabold">
                  {stats.sharedKm.toLocaleString("pl-PL")} km
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">Razem</div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/80 px-2 py-2">
                <div className="truncate font-display text-xs font-extrabold leading-5">
                  {stats.topCity ? stats.topCity[0] : "—"}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">Top miasto</div>
              </div>
            </div>
          </div>

          {/* Kamienie milowe */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--accent)]">
                <IconCalendarEvent size={13} /> Od tego się zaczęło
              </div>
              {stats.firstShared ? (
                <>
                  <div className="mt-1 truncate font-display text-sm font-bold">
                    {stats.firstShared.artysta}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                    {stats.firstShared.event || "Koncert"} • {stats.firstShared.miasto} ({stats.firstShared.data || stats.firstShared.rok})
                  </div>
                </>
              ) : (
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Brak wspólnych koncertów w bazie
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--accent)]">
                <IconAward size={13} /> Najczęstszy artysta
              </div>
              {stats.topArtist ? (
                <>
                  <div className="mt-1 truncate font-display text-sm font-bold">
                    {stats.topArtist[0]}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Widziany razem {stats.topArtist[1]}×
                  </div>
                </>
              ) : (
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">—</div>
              )}
            </div>
          </div>

          {/* Lista wspólnych koncertów */}
          {data.shared_concerts.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1.5 font-display text-xs font-bold text-[var(--text-muted)]">
                <IconUsers size={13} /> Wspólna oś czasu ({data.shared_concerts.length})
              </div>
              <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                {[...data.shared_concerts].reverse().map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 truncate font-semibold">
                        <IconMusic size={12} className="shrink-0 text-[var(--accent)]" />
                        <span className="truncate">{c.artysta}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[var(--text-muted)]">
                        <IconMapPin size={11} className="shrink-0" />
                        <span className="truncate">
                          {c.event || "Koncert"} • {c.miasto}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                      {c.data || c.rok}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={exporting}
            onClick={handleExportStoriesPng}
            className="fl-btn fl-btn-primary w-full justify-center !text-xs"
          >
            <IconDownload size={15} />
            {exporting ? "Generowanie PNG..." : "Pobierz Kartę Przyjaźni 9:16 (PNG)"}
          </button>

          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--text-muted)]">
            <IconRoute size={13} className="text-[var(--accent)]" />
            Obejmuje potwierdzone wspólne koncerty oraz zbieżne występy na tych samych eventach.
          </p>
        </div>
      ) : (
        <p className="py-8 text-center text-xs text-[var(--text-muted)]">
          Brak danych karty przyjaźni.
        </p>
      )}
    </BottomSheet>
  );
};