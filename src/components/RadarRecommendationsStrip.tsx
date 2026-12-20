import React, { useState } from "react";
import {
  IconCalendarEvent,
  IconCheck,
  IconCompass,
  IconExternalLink,
  IconMapPin,
  IconPlus,
  IconRefresh,
  IconSparkles,
  IconStarFilled,
} from "@tabler/icons-react";
import {
  type EnrichedRadarEvent,
  type RadarEventItem,
  type UserGeoLocation,
  getPolishTicketSearchLinks,
} from "../lib/radarAndSetlist";
import { GlassSpinner } from "./ui/LiquidGlass";

interface RadarRecommendationsStripProps {
  recommendations: EnrichedRadarEvent[];
  loading: boolean;
  userLocation: UserGeoLocation | null;
  onRefreshGps: () => void;
  onOpenFullRadar: () => void;
  onAddToUpcoming: (ev: RadarEventItem) => Promise<void>;
}

const REASON_LABELS: Record<EnrichedRadarEvent["reason"], string> = {
  bucket: "Lista Marzeń",
  seen: "Znasz na żywo",
  genre: "Twój gatunek",
  discovery: "Odkrycie w okolicy",
};

export const RadarRecommendationsStrip: React.FC<RadarRecommendationsStripProps> = ({
  recommendations,
  loading,
  userLocation,
  onRefreshGps,
  onOpenFullRadar,
  onAddToUpcoming,
}) => {
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});

  return (
    <section className="fl-surface space-y-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
            <IconCompass size={13} /> Propozycje nadchodzących koncertów
          </div>
          <h3 className="mt-0.5 font-display text-base font-extrabold tracking-tight">
            Dopasowane do Twojego gustu i okolicy
          </h3>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={loading}
            onClick={onRefreshGps}
            className="fl-btn !px-2.5 !py-1.5 !text-[11px]"
            title="Zaktualizuj pozycję GPS i rekomendacje"
          >
            <IconMapPin size={13} className="text-[var(--accent)]" />
            <span>
              {userLocation?.isGps
                ? `GPS: ${userLocation.city}`
                : userLocation?.city || "Użyj GPS"}
            </span>
            <IconRefresh size={12} className={loading ? "animate-spin" : ""} />
          </button>

          <button
            type="button"
            onClick={onOpenFullRadar}
            className="fl-btn !px-2.5 !py-1.5 !text-[11px]"
          >
            Radar PL →
          </button>
        </div>
      </div>

      {loading && recommendations.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-6 text-xs text-[var(--text-muted)]">
          <GlassSpinner size="sm" />
          <span>Szukanie koncertów w pobliżu Twojej lokalizacji...</span>
        </div>
      ) : recommendations.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 px-4 py-3 text-xs text-[var(--text-muted)]">
          <span>Brak świeżych propozycji w okolicy — kliknij GPS lub otwórz pełny Radar PL.</span>
          <button
            type="button"
            onClick={onOpenFullRadar}
            className="fl-btn fl-btn-primary !px-3 !py-1 !text-[11px]"
          >
            Otwórz Radar PL
          </button>
        </div>
      ) : (
        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {recommendations.map((ev) => {
            const isAdded = Boolean(addedIds[ev.id]);
            const ticketHref =
              ev.ticketUrl || getPolishTicketSearchLinks(ev.artist || ev.title, ev.city)[0]?.url;

            return (
              <article
                key={ev.id}
                className={`flex w-[262px] shrink-0 flex-col justify-between gap-3 rounded-2xl border p-3.5 ${
                  ev.reason === "bucket"
                    ? "border-[var(--accent)] bg-[var(--surface-2)]/90"
                    : "border-[var(--border)] bg-[var(--surface-2)]/65"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        ev.reason === "bucket"
                          ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                          : ev.reason === "discovery"
                          ? "border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]"
                          : "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)]"
                      }`}
                    >
                      {ev.reason === "bucket" ? (
                        <IconStarFilled size={10} />
                      ) : (
                        <IconSparkles size={10} />
                      )}
                      {ev.reason === "seen" ? `Widziany ${ev.seenCount}×` : REASON_LABELS[ev.reason]}
                    </span>

                    {ev.distanceKm != null && (
                      <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                        ~{ev.distanceKm} km
                      </span>
                    )}
                  </div>

                  <div>
                    <h4 className="truncate font-display text-sm font-extrabold">
                      {ev.artist || ev.title}
                    </h4>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                      {ev.venue ? `${ev.venue} · ` : ""}
                      {ev.city || "Polska"}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text)]">
                    <IconCalendarEvent size={12} className="text-[var(--accent)]" />
                    <span>
                      {ev.date}
                      {ev.time ? ` · ${ev.time}` : ""}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 border-t border-[var(--border)] pt-2">
                  <button
                    type="button"
                    disabled={isAdded}
                    onClick={async () => {
                      await onAddToUpcoming(ev);
                      setAddedIds((prev) => ({ ...prev, [ev.id]: true }));
                    }}
                    className={`fl-btn flex-1 justify-center !px-2 !py-1 !text-[11px] ${
                      isAdded ? "" : "fl-btn-primary"
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <IconCheck size={12} /> W planach
                      </>
                    ) : (
                      <>
                        <IconPlus size={12} /> Do planów
                      </>
                    )}
                  </button>

                  {ticketHref && (
                    <a
                      href={ticketHref}
                      target="_blank"
                      rel="noreferrer"
                      className="fl-btn !px-2 !py-1 !text-[11px]"
                      title="Sprawdź bilety"
                    >
                      Bilety <IconExternalLink size={11} />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};