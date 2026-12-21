import React, { useId } from "react";

interface FestLifeLogoProps {
  size?: number;
  className?: string;
}

const TICKET_PATH =
  "M8 2.5 H28 A3.8 3.8 0 0 1 31.8 6.3 V14.6 A3.4 3.4 0 0 0 31.8 21.4 V29.7 A3.8 3.8 0 0 1 28 33.5 H8 A3.8 3.8 0 0 1 4.2 29.7 V21.4 A3.4 3.4 0 0 0 4.2 14.6 V6.3 A3.8 3.8 0 0 1 8 2.5 Z";

export const FestLifeLogo: React.FC<FestLifeLogoProps> = ({
  size = 32,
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
        <mask id={`fl-cut-${uid}`}>
          {/* Pełna sylwetka biletu (widoczna) */}
          <path d={TICKET_PATH} fill="#ffffff" />

          {/* Wycięta siatka globusa u dołu */}
          <circle cx="18" cy="37.5" r="14.6" stroke="#000000" strokeWidth="1.75" fill="none" />
          <path d="M5.5 29.8 Q18 26.6 30.5 29.8" stroke="#000000" strokeWidth="1.5" fill="none" />
          <path d="M18 23.2 C12.8 25.2 10.6 29.5 10 34.5" stroke="#000000" strokeWidth="1.5" fill="none" />
          <path d="M18 23.2 C23.2 25.2 25.4 29.5 26 34.5" stroke="#000000" strokeWidth="1.5" fill="none" />

          {/* Wycięte paski fali dźwiękowej */}
          <rect x="9.8" y="15.8" width="2.2" height="5.6" rx="1.1" fill="#000000" />
          <rect x="13.2" y="13.6" width="2.2" height="9.0" rx="1.1" fill="#000000" />
          <rect x="20.6" y="13.6" width="2.2" height="9.0" rx="1.1" fill="#000000" />
          <rect x="24.0" y="15.8" width="2.2" height="5.6" rx="1.1" fill="#000000" />

          {/* Wycięty centralny impuls + pinezka lokalizacji */}
          <rect x="16.9" y="16.5" width="2.2" height="11.6" rx="1.1" fill="#000000" />
          <path
            d="M18 4.8 C15.2 4.8 13.1 6.85 13.1 9.55 C13.1 12.35 17.15 14.85 18 15.4 C18.85 14.85 22.9 12.35 22.9 9.55 C22.9 6.85 20.8 4.8 18 4.8 Z"
            fill="#000000"
          />
          {/* Biały pierścień + czarna kropka wewnątrz pinezki */}
          <circle cx="18" cy="9.45" r="2.25" fill="#ffffff" />
          <circle cx="18" cy="9.45" r="1.05" fill="#000000" />
        </mask>
      </defs>

      <path d={TICKET_PATH} fill="currentColor" mask={`url(#fl-cut-${uid})`} />
    </svg>
  );
};