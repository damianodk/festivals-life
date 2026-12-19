import React, { useId } from "react";

interface FestLifeLogoProps {
  size?: number;
  className?: string;
}

export const FestLifeLogo: React.FC<FestLifeLogoProps> = ({
  size = 40,
  className = "",
}) => {
  const uid = useId().replace(/:/g, "");

  return (
    <div
      className={`lg-glass lg-glass-default relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[28%] ${className}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg
        width={Math.round(size * 0.72)}
        height={Math.round(size * 0.72)}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={`fl-glass-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.96" />
            <stop offset="55%" stopColor="currentColor" stopOpacity="0.62" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id={`fl-accent-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="1" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.72" />
          </linearGradient>
        </defs>

        {/* Lewy słupek z wcięciem biletu */}
        <path
          d="M5 10.5C5 9.67 5.67 9 6.5 9C7.33 9 8 9.67 8 10.5V13.4C7.05 13.85 6.4 14.85 6.4 16C6.4 17.15 7.05 18.15 8 18.6V21.5C8 22.33 7.33 23 6.5 23C5.67 23 5 22.33 5 21.5V10.5Z"
          fill={`url(#fl-glass-${uid})`}
        />

        {/* Słupki fali dźwiękowej */}
        <rect x="10" y="7" width="3" height="18" rx="1.5" fill={`url(#fl-glass-${uid})`} />
        <rect x="14.5" y="10" width="3" height="12" rx="1.5" fill={`url(#fl-glass-${uid})`} />

        {/* Akcentowy słupek główny (drugi kolor) */}
        <rect x="19" y="5" width="3.2" height="22" rx="1.6" fill={`url(#fl-accent-${uid})`} />

        {/* Prawy słupek z wcięciem biletu */}
        <path
          d="M24 10.5C24 9.67 24.67 9 25.5 9C26.33 9 27 9.67 27 10.5V21.5C27 22.33 26.33 23 25.5 23C24.67 23 24 22.33 24 21.5V18.6C24.95 18.15 25.6 17.15 25.6 16C25.6 14.85 24.95 13.85 24 13.4V10.5Z"
          fill={`url(#fl-glass-${uid})`}
        />

        {/* Kropka LIVE */}
        <circle cx="25.8" cy="6.2" r="2.1" fill="var(--accent)" />
      </svg>
    </div>
  );
};