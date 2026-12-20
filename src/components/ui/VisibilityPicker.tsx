import React from "react";
import { IconLock, IconUsers, IconWorld } from "@tabler/icons-react";
import { type VisibilityLevel, visibilityLabel } from "../../lib/socialPhase3";

const OPTIONS: { id: VisibilityLevel; label: string; desc: string; icon: React.ReactNode }[] = [
  { id: "public", label: "Publiczny", desc: "Wszyscy i link profilu", icon: <IconWorld size={14} stroke={1.8} /> },
  { id: "friends", label: "Znajomi", desc: "Tylko obserwowani", icon: <IconUsers size={14} stroke={1.8} /> },
  { id: "private", label: "Tylko ja", desc: "Ukryte na zewnątrz", icon: <IconLock size={14} stroke={1.8} /> },
];

export const VisibilityPicker: React.FC<{
  value: VisibilityLevel;
  onChange: (next: VisibilityLevel) => void;
  compact?: boolean;
  label?: string;
}> = ({ value, onChange, compact = false, label }) => {
  return (
    <div>
      {label && (
        <div className="mb-1.5 text-xs font-semibold text-[var(--text-muted)]">{label}</div>
      )}
      <div className={`grid grid-cols-3 ${compact ? "gap-1" : "gap-2"}`}>
        {OPTIONS.map((opt) => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                compact ? "px-2 py-1.5" : "flex-col px-2.5 py-2 text-center sm:flex-row sm:text-left"
              } ${
                active
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              <span className="shrink-0">{opt.icon}</span>
              <span className="min-w-0 truncate">
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const VisibilityBadge: React.FC<{
  value: VisibilityLevel;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
  size?: "xs" | "sm";
}> = ({ value, onClick, title, size = "sm" }) => {
  const icon =
    value === "private" ? (
      <IconLock size={size === "xs" ? 11 : 12} stroke={1.9} />
    ) : value === "friends" ? (
      <IconUsers size={size === "xs" ? 11 : 12} stroke={1.9} />
    ) : (
      <IconWorld size={size === "xs" ? 11 : 12} stroke={1.9} />
    );

  const cls = `inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border font-semibold transition-colors ${
    size === "xs" ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]"
  } ${
    value === "private"
      ? "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-muted)]"
      : value === "friends"
      ? "border-[var(--chart-2,var(--accent))] bg-[var(--surface-2)] text-[var(--text)]"
      : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]"
  }`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} title={title || "Zmień widoczność"} className={cls}>
        {icon}
        <span>{visibilityLabel(value)}</span>
      </button>
    );
  }
  return (
    <span title={title} className={cls}>
      {icon}
      <span>{visibilityLabel(value)}</span>
    </span>
  );
};