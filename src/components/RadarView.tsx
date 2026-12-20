import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  IconCalendarEvent,
  IconCheck,
  IconCompass,
  IconDownload,
  IconExternalLink,
  IconMapPin,
  IconMusic,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSparkles,
  IconStarFilled,
  IconTicket,
} from "@tabler/icons-react";
import type { BucketItem, Concert, UserSettings } from "../types";
import {
  type EnrichedRadarEvent,
  type RadarEventItem,
  type RadarSourceStatus,
  downloadRadarIcs,
  enrichRadarEvents,
  fetchConcertRadar,
  getPolishTicketSearchLinks,
} from "../lib/radarAndSetlist";
import { GlassSpinner } from "./ui/LiquidGlass";

interface RadarViewProps {
  allConcerts: Concert[];
  bucketList: BucketItem[];
  settings: UserSettings;
  isCloud: boolean;
  onAddToUpcoming: (ev: RadarEventItem) => Promise<void>;
}

const POLISH_CITIES = [
  "Polska",
  "Poznań",
  "Warszawa",
  "Kraków",
  "Gdańsk",
  "Wrocław",
  "Łódź",
  "Katowice",
];

export const RadarView: React.FC<RadarViewProps> = ({
  allConcerts,
  bucketList,
  settings,
  isCloud,
  onAddToUpcoming,
}) => {
  const defaultCity = useMemo(() => {
    const home = (settings.hometown || "").trim();
    return home && POLISH_CITIES.some((c) => c.toLowerCase() === home.toLowerCase())
      ? home
      : "Polska";
  }, [settings.hometown]);

  const [city, setCity] = useState<string>(defaultCity);
  const [keyword, setKeyword] = useState<string>("");
  const [onlyMatched, setOnlyMatched] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [rawEvents, setRawEvents] = useState<RadarEventItem[]>([]);
  const [sources, setSources] = useState<RadarSourceStatus[]>([]);
  const [cached, setCached] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [expandedTicketsId, setExpandedTicketsId] = useState<string | null>(null);

  const favoriteArtists = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of allConcerts) {
      if (c.artysta) counts.set(c.artysta, (counts.get(c.artysta) || 0) + 1);
    }
    const topSeen = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([a]) => a);
    const fromBucket = bucketList.slice(0, 4).map((b) => b.artist);
    return [...new Set([...fromBucket, ...topSeen])].slice(0, 8);
  }, [allConcerts, bucketList]);

  const loadRadar = useCallback(
    async (opts?: { force?: boolean; overrideCity?: string; overrideKeyword?: string }) => {
      if (!isCloud) {
        setErrorMsg("Radar Koncertowy wymaga zalogowania w trybie Supabase.");
        return;
      }
      setLoading(true);
      setErrorMsg("");
      try {
        const targetCity = opts?.overrideCity ?? city;
        const targetKeyword = (opts?.overrideKeyword ?? keyword).trim();
        const res = await fetchConcertRadar({
          city: targetCity === "Polska" ? "" : targetCity,
          keyword: targetKeyword,
          lat: settings.hometown_coords?.[0],
          lng: settings.hometown_coords?.[1],
          radiusKm: targetCity === "Polska" ? 600 : 150,
          favoriteArtists,
          force: Boolean(opts?.force),
        });
        if (res.error) setErrorMsg(res.error);
        setRawEvents(res.events || []);
        setSources(res.sources || []);
        setCached(Boolean(res.cached));
      } catch (err: any) {
        setErrorMsg(err?.message || "Nie udało się pobrać koncertów z Radaru.");
      } finally {
        setLoading(false);
      }
    },
    [isCloud, city, keyword, settings.hometown_coords, favoriteArtists]
  );

  useEffect(() => {
    loadRadar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city]);

  const enriched = useMemo<EnrichedRadarEvent[]>(() => {
    const list = enrichRadarEvents(rawEvents, allConcerts, bucketList);
    const sorted = [...list].sort((a, b) => {
      if (onlyMatched && b.matchScore !== a.matchScore) {
        return b.matchScore - a.matchScore;
      }
      if (a.inBucketList !== b.inBucketList) return a.inBucketList ? -1 : 1;
      return a.date.localeCompare(b.date);
    });
    return onlyMatched ? sorted.filter((e) => e.matchScore > 0) : sorted;
  }, [rawEvents, allConcerts, bucketList, onlyMatched]);

  const quickPolishLinks = useMemo(() => {
    const q = keyword.trim() || (city !== "Polska" ? city : "koncerty");
    return getPolishTicketSearchLinks(q, city !== "Polska" && keyword.trim() ? city : "");
  }, [keyword, city]);

  const handleSavePlan = async (ev: EnrichedRadarEvent) => {
    try {
      await onAddToUpcoming(ev);
      setAddedIds((prev) => ({ ...prev, [ev.id]: true }));
    } catch {
      toast.error("Nie udało się zapisać koncertu do planów.");
    }
  };

  return (
    <div className="space-y-4">
      {/* Panel wyszukiwania i filtrów Radaru */}
      <section className="fl-surface space-y-3.5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
              <IconCompass size={13} /> Radar Koncertowy Polska
            </div>
            <h2 className="mt-0.5 font-display text-lg font-extrabold tracking-tight">
              Nadchodzące koncerty i dopasowania
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Automatyczne oznaczanie artystów z Twojej Listy Marzeń i historii koncertowej
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => loadRadar({ force: true })}
            className="fl-btn !px-3 !py-1.5 !text-xs"
            title="Odśwież z pominięciem 12h cache"
          >
            <IconRefresh size={14} className={loading ? "animate-spin" : ""} /> Odśwież
          </button>
        </div>

        {/* Szukajka artysty / festiwalu */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadRadar({ force: false });
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <IconSearch
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Szukaj artysty, trasy lub festiwalu (np. Taco, Open'er)..."
              className="fl-input w-full !rounded-full !pl-10 text-xs"
            />
          </div>
          <button type="submit" disabled={loading} className="fl-btn fl-btn-primary !px-4 !text-xs">
            Szukaj
          </button>
        </form>

        {/* Pigułki miast w Polsce */}
        <div className="flex flex-wrap items-center gap-1.5">
          {POLISH_CITIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCity(c)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                city === c
                  ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                  : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Filtr: Wszystkie vs Dopasowane + status źródeł */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
            <button
              type="button"
              onClick={() => setOnlyMatched(false)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                !onlyMatched
                  ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                  : "text-[var(--text-muted)]"
              }`}
            >
              Wszystkie ({rawEvents.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyMatched(true)}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
                onlyMatched
                  ? "bg-[var(--accent)] text-[var(--accent-ink,#fff)]"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <IconSparkles size={11} /> Dla Ciebie
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)]">
            {sources
              .filter((s) => s.active)
              .map((s) => (
                <span
                  key={s.id}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5"
                >
                  {s.id === "gogiga" ? "GoGiga" : s.label}: {s.count}
                </span>
              ))}
            {cached && <span className="opacity-70">• cache 12h</span>}
          </div>
        </div>
      </section>

      {/* Szybkie wyszukiwanie w TOP 6 polskich bileteriach */}
      <section className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-[var(--text-muted)]">
            Sprawdź bezpośrednio w polskich bileteriach
            {keyword.trim() ? ` dla „${keyword.trim()}”` : city !== "Polska" ? ` (${city})` : ""}:
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {quickPolishLinks.map((lnk) => (
            <a
              key={lnk.id}
              href={lnk.url}
              target="_blank"
              rel="noreferrer"
              className="fl-btn !px-2.5 !py-1 !text-[11px]"
            >
              {lnk.label} <IconExternalLink size={11} />
            </a>
          ))}
        </div>
      </section>

      {/* Błąd lub stan ładowania */}
      {errorMsg && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center gap-3 py-12 text-xs text-[var(--text-muted)]">
          <GlassSpinner size="md" />
          <span>Skanowanie nadchodzących koncertów w Polsce...</span>
        </div>
      ) : enriched.length === 0 ? (
        <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--text-muted)]">
          Brak wyników w aktywnych źródłach dla wybranych kryteriów. Zmień miasto na{" "}
          <strong>Polska</strong> lub użyj przycisków polskich bileterii powyżej.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {enriched.map((ev) => {
            const isAdded = Boolean(addedIds[ev.id]);
            const showTickets = expandedTicketsId === ev.id;
            const polishLinks = getPolishTicketSearchLinks(ev.artist || ev.title, ev.city);

            return (
              <article
                key={ev.id}
                className={`fl-surface flex flex-col justify-between gap-3 rounded-2xl border bg-[var(--surface)] p-4 ${
                  ev.inBucketList
                    ? "border-[var(--accent)] ring-1 ring-[var(--accent)]/40"
                    : "border-[var(--border)]"
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ev.inBucketList && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-ink,#fff)]">
                            <IconStarFilled size={10} /> Lista Marzeń
                          </span>
                        )}
                        {ev.seenCount > 0 && (
                          <span className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[10px] font-semibold">
                            Widziany {ev.seenCount}×
                          </span>
                        )}
                        {ev.matchesTopGenre && !ev.inBucketList && ev.seenCount === 0 && (
                          <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                            Twój gatunek
                          </span>
                        )}
                      </div>

                      <h3 className="mt-1.5 font-display text-sm font-extrabold leading-snug">
                        {ev.artist || ev.title}
                      </h3>
                      {ev.title && ev.title !== ev.artist && (
                        <div className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                          {ev.title}
                        </div>
                      )}
                    </div>

                    <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                      {ev.sourceLabel}
                    </span>
                  </div>

                  <div className="space-y-1 text-[11px] text-[var(--text-muted)]">
                    <div className="flex items-center gap-1.5 font-mono text-[var(--text)]">
                      <IconCalendarEvent size={13} className="shrink-0 text-[var(--accent)]" />
                      <span>
                        {ev.date}
                        {ev.time ? ` · ${ev.time}` : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 truncate">
                      <IconMapPin size={13} className="shrink-0" />
                      <span className="truncate">
                        {ev.venue ? `${ev.venue}, ` : ""}
                        {ev.city || "Polska"}
                      </span>
                    </div>
                    {ev.priceMin && (
                      <div className="flex items-center gap-1.5 font-mono">
                        <IconMusic size={13} className="shrink-0" />
                        <span>
                          od {ev.priceMin} {ev.currency || "PLN"}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2 border-t border-[var(--border)] pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isAdded}
                      onClick={() => handleSavePlan(ev)}
                      className={`fl-btn flex-1 justify-center !px-2.5 !py-1.5 !text-[11px] ${
                        isAdded ? "" : "fl-btn-primary"
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <IconCheck size={13} /> W planach
                        </>
                      ) : (
                        <>
                          <IconPlus size={13} /> Do planów
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTicketsId(showTickets ? null : ev.id)
                      }
                      className="fl-btn !px-2.5 !py-1.5 !text-[11px]"
                      title="Porównaj bilety w polskich serwisach"
                    >
                      <IconTicket size={13} /> Bilety
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        downloadRadarIcs(ev);
                        toast.success("Pobrano plik kalendarza (.ics)!");
                      }}
                      className="fl-btn !p-1.5"
                      title="Dodaj do kalendarza (.ics)"
                    >
                      <IconDownload size={13} />
                    </button>
                  </div>

                  {showTickets && (
                    <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/80 p-2">
                      {ev.ticketUrl && (
                        <a
                          href={ev.ticketUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="fl-btn fl-btn-primary !px-2 !py-1 !text-[10px]"
                        >
                          {ev.sourceLabel} <IconExternalLink size={10} />
                        </a>
                      )}
                      {polishLinks.map((lnk) => (
                        <a
                          key={lnk.id}
                          href={lnk.url}
                          target="_blank"
                          rel="noreferrer"
                          className="fl-btn !px-2 !py-1 !text-[10px]"
                        >
                          {lnk.label} <IconExternalLink size={10} />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};