import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { toast } from "sonner";
import {
  IconAdjustmentsHorizontal,
  IconCalendarEvent,
  IconCheck,
  IconCompass,
  IconDownload,
  IconExternalLink,
  IconMapPin,
  IconMusic,
  IconPlus,
  IconRefresh,
  IconRoute,
  IconSparkles,
  IconStarFilled,
  IconUser,
  IconUsers,
} from "@tabler/icons-react";
import type { Concert, ThemeId, UserSettings } from "../types";
import { getCityCoords, haversineKm } from "../lib/geo";
import { THEME_PROFILES } from "../lib/themes";
import { getSupabase } from "../lib/supabase";
import { downloadCanvasPng } from "../lib/downloadImage";
import {
  type EnrichedRadarEvent,
  type RadarEventItem,
  type UserGeoLocation,
  downloadRadarIcs,
  getPolishTicketSearchLinks,
} from "../lib/radarAndSetlist";
import { BottomSheet } from "./ui/BottomSheet";
import { GlassSwitch } from "./ui/LiquidGlass";

export type MapAudienceMode = "me" | "crew";

interface MapViewProps {
  concerts: Concert[];
  settings: UserSettings;
  cityCoords: Record<string, [number, number]>;
  theme: ThemeId;
  isPublicView?: boolean;
  audienceMode?: MapAudienceMode;
  onAudienceModeChange?: (mode: MapAudienceMode) => void;
  radarEvents?: EnrichedRadarEvent[];
  radarLoading?: boolean;
  userGeoLocation?: UserGeoLocation | null;
  onRefreshRadarGps?: () => void;
  onAddRadarToUpcoming?: (ev: RadarEventItem) => Promise<void>;
}

type BasemapMode = "auto" | "osm" | "satellite";
type ScopePreset = "pl" | "eu" | "world";

interface FriendMapRow {
  city: string;
  country: string;
  concerts_count: number;
  friends: string[];
}

interface CityPoint {
  city: string;
  country: string;
  lat: number;
  lng: number;
  count: number;
  myCount: number;
  friendsCount: number;
  friends: string[];
  kmFromHome: number;
  events: string[];
  concerts: Concert[];
}

interface ScreenCluster {
  x: number;
  y: number;
  radius: number;
  count: number;
  points: CityPoint[];
}

interface RadarScreenCluster {
  x: number;
  y: number;
  radius: number;
  lat: number;
  lng: number;
  city: string;
  hasBucket: boolean;
  events: EnrichedRadarEvent[];
}

interface MapPalette {
  isDark: boolean;
  bgTint: string;
  heatStops: [string, string, string, string];
  circleStroke: string;
  textColor: string;
  arcColor: string;
  labelBg: string;
  labelText: string;
  legendBg: string;
  legendText: string;
}

const EXTRA_CITIES: Record<string, [number, number]> = {
  warszawa: [52.2297, 21.0122],
  krakow: [50.0647, 19.945],
  poznan: [52.4064, 16.9252],
  wroclaw: [51.1079, 17.0385],
  gdansk: [54.352, 18.6466],
  gdynia: [54.5189, 18.5305],
  sopot: [54.4416, 18.5601],
  katowice: [50.2649, 19.0238],
  chorzow: [50.2975, 18.9546],
  lodz: [51.7592, 19.456],
  szczecin: [53.4285, 14.5528],
  kolobrzeg: [54.1759, 15.5833],
  slawa: [51.8758, 16.0714],
  oborniki: [52.6481, 16.8136],
  kowanowko: [52.6683, 16.8267],
  berlin: [52.52, 13.405],
  budapeszt: [47.4979, 19.0402],
  budapest: [47.4979, 19.0402],
  split: [43.5081, 16.4402],
  singapur: [1.3521, 103.8198],
  singapore: [1.3521, 103.8198],
  "hradec kralove": [50.2104, 15.8252],
};

const REASON_LABELS: Record<EnrichedRadarEvent["reason"], string> = {
  bucket: "Lista Marzeń",
  seen: "Znasz na żywo",
  genre: "Twój gatunek",
  discovery: "Odkrycie w okolicy",
};

function resolveCoords(
  city: string,
  cityCoords: Record<string, [number, number]>
): [number, number] | null {
  const fromGeo = getCityCoords(city, cityCoords);
  if (fromGeo) return fromGeo;
  const norm = city
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l");
  return EXTRA_CITIES[norm] || null;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function buildHeatLut(stops: [string, string, string, string]) {
  const rgbs = stops.map(hexToRgb);
  const positions = [0.08, 0.38, 0.7, 1.0];
  const r = new Uint8Array(256);
  const g = new Uint8Array(256);
  const b = new Uint8Array(256);
  const a = new Uint8Array(256);

  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    if (i < 5) {
      a[i] = 0;
      continue;
    }
    let idx = 0;
    while (idx < positions.length - 2 && t > positions[idx + 1]) idx++;
    const p0 = positions[idx];
    const p1 = positions[idx + 1];
    const f = Math.max(0, Math.min(1, (t - p0) / Math.max(0.001, p1 - p0)));
    const c0 = rgbs[idx];
    const c1 = rgbs[idx + 1];

    r[i] = Math.round(c0[0] + (c1[0] - c0[0]) * f);
    g[i] = Math.round(c0[1] + (c1[1] - c0[1]) * f);
    b[i] = Math.round(c0[2] + (c1[2] - c0[2]) * f);
    a[i] = Math.min(228, Math.round(Math.pow(t, 0.68) * 228));
  }
  return { r, g, b, a };
}

function getMapPalette(theme: ThemeId): MapPalette {
  const t = String(theme).toLowerCase();
  const isDark = THEME_PROFILES[theme]?.isDarkMap ?? true;

  if (t.includes("volcano") || t.includes("lava") || t === "light") {
    return {
      isDark: false,
      bgTint: "#f4f4f5",
      heatStops: ["#d4d4d8", "#71717a", "#27272a", "#09090b"],
      circleStroke: "#ffffff",
      textColor: "#ffffff",
      arcColor: "#18181b",
      labelBg: "rgba(255, 255, 255, 0.92)",
      labelText: "#111114",
      legendBg: "rgba(255, 255, 255, 0.94)",
      legendText: "#111114",
    };
  }
  if (t.includes("nasa") || t.includes("space")) {
    return {
      isDark: true,
      bgTint: "#0b0c10",
      heatStops: ["#3f3f46", "#71717a", "#d4d4d8", "#ffffff"],
      circleStroke: "#09090b",
      textColor: "#09090b",
      arcColor: "#d4d4d8",
      labelBg: "rgba(18, 19, 24, 0.9)",
      labelText: "#f4f4f5",
      legendBg: "rgba(15, 16, 20, 0.92)",
      legendText: "#f4f4f5",
    };
  }
  if (t.includes("cream") || t.includes("bittersweet") || !isDark) {
    return {
      isDark: false,
      bgTint: "#f6e7df",
      heatStops: ["#fda4af", "#f43f5e", "#ea580c", "#9f1239"],
      circleStroke: "#fff8f4",
      textColor: "#ffffff",
      arcColor: "#e11d48",
      labelBg: "rgba(255, 248, 244, 0.94)",
      labelText: "#1c1216",
      legendBg: "rgba(255, 245, 239, 0.94)",
      legendText: "#1c1216",
    };
  }
  return {
    isDark: true,
    bgTint: "#0d071a",
    heatStops: ["#6366f1", "#ec4899", "#f97316", "#fde047"],
    circleStroke: "#0d071a",
    textColor: "#ffffff",
    arcColor: "#f472b6",
    labelBg: "rgba(15, 11, 28, 0.88)",
    labelText: "#f8fafc",
    legendBg: "rgba(13, 10, 24, 0.92)",
    legendText: "#f8fafc",
  };
}

function buildBasemapStyle(mode: BasemapMode, palette: MapPalette): string | maplibregl.StyleSpecification {
  if (mode === "satellite") {
    return {
      version: 8,
      sources: {
        esriSat: {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
        },
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#090d16" } },
        { id: "esri-sat", type: "raster", source: "esriSat" },
      ],
    };
  }

  if (mode === "osm") {
    return {
      version: 8,
      sources: {
        osm: {
          type: "raster",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
          tileSize: 256,
        },
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": palette.bgTint } },
        { id: "osm-tiles", type: "raster", source: "osm" },
      ],
    };
  }

  const baseUrl = palette.isDark
    ? "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
    : "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}";
  const refUrl = palette.isDark
    ? "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
    : "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}";

  return {
    version: 8,
    sources: {
      canvasBase: { type: "raster", tiles: [baseUrl], tileSize: 256, maxzoom: 16 },
      canvasRef: { type: "raster", tiles: [refUrl], tileSize: 256, maxzoom: 16 },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": palette.bgTint } },
      { id: "canvas-base", type: "raster", source: "canvasBase", paint: { "raster-opacity": 0.98 } },
      { id: "canvas-ref", type: "raster", source: "canvasRef", paint: { "raster-opacity": 0.9 } },
    ],
  };
}

const SCOPE_CAMERA: Record<ScopePreset, { center: [number, number]; zoom: number; pitch: number }> = {
  pl: { center: [19.15, 52.05], zoom: 5.4, pitch: 22 },
  eu: { center: [14.5, 50.2], zoom: 3.7, pitch: 16 },
  world: { center: [24.0, 32.0], zoom: 1.5, pitch: 0 },
};

export const MapView: React.FC<MapViewProps> = ({
  concerts,
  settings,
  cityCoords,
  theme,
  isPublicView = false,
  audienceMode: controlledAudience,
  onAudienceModeChange,
  radarEvents = [],
  radarLoading = false,
  userGeoLocation = null,
  onRefreshRadarGps,
  onAddRadarToUpcoming,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const heatCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const hitTargetsRef = useRef<ScreenCluster[]>([]);
  const radarHitTargetsRef = useRef<RadarScreenCluster[]>([]);

  const [scope, setScope] = useState<ScopePreset>("pl");
  const [internalAudience, setInternalAudience] = useState<MapAudienceMode>("me");
  const audienceMode: MapAudienceMode = controlledAudience ?? internalAudience;
  const setAudienceMode = (next: MapAudienceMode) => {
    setInternalAudience(next);
    onAudienceModeChange?.(next);
  };

  const [friendsMapRows, setFriendsMapRows] = useState<FriendMapRow[]>([]);
  const [loadingCrewMap, setLoadingCrewMap] = useState<boolean>(false);

  const [basemap, setBasemap] = useState<BasemapMode>("auto");
  const [radius, setRadius] = useState<number>(48);
  const [intensity, setIntensity] = useState<number>(6);
  const [showPoints, setShowPoints] = useState<boolean>(true);
  const [showArcs, setShowArcs] = useState<boolean>(true);
  const [pitch3D, setPitch3D] = useState<boolean>(true);
  const [showRadarProposals, setShowRadarProposals] = useState<boolean>(false);

  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [selectedCity, setSelectedCity] = useState<CityPoint | null>(null);
  const [selectedRadarCluster, setSelectedRadarCluster] = useState<RadarScreenCluster | null>(null);
  const [addedRadarIds, setAddedRadarIds] = useState<Record<string, boolean>>({});
  const [exporting, setExporting] = useState<boolean>(false);

  const palette = useMemo(() => getMapPalette(theme), [theme]);
  const heatLut = useMemo(() => buildHeatLut(palette.heatStops), [palette.heatStops]);
  const homeLatLng = settings.hometown_coords || [52.4064, 16.9252];

  const handleToggleRadarProposals = (next: boolean) => {
    setShowRadarProposals(next);
    if (next && radarEvents.length === 0 && onRefreshRadarGps) {
      onRefreshRadarGps();
    }
  };

  const geoRadarPoints = useMemo(() => {
    return radarEvents
      .map((ev) => {
        const fallback = ev.city ? resolveCoords(ev.city, cityCoords) : null;
        const lat = ev.resolvedLat ?? fallback?.[0] ?? null;
        const lng = ev.resolvedLng ?? fallback?.[1] ?? null;
        if (lat == null || lng == null) return null;
        return { ev, lat, lng };
      })
      .filter((x): x is { ev: EnrichedRadarEvent; lat: number; lng: number } => Boolean(x));
  }, [radarEvents, cityCoords]);

  useEffect(() => {
    if (isPublicView || audienceMode !== "crew") return;
    const sb = getSupabase();
    if (!sb) return;

    let cancelled = false;
    setLoadingCrewMap(true);
    (async () => {
      try {
        const { data, error } = await sb.rpc("get_friends_map_points");
        if (!cancelled && !error && Array.isArray(data)) {
          setFriendsMapRows(data as FriendMapRow[]);
          if (data.length === 0) {
            toast.info("Brak publicznych miast u obserwowanych znajomych.");
          }
        }
      } finally {
        if (!cancelled) setLoadingCrewMap(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [audienceMode, isPublicView]);

  const cityPoints = useMemo<CityPoint[]>(() => {
    const map = new Map<string, CityPoint>();
    for (const c of concerts) {
      const city = (c.miasto || "").trim();
      if (!city) continue;
      const coords = resolveCoords(city, cityCoords);
      if (!coords) continue;
      const key = city.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.myCount += 1;
        if (c.event && !existing.events.includes(c.event)) existing.events.push(c.event);
        existing.concerts.push(c);
      } else {
        const km = Math.round(haversineKm(homeLatLng[0], homeLatLng[1], coords[0], coords[1]));
        map.set(key, {
          city,
          country: c.kraj || "",
          lat: coords[0],
          lng: coords[1],
          count: 1,
          myCount: 1,
          friendsCount: 0,
          friends: [],
          kmFromHome: km,
          events: c.event ? [c.event] : [],
          concerts: [c],
        });
      }
    }

    if (audienceMode === "crew" && friendsMapRows.length > 0) {
      for (const fr of friendsMapRows) {
        const city = (fr.city || "").trim();
        if (!city) continue;
        const coords = resolveCoords(city, cityCoords);
        if (!coords) continue;
        const key = city.toLowerCase();
        const fCount = Number(fr.concerts_count) || 0;
        const fList = Array.isArray(fr.friends) ? fr.friends : [];
        const existing = map.get(key);
        if (existing) {
          existing.count += fCount;
          existing.friendsCount += fCount;
          existing.friends = Array.from(new Set([...existing.friends, ...fList]));
        } else {
          const km = Math.round(haversineKm(homeLatLng[0], homeLatLng[1], coords[0], coords[1]));
          map.set(key, {
            city,
            country: fr.country || "",
            lat: coords[0],
            lng: coords[1],
            count: fCount,
            myCount: 0,
            friendsCount: fCount,
            friends: fList,
            kmFromHome: km,
            events: [],
            concerts: [],
          });
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [concerts, cityCoords, homeLatLng, audienceMode, friendsMapRows]);

  const maxCount = useMemo(() => Math.max(1, ...cityPoints.map((p) => p.count)), [cityPoints]);

  const totalDisplayedConcerts = useMemo(
    () => cityPoints.reduce((sum, p) => sum + p.count, 0),
    [cityPoints]
  );

  const totalRoundTripKm = useMemo(() => {
    const seenTrips = new Set<string>();
    let total = 0;
    for (const c of concerts) {
      const coords = resolveCoords(c.miasto, cityCoords);
      if (!coords) continue;
      const tk = `${c.rok}|${c.event}|${(c.miasto || "").toLowerCase()}`;
      if (seenTrips.has(tk)) continue;
      seenTrips.add(tk);
      const d = haversineKm(homeLatLng[0], homeLatLng[1], coords[0], coords[1]);
      if (d > 15) total += Math.round(d * 2);
    }
    return total;
  }, [concerts, cityCoords, homeLatLng]);

  const stateRef = useRef({
    cityPoints,
    maxCount,
    homeLatLng,
    palette,
    heatLut,
    radius,
    intensity,
    showPoints,
    showArcs,
    pitch3D,
    showRadarProposals,
    geoRadarPoints,
    userGeoLocation,
  });
  stateRef.current = {
    cityPoints,
    maxCount,
    homeLatLng,
    palette,
    heatLut,
    radius,
    intensity,
    showPoints,
    showArcs,
    pitch3D,
    showRadarProposals,
    geoRadarPoints,
    userGeoLocation,
  };

  const dotColorForCount = useCallback(
    (count: number, maxVal = maxCount, stops = palette.heatStops) => {
      const ratio = count / Math.max(1, maxVal);
      if (ratio >= 0.7) return stops[3];
      if (ratio >= 0.35) return stops[2];
      if (ratio >= 0.12) return stops[1];
      return stops[0];
    },
    [maxCount, palette.heatStops]
  );

  const drawOverlay = useCallback(() => {
    const map = mapRef.current;
    const canvas = overlayRef.current;
    if (!map || !canvas) return;

    const {
      cityPoints: pts,
      maxCount: mx,
      homeLatLng: home,
      palette: pal,
      heatLut: lut,
      radius: rad,
      intensity: inten,
      showPoints: sPts,
      showArcs: sArcs,
      showRadarProposals: sRadar,
      geoRadarPoints: rPts,
      userGeoLocation: uGeo,
    } = stateRef.current;

    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW < 10 || cssH < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const zoom = map.getZoom();

    if (pts.length > 0) {
      const projected = pts.map((pt) => {
        const p = map.project([pt.lng, pt.lat]);
        return { pt, x: p.x, y: p.y };
      });

      // 1. HeatMapa
      const hw = Math.max(1, Math.floor(cssW / 2));
      const hh = Math.max(1, Math.floor(cssH / 2));
      if (!heatCanvasRef.current) {
        heatCanvasRef.current = document.createElement("canvas");
      }
      const heatCanvas = heatCanvasRef.current;
      if (heatCanvas.width !== hw || heatCanvas.height !== hh) {
        heatCanvas.width = hw;
        heatCanvas.height = hh;
      }
      const hctx = heatCanvas.getContext("2d", { willReadFrequently: true });
      if (hctx) {
        hctx.clearRect(0, 0, hw, hh);
        const zoomScale = Math.max(0.65, Math.min(1.65, zoom / 5.0));
        const baseR = Math.max(12, (rad * zoomScale) / 2);

        for (const item of projected) {
          const hx = item.x / 2;
          const hy = item.y / 2;
          if (hx < -baseR * 2 || hx > hw + baseR * 2 || hy < -baseR * 2 || hy > hh + baseR * 2) {
            continue;
          }
          const weight = 0.28 + 0.72 * Math.sqrt(item.pt.count / mx);
          const rHere = baseR * (0.78 + 0.48 * weight);
          const alpha = Math.min(0.96, weight * (0.24 + inten * 0.095));

          const grad = hctx.createRadialGradient(hx, hy, 0, hx, hy, rHere);
          grad.addColorStop(0, `rgba(0,0,0,${alpha.toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(0,0,0,${(alpha * 0.48).toFixed(3)})`);
          grad.addColorStop(1, "rgba(0,0,0,0)");
          hctx.fillStyle = grad;
          hctx.beginPath();
          hctx.arc(hx, hy, rHere, 0, Math.PI * 2);
          hctx.fill();
        }

        const img = hctx.getImageData(0, 0, hw, hh);
        const data = img.data;
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a > 4) {
            data[i] = lut.r[a];
            data[i + 1] = lut.g[a];
            data[i + 2] = lut.b[a];
            data[i + 3] = lut.a[a];
          }
        }
        hctx.putImageData(img, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(heatCanvas, 0, 0, cssW, cssH);
        ctx.restore();
      }

      // 2. Łuki tras
      if (sArcs) {
        const hp = map.project([home[1], home[0]]);
        ctx.save();
        ctx.lineCap = "round";
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = pal.arcColor;

        for (const item of projected) {
          if (item.pt.kmFromHome <= 15) continue;
          const dx = item.x - hp.x;
          const dy = item.y - hp.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 10) continue;

          const mxp = (hp.x + item.x) / 2;
          const myp = (hp.y + item.y) / 2;
          const lift = Math.min(dist * 0.24, 95);
          const cx = mxp - (dy / dist) * lift * 0.35;
          const cy = myp - lift;

          ctx.globalAlpha = 0.42 + (item.pt.count / mx) * 0.36;
          ctx.lineWidth = 1.3 + (item.pt.count / mx) * 1.4;
          ctx.beginPath();
          ctx.moveTo(hp.x, hp.y);
          ctx.quadraticCurveTo(cx, cy, item.x, item.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Klastry punktów archiwum
      const clusters: ScreenCluster[] = [];
      if (sPts) {
        const clusterDist = zoom < 6.4 ? 34 : 0;

        for (const item of projected) {
          if (item.x < -40 || item.x > cssW + 40 || item.y < -40 || item.y > cssH + 40) {
            continue;
          }
          let merged = false;
          if (clusterDist > 0) {
            for (const cl of clusters) {
              if (Math.hypot(item.x - cl.x, item.y - cl.y) < clusterDist) {
                cl.points.push(item.pt);
                cl.count += item.pt.count;
                merged = true;
                break;
              }
            }
          }
          if (!merged) {
            clusters.push({
              x: item.x,
              y: item.y,
              radius: 10,
              count: item.pt.count,
              points: [item.pt],
            });
          }
        }

        for (const cl of clusters) {
          const isMulti = cl.points.length > 1;
          cl.radius = isMulti
            ? Math.min(28, 13 + Math.sqrt(cl.count) * 1.9)
            : Math.min(26, 7.5 + Math.sqrt(cl.count / mx) * 17.5);
        }
        clusters.sort((a, b) => a.count - b.count);

        for (const cl of clusters) {
          const isMulti = cl.points.length > 1;
          const fill = dotColorForCount(cl.count, mx, pal.heatStops);

          ctx.save();
          ctx.shadowColor = "rgba(0,0,0,0.38)";
          ctx.shadowBlur = 10;
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.arc(cl.x, cl.y, cl.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          ctx.lineWidth = isMulti ? 2.6 : 2.1;
          ctx.strokeStyle = pal.circleStroke;
          ctx.beginPath();
          ctx.arc(cl.x, cl.y, cl.radius, 0, Math.PI * 2);
          ctx.stroke();

          if (cl.count >= 2 || isMulti) {
            ctx.fillStyle = pal.textColor;
            ctx.font = `800 ${cl.radius >= 18 ? 12 : 10.5}px system-ui, -apple-system, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(String(cl.count), cl.x, cl.y + 0.5);
          }

          if (!isMulti && zoom >= 5.1 && cl.count >= 6) {
            const lbl = cl.points[0].city;
            ctx.font = "600 10px system-ui, -apple-system, sans-serif";
            const tw = ctx.measureText(lbl).width + 10;
            const lx = cl.x - tw / 2;
            const ly = cl.y + cl.radius + 4;
            ctx.fillStyle = pal.labelBg;
            ctx.beginPath();
            ctx.roundRect(lx, ly, tw, 16, 8);
            ctx.fill();
            ctx.fillStyle = pal.labelText;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(lbl, cl.x, ly + 8.5);
          }
        }
      }
      hitTargetsRef.current = clusters;
    } else {
      hitTargetsRef.current = [];
    }

    // 4. Warstwa „Propozycje nadchodzących koncertów” + punkt GPS użytkownika
    const radarClusters: RadarScreenCluster[] = [];
    if (sRadar) {
      if (uGeo?.isGps) {
        const gp = map.project([uGeo.lng, uGeo.lat]);
        if (gp.x > -30 && gp.x < cssW + 30 && gp.y > -30 && gp.y < cssH + 30) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(gp.x, gp.y, 16, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(59, 130, 246, 0.24)";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(gp.x, gp.y, 6.5, 0, Math.PI * 2);
          ctx.fillStyle = "#3B82F6";
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = "#FFFFFF";
          ctx.stroke();
          ctx.restore();
        }
      }

      for (const item of rPts) {
        const p = map.project([item.lng, item.lat]);
        if (p.x < -36 || p.x > cssW + 36 || p.y < -36 || p.y > cssH + 36) continue;

        let merged = false;
        for (const rc of radarClusters) {
          if (Math.hypot(p.x - rc.x, p.y - rc.y) < 30) {
            rc.events.push(item.ev);
            if (item.ev.inBucketList) rc.hasBucket = true;
            merged = true;
            break;
          }
        }
        if (!merged) {
          radarClusters.push({
            x: p.x,
            y: p.y,
            radius: 13,
            lat: item.lat,
            lng: item.lng,
            city: item.ev.city || "Polska",
            hasBucket: item.ev.inBucketList,
            events: [item.ev],
          });
        }
      }

      for (const rc of radarClusters) {
        rc.radius = Math.min(22, 11 + Math.sqrt(rc.events.length) * 3.2);

        // Poświata kobaltowa
        ctx.save();
        ctx.beginPath();
        ctx.arc(rc.x, rc.y, rc.radius + 6, 0, Math.PI * 2);
        ctx.fillStyle = rc.hasBucket
          ? "rgba(96, 165, 250, 0.36)"
          : "rgba(59, 130, 246, 0.24)";
        ctx.fill();

        // Główny punkt propozycji (kobaltowy niebieski Liquid Glass)
        ctx.shadowColor = "rgba(37, 99, 235, 0.55)";
        ctx.shadowBlur = 12;
        ctx.fillStyle = rc.hasBucket ? "#2563EB" : "#3B82F6";
        ctx.beginPath();
        ctx.arc(rc.x, rc.y, rc.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.lineWidth = 2.2;
        ctx.strokeStyle = "#EFF6FF";
        ctx.beginPath();
        ctx.arc(rc.x, rc.y, rc.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#FFFFFF";
        ctx.font = "800 11px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const badgeTxt =
          rc.events.length > 1 ? String(rc.events.length) : rc.hasBucket ? "★" : "♪";
        ctx.fillText(badgeTxt, rc.x, rc.y + 0.5);

        if (zoom >= 5.0) {
          const lbl = `${rc.city} (${rc.events.length})`;
          ctx.font = "700 10px system-ui, -apple-system, sans-serif";
          const tw = ctx.measureText(lbl).width + 10;
          const lx = rc.x - tw / 2;
          const ly = rc.y - rc.radius - 20;
          ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
          ctx.beginPath();
          ctx.roundRect(lx, ly, tw, 16, 8);
          ctx.fill();
          ctx.strokeStyle = "rgba(96, 165, 250, 0.5)";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = "#EFF6FF";
          ctx.fillText(lbl, rc.x, ly + 8.5);
        }
      }
    }
    radarHitTargetsRef.current = radarClusters;
  }, [dotColorForCount]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const cam = SCOPE_CAMERA.pl;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildBasemapStyle(basemap, palette),
      center: cam.center,
      zoom: cam.zoom,
      pitch: pitch3D ? cam.pitch : 0,
      attributionControl: false,
      ...({
        preserveDrawingBuffer: true,
        canvasContextAttributes: { antialias: true, preserveDrawingBuffer: true },
      } as any),
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");

    map.on("render", drawOverlay);
    map.on("move", drawOverlay);
    map.on("resize", drawOverlay);
    map.on("load", () => {
      map.resize();
      drawOverlay();
    });

    const findRadarHit = (px: number, py: number): RadarScreenCluster | null => {
      const targets = radarHitTargetsRef.current;
      for (let i = targets.length - 1; i >= 0; i--) {
        const rc = targets[i];
        if (Math.hypot(px - rc.x, py - rc.y) <= rc.radius + 8) {
          return rc;
        }
      }
      return null;
    };

    const findHit = (px: number, py: number): ScreenCluster | null => {
      const targets = hitTargetsRef.current;
      for (let i = targets.length - 1; i >= 0; i--) {
        const cl = targets[i];
        if (Math.hypot(px - cl.x, py - cl.y) <= cl.radius + 7) {
          return cl;
        }
      }
      return null;
    };

    map.on("mousemove", (e) => {
      const hit = findRadarHit(e.point.x, e.point.y) || findHit(e.point.x, e.point.y);
      map.getCanvas().style.cursor = hit ? "pointer" : "";
    });

    map.on("click", (e) => {
      const radarHit = findRadarHit(e.point.x, e.point.y);
      if (radarHit) {
        setSelectedRadarCluster(radarHit);
        map.flyTo({
          center: [radarHit.lng, radarHit.lat],
          zoom: Math.max(map.getZoom(), 6.8),
          pitch: stateRef.current.pitch3D ? 24 : 0,
          duration: 500,
        });
        return;
      }

      const hit = findHit(e.point.x, e.point.y);
      if (!hit) return;
      if (hit.points.length > 1) {
        const avgLng = hit.points.reduce((s, p) => s + p.lng, 0) / hit.points.length;
        const avgLat = hit.points.reduce((s, p) => s + p.lat, 0) / hit.points.length;
        map.flyTo({
          center: [avgLng, avgLat],
          zoom: Math.min(map.getZoom() + 2.1, 9.2),
          pitch: stateRef.current.pitch3D ? 24 : 0,
          duration: 500,
        });
      } else {
        const pt = hit.points[0];
        setSelectedCity(pt);
        map.flyTo({
          center: [pt.lng, pt.lat],
          zoom: Math.max(map.getZoom(), 6.8),
          pitch: stateRef.current.pitch3D ? 26 : 0,
          duration: 550,
        });
      }
    });

    mapRef.current = map;
    const rafId = requestAnimationFrame(() => {
      map.resize();
      drawOverlay();
    });
    const tId = window.setTimeout(() => {
      map.resize();
      drawOverlay();
    }, 240);
    const onWinResize = () => {
      map.resize();
      drawOverlay();
    };
    window.addEventListener("resize", onWinResize);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(tId);
      window.removeEventListener("resize", onWinResize);
      map.remove();
      mapRef.current = null;
    };
  }, [drawOverlay]);

  const lastStyleSig = useRef<string>(`${basemap}:${palette.isDark}:${palette.bgTint}`);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const sig = `${basemap}:${palette.isDark}:${palette.bgTint}`;
    if (sig !== lastStyleSig.current) {
      lastStyleSig.current = sig;
      map.setStyle(buildBasemapStyle(basemap, palette));
    }
  }, [basemap, palette]);

  useEffect(() => {
    drawOverlay();
  }, [
    cityPoints,
    palette,
    radius,
    intensity,
    showPoints,
    showArcs,
    showRadarProposals,
    geoRadarPoints,
    userGeoLocation,
    drawOverlay,
  ]);

  useEffect(() => {
    mapRef.current?.easeTo({ pitch: pitch3D ? SCOPE_CAMERA[scope].pitch : 0, duration: 350 });
  }, [pitch3D, scope]);

  const jumpToScope = (nextScope: ScopePreset) => {
    setScope(nextScope);
    const cam = SCOPE_CAMERA[nextScope];
    mapRef.current?.flyTo({
      center: cam.center,
      zoom: cam.zoom,
      pitch: pitch3D ? cam.pitch : 0,
      duration: 650,
    });
  };

  const flyToCity = (pt: CityPoint) => {
    setSelectedCity(pt);
    mapRef.current?.flyTo({
      center: [pt.lng, pt.lat],
      zoom: 7.2,
      pitch: pitch3D ? 26 : 0,
      duration: 650,
    });
  };

  const handleExportHD = async () => {
    const map = mapRef.current;
    const overlay = overlayRef.current;
    if (!map || !overlay || exporting) return;
    setExporting(true);

    try {
      await new Promise<void>((resolve) => {
        const timeout = window.setTimeout(resolve, 350);
        map.once("render", () => {
          clearTimeout(timeout);
          resolve();
        });
        map.triggerRepaint();
      });

      drawOverlay();
      const glCanvas = map.getCanvas();
      const scale = Math.min(2, Math.max(1.5, window.devicePixelRatio || 2));
      const w = Math.max(600, Math.round(glCanvas.clientWidth * scale));
      const h = Math.max(600, Math.round(glCanvas.clientHeight * scale));

      const buildFinalCanvas = (includeBasemap: boolean) => {
        const out = document.createElement("canvas");
        out.width = w;
        out.height = h;
        const ctx = out.getContext("2d");
        if (!ctx) throw new Error("Brak kontekstu 2D");

        ctx.fillStyle = palette.bgTint;
        ctx.fillRect(0, 0, w, h);
        if (includeBasemap) {
          ctx.drawImage(glCanvas, 0, 0, w, h);
        }
        ctx.drawImage(overlay, 0, 0, w, h);

        const pad = Math.round(20 * scale);
        const boxH = Math.round(54 * scale);
        const boxW = Math.min(w - pad * 2, Math.round(460 * scale));
        const bx = pad;
        const by = h - boxH - pad;

        ctx.fillStyle = palette.legendBg;
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, Math.round(14 * scale));
        ctx.fill();

        ctx.fillStyle = palette.legendText;
        ctx.font = `800 ${Math.round(14 * scale)}px Syne, system-ui, sans-serif`;
        ctx.fillText(
          audienceMode === "crew" ? "FEST LIFE • WSPÓLNA MAPA EKIPY" : "FEST LIFE • HEATMAPA",
          bx + Math.round(16 * scale),
          by + Math.round(22 * scale)
        );

        ctx.font = `500 ${Math.round(11 * scale)}px system-ui, sans-serif`;
        ctx.globalAlpha = 0.8;
        ctx.fillText(
          `${totalDisplayedConcerts} koncertów • ${cityPoints.length} miast • ${totalRoundTripKm.toLocaleString("pl-PL")} km z ${settings.hometown}`,
          bx + Math.round(16 * scale),
          by + Math.round(41 * scale)
        );
        ctx.globalAlpha = 1;
        return out;
      };

      const filename = `Fest_Life_HeatMap_${audienceMode}_${new Date().toISOString().slice(0, 10)}.png`;
      try {
        const out = buildFinalCanvas(true);
        const mode = await downloadCanvasPng(out, filename);
        toast.success(
          mode === "shared"
            ? "Wybierz „Zachowaj obrazek” na liście udostępniania!"
            : "Zapisano HeatMapę w jakości HD!"
        );
      } catch {
        const fallbackCanvas = buildFinalCanvas(false);
        await downloadCanvasPng(fallbackCanvas, filename);
        toast.success("Zapisano warstwę HeatMapy PNG!");
      }
    } catch {
      toast.error("Nie udało się wyeksportować mapy.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="relative w-full overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)]"
      style={{ height: "calc(100dvh - 190px)", minHeight: "480px" }}
    >
      {/* 1. WebGL Basemap */}
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />

      {/* 2. Nakładka Retina: HeatMapa + Trasy + Klastry + Propozycje Radaru */}
      <canvas
        ref={overlayRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{ zIndex: 2 }}
      />

      {/* 3. Górny pasek: Polska/Europa/Świat + szybki przełącznik "Propozycje nadchodzących" + Ustawienia i Eksport */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-col gap-2 pl-10">
        <div className="flex items-center justify-between gap-2">
          <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface)]/92 p-1 shadow-lg backdrop-blur-md">
            {(
              [
                { id: "pl", label: "Polska" },
                { id: "eu", label: "Europa" },
                { id: "world", label: "Świat" },
              ] as { id: ScopePreset; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpToScope(item.id)}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors sm:px-3 ${
                  scope === item.id
                    ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`relative grid h-9 w-9 place-items-center rounded-full border shadow-lg backdrop-blur-md hover:opacity-90 ${
                audienceMode === "crew" || showRadarProposals
                  ? "border-[var(--accent)] bg-[var(--surface)] text-[var(--accent)]"
                  : "border-[var(--border-strong)] bg-[var(--surface)]/92 text-[var(--text)]"
              }`}
              title="Ustawienia i warstwy mapy"
              aria-label="Ustawienia HeatMapy"
            >
              <IconAdjustmentsHorizontal size={17} stroke={1.8} />
              {(audienceMode === "crew" || showRadarProposals) && (
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#3B82F6]" />
              )}
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportHD}
              className="grid h-9 w-9 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--accent)] text-[var(--accent-ink,#fff)] shadow-lg hover:opacity-90 disabled:opacity-50"
              title="Zapisz PNG (HD)"
              aria-label="Zapisz PNG HD"
            >
              <IconDownload size={17} stroke={1.9} />
            </button>
          </div>
        </div>

        {/* Kompaktowa pigułka włączania warstwy „Propozycje nadchodzących koncertów” */}
        {!isPublicView && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleToggleRadarProposals(!showRadarProposals)}
              className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold shadow-md backdrop-blur-md transition-colors ${
                showRadarProposals
                  ? "border-[#60A5FA] bg-[#2563EB] text-white"
                  : "border-[var(--border-strong)] bg-[var(--surface)]/90 text-[var(--text)] hover:border-[#3B82F6]"
              }`}
            >
              <IconSparkles size={13} />
              <span>Propozycje nadchodzących</span>
              {showRadarProposals && (
                <span className="rounded-full bg-white/20 px-1.5 font-mono text-[10px]">
                  {radarLoading ? "..." : geoRadarPoints.length}
                </span>
              )}
            </button>

            {showRadarProposals && onRefreshRadarGps && (
              <button
                type="button"
                disabled={radarLoading}
                onClick={onRefreshRadarGps}
                className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface)]/90 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text)] shadow-md backdrop-blur-md"
                title="Odśwież pozycję GPS i koncerty w okolicy"
              >
                <IconMapPin size={12} className="text-[#3B82F6]" />
                <span>{userGeoLocation?.isGps ? userGeoLocation.city : "GPS"}</span>
                <IconRefresh size={11} className={radarLoading ? "animate-spin" : ""} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* 4. Pływający dolny pasek Top Miasta */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-col gap-2">
        <div className="pointer-events-auto flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {cityPoints.slice(0, 12).map((pt) => (
            <button
              key={pt.city}
              type="button"
              onClick={() => flyToCity(pt)}
              className="flex shrink-0 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface)]/92 px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-md backdrop-blur-md transition-transform active:scale-95"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: dotColorForCount(pt.count) }}
              />
              <span>{pt.city}</span>
              <span className="tabular-nums font-mono text-[11px] text-[var(--text-muted)]">
                {pt.count}
              </span>
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/90 px-3.5 py-2 text-[11px] backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2">
            <IconRoute size={14} className="shrink-0 text-[var(--accent)]" />
            <span className="truncate text-[var(--text-muted)]">
              {audienceMode === "crew" ? (
                <>
                  <strong className="text-[var(--text)]">
                    {loadingCrewMap ? "Ładowanie ekipy..." : "Mapa Ekipy"}
                  </strong>{" "}
                  •{" "}
                  <strong className="tabular-nums text-[var(--text)]">
                    {totalDisplayedConcerts} konc.
                  </strong>
                </>
              ) : (
                <>
                  Baza: <strong className="text-[var(--text)]">{settings.hometown}</strong> •{" "}
                  <strong className="tabular-nums text-[var(--text)]">
                    {totalRoundTripKm.toLocaleString("pl-PL")} km
                  </strong>
                  {showRadarProposals && (
                    <>
                      {" "}• <strong className="text-[#60A5FA]">+{geoRadarPoints.length} propozycji</strong>
                    </>
                  )}
                </>
              )}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className="h-2 w-10 rounded-full sm:w-12"
              style={{
                background: `linear-gradient(90deg, ${palette.heatStops.join(", ")})`,
              }}
            />
            <span className="tabular-nums font-mono text-[10px] text-[var(--text-muted)]">
              {cityPoints.length} miast
            </span>
          </div>
        </div>
      </div>

      {/* Szuflada Vaul: Ustawienia i Filtry mapy */}
      <BottomSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        title="Ustawienia i Filtry HeatMapy"
        description={`Pokazywanie ${totalDisplayedConcerts} koncertów w ${cityPoints.length} miastach`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          {!isPublicView && (
            <div>
              <div className="mb-1.5 text-xs font-semibold text-[var(--text-muted)]">Zakres mapy</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setAudienceMode("me")}
                  className={`fl-btn justify-center !py-2 !text-xs ${audienceMode === "me" ? "fl-btn-primary" : ""}`}
                >
                  <IconUser size={14} /> Tylko ja
                </button>
                <button
                  type="button"
                  onClick={() => setAudienceMode("crew")}
                  className={`fl-btn justify-center !py-2 !text-xs ${audienceMode === "crew" ? "fl-btn-primary" : ""}`}
                >
                  <IconUsers size={14} /> Ze znajomymi
                </button>
              </div>
            </div>
          )}

          <div>
            <div className="mb-1.5 text-xs font-semibold text-[var(--text-muted)]">Podkład mapy</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "auto", label: "Auto (Motyw)" },
                  { id: "osm", label: "OSM" },
                  { id: "satellite", label: "Satelita" },
                ] as { id: BasemapMode; label: string }[]
              ).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBasemap(b.id)}
                  className={`fl-btn justify-center !py-2 !text-xs ${
                    basemap === b.id ? "fl-btn-primary" : ""
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium">Promień poświaty</span>
                <span className="tabular-nums font-mono text-[var(--accent)]">{radius} px</span>
              </div>
              <input
                type="range"
                min={18}
                max={95}
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium">Moc (intensywność)</span>
                <span className="tabular-nums font-mono text-[var(--accent)]">{intensity} / 10</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={intensity}
                onChange={(e) => setIntensity(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </div>
          </div>

          <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 px-3.5">
            {!isPublicView && (
              <div className="flex items-center justify-between gap-3 py-3 text-xs">
                <span className="inline-flex items-center gap-2 font-medium">
                  <IconSparkles size={15} className="text-[#3B82F6]" /> Propozycje nadchodzących koncertów
                </span>
                <GlassSwitch
                  checked={showRadarProposals}
                  onCheckedChange={handleToggleRadarProposals}
                  aria-label="Propozycje nadchodzących koncertów"
                />
              </div>
            )}
            <div className="flex items-center justify-between gap-3 py-3 text-xs">
              <span className="inline-flex items-center gap-2 font-medium">
                <IconMapPin size={15} className="text-[var(--text-muted)]" /> Punkty miast
              </span>
              <GlassSwitch checked={showPoints} onCheckedChange={setShowPoints} aria-label="Punkty miast" />
            </div>
            <div className="flex items-center justify-between gap-3 py-3 text-xs">
              <span className="inline-flex items-center gap-2 font-medium">
                <IconRoute size={15} className="text-[var(--text-muted)]" /> Łuki tras z bazy
              </span>
              <GlassSwitch checked={showArcs} onCheckedChange={setShowArcs} aria-label="Łuki tras z bazy" />
            </div>
            <div className="flex items-center justify-between gap-3 py-3 text-xs">
              <span className="inline-flex items-center gap-2 font-medium">
                <IconCompass size={15} className="text-[var(--text-muted)]" /> Perspektywa 3D
              </span>
              <GlassSwitch checked={pitch3D} onCheckedChange={setPitch3D} aria-label="Perspektywa 3D" />
            </div>
          </div>

          <button
            type="button"
            disabled={exporting}
            onClick={() => {
              setSettingsOpen(false);
              handleExportHD();
            }}
            className="fl-btn fl-btn-primary w-full justify-center"
          >
            <IconDownload size={15} /> Zapisz aktualny kadr PNG (HD)
          </button>
        </div>
      </BottomSheet>

      {/* Szuflada Vaul: Propozycje nadchodzących koncertów w wybranym punkcie mapy */}
      <BottomSheet
        open={!!selectedRadarCluster}
        onOpenChange={(o) => !o && setSelectedRadarCluster(null)}
        title={
          selectedRadarCluster
            ? `Propozycje: ${selectedRadarCluster.city}`
            : "Propozycje nadchodzących koncertów"
        }
        description={
          selectedRadarCluster
            ? `${selectedRadarCluster.events.length} nadchodzących wydarzeń dopasowanych do Twojego gustu i okolicy`
            : ""
        }
        maxWidthClass="max-w-lg"
      >
        {selectedRadarCluster && (
          <div className="max-h-[60vh] space-y-2.5 overflow-y-auto pb-4 pr-1">
            {[...selectedRadarCluster.events]
              .sort((a, b) => b.matchScore - a.matchScore || a.date.localeCompare(b.date))
              .map((ev) => {
                const isAdded = Boolean(addedRadarIds[ev.id]);
                const links = getPolishTicketSearchLinks(ev.artist || ev.title, ev.city).slice(0, 4);

                return (
                  <div
                    key={ev.id}
                    className={`space-y-2.5 rounded-2xl border p-3.5 text-xs ${
                      ev.reason === "bucket"
                        ? "border-[#3B82F6] bg-[var(--surface-2)]"
                        : "border-[var(--border)] bg-[var(--surface-2)]/75"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              ev.reason === "bucket"
                                ? "bg-[#2563EB] text-white"
                                : "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)]"
                            }`}
                          >
                            {ev.reason === "bucket" ? (
                              <IconStarFilled size={10} />
                            ) : (
                              <IconSparkles size={10} />
                            )}
                            {ev.reason === "seen"
                              ? `Widziany ${ev.seenCount}×`
                              : REASON_LABELS[ev.reason]}
                          </span>
                          {ev.distanceKm != null && (
                            <span className="font-mono text-[10px] text-[var(--text-muted)]">
                              ~{ev.distanceKm} km od Ciebie
                            </span>
                          )}
                        </div>
                        <div className="mt-1 font-display text-sm font-extrabold">
                          {ev.artist || ev.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {ev.venue ? `${ev.venue} · ` : ""}
                          {ev.city} • {ev.date}
                          {ev.time ? ` ${ev.time}` : ""}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {onAddRadarToUpcoming && (
                        <button
                          type="button"
                          disabled={isAdded}
                          onClick={async () => {
                            await onAddRadarToUpcoming(ev);
                            setAddedRadarIds((prev) => ({ ...prev, [ev.id]: true }));
                          }}
                          className={`fl-btn !px-2.5 !py-1 !text-[11px] ${
                            isAdded ? "" : "fl-btn-primary"
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <IconCheck size={12} /> W planach
                            </>
                          ) : (
                            <>
                              <IconPlus size={12} /> Do planów
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          downloadRadarIcs(ev);
                          toast.success("Pobrano plik kalendarza (.ics)!");
                        }}
                        className="fl-btn !px-2 !py-1 !text-[11px]"
                      >
                        <IconDownload size={12} /> .ics
                      </button>
                      {links.map((l) => (
                        <a
                          key={l.id}
                          href={l.url}
                          target="_blank"
                          rel="noreferrer"
                          className="fl-btn !px-2 !py-1 !text-[10px]"
                        >
                          {l.label} <IconExternalLink size={10} />
                        </a>
                      ))}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </BottomSheet>

      {/* Szuflada Vaul: Szczegóły wybranego miasta z archiwum */}
      <BottomSheet
        open={!!selectedCity}
        onOpenChange={(o) => !o && setSelectedCity(null)}
        title={selectedCity ? `${selectedCity.city}${selectedCity.country ? `, ${selectedCity.country}` : ""}` : ""}
        description={
          selectedCity
            ? `${selectedCity.count} koncertów • ${selectedCity.kmFromHome.toLocaleString("pl-PL")} km od ${settings.hometown}`
            : ""
        }
        maxWidthClass="max-w-lg"
      >
        {selectedCity && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {audienceMode === "crew" ? "Ty / Ekipa" : "Koncerty"}
                </div>
                <div className="tabular-nums font-display text-lg font-extrabold">
                  {audienceMode === "crew"
                    ? `${selectedCity.myCount} / ${selectedCity.friendsCount}`
                    : selectedCity.count}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">Eventy</div>
                <div className="tabular-nums font-display text-lg font-extrabold">
                  {selectedCity.events.length || (selectedCity.myCount > 0 ? 1 : 0)}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">Dystans</div>
                <div className="tabular-nums font-display text-lg font-extrabold">
                  {selectedCity.kmFromHome} km
                </div>
              </div>
            </div>

            {selectedCity.friends.length > 0 && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                  <IconUsers size={14} /> Znajomi, którzy tu koncertowali ({selectedCity.friendsCount} konc.)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedCity.friends.map((nick) => (
                    <span
                      key={nick}
                      className="rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-0.5 font-mono text-[11px] font-semibold"
                    >
                      {nick}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {selectedCity.concerts.length > 0 ? (
              <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
                {[...selectedCity.concerts]
                  .sort((a, b) => String(b.data || b.rok || "").localeCompare(String(a.data || a.rok || "")))
                  .map((c, idx) => (
                    <div
                      key={c.id ?? idx}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 truncate text-sm font-semibold">
                          <IconMusic size={13} className="shrink-0 text-[var(--accent)]" />
                          <span className="truncate">{c.artysta}</span>
                        </div>
                        <div className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                          {c.event || c.miejsce || "Koncert"}
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
                        <IconCalendarEvent size={12} />
                        {c.data || c.rok}
                      </span>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="py-2 text-center text-xs text-[var(--text-muted)]">
                Nie byłeś jeszcze w tym mieście na koncercie — odwiedzili je Twoi znajomi.
              </p>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
};