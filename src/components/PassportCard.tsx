import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  IconAward,
  IconCheck,
  IconCompass,
  IconDownload,
  IconMusic,
  IconTicket,
} from "@tabler/icons-react";
import type { Concert, EventMeta, UserSettings } from "../types";
import {
  type PassportStamp,
  type StampCategory,
  computePassportStamps,
} from "../lib/passport";
import { downloadCanvasPng } from "../lib/downloadImage";

interface PassportCardProps {
  concerts: Concert[];
  eventsMeta?: Record<string, EventMeta>;
  settings?: UserSettings;
  cityCoords?: Record<string, [number, number]>;
  ownerLabel?: string;
  compact?: boolean;
}

const CATEGORY_META: Record<StampCategory, { label: string; icon: React.ReactNode }> = {
  volume: { label: "Archiwum", icon: <IconTicket size={13} stroke={1.8} /> },
  travel: { label: "Podróże", icon: <IconCompass size={13} stroke={1.8} /> },
  loyalty: { label: "Lojalność", icon: <IconAward size={13} stroke={1.8} /> },
  culture: { label: "Scena", icon: <IconMusic size={13} stroke={1.8} /> },
};

export const PassportCard: React.FC<PassportCardProps> = ({
  concerts,
  eventsMeta,
  settings,
  cityCoords,
  ownerLabel = "FEST LIFE",
  compact = false,
}) => {
  const [filterMode, setFilterMode] = useState<"all" | "unlocked" | "locked">("all");
  const [exporting, setExporting] = useState(false);

  const stamps = useMemo(
    () => computePassportStamps(concerts, eventsMeta, settings, cityCoords),
    [concerts, eventsMeta, settings, cityCoords]
  );

  const unlockedStamps = useMemo(() => stamps.filter((s) => s.unlocked), [stamps]);

  const visibleStamps = useMemo(() => {
    const base =
      filterMode === "unlocked"
        ? unlockedStamps
        : filterMode === "locked"
        ? stamps.filter((s) => !s.unlocked)
        : stamps;
    return [...base].sort((a, b) => Number(b.unlocked) - Number(a.unlocked));
  }, [stamps, unlockedStamps, filterMode]);

  const completionPct = stamps.length
    ? Math.round((unlockedStamps.length / stamps.length) * 100)
    : 0;

  const handleExportPassportPng = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const W = 1080;
      const H = 1350;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Brak kontekstu 2D");

      const cs = getComputedStyle(document.documentElement);
      const bg = cs.getPropertyValue("--bg").trim() || "#0d0d12";
      const surface = cs.getPropertyValue("--surface").trim() || "#16161e";
      const text = cs.getPropertyValue("--text").trim() || "#f4f4f6";
      const muted = cs.getPropertyValue("--text-muted").trim() || "#9ca3af";
      const accent = cs.getPropertyValue("--accent").trim() || "#ff4d6d";
      const border = cs.getPropertyValue("--border-strong").trim() || "rgba(255,255,255,0.16)";

      const pad = 72;

      // Tło edytorskie z podwójną ramką paszportową
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(34, 34, W - 68, H - 68, 36);
      ctx.stroke();

      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(48, 48, W - 96, H - 96, 28);
      ctx.stroke();
      ctx.restore();

      // Nagłówek Paszportu
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = accent;
      ctx.font = "700 20px ui-monospace, SFMono-Regular, monospace";
      ctx.fillText("CONCERT PASSPORT  •  OFFICIAL RECORD", pad, 108);

      ctx.fillStyle = text;
      ctx.font = "800 48px Syne, system-ui, sans-serif";
      const safeOwner = ownerLabel.length > 22 ? `${ownerLabel.slice(0, 20)}…` : ownerLabel;
      ctx.fillText(safeOwner.toUpperCase(), pad, 162);

      // Licznik pieczątek po prawej
      ctx.textAlign = "right";
      ctx.fillStyle = text;
      ctx.font = "800 44px Syne, system-ui, sans-serif";
      ctx.fillText(`${unlockedStamps.length}/${stamps.length}`, W - pad, 146);
      ctx.fillStyle = muted;
      ctx.font = "600 18px ui-monospace, monospace";
      ctx.fillText(`ODBLOKOWANE (${completionPct}%)`, W - pad, 184);

      // Linia podziału
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pad, 218);
      ctx.lineTo(W - pad, 218);
      ctx.stroke();

      // Siatka pieczątek (3 kolumny × 4 wiersze = 12 najważniejszych pieczątek)
      const toDraw: PassportStamp[] = [
        ...unlockedStamps,
        ...stamps.filter((s) => !s.unlocked),
      ].slice(0, 12);

      const cols = 3;
      const gap = 22;
      const cellW = (W - pad * 2 - gap * (cols - 1)) / cols;
      const cellH = 228;
      const startY = 250;

      toDraw.forEach((st, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const x = pad + col * (cellW + gap);
        const y = startY + row * (cellH + gap);

        ctx.save();
        ctx.globalAlpha = st.unlocked ? 1 : 0.36;

        ctx.fillStyle = surface;
        ctx.strokeStyle = st.unlocked ? accent : border;
        ctx.lineWidth = st.unlocked ? 2.2 : 1.4;
        ctx.beginPath();
        ctx.roundRect(x, y, cellW, cellH, 24);
        ctx.fill();
        ctx.stroke();

        // Pieczątka — wewnętrzna przerywana obwódka
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x + 12, y + 12, cellW - 24, cellH - 24, 16);
        ctx.stroke();
        ctx.restore();

        // Kod serii + status
        ctx.textAlign = "left";
        ctx.fillStyle = st.unlocked ? accent : muted;
        ctx.font = "700 16px ui-monospace, monospace";
        ctx.fillText(st.code, x + 26, y + 40);

        ctx.textAlign = "right";
        ctx.fillStyle = st.unlocked ? accent : muted;
        ctx.font = "700 14px ui-monospace, monospace";
        ctx.fillText(st.unlocked ? "VERIFIED" : "LOCKED", x + cellW - 26, y + 40);

        // Tytuł odznaki
        ctx.textAlign = "left";
        ctx.fillStyle = text;
        ctx.font = "800 24px Syne, system-ui, sans-serif";
        ctx.fillText(st.title, x + 26, y + 104);

        // Opis / szczegół
        ctx.fillStyle = muted;
        ctx.font = "500 16px system-ui, sans-serif";
        const line = st.unlockedDetail
          ? `${st.unlockedDetail.slice(0, 22)}`
          : st.subtitle.slice(0, 26);
        ctx.fillText(line, x + 26, y + 140);

        // Metryka na dole
        ctx.fillStyle = st.unlocked ? text : muted;
        ctx.font = "700 16px ui-monospace, monospace";
        ctx.fillText(st.metricLabel, x + 26, y + cellH - 36);

        ctx.restore();
      });

      // Stopka paszportu (strefa MRZ)
      ctx.textAlign = "center";
      ctx.fillStyle = muted;
      ctx.font = "600 17px ui-monospace, monospace";
      const mrz = `P<FL<<${ownerLabel
        .replace(/[^a-z0-9]/gi, "<")
        .toUpperCase()
        .slice(0, 18)}<<<<${String(concerts.length).padStart(4, "0")}GIGS<<${new Date().getFullYear()}`;
      ctx.fillText(mrz, W / 2, H - 82);

      const safeSlug = ownerLabel.replace(/[^a-z0-9]/gi, "_").slice(0, 18) || "Passport";
      const mode = await downloadCanvasPng(canvas, `Fest_Life_Passport_${safeSlug}.png`);
      toast.success(
        mode === "shared"
          ? "Wybierz „Zachowaj obrazek” na liście udostępniania!"
          : "Zapisano Paszport Koncertowy (PNG)!"
      );
    } catch {
      toast.error("Nie udało się wyeksportować Paszportu.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Nagłówek i pasek postępu Paszportu */}
      <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
              Concert Passport
            </div>
            <h3 className="mt-0.5 font-display text-lg font-extrabold tracking-tight">
              Odznaki i pieczątki ({unlockedStamps.length} / {stamps.length})
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Odblokowywane automatycznie na podstawie Twojej historii koncertowej
            </p>
          </div>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPassportPng}
            className="fl-btn fl-btn-primary shrink-0 !px-3.5 !py-2 !text-xs"
          >
            <IconDownload size={14} />
            {exporting ? "Generowanie..." : "Pobierz Paszport PNG"}
          </button>
        </div>

        <div className="mt-3.5">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="font-mono text-[var(--text-muted)]">POSTĘP KOLEKCJI</span>
            <span className="tabular-nums font-mono font-bold text-[var(--accent)]">
              {completionPct}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `Wszystkie (${stamps.length})` },
              { id: "unlocked", label: `Zdobyte (${unlockedStamps.length})` },
              { id: "locked", label: `Do zdobycia (${stamps.length - unlockedStamps.length})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterMode(f.id)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                filterMode === f.id
                  ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                  : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Siatka pieczątek (minimalistyczna typografia, zero emoji) */}
      <div
        className={`grid gap-2.5 ${
          compact
            ? "grid-cols-1 sm:grid-cols-2"
            : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
        }`}
      >
        {visibleStamps.map((st) => {
          const cat = CATEGORY_META[st.category];
          const pct = Math.min(100, Math.round((st.progress / Math.max(1, st.target)) * 100));

          return (
            <div
              key={st.id}
              className={`relative flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                st.unlocked
                  ? "border-[var(--accent)]/60 bg-[var(--surface)]"
                  : "border-dashed border-[var(--border)] bg-[var(--surface)]/55 opacity-75"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider ${
                      st.unlocked
                        ? "border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]"
                        : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]"
                    }`}
                  >
                    {cat.icon}
                    {st.code}
                  </span>
                </div>

                {st.unlocked ? (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-500">
                    <IconCheck size={11} stroke={2.4} /> ZDOBYTE
                  </span>
                ) : (
                  <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                    {pct}%
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <div className="truncate font-display text-sm font-extrabold tracking-tight">
                  {st.title}
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                  {st.subtitle}
                </p>
                {st.unlockedDetail && (
                  <div className="mt-1.5 truncate font-mono text-[11px] font-semibold text-[var(--accent)]">
                    Rekord: {st.unlockedDetail}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                  <div
                    className={`h-full rounded-full ${
                      st.unlocked ? "bg-[var(--accent)]" : "bg-[var(--text-muted)]/45"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)]">
                  <span>{cat.label}</span>
                  <span className="tabular-nums font-semibold text-[var(--text)]">
                    {st.metricLabel}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};