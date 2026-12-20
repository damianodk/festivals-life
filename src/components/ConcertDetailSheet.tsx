import React from "react";
import {
  IconAlignLeft,
  IconBuildingStadium,
  IconCalendarEvent,
  IconCamera,
  IconClock,
  IconExternalLink,
  IconMapPin,
  IconMusic,
  IconPencil,
  IconStarFilled,
  IconTicket,
  IconTrash,
  IconUsers,
  IconWallet,
} from "@tabler/icons-react";
import type { ArtistMeta, Concert } from "../types";
import { normalizeVisibility } from "../lib/socialPhase3";
import type { LiveCameraPreset } from "./LiveCameraSheet";
import { BottomSheet } from "./ui/BottomSheet";
import { VisibilityBadge } from "./ui/VisibilityPicker";

interface ConcertDetailSheetProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  concert: Concert | null;
  artistsMetaCache?: Record<string, ArtistMeta>;
  isPublicView?: boolean;
  onEdit?: (c: Concert) => void;
  onOpenTicket?: (c: Concert) => void;
  onOpenLiveCamera?: (preset: LiveCameraPreset) => void;
  onDelete?: (id: number) => void;
}

export const ConcertDetailSheet: React.FC<ConcertDetailSheetProps> = ({
  open,
  onOpenChange,
  concert,
  artistsMetaCache = {},
  isPublicView = false,
  onEdit,
  onOpenTicket,
  onOpenLiveCamera,
  onDelete,
}) => {
  if (!concert) return null;

  const extra = concert as any;
  const artistMeta = artistsMetaCache[(concert.artysta || "").trim().toLowerCase()];
  const vis = normalizeVisibility(extra.visibility);
  const timeStr = (extra.godzina || "").trim();
  const kindStr = (extra.podgatunek || extra.rodzaj || "").trim();
  const priceNum = Number(extra.cena || 0);
  const currency = (extra.waluta || "PLN").trim();
  const notes = (extra.uwagi || extra.notatki || "").trim();

  const setlistUrl = `https://www.setlist.fm/search?query=${encodeURIComponent(
    `${concert.artysta} ${concert.miasto || ""} ${concert.rok || ""}`.trim()
  )}`;

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={concert.artysta}
      description={concert.event || "Szczegóły koncertu"}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4 pb-6">
        {/* Karta nagłówkowa z portretem artysty */}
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

        {/* Siatka szczegółów */}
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
            <span>Godzina rozpoczęcia: <strong className="font-mono text-[var(--text)]">{timeStr}</strong></span>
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

        {/* Akcje główne */}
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