import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  IconDownload,
  IconMapPin,
  IconMusic,
  IconSparkles,
  IconTicket,
} from "@tabler/icons-react";
import type { Concert } from "../types";
import { BottomSheet } from "./ui/BottomSheet";
import { downloadCanvasPng } from "../lib/downloadImage";

export interface MatchData {
  nameA: string;
  listA: Partial<Concert>[];
  nameB: string;
  listB: Partial<Concert>[];
}

interface ConcertMatchSheetProps {
  data: MatchData | null;
  onClose: () => void;
}

function fitTextSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  weight = 800,
  family = "Syne, system-ui, sans-serif"
): number {
  let size = maxSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

export const ConcertMatchSheet: React.FC<ConcertMatchSheetProps> = ({ data, onClose }) => {
  const [exporting, setExporting] = useState(false);

  const match = useMemo(() => {
    if (!data) return null;

    const mapA = new Map<string, string>();
    const mapB = new Map<string, string>();
    const evA = new Map<string, string>();
    const evB = new Map<string, string>();
    const cityA = new Map<string, string>();
    const cityB = new Map<string, string>();

    for (const c of data.listA) {
      const a = (c.artysta || "").trim();
      if (a) mapA.set(a.toLowerCase(), a);
      const ev = (c.event || "").trim();
      if (ev) {
        const lbl = c.rok ? `${ev} (${c.rok})` : ev;
        evA.set(`${ev.toLowerCase()}|${c.rok || ""}`, lbl);
      }
      const ci = (c.miasto || "").trim();
      if (ci) cityA.set(ci.toLowerCase(), ci);
    }

    for (const c of data.listB) {
      const a = (c.artysta || "").trim();
      if (a) mapB.set(a.toLowerCase(), a);
      const ev = (c.event || "").trim();
      if (ev) {
        const lbl = c.rok ? `${ev} (${c.rok})` : ev;
        evB.set(`${ev.toLowerCase()}|${c.rok || ""}`, lbl);
      }
      const ci = (c.miasto || "").trim();
      if (ci) cityB.set(ci.toLowerCase(), ci);
    }

    const sharedArtists = [...mapA.entries()]
      .filter(([k]) => mapB.has(k))
      .map(([, v]) => v)
      .sort((a, b) => a.localeCompare(b, "pl"));

    const sharedEvents = [...evA.entries()]
      .filter(([k]) => evB.has(k))
      .map(([, v]) => v)
      .sort((a, b) => b.localeCompare(a, "pl"));

    const sharedCities = [...cityA.entries()]
      .filter(([k]) => cityB.has(k))
      .map(([, v]) => v)
      .sort((a, b) => a.localeCompare(b, "pl"));

    const minArtists = Math.max(1, Math.min(mapA.size, mapB.size));
    const minEvents = Math.max(1, Math.min(evA.size, evB.size));
    const artistScore = Math.min(1, sharedArtists.length / minArtists);
    const eventScore = Math.min(1, sharedEvents.length / minEvents);
    const pct =
      mapA.size === 0 || mapB.size === 0
        ? 0
        : Math.min(100, Math.round(artistScore * 72 + eventScore * 28));

    const vibe =
      pct >= 80
        ? "Koncertowe Bratnie Dusze"
        : pct >= 55
        ? "Idealna Ekipa Festiwalowa"
        : pct >= 30
        ? "Wspólne Wibracje pod Sceną"
        : "Muzyczni Odkrywcy";

    return {
      pct,
      vibe,
      sharedArtists,
      sharedEvents,
      sharedCities,
    };
  }, [data]);

  const handleExportStoriesPng = async () => {
    if (!data || !match || exporting) return;
    setExporting(true);

    try {
      const W = 1080;
      const H = 1920;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Brak kontekstu Canvas");

      const cs = getComputedStyle(document.documentElement);
      const bg = cs.getPropertyValue("--bg").trim() || "#0c0a14";
      const surface = cs.getPropertyValue("--surface").trim() || "#161322";
      const text = cs.getPropertyValue("--text").trim() || "#f5f5f7";
      const muted = cs.getPropertyValue("--text-muted").trim() || "#a1a1aa";
      const accent = cs.getPropertyValue("--accent").trim() || "#ff4d6d";
      const border = cs.getPropertyValue("--border-strong").trim() || "rgba(255,255,255,0.16)";

      // Tło + subtelny gradient mesh Otera
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const g1 = ctx.createRadialGradient(W * 0.85, H * 0.14, 40, W * 0.85, H * 0.14, 720);
      g1.addColorStop(0, "rgba(22, 82, 240, 0.34)");
      g1.addColorStop(1, "rgba(22, 82, 240, 0)");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, W, H);

      const g2 = ctx.createRadialGradient(W * 0.16, H * 0.84, 40, W * 0.16, H * 0.84, 720);
      g2.addColorStop(0, "rgba(255, 118, 64, 0.30)");
      g2.addColorStop(1, "rgba(255, 118, 64, 0)");
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, W, H);

      const g3 = ctx.createRadialGradient(W * 0.5, H * 0.38, 40, W * 0.5, H * 0.38, 640);
      g3.addColorStop(0, "rgba(244, 151, 255, 0.22)");
      g3.addColorStop(1, "rgba(244, 151, 255, 0)");
      ctx.fillStyle = g3;
      ctx.fillRect(0, 0, W, H);

      // Nagłówek FL
      const pad = 84;
      ctx.fillStyle = surface;
      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(pad, 110, 96, 96, 26);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(pad + 72, 134, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = text;
      ctx.font = "800 38px Syne, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("FL", pad + 48, 162);

      ctx.textAlign = "left";
      ctx.fillStyle = text;
      ctx.font = "800 36px Syne, system-ui, sans-serif";
      ctx.fillText("FEST LIFE", pad + 124, 146);

      ctx.fillStyle = muted;
      ctx.font = "600 24px system-ui, sans-serif";
      ctx.fillText("CONCERT MATCH 1v1", pad + 124, 184);

      // Nazwy duetu
      const duoText = `${data.nameA}  ×  ${data.nameB}`;
      const duoSize = fitTextSize(ctx, duoText, W - pad * 2, 56, 30, 800);
      ctx.textAlign = "center";
      ctx.fillStyle = text;
      ctx.font = `800 ${duoSize}px Syne, system-ui, sans-serif`;
      ctx.fillText(duoText, W / 2, 340);

      // Główna karta z procentem dopasowania
      ctx.fillStyle = surface;
      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(pad, 410, W - pad * 2, 410, 44);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.font = "800 186px Syne, system-ui, sans-serif";
      ctx.fillText(`${match.pct}%`, W / 2, 585);

      ctx.fillStyle = text;
      const vibeSize = fitTextSize(ctx, match.vibe, W - pad * 2 - 80, 42, 24, 700);
      ctx.font = `700 ${vibeSize}px Syne, system-ui, sans-serif`;
      ctx.fillText(match.vibe, W / 2, 720);

      // 3 kafelki KPI
      const gap = 24;
      const tileW = (W - pad * 2 - gap * 2) / 3;
      const tileY = 865;
      const tiles = [
        { label: "Wspólni artyści", val: String(match.sharedArtists.length) },
        { label: "Wspólne eventy", val: String(match.sharedEvents.length) },
        { label: "Wspólne miasta", val: String(match.sharedCities.length) },
      ];
      tiles.forEach((t, i) => {
        const tx = pad + i * (tileW + gap);
        ctx.fillStyle = surface;
        ctx.strokeStyle = border;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(tx, tileY, tileW, 195, 32);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = text;
        ctx.font = "800 68px Syne, system-ui, sans-serif";
        ctx.fillText(t.val, tx + tileW / 2, tileY + 86);

        ctx.fillStyle = muted;
        ctx.font = "600 22px system-ui, sans-serif";
        ctx.fillText(t.label, tx + tileW / 2, tileY + 148);
      });

      // Lista wspólnych artystów
      const drawChipSection = (title: string, items: string[], startY: number, maxItems: number) => {
        ctx.fillStyle = surface;
        ctx.strokeStyle = border;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(pad, startY, W - pad * 2, 275, 36);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = "left";
        ctx.fillStyle = muted;
        ctx.font = "700 24px system-ui, sans-serif";
        ctx.fillText(title, pad + 38, startY + 52);

        const shown = items.slice(0, maxItems);
        if (!shown.length) {
          ctx.fillStyle = muted;
          ctx.font = "500 26px system-ui, sans-serif";
          ctx.fillText("Czas na pierwszy wspólny wyjazd!", pad + 38, startY + 140);
          return;
        }

        let cx = pad + 38;
        let cy = startY + 95;
        const maxRight = W - pad - 38;
        ctx.font = "700 24px system-ui, sans-serif";

        for (const label of shown) {
          const clipped = label.length > 26 ? `${label.slice(0, 24)}…` : label;
          const tw = ctx.measureText(clipped).width + 44;
          if (cx + tw > maxRight) {
            cx = pad + 38;
            cy += 64;
          }
          if (cy + 52 > startY + 258) break;

          ctx.fillStyle = bg;
          ctx.strokeStyle = border;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(cx, cy, tw, 50, 25);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = text;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(clipped, cx + 22, cy + 26);
          cx += tw + 14;
        }
      };

      drawChipSection("WSPÓLNI ARTYŚCI NA ŻYWO", match.sharedArtists, 1105, 8);
      drawChipSection("WSPÓLNE FESTIWALE I EVENTY", match.sharedEvents, 1415, 6);

      // Stopka
      ctx.textAlign = "center";
      ctx.fillStyle = muted;
      ctx.font = "600 24px system-ui, sans-serif";
      ctx.fillText("FEST LIFE  •  Twoja koncertowa historia", W / 2, H - 96);

      const safeA = data.nameA.replace(/[^a-z0-9]/gi, "_").slice(0, 16);
      const safeB = data.nameB.replace(/[^a-z0-9]/gi, "_").slice(0, 16);
      const mode = await downloadCanvasPng(canvas, `Fest_Life_Match_${safeA}_${safeB}.png`);
      toast.success(mode === "shared" ? "Wybierz Zachowaj obrazek na liście!" : "Zapisano kartę Concert Match 9:16 na Stories!");
    } catch {
      toast.error("Nie udało się wygenerować karty Stories.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <BottomSheet
      open={!!data}
      onOpenChange={(o) => !o && onClose()}
      title="Concert Match 1v1"
      description={data ? `${data.nameA} × ${data.nameB}` : ""}
      maxWidthClass="max-w-lg"
    >
      {data && match && (
        <div className="space-y-4 pb-4">
          <div className="otera-hero rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)] p-5 text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)]/85 px-3 py-1 text-[11px] font-semibold text-[var(--accent)]">
              <IconSparkles size={13} /> Koncertowe dopasowanie
            </div>
            <div className="tabular-nums mt-2 font-display text-5xl font-extrabold text-[var(--accent)]">
              {match.pct}%
            </div>
            <div className="mt-1 font-display text-sm font-bold">{match.vibe}</div>

            <button
              type="button"
              disabled={exporting}
              onClick={handleExportStoriesPng}
              className="fl-btn fl-btn-primary mt-4 !rounded-full !px-4 !py-1.5 !text-xs"
            >
              <IconDownload size={14} />
              {exporting ? "Generowanie..." : "Pobierz kartę 9:16 (Stories)"}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
              <div className="tabular-nums font-display text-xl font-extrabold">
                {match.sharedArtists.length}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">Wspólni artyści</div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
              <div className="tabular-nums font-display text-xl font-extrabold">
                {match.sharedEvents.length}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">Wspólne eventy</div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
              <div className="tabular-nums font-display text-xl font-extrabold">
                {match.sharedCities.length}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">Wspólne miasta</div>
            </div>
          </div>

          {match.sharedArtists.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                <IconMusic size={13} className="text-[var(--accent)]" /> Wspólni artyści na żywo
              </div>
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
                {match.sharedArtists.map((a) => (
                  <span
                    key={a}
                    className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-semibold"
                  >
                    {a}
                  </span>
                ))}
              </div>
            </div>
          )}

          {match.sharedEvents.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                <IconTicket size={13} className="text-[var(--accent)]" /> Wspólne festiwale i eventy
              </div>
              <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto pr-1">
                {match.sharedEvents.map((ev) => (
                  <span
                    key={ev}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs"
                  >
                    {ev}
                  </span>
                ))}
              </div>
            </div>
          )}

          {match.sharedCities.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                <IconMapPin size={13} className="text-[var(--accent)]" /> Wspólne miasta
              </div>
              <div className="flex flex-wrap gap-1.5">
                {match.sharedCities.map((c) => (
                  <span
                    key={c}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-xs text-[var(--text-muted)]"
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
};