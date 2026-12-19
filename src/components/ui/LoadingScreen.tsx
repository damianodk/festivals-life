import React from "react";
import type { ThemeId } from "../../types";
import CobaltLouvre, { type CobaltLouvreProps } from "./CobaltLouvre";
import { FestLifeLogo } from "./FestLifeLogo";

interface LoadingScreenProps {
  theme: ThemeId;
}

function getLouvreThemePreset(theme: ThemeId): CobaltLouvreProps {
  const key = String(theme).toLowerCase();

  if (key.includes("light") || key.includes("volcano")) {
    return {
      background: "#f4f4f6",
      glowColor: "#18181b",
      lightMode: true,
      twists: 1.5,
      ribbonWidth: 34,
      speed: 4.4,
      light: { center: 70, spread: 88, intensity: 1.15 },
    };
  }

  if (key.includes("cream") || key.includes("bittersweet")) {
    return {
      background: "#f6eee6",
      glowColor: "#c82d4d",
      lightMode: true,
      twists: 1.5,
      ribbonWidth: 34,
      speed: 4.5,
      light: { center: 70, spread: 88, intensity: 1.15 },
    };
  }

  if (key.includes("nasa") || key.includes("space")) {
    return {
      background: "#0b0d11",
      glowColor: "#475569",
      lightMode: false,
      twists: 1.5,
      ribbonWidth: 34,
      speed: 4.6,
      light: { center: 72, spread: 88, intensity: 1.1 },
    };
  }

  // Domyślny Dark (głęboki fiolet / indygo)
  return {
    background: "#090712",
    glowColor: "#260053",
    lightMode: false,
    twists: 1.5,
    ribbonWidth: 34,
    speed: 4.8,
    light: { center: 72, spread: 88, intensity: 1.15 },
  };
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ theme }) => {
  const preset = getLouvreThemePreset(theme);

  return (
    <div className="fixed inset-0 z-[2000] h-[100dvh] w-screen overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      <CobaltLouvre {...preset} style={{ position: "absolute", inset: 0 }} />

      <div className="pointer-events-none relative z-10 flex h-full w-full flex-col items-center justify-center px-6">
        <div className="lg-glass lg-glass-regular flex flex-col items-center gap-3.5 rounded-[32px] px-8 py-7 text-center">
          <FestLifeLogo size={58} />
          <div>
            <div className="font-display text-base font-extrabold tracking-tight">
              FEST LIFE
            </div>
            <div className="mt-1 font-mono text-[11px] tracking-wide text-[var(--text-muted)]">
              Synchronizacja archiwum...
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};