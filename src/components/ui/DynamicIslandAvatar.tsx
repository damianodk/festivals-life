import React, { useEffect, useId, useState, type RefObject } from "react";
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "motion/react";

interface DynamicIslandAvatarProps {
  src?: string;
  initials: string;
  alt: string;
  scrollContainerRef?: RefObject<HTMLElement | null>;
  startOffsetY?: number;
  avatarSize?: number;
  scrollDistance?: number;
  forcePreview?: boolean;
  onPress?: () => void;
  badge?: React.ReactNode;
}

const ISLAND_WIDTH = 126;
const ISLAND_HEIGHT = 37;
const ISLAND_TOP = 11;
const ISLAND_CENTER_Y = ISLAND_TOP + ISLAND_HEIGHT / 2;

export const DynamicIslandAvatar: React.FC<DynamicIslandAvatarProps> = ({
  src,
  initials,
  alt,
  scrollContainerRef,
  startOffsetY = 64,
  avatarSize = 88,
  scrollDistance = 125,
  forcePreview = false,
  onPress,
  badge,
}) => {
  const filterId = `di-goo-${useId().replace(/:/g, "")}`;
  const [metrics, setMetrics] = useState({
    viewportWidth: 390,
    safeTop: 0,
    isIOSAppOrPwa: false,
  });
  const [clickable, setClickable] = useState(true);

  useEffect(() => {
    const updateMetrics = () => {
      const probe = document.createElement("div");
      probe.style.cssText =
        "position:fixed;top:0;left:0;height:0;padding-top:env(safe-area-inset-top);visibility:hidden;pointer-events:none;";
      document.body.appendChild(probe);
      const safeTop = parseFloat(getComputedStyle(probe).paddingTop) || 0;
      probe.remove();

      const ua = navigator.userAgent || "";
      const isIOS =
        /iPhone|iPad|iPod/i.test(ua) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const cap = (window as any)?.Capacitor;
      const isNativeIOS = Boolean(
        cap?.isNativePlatform?.() && cap?.getPlatform?.() === "ios"
      );
      const isStandalonePwa =
        (window.navigator as any)?.standalone === true ||
        window.matchMedia?.("(display-mode: standalone)").matches;

      setMetrics({
        viewportWidth: window.innerWidth,
        safeTop,
        isIOSAppOrPwa: isNativeIOS || (isIOS && isStandalonePwa),
      });
    };

    updateMetrics();
    window.addEventListener("resize", updateMetrics);
    return () => window.removeEventListener("resize", updateMetrics);
  }, []);

  const hasDynamicIsland =
    forcePreview || (metrics.isIOSAppOrPwa && metrics.safeTop >= 48);
  const effectiveSafeTop =
    metrics.safeTop > 0 ? metrics.safeTop : forcePreview ? 59 : 0;

  const { scrollY } = useScroll(
    scrollContainerRef ? { container: scrollContainerRef } : undefined
  );

  const progress = useTransform(scrollY, [0, scrollDistance], [0, 1], {
    clamp: true,
  });

  useMotionValueEvent(progress, "change", (v) => {
    setClickable(v < 0.3);
  });

  const startCenterY = effectiveSafeTop + startOffsetY;
  const deltaY = ISLAND_CENTER_Y - startCenterY;
  const centerX = metrics.viewportWidth / 2;
  const svgHeight = startCenterY + avatarSize + 36;

  // Trajektoria mostka SVG (natywne cy/r)
  const circleY = useTransform(progress, [0, 1], [startCenterY, ISLAND_CENTER_Y]);
  const circleR = useTransform(
    progress,
    [0, 0.72, 1],
    [avatarSize / 2 - 2, avatarSize * 0.24, ISLAND_HEIGHT * 0.34]
  );

  // Trajektoria ostrego zdjęcia profilowego
  const avatarY = useTransform(progress, [0, 1], [0, deltaY]);
  const avatarScale = useTransform(progress, [0, 1], [1, 0.28]);
  const avatarOpacity = useTransform(progress, [0, 0.62, 0.88], [1, 1, 0]);
  const badgeOpacity = useTransform(progress, [0, 0.22], [1, 0]);

  // Miękki fallback (desktop / Android / Safari z paskiem adresu)
  const fallbackScale = useTransform(progress, [0, 1], [1, 0.78]);
  const fallbackY = useTransform(progress, [0, 1], [0, -18]);
  const fallbackOpacity = useTransform(progress, [0, 0.85], [1, 0.15]);

  const avatarContent = src ? (
    <img src={src} alt={alt} className="h-full w-full object-cover" />
  ) : (
    <div className="grid h-full w-full place-items-center bg-[var(--surface-2)] font-display text-2xl font-extrabold text-[var(--text)]">
      {initials}
    </div>
  );

  if (!hasDynamicIsland) {
    return (
      <div
        className="relative mx-auto flex items-center justify-center"
        style={{ width: avatarSize, height: avatarSize }}
      >
        <motion.button
          type="button"
          onClick={onPress}
          style={{
            scale: fallbackScale,
            y: fallbackY,
            opacity: fallbackOpacity,
            width: avatarSize,
            height: avatarSize,
            pointerEvents: clickable ? "auto" : "none",
          }}
          className="relative block overflow-hidden rounded-full border-2 border-[var(--border-strong)] bg-[var(--surface-2)] shadow-md"
          aria-label={alt}
        >
          {avatarContent}
        </motion.button>
        {badge && (
          <motion.div
            style={{ opacity: badgeOpacity, pointerEvents: clickable ? "auto" : "none" }}
            className="absolute -bottom-1 -right-1 z-10"
          >
            {badge}
          </motion.div>
        )}
      </div>
    );
  }

  return (
    <>
      {/* Placeholder rezerwujący dokładne miejsce wyśrodkowanego awatara w karcie */}
      <div
        className="mx-auto"
        style={{ width: avatarSize, height: avatarSize }}
        aria-hidden="true"
      />

      {/* 1. Warstwa płynnego mostka metaball (SVG bez viewBox = 1:1 z pikselami CSS) */}
      <svg
        width={metrics.viewportWidth}
        height={svgHeight}
        className="pointer-events-none fixed inset-x-0 top-0 z-[1460]"
        aria-hidden="true"
      >
        <defs>
          <filter
            id={filterId}
            filterUnits="userSpaceOnUse"
            x={0}
            y={-24}
            width={metrics.viewportWidth}
            height={svgHeight + 24}
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="blur" />
            <feColorMatrix
              in="blur"
              type="matrix"
              values="
                1 0 0 0 0
                0 1 0 0 0
                0 0 1 0 0
                0 0 0 22 -9"
            />
          </filter>
        </defs>

        <g filter={`url(#${filterId})`}>
          <rect
            x={centerX - ISLAND_WIDTH / 2}
            y={ISLAND_TOP}
            width={ISLAND_WIDTH}
            height={ISLAND_HEIGHT}
            rx={ISLAND_HEIGHT / 2}
            fill="#000000"
          />
          <motion.circle cx={centerX} cy={circleY} r={circleR} fill="#000000" />
        </g>
      </svg>

      {/* 2. Właściwe ostre zdjęcie profilowe */}
      <motion.div
        style={{
          top: startCenterY - avatarSize / 2,
          left: "50%",
          marginLeft: -avatarSize / 2,
          width: avatarSize,
          height: avatarSize,
          y: avatarY,
          scale: avatarScale,
          opacity: avatarOpacity,
          pointerEvents: clickable ? "auto" : "none",
        }}
        className="fixed z-[1461]"
      >
        <button
          type="button"
          onClick={onPress}
          className="h-full w-full overflow-hidden rounded-full border-2 border-[var(--border-strong)] bg-[var(--surface-2)] shadow-md"
          aria-label={alt}
        >
          {avatarContent}
        </button>
        {badge && (
          <motion.div
            style={{ opacity: badgeOpacity }}
            className="absolute -bottom-1 -right-1"
          >
            {badge}
          </motion.div>
        )}
      </motion.div>

      {/* 3. Statyczna czarna pigułka wyrównana pod wycięciem Dynamic Island */}
      <div
        className="pointer-events-none fixed left-1/2 z-[1462] -translate-x-1/2 rounded-full bg-black"
        style={{
          top: ISLAND_TOP,
          width: ISLAND_WIDTH,
          height: ISLAND_HEIGHT,
        }}
        aria-hidden="true"
      />
    </>
  );
};