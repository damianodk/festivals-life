import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  IconAlignLeft,
  IconBuildingStadium,
  IconCalendarEvent,
  IconCamera,
  IconCheck,
  IconClock,
  IconCopy,
  IconExternalLink,
  IconListDetails,
  IconMapPin,
  IconMusic,
  IconPencil,
  IconSearch,
  IconStarFilled,
  IconTicket,
  IconTrash,
  IconUsers,
  IconWallet,
} from "@tabler/icons-react";
import type { ArtistMeta, Concert, StreamingProvider } from "../types";
import { normalizeVisibility } from "../lib/socialPhase3";
import {
  type SetlistSearchItem,
  type StoredSetlist,
  buildSongStreamUrl,
  searchSetlistsOnline,
} from "../lib/radarAndSetlist";
import type { LiveCameraPreset } from "./LiveCameraSheet";
import { BottomSheet } from "./ui/BottomSheet";
import { VisibilityBadge } from "./ui/VisibilityPicker";
import { GlassSpinner } from "./ui/LiquidGlass";

interface ConcertDetailSheetProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  concert: Concert | null;
  artistsMetaCache?: Record<string, ArtistMeta>;
  streamingProvider?: StreamingProvider;
  isPublicView?: boolean;
  isCloud?: boolean;
  onEdit?: (c: Concert) => void;
  onOpenTicket?: (c: Concert) => void;
  onOpenLiveCamera?: (preset: LiveCameraPreset) => void;
  onSaveSetlist?: (concertId: number, setlist: StoredSetlist) => Promise<void>;
  onDelete?: (id: number) => void;
}

export const ConcertDetailSheet: React.FC<ConcertDetailSheetProps> = ({
  open,
  onOpenChange,
  concert,
  artistsMetaCache = {},
  streamingProvider = "spotify",
  isPublicView = false,
  isCloud = false,
  onEdit,
  onOpenTicket,
  onOpenLiveCamera,
  onSaveSetlist,
  onDelete,
}) => {
  const [fetchingSetlist, setFetchingSetlist] = useState(false);
  const [candidates, setCandidates] = useState<SetlistSearchItem[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [manualSetlistLink, setManualSetlistLink] = useState("");

  useEffect(() => {
    setCandidates([]);
    setShowPicker(false);
    setManualSetlistLink("");
    setFetchingSetlist(false);
  }, [concert?.id, open]);

  if (!concert) return null;

  const extra = concert as any;
  const artistMeta = artistsMetaCache[(concert.artysta || "").trim().toLowerCase()];
  const vis = normalizeVisibility(extra.visibility);
  const timeStr = (extra.godzina || "").trim();
  const kindStr = (extra.podgatunek || extra.rodzaj || "").trim();
  const priceNum = Number(extra.cena || 0);
  const currency = (extra.waluta || "PLN").trim();
  const notes = (extra.uwagi || extra.notatki || "").trim();
  const storedSetlist: StoredSetlist | null =
    extra.setlist && Array.isArray(extra.setlist.sets) ? extra.setlist : null;

  const totalSongs = storedSetlist
    ? storedSetlist.sets.reduce((sum, sec) => sum + sec.songs.length, 0)
    : 0;

  const setlistUrl =
    storedSetlist?.url ||
    `https://www.setlist.fm/search?query=${encodeURIComponent(
      `${concert.artysta} ${concert.miasto || ""} ${concert.rok || ""}`.trim()
    )}`;

  const handleFindSetlist = async (directLink?: string) => {
    if (!isCloud) {
      toast.info("Pobieranie setlisty wymaga trybu zalogowanego (Supabase).");
      return;
    }
    setFetchingSetlist(true);
    setShowPicker(true);
    try {
      const linkTrim = (directLink || "").trim();
      const res = await searchSetlistsOnline(
        linkTrim
          ? { setlistUrl: linkTrim }
          : {
              artistName: concert.artysta,
              cityName: concert.miasto || "",
              year: concert.rok ? String(concert.rok) : "",
            }
      );
      if (res.error) toast.error(res.error);
      const list = res.results || [];
      if (linkTrim && list.length === 1 && onSaveSetlist) {
        const cand = list[0];
        await onSaveSetlist(concert.id, {
          id: cand.id,
          url: cand.url,
          tour: cand.tour,
          sets: cand.sets,
        });
        setShowPicker(false);
        setCandidates([]);
        setManualSetlistLink("");
        return;
      }
      setCandidates(list);
      if (list.length === 0 && !res.error) {
        toast.info("Nie znaleziono automatycznie — wklej link ze strony setlist.fm poniżej.");
      }
    } finally {
      setFetchingSetlist(false);
    }
  };

  const handleCopySetlist = async () => {
    if (!storedSetlist) return;
    const lines: string[] = [
      `${concert.artysta} — ${concert.event || concert.miasto} (${concert.data || concert.rok})`,
      "",
    ];
    let num = 1;
    for (const sec of storedSetlist.sets) {
      lines.push(`[${sec.name}]`);
      for (const s of sec.songs) {
        lines.push(`${num++}. ${s.name}${s.cover ? ` (cover: ${s.cover})` : ""}`);
      }
      lines.push("");
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n").trim());
      toast.success("Skopiowano pełną setlistę do schowka!");
    } catch {
      toast.error("Nie udało się skopiować setlisty.");
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={concert.artysta}
      description={concert.event || "Szczegóły koncertu"}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4 pb-6">
        <div className="fl-surface otera-hero flex items-center gap-4 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-2)]">
            {artistMeta?.image_url ? (
              <img
                src={artistMeta.image_url}
                alt={concert.artysta}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="grid h-full w-full place-items-center font-display text-xl font-extrabold text-[var(--text-muted)]">
                {(concert.artysta || "FL").slice(0, 2).toUpperCase()}
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <VisibilityBadge size="xs" value={vis} />
              {kindStr && (
                <span className="whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                  {kindStr}
                </span>
              )}
              {Number(concert.ocena) > 0 && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[10px] font-bold">
                  {concert.ocena} <IconStarFilled size={10} className="text-amber-400" />
                </span>
              )}
            </div>

            <div className="truncate font-display text-lg font-extrabold leading-tight">
              {concert.artysta}
            </div>
            <div className="truncate text-xs text-[var(--text-muted)]">
              {concert.event || "Koncert solowy"}
              {concert.gatunek ? ` · ${concert.gatunek}` : ""}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
              <IconCalendarEvent size={13} /> Data
            </div>
            <div className="mt-1 font-mono font-semibold">
              {concert.data || concert.rok || "—"}
              {timeStr ? ` · ${timeStr}` : ""}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
              <IconMapPin size={13} /> Miasto
            </div>
            <div className="mt-1 truncate font-semibold">
              {concert.miasto || "—"}
              {concert.kraj && concert.kraj !== "Polska" ? `, ${concert.kraj}` : ""}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
              <IconBuildingStadium size={13} /> Miejsce
            </div>
            <div className="mt-1 truncate font-semibold">{concert.miejsce || "—"}</div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
              <IconMusic size={13} /> Scena
            </div>
            <div className="mt-1 truncate font-semibold">{concert.scena || "—"}</div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
              <IconUsers size={13} /> Ekipa
            </div>
            <div className="mt-1 truncate font-semibold">{concert.z_kim || "Solo"}</div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/75 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
              <IconWallet size={13} /> Bilet
            </div>
            <div className="mt-1 font-mono font-semibold">
              {!isPublicView && priceNum > 0
                ? `${priceNum.toLocaleString("pl-PL")} ${currency}`
                : "—"}
            </div>
          </div>
        </div>

        {timeStr && (
          <div className="flex items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 px-3.5 py-2 text-xs text-[var(--text-muted)]">
            <IconClock size={14} className="shrink-0 text-[var(--accent)]" />
            <span>
              Godzina rozpoczęcia:{" "}
              <strong className="font-mono text-[var(--text)]">{timeStr}</strong>
            </span>
          </div>
        )}

        {notes && (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3.5 text-xs">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
              <IconAlignLeft size={13} /> Notatki
            </div>
            <p className="whitespace-pre-line leading-relaxed text-[var(--text)]">{notes}</p>
          </div>
        )}

        <div className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-display text-xs font-extrabold">
              <IconListDetails size={15} className="text-[var(--accent)]" />
              <span>Setlista {totalSongs > 0 ? `(${totalSongs} utworów)` : ""}</span>
            </div>

            <div className="flex items-center gap-1.5">
              {storedSetlist && (
                <button
                  type="button"
                  onClick={handleCopySetlist}
                  className="fl-btn !px-2.5 !py-1 !text-[10px]"
                >
                  <IconCopy size={12} /> Kopiuj
                </button>
              )}
              {!isPublicView && isCloud && onSaveSetlist && (
                <button
                  type="button"
                  disabled={fetchingSetlist}
                  onClick={() => handleFindSetlist()}
                  className="fl-btn !px-2.5 !py-1 !text-[10px]"
                >
                  <IconSearch size={12} /> {storedSetlist ? "Zmień" : "Pobierz z Setlist.fm"}
                </button>
              )}
            </div>
          </div>

          {fetchingSetlist && (
            <div className="flex items-center justify-center gap-2 py-4 text-xs text-[var(--text-muted)]">
              <GlassSpinner size="sm" />
              <span>Szukanie setlisty na Setlist.fm...</span>
            </div>
          )}

          {showPicker && !fetchingSetlist && candidates.length > 0 && (
            <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                Wybierz właściwy występ, aby zapisać setlistę:
              </div>
              {candidates.map((cand) => (
                <button
                  key={cand.id}
                  type="button"
                  onClick={async () => {
                    if (!onSaveSetlist) return;
                    await onSaveSetlist(concert.id, {
                      id: cand.id,
                      url: cand.url,
                      tour: cand.tour,
                      sets: cand.sets,
                    });
                    setShowPicker(false);
    setManualSetlistLink("");
                    setCandidates([]);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left text-[11px] hover:border-[var(--accent)]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold">
                      {cand.date} • {cand.venue || cand.city}
                    </div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">
                      {cand.city}, {cand.country}
                      {cand.tour ? ` • ${cand.tour}` : ""}
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] font-bold text-[var(--accent)]">
                    <IconCheck size={12} /> {cand.songsCount} utw.
                  </span>
                </button>
              ))}
            </div>
          )}

          {storedSetlist && !showPicker && (
            <div className="max-h-56 space-y-3 overflow-y-auto pr-1">
              {storedSetlist.sets.map((sec, sIdx) => (
                <div key={`${sec.name}-${sIdx}`}>
                  <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                    {sec.name}
                  </div>
                  <ol className="space-y-1">
                    {sec.songs.map((song, idx) => (
                      <li key={`${song.name}-${idx}`}>
                        <a
                          href={buildSongStreamUrl(concert.artysta, song.name, streamingProvider)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-colors hover:bg-[var(--surface)]"
                          title={`Otwórz w ${streamingProvider}`}
                        >
                          <span className="min-w-0 truncate">
                            <span className="mr-2 font-mono text-[10px] text-[var(--text-muted)]">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <span className={song.tape ? "italic opacity-75" : "font-medium"}>
                              {song.name}
                            </span>
                            {song.cover && (
                              <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">
                                (cover: {song.cover})
                              </span>
                            )}
                          </span>
                          <IconExternalLink size={11} className="shrink-0 text-[var(--text-muted)]" />
                        </a>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          )}

          {!isPublicView && isCloud && onSaveSetlist && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualSetlistLink.trim()) handleFindSetlist(manualSetlistLink);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={manualSetlistLink}
                onChange={(e) => setManualSetlistLink(e.target.value)}
                placeholder="Lub wklej link z setlist.fm/setlist/..."
                className="fl-input flex-1 !py-1.5 text-[11px]"
              />
              <button
                type="submit"
                disabled={fetchingSetlist || !manualSetlistLink.trim()}
                className="fl-btn !px-2.5 !py-1.5 !text-[10px]"
              >
                Importuj link
              </button>
            </form>
          )}

          {!storedSetlist && !showPicker && !fetchingSetlist && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Brak zapisanej setlisty. Kliknij <strong>Pobierz z Setlist.fm</strong>, aby przypiąć listę zagranych utworów do tego koncertu.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          {!isPublicView && onEdit && (
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onEdit(concert);
              }}
              className="fl-btn fl-btn-primary justify-center !py-2.5 !text-xs"
            >
              <IconPencil size={15} /> Edytuj
            </button>
          )}

          {onOpenTicket && (
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onOpenTicket(concert);
              }}
              className="fl-btn justify-center !py-2.5 !text-xs"
            >
              <IconTicket size={15} /> Bilet 3D
            </button>
          )}

          {!isPublicView && onOpenLiveCamera && (
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onOpenLiveCamera({
                  eventKey: `${concert.event || "Koncert"}|${concert.rok || "?"}`,
                  artysta: concert.artysta,
                  event: concert.event,
                  miejsce: concert.miejsce,
                  miasto: concert.miasto,
                  data: concert.data,
                  rok: concert.rok,
                });
              }}
              className="fl-btn justify-center !py-2.5 !text-xs"
            >
              <IconCamera size={15} /> Aparat Live
            </button>
          )}

          <a
            href={setlistUrl}
            target="_blank"
            rel="noreferrer"
            className="fl-btn justify-center !py-2.5 !text-xs"
          >
            Setlist.fm <IconExternalLink size={14} />
          </a>
        </div>

        {!isPublicView && onDelete && (
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              onDelete(concert.id);
            }}
            className="fl-btn fl-btn-danger w-full justify-center !py-2 !text-xs"
          >
            <IconTrash size={14} /> Usuń koncert
          </button>
        )}
      </div>
    </BottomSheet>
  );
};