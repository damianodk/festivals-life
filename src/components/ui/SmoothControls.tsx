import React from "react";
import { motion } from "motion/react";
import { IconMusic, IconSparkles } from "@tabler/icons-react";
import type { ConcertKind } from "../../lib/concertKind";

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (val: T) => void;
  layoutGroup: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutGroup,
  className = "",
}: SegmentedControlProps<T>) {
  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              active ? "text-[var(--accent-ink,#fff)]" : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            {active && (
              <motion.span
                layoutId={`seg-${layoutGroup}`}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 rounded-lg bg-[var(--accent)]"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface KindToggleProps {
  value: ConcertKind;
  onChange: (val: ConcertKind) => void;
  variant?: "cards" | "compact";
  disabled?: boolean;
}

export const KindToggle: React.FC<KindToggleProps> = ({
  value,
  onChange,
  variant = "compact",
  disabled = false,
}) => {
  if (variant === "cards") {
    return (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange("solo")}
          className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
            value === "solo"
              ? "border-[var(--accent)] bg-[var(--surface)] shadow-sm"
              : "border-[var(--border)] bg-transparent opacity-75 hover:opacity-100"
          }`}
        >
          <IconMusic size={16} className="mt-0.5 flex-shrink-0 text-[var(--accent)]" />
          <div>
            <div className="text-xs font-bold text-[var(--text)]">Koncert solowy</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Dedykowany jednemu artyście (klub, hala, trasa)
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange("festival")}
          className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
            value === "festival"
              ? "border-[var(--accent)] bg-[var(--surface)] shadow-sm"
              : "border-[var(--border)] bg-transparent opacity-75 hover:opacity-100"
          }`}
        >
          <IconSparkles size={16} className="mt-0.5 flex-shrink-0 text-[var(--accent)]" />
          <div>
            <div className="text-xs font-bold text-[var(--text)]">Festiwal</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Występ w ramach festiwalu / multi-artystycznego eventu
            </div>
          </div>
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] p-0.5 text-[11px]">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange("solo")}
        title="Koncert dedykowany jednemu artyście"
        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors ${
          value === "solo"
            ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
            : "text-[var(--text-muted)] hover:text-[var(--text)]"
        }`}
      >
        <IconMusic size={11} />
        Solowy
      </button>
 	<button
        type="button"
        disabled={disabled}
        onClick={() => onChange("festival")}
        title="Występ w ramach festiwalu"
        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors ${
          value === "festival"
            ? "bg-[var(--chart-2)] text-[var(--chart-2-ink)]"
            : "text-[var(--text-muted)] hover:text-[var(--text)]"
        }`}
      >
        <IconSparkles size={11} />
        Festiwal
      </button>
    </div>
  );
};