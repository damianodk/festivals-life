import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  IconCalendarEvent,
  IconCompass,
  IconDownload,
  IconMapPin,
  IconStarFilled,
  IconTicket,
} from "@tabler/icons-react";
import type { ArtistMeta, Concert, EventMeta } from "../types";
import { getSupabase } from "../lib/supabase";
import { downloadCanvasPng } from "../lib/downloadImage";
import { BottomSheet } from "./ui/BottomSheet";

export type TicketSkinId = "glass" | "thermal" | "backstage" | "mono";

interface Ticket3DSheetProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  concert: Concert | null;
  allConcerts: Concert[];
  eventsMeta?: Record<string, EventMeta>;
  artistsMetaCache?: Record<string, ArtistMeta>;
  isCloud?: boolean;
}

const SKIN_OPTIONS: { id: TicketSkinId; label: string }[] = [
  { id: "glass", label: "Liquid Glass" },
  { id: "thermal", label: "Thermal Stub" },
  { id: "backstage", label: "Backstage" },
  { id: "mono", label: "Mono Press" },
];

const LOCAL_SKINS_KEY = "festivals_life_ticket_skins_v1";

function loadLocalSkin(concertId?: number): TicketSkinId | null {
  if (!concertId) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_SKINS_KEY) || "{}");
    const v = raw[String(concertId)];
    if (v === "glass" || v === "thermal" || v === "backstage" || v === "mono") return v;
  } catch {}
  return null;
}

function saveLocalSkin(concertId: number, skin: TicketSkinId) {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_SKINS_KEY) || "{}");
    raw[String(concertId)] = skin;
    localStorage.setItem(LOCAL_SKINS_KEY, JSON.stringify(raw));
  } catch {}
}

export const Ticket3DSheet: React.FC<Ticket3DSheetProps> = ({
  open,
  onOpenChange,
  concert,
  allConcerts,
  eventsMeta = {},
  artistsMetaCache = {},
  isCloud = false,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [skin, setSkin] = useState<TicketSkinId>("glass");
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });
  const [gyroActive, setGyroActive] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!concert) return;
    const dbSkin = (concert as any).ticket_skin as TicketSkinId | undefined;
    const localSkin = loadLocalSkin(concert.id);
    setSkin(localSkin || dbSkin || "glass");
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  }, [concert]);

  // Obsługa żyroskopu (opcjonalnie po kliknięciu na iOS)
  useEffect(() => {
    if (!open || !gyroActive) return;
    const onOrientation = (e: DeviceOrientationEvent) => {
      const beta = Math.max(-35, Math.min(35, (e.beta ?? 45) - 45));
      const gamma = Math.max(-35, Math.min(35, e.gamma ?? 0));
      setTilt({
        rx: -(beta / 35) * 14,
        ry: (gamma / 35) * 14,
        gx: 50 + (gamma / 35) * 38,
        gy: 50 + (beta / 35) * 38,
      });
    };
    window.addEventListener("deviceorientation", onOrientation, true);
    return () => window.removeEventListener("deviceorientation", onOrientation, true);
  }, [open, gyroActive]);

  const concertMeta = useMemo(() => {
    if (!concert) return null;
    const sorted = [...allConcerts].sort((a, b) =>
      String(a.data || a.rok || "").localeCompare(String(b.data || b.rok || ""))
    );
    const idx = sorted.findIndex((c) => c.id === concert.id);
    const serialNumber = idx >= 0 ? idx + 1 : allConcerts.length;

    const eventKey = `${concert.event || "Koncert"}|${concert.rok || "?"}`;
    const meta = eventsMeta[eventKey];
    const eventPhoto = meta?.photos?.find((p: any) => !String(p.media_type || "").includes("video"))?.url;
    const artistImg = artistsMetaCache[(concert.artysta || "").trim().toLowerCase()]?.image_url;
    const bgImage = eventPhoto || meta?.poster || artistImg || "";

    // Deterministyczne paski kodu kreskowego z ID koncertu
    const seed = Number(concert.id || 17) * 2654435761;
    const bars = Array.from({ length: 28 }, (_, i) => {
      const bit = ((seed >>> (i % 24)) ^ (i * 13)) & 3;
      return bit === 0 ? 1 : bit === 1 ? 2 : bit === 2 ? 3 : 1.5;
    });

    return {
      serialNumber,
      serialCode: `FL-${String(concert.rok || new Date().getFullYear())}-${String(serialNumber).padStart(4, "0")}`,
      bgImage,
      bars,
    };
  }, [concert, allConcerts, eventsMeta, artistsMetaCache]);

  const handleSelectSkin = async (next: TicketSkinId) => {
    setSkin(next);
    if (!concert?.id) return;
    saveLocalSkin(concert.id, next);
    const sb = getSupabase();
    if (isCloud && sb) {
      await sb.from("concerts").update({ ticket_skin: next }).eq("id", concert.id);
    }
  };

  const handleToggleGyro = async () => {
    if (gyroActive) {
      setGyroActive(false);
      setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
      return;
    }
    const devOri = window.DeviceOrientationEvent as any;
    if (typeof devOri?.requestPermission === "function") {
      try {
        const res = await devOri.requestPermission();
        if (res !== "granted") {
          toast.info("Brak zgody na żyroskop — możesz obracać bilet palcem.");
          return;
        }
      } catch {
        toast.info("Przechylaj bilet przesuwając po nim palcem.");
        return;
      }
    }
    setGyroActive(true);
    toast.success("Aktywowano żyroskop 3D — poruszaj telefonem!");
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setTilt({
      rx: (0.5 - py) * 22,
      ry: (px - 0.5) * 22,
      gx: px * 100,
      gy: py * 100,
    });
  };

  const handlePointerLeave = () => {
    if (!gyroActive) setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  };

  const handleExportPng = async () => {
    if (!concert || !concertMeta || exporting) return;
    setExporting(true);
    try {
      const W = 1080;
      const H = 1920;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Brak kontekstu 2D");

      const palettes: Record<
        TicketSkinId,
        { bg: string; card: string; border: string; text: string; muted: string; accent: string }
      > = {
        glass: {
          bg: "#090b12",
          card: "#141926",
          border: "rgba(255,255,255,0.22)",
          text: "#f8fafc",
          muted: "#94a3b8",
          accent: "#3b82f6",
        },
        thermal: {
          bg: "#161618",
          card: "#f5f1e8",
          border: "#d6cfc0",
          text: "#141416",
          muted: "#6b655c",
          accent: "#141416",
        },
        backstage: {
          bg: "#0b0b0e",
          card: "#16161c",
          border: "rgba(255,255,255,0.16)",
          text: "#ffffff",
          muted: "#a1a1aa",
          accent: "#3b82f6",
        },
        mono: {
          bg: "#0d0d10",
          card: "#141417",
          border: "rgba(255,255,255,0.2)",
          text: "#ffffff",
          muted: "#a1a1aa",
          accent: "#e4e4e7",
        },
      };

      const p = palettes[skin];
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, W, H);

      // Subtelna poświata tła
      const g = ctx.createRadialGradient(W * 0.5, H * 0.36, 40, W * 0.5, H * 0.36, 680);
      g.addColorStop(0, skin === "thermal" ? "rgba(255,255,255,0.08)" : "rgba(59,130,246,0.22)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // Korpus biletu z wycięciami po bokach
      const tx = 130;
      const ty = 220;
      const tw = W - 260;
      const th = 1420;
      const notchY = ty + th * 0.72;
      const nr = 38;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, th, 46);
      ctx.fillStyle = p.card;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = p.border;
      ctx.stroke();

      // Perforacja
      ctx.setLineDash([12, 12]);
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tx + nr + 10, notchY);
      ctx.lineTo(tx + tw - nr - 10, notchY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Wcięcia boczne
      ctx.fillStyle = p.bg;
      ctx.beginPath();
      ctx.arc(tx, notchY, nr, 0, Math.PI * 2);
      ctx.arc(tx + tw, notchY, nr, 0, Math.PI * 2);
      ctx.fill();

      // Górna belka biletu
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = p.accent;
      ctx.font = "700 24px ui-monospace, monospace";
      ctx.fillText("FEST LIFE  •  MOMENTO PASS", tx + 56, ty + 78);

      ctx.textAlign = "right";
      ctx.fillStyle = p.muted;
      ctx.font = "700 24px ui-monospace, monospace";
      ctx.fillText(`#${String(concertMeta.serialNumber).padStart(3, "0")}`, tx + tw - 56, ty + 78);

      // Artysta
      ctx.textAlign = "left";
      ctx.fillStyle = p.text;
      let aSize = 72;
      while (aSize > 40) {
        ctx.font = `800 ${aSize}px Syne, system-ui, sans-serif`;
        if (ctx.measureText(concert.artysta).width <= tw - 112) break;
        aSize -= 4;
      }
      ctx.fillText(concert.artysta, tx + 56, ty + 230);

      // Event
      ctx.fillStyle = p.muted;
      ctx.font = "600 32px system-ui, sans-serif";
      ctx.fillText((concert.event || "Koncert na żywo").slice(0, 38), tx + 56, ty + 310);

      // Siatka detali
      const rows = [
        { lbl: "DATA", val: concert.data || String(concert.rok || "—") },
        { lbl: "MIASTO", val: `${concert.miasto || "—"}${concert.kraj ? `, ${concert.kraj}` : ""}` },
        { lbl: "MIEJSCE", val: concert.miejsce || "—" },
        { lbl: "SCENA / EKIPA", val: [concert.scena, concert.z_kim].filter(Boolean).join(" • ") || "Solo" },
      ];
      rows.forEach((r, idx) => {
        const ry = ty + 440 + idx * 126;
        ctx.fillStyle = p.muted;
        ctx.font = "700 20px ui-monospace, monospace";
        ctx.fillText(r.lbl, tx + 56, ry);
        ctx.fillStyle = p.text;
        ctx.font = "700 32px system-ui, sans-serif";
        ctx.fillText(r.val.slice(0, 36), tx + 56, ry + 42);
      });

      // Ocena
      if (Number(concert.ocena) > 0) {
        ctx.fillStyle = p.accent;
        ctx.font = "800 36px ui-monospace, monospace";
        ctx.fillText(`OCENA: ${concert.ocena} / 5`, tx + 56, notchY - 64);
      }

      // Dolna sekcja: kod kreskowy + numer seryjny
      let bx = tx + 110;
      const by = notchY + 86;
      ctx.fillStyle = p.text;
      concertMeta.bars.forEach((wUnit) => {
        const bw = wUnit * 8;
        ctx.fillRect(bx, by, bw, 130);
        bx += bw + 10;
      });

      ctx.textAlign = "center";
      ctx.fillStyle = p.muted;
      ctx.font = "700 24px ui-monospace, monospace";
      ctx.fillText(concertMeta.serialCode, W / 2, ty + th - 72);
      ctx.restore();

      const safe = (concert.artysta || "Ticket").replace(/[^a-z0-9]+/gi, "_").slice(0, 24);
      const mode = await downloadCanvasPng(canvas, `Fest_Life_Ticket_${safe}.png`);
      toast.success(
        mode === "shared"
          ? "Wybierz „Zachowaj obrazek” na liście udostępniania!"
          : "Zapisano kolekcjonerski Bilet 3D (PNG)!"
      );
    } catch {
      toast.error("Nie udało się zapisać grafiki biletu.");
    } finally {
      setExporting(false);
    }
  };

  if (!concert || !concertMeta) return null;

  const isThermal = skin === "thermal";
  const isBackstage = skin === "backstage";
  const isMono = skin === "mono";

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Momento — Bilet 3D"
      description="Przesuwaj palcem po bilecie lub włącz żyroskop, aby zobaczyć efekt szkła"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4 pb-6">
        {/* Wybór 4 skórek */}
        <div className="grid grid-cols-4 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1">
          {SKIN_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelectSkin(opt.id)}
              className={`rounded-full px-1.5 py-1.5 text-[10px] font-bold transition-colors sm:text-[11px] ${
                skin === opt.id
                  ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Scena 3D */}
        <div className="flex justify-center py-2" style={{ perspective: "1050px" }}>
          <div
            ref={cardRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onTouchMove={(e) => {
              const t = e.touches[0];
              if (!t || !cardRef.current) return;
              const rect = cardRef.current.getBoundingClientRect();
              const px = Math.max(0, Math.min(1, (t.clientX - rect.left) / rect.width));
              const py = Math.max(0, Math.min(1, (t.clientY - rect.top) / rect.height));
              setTilt({
                rx: (0.5 - py) * 20,
                ry: (px - 0.5) * 20,
                gx: px * 100,
                gy: py * 100,
              });
            }}
            onTouchEnd={handlePointerLeave}
            style={{
              transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
              transformStyle: "preserve-3d",
              transition: gyroActive ? "transform 80ms linear" : "transform 160ms ease-out",
            }}
            className={`relative w-full max-w-[320px] select-none overflow-hidden rounded-[28px] border shadow-2xl ${
              isThermal
                ? "border-[#d8d0c1] bg-[#f5f1e8] text-[#141416]"
                : isMono
                ? "border-white/20 bg-[#121316] text-white"
                : isBackstage
                ? "border-white/15 bg-[#12131a] text-white"
                : "border-white/25 bg-[#101420] text-white"
            }`}
          >
            {/* Otwór na smycz dla skórki Backstage */}
            {isBackstage && (
              <div className="mx-auto mt-3 h-2.5 w-14 rounded-full border border-white/20 bg-black/70" />
            )}

            {/* Tło ze zdjęciem dla skórki Liquid Glass */}
            {skin === "glass" && concertMeta.bgImage && (
              <>
                <img
                  src={concertMeta.bgImage}
                  alt=""
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35 blur-[2px]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0b1020]/70 via-[#0b1020]/65 to-[#0b1020]/95" />
              </>
            )}

            {/* Dynamiczny refleks światła (Liquid Glass Specular) */}
            <div
              className="pointer-events-none absolute inset-0 z-20 transition-opacity"
              style={{
                background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, ${
                  isThermal ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.24)"
                } 0%, transparent 56%)`,
              }}
            />

            {/* Zawartość górnej części biletu */}
            <div className="relative z-10 space-y-4 p-5">
              <div className="flex items-center justify-between font-mono text-[10px] font-bold tracking-[0.16em]">
                <span className={isThermal ? "text-[#141416]" : isMono ? "text-white/80" : "text-[#60A5FA]"}>
                  FEST LIFE • {isBackstage ? "ALL ACCESS" : "ADMIT ONE"}
                </span>
                <span className="opacity-65">#{String(concertMeta.serialNumber).padStart(3, "0")}</span>
              </div>

              <div>
                <div className="font-display text-2xl font-extrabold leading-tight tracking-tight">
                  {concert.artysta}
                </div>
                <div className="mt-1 text-xs opacity-75">
                  {concert.event || "Koncert na żywo"}
                  {concert.gatunek ? ` · ${concert.gatunek}` : ""}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-current/10 bg-current/[0.04] p-3 text-[11px]">
                <div>
                  <div className="font-mono text-[9px] uppercase tracking-wider opacity-60">Data</div>
                  <div className="mt-0.5 flex items-center gap-1 font-mono font-semibold">
                    <IconCalendarEvent size={12} /> {concert.data || concert.rok || "—"}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[9px] uppercase tracking-wider opacity-60">Miasto</div>
                  <div className="mt-0.5 flex items-center gap-1 truncate font-semibold">
                    <IconMapPin size={12} className="shrink-0" />
                    <span className="truncate">{concert.miasto || "—"}</span>
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="font-mono text-[9px] uppercase tracking-wider opacity-60">Miejsce / Scena</div>
                  <div className="mt-0.5 truncate font-semibold">
                    {[concert.miejsce, concert.scena].filter(Boolean).join(" • ") || "—"}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                {concert.z_kim ? (
                  <span className="truncate font-mono text-[11px] opacity-75">
                    Ekipa: {concert.z_kim}
                  </span>
                ) : (
                  <span className="font-mono text-[11px] opacity-60">Solo pass</span>
                )}
                {Number(concert.ocena) > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-current/15 bg-current/[0.08] px-2.5 py-0.5 font-mono text-[11px] font-bold">
                    {concert.ocena} <IconStarFilled size={11} />
                  </span>
                )}
              </div>
            </div>

            {/* Perforacja + boczne wycięcia */}
            <div className="relative z-10 flex items-center">
              <span className="-ml-3 h-6 w-6 rounded-full bg-[var(--bg)]" />
              <div className="flex-1 border-t border-dashed border-current/25" />
              <span className="-mr-3 h-6 w-6 rounded-full bg-[var(--bg)]" />
            </div>

            {/* Dolny odcinek z kodem kreskowym */}
            <div className="relative z-10 flex flex-col items-center gap-2 px-5 py-4">
              <div className="flex h-10 w-full items-stretch justify-center gap-[3px] opacity-85">
                {concertMeta.bars.map((wUnit, idx) => (
                  <span
                    key={idx}
                    className="rounded-[1px] bg-current"
                    style={{ width: `${wUnit * 2.1}px` }}
                  />
                ))}
              </div>
              <div className="font-mono text-[10px] tracking-[0.22em] opacity-65">
                {concertMeta.serialCode}
              </div>
            </div>
          </div>
        </div>

        {/* Przyciski akcji */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleToggleGyro}
            className={`fl-btn justify-center !text-xs ${gyroActive ? "fl-btn-primary" : ""}`}
          >
            <IconCompass size={15} /> {gyroActive ? "Żyroskop WŁ" : "Żyroskop 3D"}
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPng}
            className="fl-btn fl-btn-primary justify-center !text-xs"
          >
            <IconDownload size={15} /> {exporting ? "Zapis..." : "Zapisz PNG"}
          </button>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--text-muted)]">
          <IconTicket size={13} className="text-[var(--accent)]" />
          Wybrana skórka zapisuje się automatycznie dla tego koncertu.
        </p>
      </div>
    </BottomSheet>
  );
};