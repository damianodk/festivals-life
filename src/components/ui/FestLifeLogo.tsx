import React, { useId } from "react";

interface FestLifeLogoProps {
  size?: number;
  className?: string;
}

const TICKET_PATH =
  "M7.5 2 H28.5 A3.5 3.5 0 0 1 32 5.5 V14.6 A3.4 3.4 0 0 0 32 21.4 V30.5 A3.5 3.5 0 0 1 28.5 34 H7.5 A3.5 3.5 0 0 1 4 30.5 V21.4 A3.4 3.4 0 0 0 4 14.6 V5.5 A3.5 3.5 0 0 1 7.5 2 Z";

export const FestLifeLogo: React.FC<FestLifeLogoProps> = ({
  size = 38,
  className = "",
}) => {
  const uid = useId().replace(/:/g, "");

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden
    >
      <defs>
        <clipPath id={`fl-clip-${uid}`}>
          <path d={TICKET_PATH} />
        </clipPath>

        <linearGradient id={`fl-ticket-${uid}`} x1="0" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.24" />
          <stop offset="50%" stopColor="currentColor" stopOpacity="0.10" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.20" />
        </linearGradient>

        <linearGradient id={`fl-blue-${uid}`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="48%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>

        <filter id={`fl-glow-${uid}`} x="-35%" y="-35%" width="170%" height="170%">
          <feDropShadow
            dx="0"
            dy="0"
            stdDeviation="1.3"
            floodColor="#3B82F6"
            floodOpacity="0.55"
          />
        </filter>
      </defs>

      {/* Sam bilet Liquid Glass bez zewnętrznej otoczki */}
      <path
        d={TICKET_PATH}
        fill={`url(#fl-ticket-${uid})`}
        stroke="currentColor"
        strokeOpacity="0.55"
        strokeWidth="1.3"
      />

      {/* Siatka globusa */}
      <g clipPath={`url(#fl-clip-${uid})`}>
        <circle
          cx="18"
          cy="38"
          r="15"
          stroke="currentColor"
          strokeOpacity="0.65"
          strokeWidth="1.35"
        />
        <path
          d="M5.5 29.8 Q18 26.5 30.5 29.8"
          stroke="currentColor"
          strokeOpacity="0.46"
          strokeWidth="1.15"
          strokeLinecap="round"
        />
        <path
          d="M18 23 C12.6 25 10.4 29.5 9.9 34.5"
          stroke="currentColor"
          strokeOpacity="0.46"
          strokeWidth="1.15"
        />
        <path
          d="M18 23 C23.4 25 25.6 29.5 26.1 34.5"
          stroke="currentColor"
          strokeOpacity="0.46"
          strokeWidth="1.15"
        />
      </g>

      {/* Boczne słupki fali dźwiękowej */}
      <rect x="9.8" y="15.8" width="2.15" height="5.5" rx="1.08" fill="currentColor" fillOpacity="0.76" />
      <rect x="13.2" y="13.6" width="2.15" height="8.9" rx="1.08" fill="currentColor" fillOpacity="0.9" />
      <rect x="20.65" y="13.6" width="2.15" height="8.9" rx="1.08" fill="currentColor" fillOpacity="0.9" />
      <rect x="24.05" y="15.8" width="2.15" height="5.5" rx="1.08" fill="currentColor" fillOpacity="0.76" />

      {/* Niebieska pinezka lokalizacji + centralny impuls */}
      <g filter={`url(#fl-glow-${uid})`}>
        <path
          d="M18 4.8 C15.25 4.8 13.2 6.85 13.2 9.5 C13.2 12.3 17.15 14.8 18 15.35 C18.85 14.8 22.8 12.3 22.8 9.5 C22.8 6.85 20.75 4.8 18 4.8 Z"
          fill={`url(#fl-blue-${uid})`}
        />
        <circle
          cx="18"
          cy="9.4"
          r="2.2"
          fill="rgba(11,12,16,0.34)"
          stroke="#BFDBFE"
          strokeWidth="0.65"
        />
        <circle cx="18" cy="9.4" r="1.05" fill="#EFF6FF" />

        <rect x="16.92" y="16.5" width="2.16" height="11.6" rx="1.08" fill={`url(#fl-blue-${uid})`} />
        <rect x="17.35" y="17.1" width="0.65" height="4.4" rx="0.32" fill="#EFF6FF" fillOpacity="0.68" />
      </g>
    </svg>
  );
};