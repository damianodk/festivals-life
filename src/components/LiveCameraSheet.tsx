import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  IconCamera,
  IconCheck,
  IconDownload,
  IconPhoto,
  IconRefresh,
  IconUpload,
} from "@tabler/icons-react";
import type { Concert } from "../types";
import { downloadCanvasPng } from "../lib/downloadImage";
import type { VisibilityLevel } from "../lib/socialPhase3";
import { BottomSheet } from "./ui/BottomSheet";
import { GlassSwitch } from "./ui/LiquidGlass";
import { VisibilityPicker } from "./ui/VisibilityPicker";

export type CameraHudStyle = "glass" | "stamp" | "film";
export type CameraAspectMode = "original" | "story" | "portrait";

export interface LiveCameraPreset {
  eventKey?: string;
  artysta?: string;
  event?: string;
  miejsce?: string;
  miasto?: string;
  data?: string;
  rok?: number | null;
}

interface LiveCameraSheetProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  allConcerts: Concert[];
  preset?: LiveCameraPreset | null;
  isCloud?: boolean;
  defaultVisibility?: VisibilityLevel;
  onSaveToGallery?: (
    eventKey: string,
    file: File,
    visibility: VisibilityLevel
  ) => Promise<void>;
}

const HUD_STYLES: { id: CameraHudStyle; label: string }[] = [
  { id: "glass", label: "Liquid Glass" },
  { id: "stamp", label: "Corner Stamp" },
  { id: "film", label: "Clean Film" },
];

const ASPECT_OPTIONS: { id: CameraAspectMode; label: string }[] = [
  { id: "original", label: "Oryginał" },
  { id: "story", label: "Stories 9:16" },
  { id: "portrait", label: "Post 4:5" },
];

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  const imgRatio = iw / ih;
  const boxRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (imgRatio > boxRatio) {
    sw = ih * boxRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / boxRatio;
    sy = (ih - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxPx: number,
  minPx: number,
  weight: string,
  family: string
): number {
  let size = maxPx;
  while (size > minPx) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  return minPx;
}

export const LiveCameraSheet: React.FC<LiveCameraSheetProps> = ({
  open,
  onOpenChange,
  allConcerts,
  preset,
  isCloud = false,
  defaultVisibility = "public",
  onSaveToGallery,
}) => {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const libraryInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [photoVersion, setPhotoVersion] = useState(0);

  const [hudStyle, setHudStyle] = useState<CameraHudStyle>("glass");
  const [aspectMode, setAspectMode] = useState<CameraAspectMode>("original");
  const [showSerial, setShowSerial] = useState(true);
  const [showLiveTime, setShowLiveTime] = useState(true);
  const [capturedTime, setCapturedTime] = useState("");

  const [selectedConcertId, setSelectedConcertId] = useState<string>("");
  const [artistText, setArtistText] = useState("");
  const [eventText, setEventText] = useState("");
  const [venueText, setVenueText] = useState("");
  const [cityText, setCityText] = useState("");
  const [dateText, setDateText] = useState("");
  const [targetEventKey, setTargetEventKey] = useState("");

  const [visibility, setVisibility] = useState<VisibilityLevel>(defaultVisibility);
  const [exporting, setExporting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savedToGallery, setSavedToGallery] = useState(false);

  const recentConcerts = useMemo(() => {
    return [...allConcerts]
      .sort((a, b) =>
        String(b.data || b.rok || "").localeCompare(String(a.data || a.rok || ""))
      )
      .slice(0, 40);
  }, [allConcerts]);

  const concertSerial = useMemo(() => {
    if (!selectedConcertId) return allConcerts.length + 1;
    const sortedAsc = [...allConcerts].sort((a, b) =>
      String(a.data || a.rok || "").localeCompare(String(b.data || b.rok || ""))
    );
    const idx = sortedAsc.findIndex((c) => String(c.id) === selectedConcertId);
    return idx >= 0 ? idx + 1 : allConcerts.length + 1;
  }, [allConcerts, selectedConcertId]);

  useEffect(() => {
    if (!open) return;
    setVisibility(defaultVisibility);
    setSavedToGallery(false);

    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    setCapturedTime(
      now.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })
    );

    if (preset && (preset.artysta || preset.event)) {
      setSelectedConcertId("");
      setArtistText(preset.artysta || "");
      setEventText(preset.event || "");
      setVenueText(preset.miejsce || "");
      setCityText(preset.miasto || "");
      setDateText(preset.data || (preset.rok ? String(preset.rok) : todayIso));
      setTargetEventKey(
        preset.eventKey ||
          `${preset.event || "Koncert"}|${preset.rok || now.getFullYear()}`
      );
      return;
    }

    const latest = recentConcerts[0];
    if (latest) {
      setSelectedConcertId(String(latest.id));
      setArtistText(latest.artysta || "");
      setEventText(latest.event || "");
      setVenueText(latest.miejsce || "");
      setCityText(latest.miasto || "");
      setDateText(latest.data || String(latest.rok || todayIso));
      setTargetEventKey(`${latest.event || "Koncert"}|${latest.rok || now.getFullYear()}`);
    } else {
      setSelectedConcertId("");
      setArtistText("");
      setEventText("");
      setVenueText("");
      setCityText("");
      setDateText(todayIso);
      setTargetEventKey("");
    }
  }, [open, preset, recentConcerts, defaultVisibility]);

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  const handleSelectConcert = (cid: string) => {
    setSelectedConcertId(cid);
    const found = allConcerts.find((c) => String(c.id) === cid);
    if (!found) return;
    setArtistText(found.artysta || "");
    setEventText(found.event || "");
    setVenueText(found.miejsce || "");
    setCityText(found.miasto || "");
    setDateText(found.data || String(found.rok || ""));
    setTargetEventKey(
      `${found.event || "Koncert"}|${found.rok || new Date().getFullYear()}`
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      loadedImageRef.current = img;
      setPhotoUrl(url);
      setSavedToGallery(false);
      setCapturedTime(
        new Date().toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })
      );
      setPhotoVersion((v) => v + 1);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast.error("Nie udało się wczytać zdjęcia.");
    };
    img.src = url;
  };

  const renderComposite = useCallback(() => {
    const canvas = canvasRef.current;
    const img = loadedImageRef.current;
    if (!canvas || !img) return;

    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;

    let W = 1080;
    let H = 1350;
    if (aspectMode === "story") {
      W = 1080;
      H = 1920;
    } else if (aspectMode === "portrait") {
      W = 1080;
      H = 1350;
    } else {
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(iw, ih));
      W = Math.max(640, Math.round(iw * scale));
      H = Math.max(640, Math.round(ih * scale));
    }

    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const unit = Math.min(W, H) / 1080;
    const title = artistText.trim() || eventText.trim() || "FEST LIFE LIVE";
    const subParts = [
      artistText.trim() && eventText.trim() ? eventText.trim() : "",
      venueText.trim(),
      cityText.trim(),
    ].filter(Boolean);
    const subtitle = subParts.join(" · ");
    const metaRight = [
      dateText.trim(),
      showLiveTime && capturedTime ? capturedTime : "",
      showSerial ? `#${String(concertSerial).padStart(3, "0")}` : "",
    ]
      .filter(Boolean)
      .join("  •  ");

    ctx.clearRect(0, 0, W, H);

    if (hudStyle === "film") {
      // Styl 3: Clean Film (ciemna ramka edytorska + podpis pod kadrem)
      const framePad = Math.round(44 * unit);
      const bottomBar = Math.round(188 * unit);

      ctx.fillStyle = "#0b0c10";
      ctx.fillRect(0, 0, W, H);

      const photoW = W - framePad * 2;
      const photoH = H - framePad - bottomBar;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(framePad, framePad, photoW, photoH, Math.round(22 * unit));
      ctx.clip();
      drawCoverImage(ctx, img, framePad, framePad, photoW, photoH);
      ctx.restore();

      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = Math.max(1.5, 2 * unit);
      ctx.beginPath();
      ctx.roundRect(framePad, framePad, photoW, photoH, Math.round(22 * unit));
      ctx.stroke();

      const textY = framePad + photoH + Math.round(56 * unit);
      ctx.textBaseline = "middle";

      // Lewa strona: Artysta + Miejsce
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      const tSize = fitFontSize(
        ctx,
        title,
        photoW * 0.66,
        Math.round(44 * unit),
        Math.round(24 * unit),
        "800",
        "Syne, system-ui, sans-serif"
      );
      ctx.font = `800 ${tSize}px Syne, system-ui, sans-serif`;
      ctx.fillText(title, framePad + Math.round(4 * unit), textY);

      if (subtitle) {
        ctx.fillStyle = "rgba(255,255,255,0.68)";
        ctx.font = `500 ${Math.round(24 * unit)}px system-ui, sans-serif`;
        ctx.fillText(subtitle.slice(0, 56), framePad + Math.round(4 * unit), textY + Math.round(46 * unit));
      }

      // Prawa strona: LIVE + Data / Numer
      ctx.textAlign = "right";
      ctx.fillStyle = "#60a5fa";
      ctx.font = `700 ${Math.round(20 * unit)}px ui-monospace, monospace`;
      ctx.fillText("FEST LIFE  •  LIVE", W - framePad, textY - Math.round(4 * unit));

      if (metaRight) {
        ctx.fillStyle = "rgba(255,255,255,0.62)";
        ctx.font = `600 ${Math.round(20 * unit)}px ui-monospace, monospace`;
        ctx.fillText(metaRight, W - framePad, textY + Math.round(42 * unit));
      }
      return;
    }

    // Pełne zdjęcie na całą klatkę dla Glass i Stamp
    drawCoverImage(ctx, img, 0, 0, W, H);

    // Subtelny gradient przy dolnej krawędzi dla 100% czytelności
    const bottomGrad = ctx.createLinearGradient(0, H * 0.66, 0, H);
    bottomGrad.addColorStop(0, "rgba(0,0,0,0)");
    bottomGrad.addColorStop(1, "rgba(6,8,12,0.72)");
    ctx.fillStyle = bottomGrad;
    ctx.fillRect(0, H * 0.66, W, H * 0.34);

    if (hudStyle === "glass") {
      // Styl 1: Glass Telemetry Bar
      const margin = Math.round(46 * unit);
      const barH = Math.round(176 * unit);
      const barW = W - margin * 2;
      const barX = margin;
      const barY = H - margin - barH;
      const rad = Math.round(34 * unit);

      // Półprzezroczysta tafla szkła + specular highlight u góry
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, rad);
      ctx.fillStyle = "rgba(12, 15, 22, 0.68)";
      ctx.fill();

      const sheen = ctx.createLinearGradient(barX, barY, barX, barY + barH);
      sheen.addColorStop(0, "rgba(255,255,255,0.18)");
      sheen.addColorStop(0.28, "rgba(255,255,255,0.03)");
      sheen.addColorStop(1, "rgba(0,0,0,0.14)");
      ctx.fillStyle = sheen;
      ctx.fill();

      ctx.lineWidth = Math.max(1.5, 2.2 * unit);
      ctx.strokeStyle = "rgba(255,255,255,0.26)";
      ctx.stroke();
      ctx.restore();

      const padX = Math.round(38 * unit);
      const innerW = barW - padX * 2;
      ctx.textBaseline = "middle";

      // Górny wiersz pigułki: niebieska kropka LIVE + FEST LIFE + metadane po prawej
      const topRowY = barY + Math.round(44 * unit);
      const dotR = Math.round(7 * unit);
      ctx.beginPath();
      ctx.arc(barX + padX + dotR, topRowY, dotR, 0, Math.PI * 2);
      ctx.fillStyle = "#3b82f6";
      ctx.fill();

      ctx.textAlign = "left";
      ctx.fillStyle = "#93c5fd";
      ctx.font = `700 ${Math.round(20 * unit)}px ui-monospace, monospace`;
      ctx.fillText("FEST LIFE  LIVE", barX + padX + dotR * 2 + Math.round(14 * unit), topRowY);

      if (metaRight) {
        ctx.textAlign = "right";
        ctx.fillStyle = "rgba(255,255,255,0.78)";
        ctx.font = `600 ${Math.round(20 * unit)}px ui-monospace, monospace`;
        ctx.fillText(metaRight, barX + barW - padX, topRowY);
      }

      // Środkowy wiersz: Artysta
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      const tSize = fitFontSize(
        ctx,
        title,
        innerW,
        Math.round(46 * unit),
        Math.round(26 * unit),
        "800",
        "Syne, system-ui, sans-serif"
      );
      ctx.font = `800 ${tSize}px Syne, system-ui, sans-serif`;
      ctx.fillText(title, barX + padX, barY + Math.round(98 * unit));

      // Dolny wiersz: Event · Miejsce · Miasto
      if (subtitle) {
        ctx.fillStyle = "rgba(255,255,255,0.78)";
        ctx.font = `500 ${Math.round(23 * unit)}px system-ui, sans-serif`;
        ctx.fillText(subtitle.slice(0, 62), barX + padX, barY + Math.round(142 * unit));
      }
      return;
    }

    // Styl 2: Corner Stamp (minimalistyczna typografia bez ramki)
    const pad = Math.round(54 * unit);
    ctx.textBaseline = "bottom";

    // Prawy górny róg: dyskretny znacznik FEST LIFE
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.font = `700 ${Math.round(21 * unit)}px ui-monospace, monospace`;
    ctx.fillText(
      showSerial ? `FEST LIFE  #${String(concertSerial).padStart(3, "0")}` : "FEST LIFE",
      W - pad,
      pad
    );

    // Lewy dolny róg: Artysta + detale
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    const lineX = pad;
    const baseY = H - pad;

    // Pionowy niebieski pasek akcentu
    ctx.fillStyle = "#3b82f6";
    ctx.beginPath();
    ctx.roundRect(lineX, baseY - Math.round(126 * unit), Math.round(7 * unit), Math.round(124 * unit), Math.round(4 * unit));
    ctx.fill();

    const tx = lineX + Math.round(26 * unit);
    ctx.fillStyle = "rgba(255,255,255,0.76)";
    ctx.font = `600 ${Math.round(21 * unit)}px ui-monospace, monospace`;
    ctx.fillText(metaRight || dateText || "LIVE", tx, baseY);

    if (subtitle) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = `500 ${Math.round(25 * unit)}px system-ui, sans-serif`;
      ctx.fillText(subtitle.slice(0, 56), tx, baseY - Math.round(34 * unit));
    }

    ctx.fillStyle = "#ffffff";
    const tSize = fitFontSize(
      ctx,
      title,
      W - tx - pad,
      Math.round(54 * unit),
      Math.round(28 * unit),
      "800",
      "Syne, system-ui, sans-serif"
    );
    ctx.font = `800 ${tSize}px Syne, system-ui, sans-serif`;
    ctx.fillText(title, tx, baseY - Math.round(72 * unit));
  }, [
    aspectMode,
    hudStyle,
    artistText,
    eventText,
    venueText,
    cityText,
    dateText,
    capturedTime,
    showLiveTime,
    showSerial,
    concertSerial,
  ]);

  useEffect(() => {
    if (photoVersion > 0) {
      renderComposite();
    }
  }, [photoVersion, renderComposite]);

  const handleDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas || exporting) return;
    setExporting(true);
    try {
      renderComposite();
      const safe = (artistText || eventText || "Live").replace(/[^a-z0-9]+/gi, "_").slice(0, 26);
      const mode = await downloadCanvasPng(canvas, `Fest_Life_Live_${safe}.png`);
      toast.success(
        mode === "shared"
          ? "Wybierz „Zachowaj obrazek” lub Stories z listy!"
          : "Zapisano zdjęcie z nakładką!"
      );
    } catch {
      toast.error("Nie udało się zapisać zdjęcia.");
    } finally {
      setExporting(false);
    }
  };

  const handleUploadToGallery = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !onSaveToGallery || uploading) return;
    const key =
      targetEventKey ||
      `${eventText.trim() || artistText.trim() || "Koncert"}|${(dateText || "").slice(0, 4) || new Date().getFullYear()}`;

    setUploading(true);
    try {
      renderComposite();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.92)
      );
      if (!blob) throw new Error("Błąd kodowania obrazu");
      const safe = (artistText || eventText || "live").replace(/[^a-z0-9]+/gi, "_").slice(0, 24);
      const file = new File([blob], `fest_live_${safe}_${Date.now()}.jpg`, {
        type: "image/jpeg",
      });
      await onSaveToGallery(key, file, visibility);
      setSavedToGallery(true);
      toast.success("Dodano zdjęcie z nakładką do galerii wydarzenia!");
    } catch (err: any) {
      toast.error(err?.message || "Nie udało się zapisać zdjęcia do galerii.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Aparat Live — Pod Sceną"
      description="Zrób zdjęcie aparatem telefonu i nałóż minimalistyczną belkę FEST LIFE"
      maxWidthClass="max-w-lg"
    >
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={libraryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="space-y-4 pb-6">
        {/* Brak zdjęcia: ekran startowy aparatu */}
        {!photoUrl ? (
          <div className="fl-surface flex flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-2)]/60 px-6 py-10 text-center">
            <div className="grid h-16 w-16 place-items-center rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--accent)]">
              <IconCamera size={30} stroke={1.6} />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold">
                Uchwyć moment spod sceny
              </h3>
              <p className="mx-auto mt-1 max-w-xs text-xs text-[var(--text-muted)]">
                Otwiera natywny aparat iPhone’a (z trybem nocnym i HDR), a następnie nakłada czystą belkę z nazwą artysty, miejscem i datą.
              </p>
            </div>
            <div className="flex w-full max-w-xs flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="fl-btn fl-btn-primary flex-1 justify-center !py-2.5 !text-xs"
              >
                <IconCamera size={16} /> Zrób zdjęcie
              </button>
              <button
                type="button"
                onClick={() => libraryInputRef.current?.click()}
                className="fl-btn flex-1 justify-center !py-2.5 !text-xs"
              >
                <IconPhoto size={16} /> Z rolki
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Podgląd Canvas na żywo */}
            <div className="relative overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-black/90 p-2">
              <canvas
                ref={canvasRef}
                className="mx-auto max-h-[50vh] w-auto max-w-full rounded-2xl object-contain"
              />
              <div className="absolute right-4 top-4 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="fl-btn !bg-black/65 !px-2.5 !py-1.5 !text-[11px] !text-white"
                  title="Zrób nowe zdjęcie"
                >
                  <IconRefresh size={13} /> Nowe
                </button>
              </div>
            </div>

            {/* Wybór stylu HUD */}
            <div className="grid grid-cols-3 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1">
              {HUD_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setHudStyle(st.id)}
                  className={`rounded-full py-1.5 text-[11px] font-bold transition-colors ${
                    hudStyle === st.id
                      ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Wybór proporcji kadru */}
            <div className="grid grid-cols-3 gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1">
              {ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAspectMode(opt.id)}
                  className={`rounded-full py-1.5 text-[11px] font-semibold transition-colors ${
                    aspectMode === opt.id
                      ? "bg-[var(--lg-pill-active-bg,var(--text))] text-[var(--lg-pill-active-ink,var(--bg))]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Przełączniki Liquid Glass */}
            <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 px-3.5 text-xs">
              <div className="flex items-center justify-between py-2.5">
                <span className="font-medium">Numer koncertu (#{concertSerial})</span>
                <GlassSwitch
                  checked={showSerial}
                  onCheckedChange={setShowSerial}
                  aria-label="Pokaż numer koncertu"
                />
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="font-medium">Godzina LIVE ({capturedTime})</span>
                <GlassSwitch
                  checked={showLiveTime}
                  onCheckedChange={setShowLiveTime}
                  aria-label="Pokaż godzinę"
                />
              </div>
            </div>
          </>
        )}

        {/* Konfiguracja podpisu (wybór koncertu + ręczna korekta) */}
        <div className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3.5 text-xs">
          {recentConcerts.length > 0 && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                Wypełnij z Twoich koncertów
              </label>
              <select
                value={selectedConcertId}
                onChange={(e) => handleSelectConcert(e.target.value)}
                className="fl-input w-full !py-1.5 text-xs"
              >
                <option value="">— Własny wpis / bieżący preset —</option>
                {recentConcerts.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.artysta} • {c.event || c.miasto} ({c.data || c.rok})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <input
              value={artistText}
              onChange={(e) => setArtistText(e.target.value)}
              placeholder="Artysta"
              className="fl-input !py-1.5 text-xs"
            />
            <input
              value={eventText}
              onChange={(e) => setEventText(e.target.value)}
              placeholder="Festiwal / Trasa"
              className="fl-input !py-1.5 text-xs"
            />
            <input
              value={venueText}
              onChange={(e) => setVenueText(e.target.value)}
              placeholder="Miejsce / Scena"
              className="fl-input !py-1.5 text-xs"
            />
            <div className="grid grid-cols-2 gap-1.5">
              <input
                value={cityText}
                onChange={(e) => setCityText(e.target.value)}
                placeholder="Miasto"
                className="fl-input !py-1.5 text-xs"
              />
              <input
                value={dateText}
                onChange={(e) => setDateText(e.target.value)}
                placeholder="Data"
                className="fl-input !py-1.5 font-mono text-xs"
              />
            </div>
          </div>
        </div>

        {/* Przyciski zapisu (widoczne po zrobieniu/wybraniu zdjęcia) */}
        {photoUrl && (
          <div className="space-y-3">
            {isCloud && onSaveToGallery && (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3">
                <VisibilityPicker
                  compact
                  label="Widoczność w galerii wydarzenia"
                  value={visibility}
                  onChange={setVisibility}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={exporting}
                onClick={handleDownload}
                className="fl-btn fl-btn-primary justify-center !py-2.5 !text-xs"
              >
                <IconDownload size={15} />
                {exporting ? "Zapisywanie..." : "Zapisz / Udostępnij PNG"}
              </button>

              {isCloud && onSaveToGallery && (
                <button
                  type="button"
                  disabled={uploading || savedToGallery}
                  onClick={handleUploadToGallery}
                  className="fl-btn justify-center !py-2.5 !text-xs"
                >
                  {savedToGallery ? (
                    <>
                      <IconCheck size={15} /> Zapisano w galerii
                    </>
                  ) : (
                    <>
                      <IconUpload size={15} /> {uploading ? "Wysyłanie..." : "Dodaj do galerii eventu"}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};