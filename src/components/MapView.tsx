import React, { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { toast } from "sonner";
import {
  IconAdjustmentsHorizontal,
  IconCalendarEvent,
  IconCompass,
  IconDownload,
  IconMapPin,
  IconMusic,
  IconRoute,
} from "@tabler/icons-react";
import type { Concert, ThemeId, UserSettings } from "../types";
import { getCityCoords, haversineKm } from "../lib/geo";
import { THEME_PROFILES } from "../lib/themes";
import { BottomSheet } from "./ui/BottomSheet";

interface MapViewProps {
  concerts: Concert[];
  settings: UserSettings;
  cityCoords: Record<string, [number, number]>;
  theme: ThemeId;
}

type BasemapMode = "auto" | "osm" | "satellite";
type ScopePreset = "pl" | "eu" | "world";

interface CityPoint {
  city: string;
  country: string;
  lat: number;
  lng: number;
  count: number;
  kmFromHome: number;
  events: string[];
  concerts: Concert[];
}

interface MapPalette {
  isDark: boolean;
  bgTint: string;
  heatStops: [string, string, string, string];
  circleStroke: string;
  textColor: string;
  textKey: "w" | "d";
  arcColor: string;
  legendBg: string;
  legendText: string;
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
      textKey: "w",
      arcColor: "#18181b",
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
      textKey: "d",
      arcColor: "#d4d4d8",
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
      textKey: "w",
      arcColor: "#e11d48",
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
    textKey: "w",
    arcColor: "#f472b6",
    legendBg: "rgba(13, 10, 24, 0.92)",
    legendText: "#f8fafc",
  };
}

function buildBasemapStyle(mode: BasemapMode, palette: MapPalette): maplibregl.StyleSpecification {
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
          attribution: "Esri World Imagery",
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
          attribution: "© OpenStreetMap",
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
      esriBase: {
        type: "raster",
        tiles: [baseUrl],
        tileSize: 256,
        attribution: "Esri, HERE, Garmin",
      },
      esriRef: {
        type: "raster",
        tiles: [refUrl],
        tileSize: 256,
      },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": palette.bgTint } },
      {
        id: "esri-base",
        type: "raster",
        source: "esriBase",
        paint: {
          "raster-opacity": 0.9,
          "raster-contrast": palette.isDark ? 0.12 : 0.06,
        },
      },
      {
        id: "esri-ref",
        type: "raster",
        source: "esriRef",
        paint: {
          "raster-opacity": 0.58,
        },
      },
    ],
  };
}

function createLabelImageData(text: string, color: string): ImageData | null {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = color;
  ctx.font = `800 ${text.length >= 3 ? 20 : 23}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, size / 2, size / 2 + 1);
  return ctx.getImageData(0, 0, size, size);
}

function buildArcCoordinates(
  from: [number, number],
  to: [number, number],
  steps = 28
): [number, number][] {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const lift = Math.min(dist * 0.22, 16);
  const cx = mx - (dy / (dist || 1)) * lift * 0.35;
  const cy = my + lift;

  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const x = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
    const y = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
    coords.push([x, y]);
  }
  return coords;
}

const SCOPE_CAMERA: Record<ScopePreset, { center: [number, number]; zoom: number; pitch: number }> = {
  pl: { center: [19.15, 52.05], zoom: 5.4, pitch: 22 },
  eu: { center: [14.5, 50.2], zoom: 3.7, pitch: 16 },
  world: { center: [24.0, 32.0], zoom: 1.5, pitch: 0 },
};

export const MapView: React.FC<MapViewProps> = ({ concerts, settings, cityCoords, theme }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef(false);

  const [scope, setScope] = useState<ScopePreset>("pl");
  const [basemap, setBasemap] = useState<BasemapMode>("auto");
  const [radius, setRadius] = useState<number>(42);
  const [intensity, setIntensity] = useState<number>(6);
  const [showPoints, setShowPoints] = useState<boolean>(true);
  const [showArcs, setShowArcs] = useState<boolean>(true);
  const [pitch3D, setPitch3D] = useState<boolean>(true);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [selectedCity, setSelectedCity] = useState<CityPoint | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);

  const palette = useMemo(() => getMapPalette(theme), [theme]);
  const homeLatLng = settings.hometown_coords || [52.4064, 16.9252];

  const cityPoints = useMemo<CityPoint[]>(() => {
    const map = new Map<string, CityPoint>();
    for (const c of concerts) {
      const city = (c.miasto || "").trim();
      if (!city) continue;
      const coords = getCityCoords(city, cityCoords);
      if (!coords) continue;
      const key = city.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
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
          kmFromHome: km,
          events: c.event ? [c.event] : [],
          concerts: [c],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [concerts, cityCoords, homeLatLng]);

  const maxCount = useMemo(
    () => Math.max(1, ...cityPoints.map((p) => p.count)),
    [cityPoints]
  );

  const totalRoundTripKm = useMemo(() => {
    const seenTrips = new Set<string>();
    let total = 0;
    for (const c of concerts) {
      const coords = getCityCoords(c.miasto, cityCoords);
      if (!coords) continue;
      const tk = `${c.rok}|${c.event}|${(c.miasto || "").toLowerCase()}`;
      if (seenTrips.has(tk)) continue;
      seenTrips.add(tk);
      const d = haversineKm(homeLatLng[0], homeLatLng[1], coords[0], coords[1]);
      if (d > 15) total += Math.round(d * 2);
    }
    return total;
  }, [concerts, cityCoords, homeLatLng]);

  const geoData = useMemo(() => {
    const cityFeatures = cityPoints.map((pt) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [pt.lng, pt.lat] },
      properties: {
        city: pt.city,
        count: pt.count,
        weight: Math.max(0.2, pt.count / maxCount),
        km: pt.kmFromHome,
      },
    }));

    const arcFeatures = cityPoints
      .filter((pt) => pt.kmFromHome > 15)
      .map((pt) => ({
        type: "Feature" as const,
        geometry: {
          type: "LineString" as const,
          coordinates: buildArcCoordinates([homeLatLng[1], homeLatLng[0]], [pt.lng, pt.lat]),
        },
        properties: {
          city: pt.city,
          count: pt.count,
          weight: pt.count / maxCount,
        },
      }));

    return {
      citiesFC: { type: "FeatureCollection" as const, features: cityFeatures },
      arcsFC: { type: "FeatureCollection" as const, features: arcFeatures },
    };
  }, [cityPoints, maxCount, homeLatLng]);

  const cityPointsRef = useRef(cityPoints);
  cityPointsRef.current = cityPoints;

  const paintStateRef = useRef({
    palette,
    geoData,
    maxCount,
    radius,
    intensity,
    showPoints,
    showArcs,
  });
  paintStateRef.current = {
    palette,
    geoData,
    maxCount,
    radius,
    intensity,
    showPoints,
    showArcs,
  };

  const paintLayers = (map: maplibregl.Map) => {
    const {
      palette: pal,
      geoData: gd,
      maxCount: mx,
      radius: rad,
      intensity: inten,
      showPoints: sPts,
      showArcs: sArcs,
    } = paintStateRef.current;

    const [c1, c2, c3, c4] = pal.heatStops;
    const visPoints = sPts ? "visible" : "none";
    const lblPrefix = `lbl-${pal.textKey}-`;

    if (!map.getSource("heat-source")) {
      map.addSource("heat-source", { type: "geojson", data: gd.citiesFC });
    } else {
      (map.getSource("heat-source") as maplibregl.GeoJSONSource).setData(gd.citiesFC);
    }

    if (!map.getSource("arcs-source")) {
      map.addSource("arcs-source", { type: "geojson", data: gd.arcsFC });
    } else {
      (map.getSource("arcs-source") as maplibregl.GeoJSONSource).setData(gd.arcsFC);
    }

    if (!map.getSource("cities-source")) {
      map.addSource("cities-source", {
        type: "geojson",
        data: gd.citiesFC,
        cluster: true,
        clusterMaxZoom: 6,
        clusterRadius: 38,
        clusterProperties: {
          sumConcerts: ["+", ["get", "count"]],
        },
      });
    } else {
      (map.getSource("cities-source") as maplibregl.GeoJSONSource).setData(gd.citiesFC);
    }

    // 1. Heatmap GPU Layer
    const heatOpacity = Math.min(0.95, 0.45 + inten * 0.05);
    if (!map.getLayer("fest-heat")) {
      map.addLayer({
        id: "fest-heat",
        type: "heatmap",
        source: "heat-source",
        paint: {
          "heatmap-weight": ["interpolate", ["linear"], ["get", "weight"], 0, 0.25, 1, 1.35],
          "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 1, inten * 0.22, 8, inten * 0.42],
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 1, rad * 0.6, 8, rad * 1.45],
          "heatmap-opacity": heatOpacity,
          "heatmap-color": [
            "interpolate",
            ["linear"],
            ["heatmap-density"],
            0, "rgba(0,0,0,0)",
            0.18, c1,
            0.45, c2,
            0.72, c3,
            1, c4,
          ],
        },
      });
    } else {
      map.setPaintProperty("fest-heat", "heatmap-intensity", [
        "interpolate", ["linear"], ["zoom"], 1, inten * 0.22, 8, inten * 0.42,
      ]);
      map.setPaintProperty("fest-heat", "heatmap-radius", [
        "interpolate", ["linear"], ["zoom"], 1, rad * 0.6, 8, rad * 1.45,
      ]);
      map.setPaintProperty("fest-heat", "heatmap-opacity", heatOpacity);
      map.setPaintProperty("fest-heat", "heatmap-color", [
        "interpolate", ["linear"], ["heatmap-density"],
        0, "rgba(0,0,0,0)",
        0.18, c1,
        0.45, c2,
        0.72, c3,
        1, c4,
      ]);
    }

    // 2. Trip Arcs Layer
    if (!map.getLayer("fest-arcs")) {
      map.addLayer({
        id: "fest-arcs",
        type: "line",
        source: "arcs-source",
        layout: {
          "line-cap": "round",
          "line-join": "round",
          visibility: sArcs ? "visible" : "none",
        },
        paint: {
          "line-color": pal.arcColor,
          "line-width": ["interpolate", ["linear"], ["get", "weight"], 0, 1.2, 1, 2.6],
          "line-opacity": 0.58,
          "line-dasharray": [2.2, 2.2],
        },
      });
    } else {
      map.setLayoutProperty("fest-arcs", "visibility", sArcs ? "visible" : "none");
      map.setPaintProperty("fest-arcs", "line-color", pal.arcColor);
    }

    // 3. Clustered Cities Layer
    const midStop = Math.max(10, Math.round(mx * 0.5));
    const topStop = Math.max(midStop + 5, mx);

    if (!map.getLayer("fest-clusters")) {
      map.addLayer({
        id: "fest-clusters",
        type: "circle",
        source: "cities-source",
        filter: ["has", "point_count"],
        layout: { visibility: visPoints },
        paint: {
          "circle-color": [
            "interpolate", ["linear"], ["get", "sumConcerts"],
            2, c2,
            midStop, c3,
            topStop, c4,
          ],
          "circle-radius": [
            "interpolate", ["linear"], ["get", "sumConcerts"],
            2, 15,
            20, 21,
            Math.max(40, mx), 28,
          ],
          "circle-stroke-width": 2.5,
          "circle-stroke-color": pal.circleStroke,
        },
      });
    } else {
      map.setLayoutProperty("fest-clusters", "visibility", visPoints);
      map.setPaintProperty("fest-clusters", "circle-stroke-color", pal.circleStroke);
      map.setPaintProperty("fest-clusters", "circle-color", [
        "interpolate", ["linear"], ["get", "sumConcerts"],
        2, c2,
        midStop, c3,
        topStop, c4,
      ]);
    }

    if (!map.getLayer("fest-cluster-count")) {
      map.addLayer({
        id: "fest-cluster-count",
        type: "symbol",
        source: "cities-source",
        filter: ["has", "point_count"],
        layout: {
          visibility: visPoints,
          "icon-image": ["concat", lblPrefix, ["to-string", ["get", "sumConcerts"]]],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      });
    } else {
      map.setLayoutProperty("fest-cluster-count", "visibility", visPoints);
      map.setLayoutProperty("fest-cluster-count", "icon-image", [
        "concat", lblPrefix, ["to-string", ["get", "sumConcerts"]],
      ]);
    }

    // 4. Individual City Points Layer
    if (!map.getLayer("fest-points")) {
      map.addLayer({
        id: "fest-points",
        type: "circle",
        source: "cities-source",
        filter: ["!", ["has", "point_count"]],
        layout: { visibility: visPoints },
        paint: {
          "circle-color": [
            "interpolate", ["linear"], ["get", "weight"],
            0, c1,
            0.35, c2,
            0.7, c3,
            1, c4,
          ],
          "circle-radius": [
            "interpolate", ["linear"], ["get", "weight"],
            0, 8,
            0.3, 14,
            0.7, 20,
            1, 26,
          ],
          "circle-stroke-width": 2.2,
          "circle-stroke-color": pal.circleStroke,
        },
      });
    } else {
      map.setLayoutProperty("fest-points", "visibility", visPoints);
      map.setPaintProperty("fest-points", "circle-stroke-color", pal.circleStroke);
      map.setPaintProperty("fest-points", "circle-color", [
        "interpolate", ["linear"], ["get", "weight"],
        0, c1,
        0.35, c2,
        0.7, c3,
        1, c4,
      ]);
    }

    if (!map.getLayer("fest-point-count")) {
      map.addLayer({
        id: "fest-point-count",
        type: "symbol",
        source: "cities-source",
        filter: ["all", ["!", ["has", "point_count"]], [">=", ["get", "count"], 2]],
        layout: {
          visibility: visPoints,
          "icon-image": ["concat", lblPrefix, ["to-string", ["get", "count"]]],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      });
    } else {
      map.setLayoutProperty("fest-point-count", "visibility", visPoints);
      map.setLayoutProperty("fest-point-count", "icon-image", [
        "concat", lblPrefix, ["to-string", ["get", "count"]],
      ]);
    }
  };

  // Init MapLibre instance once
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

    map.on("styleimagemissing", (e) => {
      const id = e.id || "";
      if (!id.startsWith("lbl-")) return;
      const parts = id.split("-");
      const color = parts[1] === "d" ? "#09090b" : "#ffffff";
      const label = parts.slice(2).join("-");
      const imgData = createLabelImageData(label, color);
      if (imgData && !map.hasImage(id)) {
        map.addImage(id, imgData, { pixelRatio: 2 });
      }
    });

    const handleReady = () => {
      styleReadyRef.current = true;
      paintLayers(map);
      map.resize();
    };

    map.on("style.load", handleReady);
    map.on("load", handleReady);
    map.on("error", () => {});

    map.on("click", "fest-clusters", async (e) => {
      const feature = e.features?.[0];
      const clusterId = feature?.properties?.cluster_id;
      const src = map.getSource("cities-source") as maplibregl.GeoJSONSource | undefined;
      if (!src || clusterId === undefined || !feature?.geometry || feature.geometry.type !== "Point") {
        return;
      }
      try {
        const zoom = await src.getClusterExpansionZoom(clusterId);
        map.easeTo({
          center: feature.geometry.coordinates as [number, number],
          zoom: Math.min(zoom + 0.6, 10),
          duration: 450,
        });
      } catch {
        // ignore
      }
    });

    map.on("click", "fest-points", (e) => {
      const cityName = e.features?.[0]?.properties?.city;
      if (!cityName) return;
      const found = cityPointsRef.current.find(
        (p) => p.city.toLowerCase() === String(cityName).toLowerCase()
      );
      if (found) {
        setSelectedCity(found);
        map.flyTo({
          center: [found.lng, found.lat],
          zoom: Math.max(map.getZoom(), 6.8),
          pitch: pitch3D ? 28 : 0,
          duration: 550,
        });
      }
    });

    map.on("mouseenter", "fest-points", () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "fest-points", () => { map.getCanvas().style.cursor = ""; });
    map.on("mouseenter", "fest-clusters", () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "fest-clusters", () => { map.getCanvas().style.cursor = ""; });

    mapRef.current = map;

    const rafId = requestAnimationFrame(() => map.resize());
    const tId = window.setTimeout(() => map.resize(), 260);
    const onWinResize = () => map.resize();
    window.addEventListener("resize", onWinResize);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(tId);
      window.removeEventListener("resize", onWinResize);
      styleReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch basemap or theme style cleanly
  const lastStyleSig = useRef<string>(`${basemap}:${palette.isDark}:${palette.bgTint}`);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const sig = `${basemap}:${palette.isDark}:${palette.bgTint}`;
    if (sig !== lastStyleSig.current) {
      lastStyleSig.current = sig;
      styleReadyRef.current = false;
      map.setStyle(buildBasemapStyle(basemap, palette));
    } else if (styleReadyRef.current || map.isStyleLoaded()) {
      paintLayers(map);
    }
  }, [basemap, palette, geoData, radius, intensity, showPoints, showArcs]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ pitch: pitch3D ? SCOPE_CAMERA[scope].pitch : 0, duration: 350 });
  }, [pitch3D]);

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
      pitch: pitch3D ? 28 : 0,
      duration: 650,
    });
  };

  const handleExportHD = () => {
    const map = mapRef.current;
    if (!map || exporting) return;
    setExporting(true);
    try {
      const glCanvas = map.getCanvas();
      const out = document.createElement("canvas");
      const scale = Math.max(2, window.devicePixelRatio || 2);
      const w = Math.round(glCanvas.clientWidth * scale);
      const h = Math.round(glCanvas.clientHeight * scale);
      out.width = w;
      out.height = h;
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      ctx.drawImage(glCanvas, 0, 0, w, h);

      const pad = Math.round(22 * scale);
      const boxH = Math.round(52 * scale);
      const boxW = Math.min(w - pad * 2, Math.round(440 * scale));
      const bx = pad;
      const by = h - boxH - pad;

      ctx.fillStyle = palette.legendBg;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, Math.round(14 * scale));
      ctx.fill();

      ctx.fillStyle = palette.legendText;
      ctx.font = `800 ${Math.round(14 * scale)}px Syne, system-ui, sans-serif`;
      ctx.fillText("FEST LIFE", bx + Math.round(16 * scale), by + Math.round(22 * scale));

      ctx.font = `500 ${Math.round(11 * scale)}px system-ui, sans-serif`;
      ctx.globalAlpha = 0.78;
      ctx.fillText(
        `${concerts.length} koncertów • ${cityPoints.length} miast • ${totalRoundTripKm.toLocaleString("pl-PL")} km z ${settings.hometown}`,
        bx + Math.round(16 * scale),
        by + Math.round(40 * scale)
      );
      ctx.globalAlpha = 1;

      const link = document.createElement("a");
      link.download = `Fest_Life_HeatMap_${new Date().toISOString().slice(0, 10)}.png`;
      link.href = out.toDataURL("image/png", 1.0);
      link.click();
      toast.success("Zapisano HeatMapę w jakości HD!");
    } catch {
      toast.error("Nie udało się wyeksportować mapy.");
    } finally {
      setExporting(false);
    }
  };

  const dotColorForCount = (count: number) => {
    const ratio = count / maxCount;
    if (ratio >= 0.7) return palette.heatStops[3];
    if (ratio >= 0.35) return palette.heatStops[2];
    if (ratio >= 0.12) return palette.heatStops[1];
    return palette.heatStops[0];
  };

  return (
    <div
      className="relative w-full overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)]"
      style={{ height: "calc(100dvh - 190px)", minHeight: "480px" }}
    >
      {/* WebGL Map Canvas — absolute inset-0 gwarantuje 100% wysokości na iOS i Desktopie */}
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />

      {/* Pływający górny pasek: Polska / Europa / Świat + Ikony Ustawień i Eksportu */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-2 pl-10">
        <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface)]/90 p-1 shadow-lg backdrop-blur-md">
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
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                scope === item.id
                  ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="grid h-9 w-9 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)]/90 text-[var(--text)] shadow-lg backdrop-blur-md hover:opacity-90"
            title="Ustawienia HeatMapy"
            aria-label="Ustawienia HeatMapy"
          >
            <IconAdjustmentsHorizontal size={17} stroke={1.8} />
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportHD}
            className="grid h-9 w-9 place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--accent)] text-[var(--accent-ink,#fff)] shadow-lg hover:opacity-90"
            title="Zapisz PNG (HD)"
            aria-label="Zapisz PNG HD"
          >
            <IconDownload size={17} stroke={1.9} />
          </button>
        </div>
      </div>

      {/* Pływający dolny pasek Top Miasta */}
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

        {/* Kompaktowy pasek metryk na dole mapy */}
        <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/90 px-3.5 py-2 text-[11px] backdrop-blur-md">
          <div className="flex items-center gap-2 truncate">
            <IconRoute size={14} className="shrink-0 text-[var(--accent)]" />
            <span className="truncate text-[var(--text-muted)]">
              Baza: <strong className="text-[var(--text)]">{settings.hometown}</strong> •{" "}
              <strong className="tabular-nums text-[var(--text)]">
                {totalRoundTripKm.toLocaleString("pl-PL")} km
              </strong>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className="h-2 w-12 rounded-full"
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

      {/* Szuflada Vaul: Ustawienia mapy */}
      <BottomSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        title="Ustawienia HeatMapy"
        description={`Pokazywanie ${concerts.length} koncertów w ${cityPoints.length} miastach`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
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
                min={16}
                max={85}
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

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setShowPoints((v) => !v)}
              className={`fl-btn flex-col gap-1 !py-2.5 !text-[11px] ${showPoints ? "fl-btn-primary" : ""}`}
            >
              <IconMapPin size={15} />
              Punkty: {showPoints ? "WŁ" : "WYŁ"}
            </button>
            <button
              type="button"
              onClick={() => setShowArcs((v) => !v)}
              className={`fl-btn flex-col gap-1 !py-2.5 !text-[11px] ${showArcs ? "fl-btn-primary" : ""}`}
            >
              <IconRoute size={15} />
              Trasy: {showArcs ? "WŁ" : "WYŁ"}
            </button>
            <button
              type="button"
              onClick={() => setPitch3D((v) => !v)}
              className={`fl-btn flex-col gap-1 !py-2.5 !text-[11px] ${pitch3D ? "fl-btn-primary" : ""}`}
            >
              <IconCompass size={15} />
              Kąt 3D: {pitch3D ? "WŁ" : "WYŁ"}
            </button>
          </div>

          <button
            type="button"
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

      {/* Szuflada Vaul: Szczegóły wybranego miasta */}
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
                <div className="text-[11px] text-[var(--text-muted)]">Koncerty</div>
                <div className="tabular-nums font-display text-lg font-extrabold">
                  {selectedCity.count}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">Eventy</div>
                <div className="tabular-nums font-display text-lg font-extrabold">
                  {selectedCity.events.length || 1}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">Dystans</div>
                <div className="tabular-nums font-display text-lg font-extrabold">
                  {selectedCity.kmFromHome} km
                </div>
              </div>
            </div>

            <div className="max-h-[48vh] space-y-2 overflow-y-auto pr-1">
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
          </div>
        )}
      </BottomSheet>
    </div>
  );
};