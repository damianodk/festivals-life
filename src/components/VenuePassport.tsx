import React, { useMemo, useState } from "react";
import {
  IconBuildingStadium,
  IconCalendarEvent,
  IconChevronRight,
  IconMapPin,
  IconMusic,
  IconSearch,
  IconStarFilled,
  IconTicket,
} from "@tabler/icons-react";
import type { Concert } from "../types";
import { BottomSheet } from "./ui/BottomSheet";

interface VenuePassportProps {
  concerts: Concert[];
  onOpenTicket?: (concert: Concert) => void;
}

interface VenueSummary {
  key: string;
  name: string;
  city: string;
  country: string;
  visitsCount: number;
  concertsCount: number;
  uniqueArtists: number;
  avgRating: number;
  firstYear: number | null;
  lastYear: number | null;
  concerts: Concert[];
}

export const VenuePassport: React.FC<VenuePassportProps> = ({
  concerts,
  onOpenTicket,
}) => {
  const [query, setQuery] = useState("");
  const [selectedVenue, setSelectedVenue] = useState<VenueSummary | null>(null);

  const venues = useMemo<VenueSummary[]>(() => {
    const map = new Map<
      string,
      {
        name: string;
        city: string;
        country: string;
        visits: Set<string>;
        artists: Set<string>;
        ratingSum: number;
        ratingCnt: number;
        years: number[];
        concerts: Concert[];
      }
    >();

    for (const c of concerts) {
      const rawPlace = (c.miejsce || "").trim();
      const rawCity = (c.miasto || "").trim();
      if (!rawPlace) continue;

      const normKey = `${rawPlace.toLowerCase().replace(/\s+/g, " ")}|${rawCity.toLowerCase()}`;
      const existing = map.get(normKey) || {
        name: rawPlace,
        city: rawCity,
        country: (c.kraj || "").trim(),
        visits: new Set<string>(),
        artists: new Set<string>(),
        ratingSum: 0,
        ratingCnt: 0,
        years: [],
        concerts: [],
      };

      const visitKey = c.data || `${c.event || ""}|${c.rok || ""}`;
      existing.visits.add(visitKey);
      if (c.artysta) existing.artists.add(c.artysta.trim().toLowerCase());
      if (Number(c.ocena) > 0) {
        existing.ratingSum += Number(c.ocena);
        existing.ratingCnt += 1;
      }
      if (c.rok) existing.years.push(c.rok);
      existing.concerts.push(c);
      map.set(normKey, existing);
    }

    return Array.from(map.entries())
      .map(([key, v]) => {
        const sortedYears = [...v.years].sort((a, b) => a - b);
        return {
          key,
          name: v.name,
          city: v.city,
          country: v.country,
          visitsCount: v.visits.size,
          concertsCount: v.concerts.length,
          uniqueArtists: v.artists.size,
          avgRating: v.ratingCnt > 0 ? v.ratingSum / v.ratingCnt : 0,
          firstYear: sortedYears[0] ?? null,
          lastYear: sortedYears[sortedYears.length - 1] ?? null,
          concerts: [...v.concerts].sort((a, b) =>
            String(b.data || b.rok || "").localeCompare(String(a.data || a.rok || ""))
          ),
        };
      })
      .sort((a, b) => b.concertsCount - a.concertsCount || b.visitsCount - a.visitsCount);
  }, [concerts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return venues;
    return venues.filter((v) =>
      `${v.name} ${v.city} ${v.country}`.toLowerCase().includes(q)
    );
  }, [venues, query]);

  return (
    <div className="space-y-4">
      <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
              Venue Passport
            </div>
            <h3 className="mt-0.5 font-display text-lg font-extrabold tracking-tight">
              Odwiedzone miejscówki ({venues.length})
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Kluby, hale, stadiony i tereny festiwalowe z Twojej historii koncertowej
            </p>
          </div>
        </div>

        <div className="relative mt-3.5">
          <IconSearch
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Szukaj klubu, hali, stadionu lub miasta..."
            className="fl-input w-full !rounded-full !pl-9 text-xs"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--text-muted)]">
          Brak pasujących miejscówek. Uzupełnij pole „Miejsce” przy swoich koncertach.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((v) => (
            <button
              key={v.key}
              type="button"
              onClick={() => setSelectedVenue(v)}
              className="fl-surface group flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition-colors hover:border-[var(--border-strong)]"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]">
                    <IconBuildingStadium size={17} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-extrabold group-hover:text-[var(--accent)]">
                      {v.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-[var(--text-muted)]">
                      <IconMapPin size={11} className="shrink-0" />
                      <span className="truncate">
                        {v.city || "—"}
                        {v.country && v.country !== "Polska" ? `, ${v.country}` : ""}
                      </span>
                    </div>
                  </div>
                </div>
                <IconChevronRight size={15} className="mt-1 shrink-0 text-[var(--text-muted)]" />
              </div>

              <div className="grid w-full grid-cols-3 gap-1.5 text-center">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-1.5">
                  <div className="tabular-nums font-display text-sm font-extrabold">
                    {v.concertsCount}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">Setów</div>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-1.5">
                  <div className="tabular-nums font-display text-sm font-extrabold">
                    {v.uniqueArtists}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">Artystów</div>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-1.5">
                  <div className="tabular-nums font-display text-sm font-extrabold">
                    {v.avgRating > 0 ? v.avgRating.toFixed(1) : "—"}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">Śr. ocena</div>
                </div>
              </div>

              <div className="flex w-full items-center justify-between border-t border-[var(--border)] pt-2 font-mono text-[10px] text-[var(--text-muted)]">
                <span>
                  {v.firstYear
                    ? v.firstYear === v.lastYear
                      ? `Rok ${v.firstYear}`
                      : `${v.firstYear} – ${v.lastYear}`
                    : "Archiwum"}
                </span>
                <span>{v.visitsCount} {v.visitsCount === 1 ? "wizyta" : "wizyt"}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      <BottomSheet
        open={!!selectedVenue}
        onOpenChange={(o) => !o && setSelectedVenue(null)}
        title={selectedVenue?.name || "Miejscówka"}
        description={
          selectedVenue
            ? `${selectedVenue.city}${selectedVenue.country ? `, ${selectedVenue.country}` : ""} • ${selectedVenue.concertsCount} koncertów`
            : ""
        }
        maxWidthClass="max-w-lg"
      >
        {selectedVenue && (
          <div className="space-y-3 pb-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                <div className="tabular-nums font-display text-base font-extrabold">
                  {selectedVenue.concertsCount}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">Koncerty</div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                <div className="tabular-nums font-display text-base font-extrabold">
                  {selectedVenue.uniqueArtists}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">Artyści</div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
                <div className="tabular-nums font-display text-base font-extrabold">
                  {selectedVenue.avgRating > 0 ? `${selectedVenue.avgRating.toFixed(1)}/5` : "—"}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">Śr. ocena</div>
              </div>
            </div>

            <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
              {selectedVenue.concerts.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <IconMusic size={13} className="shrink-0 text-[var(--accent)]" />
                      <span className="truncate">{c.artysta}</span>
                      {Number(c.ocena) > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px]">
                          {c.ocena} <IconStarFilled size={10} className="text-amber-400" />
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span className="truncate">{c.event || "Koncert"}</span>
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono">
                        <IconCalendarEvent size={11} /> {c.data || c.rok}
                      </span>
                    </div>
                  </div>
                  {onOpenTicket && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedVenue(null);
                        onOpenTicket(c);
                      }}
                      className="fl-btn shrink-0 !px-2.5 !py-1 !text-[10px]"
                    >
                      <IconTicket size={12} /> Bilet 3D
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};