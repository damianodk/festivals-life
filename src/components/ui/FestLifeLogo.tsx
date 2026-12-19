import React, { useId } from "react";

interface FestLifeLogoProps {
  size?: number;
  className?: string;
}

const TICKET_PATH =
  "M8 2.5 H28 A3.5 3.5 0 0 1 31.5 6 V14.8 A3.2 3.2 0 0 0 31.5 21.2 V30 A3.5 3.5 0 0 1 28 33.5 H8 A3.5 3.5 0 0 1 4.5 30 V21.2 A3.2 3.2 0 0 0 4.5 14.8 V6 A3.5 3.5 0 0 1 8 2.5 Z";

export const FestLifeLogo: React.FC<FestLifeLogoProps> = ({
  size = 44,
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
        width={Math.round(size * 0.86)}
        height={Math.round(size * 0.86)}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <clipPath id={`fl-clip-${uid}`}>
            <path d={TICKET_PATH} />
          </clipPath>

          {/* Mrożone szkło korpusu biletu */}
          <linearGradient id={`fl-ticket-${uid}`} x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
            <stop offset="50%" stopColor="currentColor" stopOpacity="0.12" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.22" />
          </linearGradient>

          {/* Kobaltowy niebieski akcent z raportu */}
          <linearGradient id={`fl-blue-${uid}`} x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="48%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>

          {/* Subtelna poświata dla pinezki i centralnego słupka */}
          <filter id={`fl-glow-${uid}`} x="-35%" y="-35%" width="170%" height="170%">
            <feDropShadow
              dx="0"
              dy="0"
              stdDeviation="1.35"
              floodColor="#3B82F6"
              floodOpacity="0.55"
            />
          </filter>
        </defs>

        {/* Kontur biletu Liquid Glass */}
        <path
          d={TICKET_PATH}
          fill={`url(#fl-ticket-${uid})`}
          stroke="currentColor"
          strokeOpacity="0.52"
          strokeWidth="1.25"
        />

        {/* Siatka globusa przycięta do kształtu biletu */}
        <g clipPath={`url(#fl-clip-${uid})`}>
          <circle
            cx="18"
            cy="37.5"
            r="14.5"
            stroke="currentColor"
            strokeOpacity="0.65"
            strokeWidth="1.35"
          />
          <path
            d="M6.2 29.6 Q18 26.4 29.8 29.6"
            stroke="currentColor"
            strokeOpacity="0.46"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
          <path
            d="M18 23 C12.8 25 10.6 29.4 10.1 34"
            stroke="currentColor"
            strokeOpacity="0.46"
            strokeWidth="1.15"
          />
          <path
            d="M18 23 C23.2 25 25.4 29.4 25.9 34"
            stroke="currentColor"
            strokeOpacity="0.46"
            strokeWidth="1.15"
          />
        </g>

        {/* Boczne szklane słupki fali dźwiękowej */}
        <rect
          x="10.2"
          y="15.8"
          width="2.1"
          height="5.4"
          rx="1.05"
          fill="currentColor"
          fillOpacity="0.76"
        />
        <rect
          x="13.4"
          y="13.8"
          width="2.1"
          height="8.6"
          rx="1.05"
          fill="currentColor"
          fillOpacity="0.9"
        />
        <rect
          x="20.5"
          y="13.8"
          width="2.1"
          height="8.6"
          rx="1.05"
          fill="currentColor"
          fillOpacity="0.9"
        />
        <rect
          x="23.7"
          y="15.8"
          width="2.1"
          height="5.4"
          rx="1.05"
          fill="currentColor"
          fillOpacity="0.76"
        />

        {/* Niebieska pinezka lokalizacji + centralny impuls */}
        <g filter={`url(#fl-glow-${uid})`}>
          <path
            d="M18 5.2 C15.4 5.2 13.4 7.2 13.4 9.7 C13.4 12.4 17.2 14.8 18 15.3 C18.8 14.8 22.6 12.4 22.6 9.7 C22.6 7.2 20.6 5.2 18 5.2 Z"
            fill={`url(#fl-blue-${uid})`}
          />
          <circle
            cx="18"
            cy="9.6"
            r="2.15"
            fill="rgba(11,12,16,0.34)"
            stroke="#BFDBFE"
            strokeWidth="0.65"
          />
          <circle cx="18" cy="9.6" r="1.0" fill="#EFF6FF" />

          <rect
            x="16.95"
            y="16.5"
            width="2.1"
            height="11.2"
            rx="1.05"
            fill={`url(#fl-blue-${uid})`}
          />
          <rect
            x="17.35"
            y="17.1"
            width="0.65"
            height="4.2"
            rx="0.32"
            fill="#EFF6FF"
            fillOpacity="0.68"
          />
        </g>
      </svg>
    </div>
  );
};