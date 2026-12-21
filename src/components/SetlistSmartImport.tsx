import React, { useState } from "react";
import { toast } from "sonner";
import {
  IconCalendarEvent,
  IconCheck,
  IconListDetails,
  IconMapPin,
  IconMusic,
  IconSearch,
  IconSparkles,
} from "@tabler/icons-react";
import {
  type SetlistSearchItem,
  type StoredSetlist,
  searchSetlistsOnline,
} from "../lib/radarAndSetlist";
import { GlassSpinner } from "./ui/LiquidGlass";

interface SetlistSmartImportProps {
  isCloud: boolean;
  attachedSetlist: StoredSetlist | null;
  onApplySetlist: (item: SetlistSearchItem) => void;
  onClearAttached: () => void;
}

export const SetlistSmartImport: React.FC<SetlistSmartImportProps> = ({
  isCloud,
  attachedSetlist,
  onApplySetlist,
  onClearAttached,
}) => {
  const [artist, setArtist] = useState("");
  const [city, setCity] = useState("");
  const [year, setYear] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SetlistSearchItem[]>([]);
  const [searched, setSearched] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!artist.trim() && !city.trim()) {
      toast.info("Wpisz nazwę artysty lub miasto.");
      return;
    }
    if (!isCloud) {
      toast.error("Smart Import wymaga zalogowania (Supabase).");
      return;
    }
    setLoading(true);
    setSearched(true);
    try {
      const res = await searchSetlistsOnline({
        artistName: artist.trim(),
        cityName: city.trim(),
        year: year.trim(),
      });
      if (res.error) toast.error(res.error);
      setResults(res.results || []);
    } finally {
      setLoading(false);
    }
  };

  const attachedSongsCount = attachedSetlist
    ? attachedSetlist.sets.reduce((s, sec) => s + sec.songs.length, 0)
    : 0;

  return (
    <section className="fl-surface space-y-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
            <IconSparkles size={13} /> Smart Import • Setlist.fm
          </div>
          <h3 className="mt-0.5 font-display text-sm font-extrabold sm:text-base">
            Wyszukaj koncert i pobierz pełną setlistę 1 kliknięciem
          </h3>
        </div>

        {attachedSetlist && (
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-3 py-1 text-[11px] font-semibold text-emerald-400">
            <IconCheck size={13} />
            <span>Podpięto setlistę ({attachedSongsCount} utw.)</span>
            <button
              type="button"
              onClick={onClearAttached}
              className="ml-1 opacity-75 hover:opacity-100"
              title="Odepnij setlistę"
            >
              ×
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSearch} className="grid grid-cols-1 gap-2 sm:grid-cols-[1.4fr_1fr_92px_auto]">
        <input
          type="text"
          value={artist}
          onChange={(e) => setArtist(e.target.value)}
          placeholder="Artysta (np. Skrillex) lub wklej link z setlist.fm"
          className="fl-input text-xs"
        />
        <input
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="Miasto (opcjonalnie)"
          className="fl-input text-xs"
        />
        <input
          type="text"
          inputMode="numeric"
          maxLength={4}
          value={year}
          onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))}
          placeholder="Rok"
          className="fl-input font-mono text-xs"
        />
        <button type="submit" disabled={loading} className="fl-btn fl-btn-primary justify-center !text-xs">
          <IconSearch size={14} /> {loading ? "Szukam..." : "Szukaj"}
        </button>
      </form>

      {loading && (
        <div className="flex items-center justify-center gap-2 py-4 text-xs text-[var(--text-muted)]">
          <GlassSpinner size="sm" />
          <span>Przeszukiwanie archiwum Setlist.fm...</span>
        </div>
      )}

      {!loading && searched && results.length === 0 && (
        <p className="py-2 text-center text-xs text-[var(--text-muted)]">
          Nie znaleziono pasujących występów. Spróbuj wpisać samo nazwisko artysty lub bez roku.
        </p>
      )}

      {!loading && results.length > 0 && (
        <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
          {results.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onApplySetlist(item);
                setResults([]);
                setSearched(false);
                toast.success(
                  `Wypełniono formularz (${item.artist}) i podpięto setlistę (${item.songsCount} utworów)!`
                );
              }}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/80 px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[var(--accent)]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-display font-bold">
                  <IconMusic size={13} className="shrink-0 text-[var(--accent)]" />
                  <span className="truncate">{item.artist}</span>
                  {item.tour && (
                    <span className="truncate font-sans text-[11px] font-normal text-[var(--text-muted)]">
                      • {item.tour}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <IconCalendarEvent size={11} /> {item.date || item.year || "—"}
                  </span>
                  <span className="inline-flex items-center gap-1 truncate">
                    <IconMapPin size={11} />
                    {[item.venue, item.city, item.country].filter(Boolean).join(", ")}
                  </span>
                </div>
              </div>

              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 font-mono text-[10px] font-bold text-[var(--accent)]">
                <IconListDetails size={11} /> {item.songsCount} utw.
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};