import React from "react";
import { motion } from "motion/react";

export type GlassVariant = "default" | "regular" | "clear";

interface GlassProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: GlassVariant;
  interactive?: boolean;
  children?: React.ReactNode;
}

export const Glass: React.FC<GlassProps> = ({
  variant = "default",
  interactive = false,
  className = "",
  children,
  ...rest
}) => {
  return (
    <div
      className={`lg-glass lg-glass-${variant} ${interactive ? "lg-interactive" : ""} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: React.ReactNode;
  variant?: "glass" | "pill" | "accent";
}

export const GlassButton: React.FC<GlassButtonProps> = ({
  icon,
  variant = "glass",
  className = "",
  children,
  ...rest
}) => {
  const iconOnly = !!icon && !children;
  const variantCls =
    variant === "pill"
      ? "bg-[var(--lg-pill-active-bg)] text-[var(--lg-pill-active-ink)] border-transparent shadow-md"
      : variant === "accent"
      ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)] border-transparent shadow-md"
      : "lg-glass lg-glass-default text-[var(--text)]";

  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-full border font-semibold transition-transform active:scale-95 disabled:opacity-45 ${
        iconOnly ? "h-10 w-10 p-0" : "h-10 px-4 text-xs"
      } ${variantCls} ${className}`}
      {...rest}
    >
      {icon && <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center">{icon}</span>}
      {children && <span>{children}</span>}
    </button>
  );
};

interface GlassSwitchProps {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
  "aria-label"?: string;
  className?: string;
}

export const GlassSwitch: React.FC<GlassSwitchProps> = ({
  checked,
  onCheckedChange,
  disabled = false,
  "aria-label": ariaLabel,
  className = "",
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      data-checked={checked ? "true" : "false"}
      onClick={() => !disabled && onCheckedChange(!checked)}
      className={`lg-switch ${className}`}
    >
      <span className="lg-switch-thumb" />
    </button>
  );
};

export interface GlassTabItem {
  value: string;
  label: string;
  icon: React.ReactNode;
  accent?: boolean;
}

interface GlassTabBarProps {
  items: GlassTabItem[];
  value: string;
  onValueChange: (value: string) => void;
  layoutId?: string;
  "aria-label"?: string;
  className?: string;
}

export const GlassTabBar: React.FC<GlassTabBarProps> = ({
  items,
  value,
  onValueChange,
  layoutId = "liquidGlassTabPill",
  "aria-label": ariaLabel = "Nawigacja",
  className = "",
}) => {
  return (
    <div role="tablist" aria-label={ariaLabel} className={`lg-tabbar-shell ${className}`}>
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={item.label}
            title={item.label}
            data-active={active ? "true" : "false"}
            onClick={() => onValueChange(item.value)}
            className="lg-tabbar-item flex-1 !min-h-[46px] !py-2.5"
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 430, damping: 32 }}
                className="lg-tabbar-pill"
              />
            )}
            <span className="relative z-10 inline-flex scale-110 items-center justify-center">
              {item.icon}
            </span>
          </button>
        );
      })}
    </div>
  );
};

interface GlassSpinnerProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export const GlassSpinner: React.FC<GlassSpinnerProps> = ({ size = "md", className = "" }) => {
  const px = size === "sm" ? 16 : size === "lg" ? 30 : 22;
  return (
    <span
      role="status"
      aria-label="Ładowanie"
      className={`lg-spinner ${className}`}
      style={{ width: px, height: px }}
    >
      {Array.from({ length: 12 }).map((_, i) => (
        <span
          key={i}
          style={{
            transform: `rotate(${i * 30}deg)`,
            animationDelay: `${(-1 + i / 12).toFixed(3)}s`,
          }}
        />
      ))}
    </span>
  );
};