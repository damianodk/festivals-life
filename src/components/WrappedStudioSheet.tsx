import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { IconDownload, IconSparkles } from "@tabler/icons-react";
import type { Concert, ThemeId, UserSettings } from "../types";
import { getCityCoords, haversineKm } from "../lib/geo";
import { downloadCanvasPng } from "../lib/downloadImage";
import { BottomSheet } from "./ui/BottomSheet";

interface WrappedStudioSheetProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  allConcerts: Concert[];
  settings: UserSettings;
  cityCoords: Record<string, [number, number]>;
  theme: ThemeId;
}

type WrappedStyleId = "noir" | "cream" | "editorial";

interface WrappedPalette {
  label: string;
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  glowA: string;
  glowB: string;
}

const WRAPPED_STYLES: Record<WrappedStyleId, WrappedPalette> = {
  noir: {
    label: "Noir",
    bg: "#09090d",
    surface: "#14141c",
    border: "rgba(255,255,255,0.12)",
    text: "#f5f5f7",
    muted: "#9ca3af",
    accent: "#ff4d6d",
    glowA: "rgba(255,77,109,0.22)",
    glowB: "rgba(99,102,241,0.18)",
  },
  cream: {
    label: "Cream",
    bg: "#f6eee6",
    surface: "#fffaf5",
    border: "rgba(28,20,24,0.12)",
    text: "#1a1417",
    muted: "#6d5f66",
    accent: "#d93855",
    glowA: "rgba(217,56,85,0.14)",
    glowB: "rgba(234,88,12,0.12)",
  },
  editorial: {
    label: "Editorial Mono",
    bg: "#101114",
    surface: "#181a1f",
    border: "rgba(255,255,255,0.14)",
    text: "#ffffff",
    muted: "#9ca3af",
    accent: "#e5e7eb",
    glowA: "rgba(255,255,255,0.08)",
    glowB: "rgba(148,163,184,0.08)",
  },
};

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number,
  startSize: number,
  minSize: number,
  weight = 800
): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px Syne, system-ui, -apple-system, sans-serif`;
    if (ctx.measureText(text).width <= maxW) break;
    size -= 2;
  }
  return size;
}

export const WrappedStudioSheet: React.FC<WrappedStudioSheetProps> = ({
  open,
  onOpenChange,
  allConcerts,
  settings,
  cityCoords,
  theme,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [styleId, setStyleId] = useState<WrappedStyleId>(() =>
    String(theme).toLowerCase().includes("cream") || String(theme).toLowerCase().includes("light")
      ? "cream"
      : String(theme).toLowerCase().includes("space") || String(theme).toLowerCase().includes("nasa")
      ? "editorial"
      : "noir"
  );
  const [exporting, setExporting] = useState(false);

  const years = useMemo(() => {
    const s = new Set<number>();
    allConcerts.forEach((c) => {
      if (c.rok) s.add(c.rok);
    });
    return [...s].sort((a, b) => b - a);
  }, [allConcerts]);

  const summary = useMemo(() => {
    const list =
      selectedYear === "all"
        ? allConcerts
        : allConcerts.filter((c) => String(c.rok) === selectedYear);

    const artistMap = new Map<string, number>();
    const cityMap = new Map<string, number>();
    const countrySet = new Set<string>();
    const eventSet = new Set<string>();
    const genreMap = new Map<string, number>();
    const countedTrips = new Set<string>();
    const home = settings.hometown_coords || [52.4064, 16.9252];
    let totalKm = 0;

    for (const c of list) {
      if (c.artysta) artistMap.set(c.artysta, (artistMap.get(c.artysta) || 0) + 1);
      if (c.miasto) cityMap.set(c.miasto, (cityMap.get(c.miasto) || 0) + 1);
      if (c.kraj) countrySet.add(c.kraj.toLowerCase());
      if (c.event) eventSet.add(`${c.event}|${c.rok || ""}`);
      if (c.gatunek) genreMap.set(c.gatunek, (genreMap.get(c.gatunek) || 0) + 1);

      const coords = getCityCoords(c.miasto, cityCoords);
      const tk = `${c.rok}|${c.event}|${(c.miasto || "").toLowerCase()}`;
      if (coords && !countedTrips.has(tk)) {
        countedTrips.add(tk);
        const d = haversineKm(home[0], home[1], coords[0], coords[1]);
        if (d > 15) totalKm += Math.round(d * 2);
      }
    }

    const topArtists = [...artistMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const topCities = [...cityMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const topGenre = [...genreMap.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "Live Music";

    return {
      totalConcerts: list.length,
      uniqueArtists: artistMap.size,
      uniqueEvents: eventSet.size,
      uniqueCities: cityMap.size,
      uniqueCountries: countrySet.size,
      totalKm,
      topArtists,
      topCities,
      topGenre,
    };
  }, [allConcerts, selectedYear, settings.hometown_coords, cityCoords]);

  const drawCard = (canvas: HTMLCanvasElement) => {
    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pal = WRAPPED_STYLES[styleId];
    const pad = 84;

    // Tło + subtelna poświata
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);

    const g1 = ctx.createRadialGradient(W * 0.85, H * 0.14, 40, W * 0.85, H * 0.14, 720);
    g1.addColorStop(0, pal.glowA);
    g1.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.15, H * 0.85, 40, W * 0.15, H * 0.85, 700);
    g2.addColorStop(0, pal.glowB);
    g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Subtelna ramka edytorska
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(42, 42, W - 84, H - 84, 48);
    ctx.stroke();

    // Górna belka: logo FL + zakres lat
    ctx.fillStyle = pal.surface;
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(pad, 108, 86, 86, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(pad + 64, 130, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.text;
    ctx.font = "800 34px Syne, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("FL", pad + 43, 154);

    ctx.textAlign = "left";
    ctx.fillStyle = pal.text;
    ctx.font = "800 34px Syne, system-ui, sans-serif";
    ctx.fillText("FEST LIFE", pad + 110, 138);

    ctx.fillStyle = pal.muted;
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.fillText(
      selectedYear === "all" ? "ARCHIWUM KONCERTOWE" : `PODSUMOWANIE ${selectedYear}`,
      pad + 110,
      174
    );

    // Pigułka roku po prawej
    const yearBadge = selectedYear === "all" ? "ALL TIME" : selectedYear;
    ctx.font = "700 24px ui-monospace, monospace";
    const ybw = ctx.measureText(yearBadge).width + 48;
    ctx.fillStyle = pal.surface;
    ctx.strokeStyle = pal.border;
    ctx.beginPath();
    ctx.roundRect(W - pad - ybw, 122, ybw, 56, 28);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.textAlign = "center";
    ctx.fillText(yearBadge, W - pad - ybw / 2, 151);

    // Sekcja Hero: Łączna liczba koncertów
    ctx.textAlign = "left";
    ctx.fillStyle = pal.muted;
    ctx.font = "600 26px system-ui, sans-serif";
    ctx.fillText("KONCERTY NA ŻYWO", pad, 290);

    ctx.fillStyle = pal.text;
    ctx.font = "800 184px Syne, system-ui, sans-serif";
    ctx.fillText(String(summary.totalConcerts), pad, 412);

    ctx.fillStyle = pal.muted;
    ctx.font = "500 28px system-ui, sans-serif";
    ctx.fillText(
      `${summary.uniqueArtists} artystów  •  ${summary.uniqueEvents} wydarzeń  •  ${summary.topGenre}`,
      pad,
      516
    );

    // 3 kafelki metryk podróży
    const gap = 22;
    const tileW = (W - pad * 2 - gap * 2) / 3;
    const tileY = 580;
    const tiles = [
      { label: "DYSTANS", val: `${summary.totalKm.toLocaleString("pl-PL")} km` },
      { label: "MIASTA", val: String(summary.uniqueCities) },
      { label: "KRAJE", val: String(summary.uniqueCountries) },
    ];
    tiles.forEach((t, i) => {
      const tx = pad + i * (tileW + gap);
      ctx.fillStyle = pal.surface;
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(tx, tileY, tileW, 178, 28);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.fillStyle = pal.muted;
      ctx.font = "700 20px ui-monospace, monospace";
      ctx.fillText(t.label, tx + 28, tileY + 46);

      const fs = fitFont(ctx, t.val, tileW - 56, 52, 30, 800);
      ctx.fillStyle = pal.text;
      ctx.font = `800 ${fs}px Syne, system-ui, sans-serif`;
      ctx.fillText(t.val, tx + 28, tileY + 118);
    });

    // Karta TOP 5 ARTYŚCI
    const artY = 805;
    const artH = 560;
    ctx.fillStyle = pal.surface;
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(pad, artY, W - pad * 2, artH, 36);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = pal.accent;
    ctx.font = "700 22px ui-monospace, monospace";
    ctx.fillText("TOP ARTYŚCI NA ŻYWO", pad + 42, artY + 56);

    if (summary.topArtists.length === 0) {
      ctx.fillStyle = pal.muted;
      ctx.font = "500 28px system-ui, sans-serif";
      ctx.fillText("Brak koncertów w tym okresie", pad + 42, artY + 150);
    } else {
      const maxA = summary.topArtists[0][1] || 1;
      summary.topArtists.forEach(([name, count], idx) => {
        const rowY = artY + 118 + idx * 84;
        ctx.fillStyle = pal.muted;
        ctx.font = "700 24px ui-monospace, monospace";
        ctx.textAlign = "left";
        ctx.fillText(`0${idx + 1}`, pad + 42, rowY + 12);

        const clipped = name.length > 26 ? `${name.slice(0, 24)}…` : name;
        const nSize = fitFont(ctx, clipped, W - pad * 2 - 240, 34, 24, 800);
        ctx.fillStyle = pal.text;
        ctx.font = `800 ${nSize}px Syne, system-ui, sans-serif`;
        ctx.fillText(clipped, pad + 106, rowY + 10);

        ctx.textAlign = "right";
        ctx.fillStyle = pal.accent;
        ctx.font = "700 28px ui-monospace, monospace";
        ctx.fillText(`${count}×`, W - pad - 42, rowY + 10);

        // Minimalistyczny pasek proporcji
        const barX = pad + 106;
        const barW = W - pad * 2 - 148;
        ctx.fillStyle = pal.border;
        ctx.beginPath();
        ctx.roundRect(barX, rowY + 38, barW, 8, 4);
        ctx.fill();

        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.roundRect(barX, rowY + 38, Math.max(24, (barW * count) / maxA), 8, 4);
        ctx.fill();
      });
    }

    // Karta TOP MIASTA
    const cityY = 1410;
    const cityH = 290;
    ctx.fillStyle = pal.surface;
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(pad, cityY, W - pad * 2, cityH, 36);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = pal.muted;
    ctx.font = "700 22px ui-monospace, monospace";
    ctx.fillText("NAJCZĘSTSZE MIASTA", pad + 42, cityY + 54);

    const cityTileW = (W - pad * 2 - 84 - 20) / 2;
    summary.topCities.forEach(([city, cnt], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = pad + 42 + col * (cityTileW + 20);
      const cy = cityY + 86 + row * 90;

      ctx.fillStyle = pal.bg;
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cityTileW, 74, 20);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.fillStyle = pal.text;
      ctx.font = "700 26px system-ui, sans-serif";
      const label = city.length > 16 ? `${city.slice(0, 14)}…` : city;
      ctx.fillText(label, cx + 22, cy + 39);

      ctx.textAlign = "right";
      ctx.fillStyle = pal.accent;
      ctx.font = "700 24px ui-monospace, monospace";
      ctx.fillText(String(cnt), cx + cityTileW - 22, cy + 39);
    });

    // Stopka
    ctx.textAlign = "center";
    ctx.fillStyle = pal.muted;
    ctx.font = "600 22px ui-monospace, monospace";
    ctx.fillText(
      `BAZA: ${settings.hometown.toUpperCase()}  •  FEST LIFE`,
      W / 2,
      H - 110
    );
  };

  useEffect(() => {
    if (!open || !previewCanvasRef.current) return;
    drawCard(previewCanvasRef.current);
  }, [open, selectedYear, styleId, summary, settings.hometown]);

  const handleDownload = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const out = document.createElement("canvas");
      drawCard(out);
      const filename = `Fest_Life_Wrapped_${selectedYear}_${styleId}.png`;
      const mode = await downloadCanvasPng(out, filename);
      toast.success(
        mode === "shared"
          ? "Wybierz „Zachowaj obrazek” na liście udostępniania!"
          : "Pobrano kartę Wrapped 9:16 PNG!"
      );
    } catch {
      toast.error("Nie udało się zapisać karty Wrapped.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Wrapped Studio 9:16"
      description="Wygeneruj minimalistyczną kartę 1080×1920 na Instagram Stories"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4 pb-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              Zakres czasu
            </label>
            <select
              className="fl-input w-full text-xs"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
            >
              <option value="all">Wszystkie lata ({allConcerts.length})</option>
              {years.map((y) => (
                <option key={y} value={String(y)}>
                  Rok {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              Styl karty
            </label>
            <div className="grid grid-cols-3 gap-1">
              {(Object.keys(WRAPPED_STYLES) as WrappedStyleId[]).map((sid) => (
                <button
                  key={sid}
                  type="button"
                  onClick={() => setStyleId(sid)}
                  className={`rounded-xl border px-2 py-2 text-[11px] font-semibold transition-colors ${
                    styleId === sid
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                      : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {WRAPPED_STYLES[sid].label.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Podgląd 9:16 na żywo */}
        <div className="flex justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
          <canvas
            ref={previewCanvasRef}
            className="max-h-[46vh] w-auto rounded-2xl shadow-2xl"
            style={{ aspectRatio: "9 / 16" }}
          />
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={handleDownload}
          className="fl-btn fl-btn-primary w-full justify-center"
        >
          <IconDownload size={16} />
          {exporting ? "Generowanie PNG..." : "Pobierz kartę Wrapped 9:16 (PNG)"}
        </button>

        <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--text-muted)]">
          <IconSparkles size={13} className="text-[var(--accent)]" />
          Na iPhonie otworzy się natywne okno udostępniania — kliknij „Zachowaj obrazek”.
        </p>
      </div>
    </BottomSheet>
  );
};