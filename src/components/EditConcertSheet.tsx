import React, { useEffect, useState } from "react";
import { IconMusic, IconSparkles, IconTrash } from "@tabler/icons-react";
import type { Concert, EventMeta } from "../types";
import { BottomSheet } from "./ui/BottomSheet";
import { SegmentedControl } from "./ui/SmoothControls";
import {
  detectConcertKind,
  detectEventKindFromName,
  saveConcertKindLocal,
  type ConcertKind,
} from "../lib/concertKind";

interface EditConcertSheetProps {
  concert: Concert | null;
  allConcerts: Concert[];
  eventsMeta: Record<string, EventMeta>;
  onClose: () => void;
  onSave: (rec: Omit<Concert, "id">, id?: number) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

const DAYS_PL = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];

export const EditConcertSheet: React.FC<EditConcertSheetProps> = ({
  concert,
  allConcerts,
  eventsMeta,
  onClose,
  onSave,
  onDelete,
}) => {
  const [kind, setKind] = useState<ConcertKind>("solowy");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    event: "",
    rok: "",
    artysta: "",
    data: "",
    dzien: "",
    godzina: "",
    scena: "",
    miejsce: "",
    miasto: "",
    district: "",
    kraj: "Polska",
    gatunek: "",
    kto: "Razem",
    z_kim: "",
    ocena: 0,
    cena: "",
    uwagi: "",
  });

  useEffect(() => {
    if (!concert) return;
    setKind(detectConcertKind(concert, undefined, eventsMeta, allConcerts));
    setForm({
      event: concert.event || "",
      rok: concert.rok ? String(concert.rok) : "",
      artysta: concert.artysta || "",
      data: concert.data || "",
      dzien: concert.dzien || "",
      godzina: concert.godzina || "",
      scena: concert.scena || "",
      miejsce: concert.miejsce || "",
      miasto: concert.miasto || "",
      district: concert.district || "",
      kraj: concert.kraj || "Polska",
      gatunek: concert.gatunek || "",
      kto: concert.kto || "Razem",
      z_kim: concert.z_kim || "",
      ocena: Number(concert.ocena) || 0,
      cena: concert.cena != null ? String(concert.cena) : "",
      uwagi: concert.uwagi || "",
    });
  }, [concert, eventsMeta, allConcerts]);

  const handleDateChange = (dateStr: string) => {
    const d = new Date(dateStr + "T12:00:00");
    if (!isNaN(d.getTime())) {
      setForm((f) => ({
        ...f,
        data: dateStr,
        rok: String(d.getFullYear()),
        dzien: DAYS_PL[d.getDay()],
      }));
    } else {
      setForm((f) => ({ ...f, data: dateStr }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!concert) return;
    setSaving(true);
    try {
      const kindLabel = kind === "festiwal" ? "Festiwal" : "Koncert solowy";
      const rec: Omit<Concert, "id"> = {
        rok: parseInt(form.rok, 10) || null,
        event:
          form.event.trim() ||
          (kind === "solowy" && form.artysta.trim() ? `Koncert: ${form.artysta.trim()}` : kindLabel),
        artysta: form.artysta.trim(),
        data: form.data || null,
        dzien: form.dzien.trim(),
        godzina: form.godzina.trim(),
        scena: form.scena.trim(),
        miejsce: form.miejsce.trim(),
        miasto: form.miasto.trim(),
        district: form.district.trim(),
        kraj: form.kraj.trim(),
        gatunek: form.gatunek.trim(),
        podgatunek: kindLabel,
        kto: form.kto.trim(),
        z_kim: form.z_kim.trim(),
        ocena: Number(form.ocena) || 0,
        cena: form.cena !== "" ? Number(form.cena) : null,
        uwagi: form.uwagi.trim(),
      };
      saveConcertKindLocal({ ...rec, id: concert.id }, kind);
      await onSave(rec, concert.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const suggested = concert ? detectEventKindFromName(form.event, eventsMeta, form.rok) : kind;

  return (
    <BottomSheet
      open={!!concert}
      onOpenChange={(o) => !o && onClose()}
      title={concert ? `Edycja: ${concert.artysta}` : "Edycja koncertu"}
      description={concert ? `${concert.event || "Koncert"} • ${concert.data || concert.rok || ""}` : ""}
      maxWidthClass="max-w-2xl"
    >
      {concert && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Rodzaj występu</span>
            <SegmentedControl
              layoutId="editSheetConcertKind"
              size="sm"
              value={kind}
              onChange={setKind}
              options={[
                { value: "solowy", label: "Koncert solowy", icon: <IconMusic size={14} /> },
                { value: "festiwal", label: "Festiwal", icon: <IconSparkles size={14} /> },
              ]}
            />
            {form.event.trim() && suggested !== kind && (
              <button
                type="button"
                onClick={() => setKind(suggested)}
                className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
              >
                Podpowiedź: {suggested === "festiwal" ? "Festiwal" : "Koncert solowy"}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Artysta *</label>
              <input
                required
                className="fl-input w-full"
                value={form.artysta}
                onChange={(e) => setForm({ ...form, artysta: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Event / Festiwal</label>
              <input
                className="fl-input w-full"
                value={form.event}
                onChange={(e) => setForm({ ...form, event: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Data *</label>
              <input
                required
                type="date"
                className="fl-input w-full"
                value={form.data}
                onChange={(e) => handleDateChange(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Godzina</label>
              <input
                className="fl-input w-full"
                value={form.godzina}
                onChange={(e) => setForm({ ...form, godzina: e.target.value })}
                placeholder="21:00"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Miasto *</label>
              <input
                required
                className="fl-input w-full"
                value={form.miasto}
                onChange={(e) => setForm({ ...form, miasto: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Kraj *</label>
              <input
                required
                className="fl-input w-full"
                value={form.kraj}
                onChange={(e) => setForm({ ...form, kraj: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var