import React, { useEffect, useMemo, useRef, useState } from "react";
import { IconCheck, IconChevronDown } from "@tabler/icons-react";

export interface ComboOption {
  value: string;
  label?: string;
}

interface ComboSelectProps {
  value: string;
  onChange: (val: string) => void;
  options: (string | ComboOption)[];
  placeholder?: string;
  required?: boolean;
  className?: string;
}

export const ComboSelect: React.FC<ComboSelectProps> = ({
  value,
  onChange,
  options,
  placeholder,
  required = false,
  className = "",
}) => {
  const [open, setOpen] = useState(false);
  const [filterText, setFilterText] = useState("");
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const normalized = useMemo<ComboOption[]>(
    () =>
      options.map((o) => (typeof o === "string" ? { value: o, label: o } : { value: o.value, label: o.label || o.value })),
    [options]
  );

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return normalized;
    return normalized.filter(
      (o) =>
        o.value.toLowerCase().includes(q) ||
        (o.label || "").toLowerCase().includes(q)
    );
  }, [normalized, filterText]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setFilterText("");
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          type="text"
          required={required}
          value={value}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setFilterText("");
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setFilterText(e.target.value);
            setOpen(true);
          }}
          className="fl-input w-full !pr-8"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setOpen((o) => !o);
            setFilterText("");
          }}
          aria-label="Rozwiń listę"
          className="absolute right-1.5 grid h-7 w-7 place-items-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          <IconChevronDown
            size={15}
            className={`transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full z-[1700] mt-1 max-h-56 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-1 shadow-2xl">
          {filtered.length > 0 ? (
            filtered.map((opt) => {
              const selected = opt.value.toLowerCase() === value.trim().toLowerCase();
              return (
                <button
                  key={opt.value}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    setFilterText("");
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                    selected
                      ? "bg-[var(--accent)] font-semibold text-[var(--accent-ink,#fff)]"
                      : "text-[var(--text)] hover:bg-[var(--surface-2)]"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {selected && <IconCheck size={13} className="shrink-0" />}
                </button>
              );
            })
          ) : (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setOpen(false);
                setFilterText("");
              }}
              className="w-full rounded-lg px-2.5 py-2 text-left text-xs text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
            >
              Użyj własnej wartości: <strong className="text-[var(--text)]">„{value}”</strong>
            </button>
          )}
        </div>
      )}
    </div>
  );
};