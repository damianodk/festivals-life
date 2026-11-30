import React, { useState } from "react";
import { toast } from "sonner";
import {
  IconBell,
  IconCheck,
  IconCopyPlus,
  IconRefresh,
  IconUsers,
  IconX,
} from "@tabler/icons-react";
import {
  type NotificationItem,
  type VisibilityLevel,
  acceptConcertTag,
  declineConcertTag,
  respondConcertJoinRequest,
} from "../lib/socialPhase3";
import { BottomSheet } from "./ui/BottomSheet";
import { VisibilityPicker } from "./ui/VisibilityPicker";

interface NotificationsSheetProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  notifications: NotificationItem[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDataChanged: () => Promise<void>;
}

export const NotificationsSheet: React.FC<NotificationsSheetProps> = ({
  open,
  onOpenChange,
  notifications,
  loading,
  onRefresh,
  onMarkAllRead,
  onDataChanged,
}) => {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [tagVisMap, setTagVisMap] = useState<Record<number, VisibilityLevel>>({});

  const handleAcceptTag = async (n: NotificationItem) => {
    const tagId = Number(n.payload?.tag_id);
    if (!tagId) return;
    setBusyId(n.id);
    try {
      const vis = tagVisMap[n.id] || "public";
      await acceptConcertTag(tagId, vis);
      toast.success("Dodano koncert do Twojego profilu!");
      await Promise.all([onRefresh(), onDataChanged()]);
    } catch (err: any) {
      toast.error(err?.message || "Nie udało się dodać koncertu.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeclineTag = async (n: NotificationItem) => {
    const tagId = Number(n.payload?.tag_id);
    if (!tagId) return;
    setBusyId(n.id);
    try {
      await declineConcertTag(tagId);
      toast.info("Odrzucono oznaczenie.");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Błąd podczas odrzucania.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRespondJoin = async (n: NotificationItem, accept: boolean) => {
    const reqId = Number(n.payload?.request_id);
    if (!reqId) return;
    setBusyId(n.id);
    try {
      await respondConcertJoinRequest(reqId, accept);
      toast.success(
        accept
          ? "Potwierdzono wspólny koncert — został dodany do profilu znajomego!"
          : "Odrzucono prośbę."
      );
      await Promise.all([onRefresh(), onDataChanged()]);
    } catch (err: any) {
      toast.error(err?.message || "Nie udało się przetworzyć prośby.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Powiadomienia i zaproszenia"
      description="Oznaczenia na koncertach i prośby znajomych o wspólne wydarzenia"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="fl-btn !px-2.5 !py-1 !text-xs"
          >
            <IconRefresh size={13} className={loading ? "animate-spin" : ""} /> Odśwież
          </button>
          {notifications.some((n) => !n.is_read) && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Oznacz wszystkie jako przeczytane
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-8 text-center">
            <IconBell size={28} className="mx-auto text-[var(--text-muted)]" />
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Brak powiadomień. Gdy znajomy oznaczy Cię na koncercie lub poprosi o dodanie wspólnego wydarzenia, pojawi się ono tutaj.
            </p>
          </div>
        ) : (
          <div className="max-h-[62vh] space-y-2.5 overflow-y-auto pr-1">
            {notifications.map((n) => {
              const p = n.payload || {};
              const isPending = n.action_status === "pending";
              const isBusy = busyId === n.id;

              return (
                <div
                  key={n.id}
                  className={`rounded-2xl border p-3.5 text-xs ${
                    !n.is_read
                      ? "border-[var(--accent)] bg-[var(--surface-2)]"
                      : "border-[var(--border)] bg-[var(--surface-2)]/70"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text)]">
                        {n.actor_display_name}{" "}
                        {n.actor_username && (
                          <span className="font-mono text-[11px] font-normal text-[var(--text-muted)]">
                            @{n.actor_username}
                          </span>
                        )}
                      </div>

                      {n.type === "concert_tag" && (
                        <p className="mt-1 text-[var(--text-muted)]">
                          Oznaczył(a) Cię na koncercie{" "}
                          <strong className="text-[var(--text)]">{p.artysta}</strong>
                          {p.event ? ` (${p.event})` : ""}
                          {p.miasto ? ` • ${p.miasto}` : ""}
                          {p.data ? ` • ${p.data}` : ""}.
                        </p>
                      )}

                      {n.type === "join_request" && (
                        <p className="mt-1 text-[var(--text-muted)]">
                          Prosi o dodanie koncertu{" "}
                          <strong className="text-[var(--text)]">{p.artysta}</strong>
                          {p.event ? ` (${p.event})` : ""} do swojego profilu
                          {p.with_owner ? " i zaznaczenie, że byliście razem." : "."}
                        </p>
                      )}

                      {n.type === "join_approved" && (
                        <p className="mt-1 text-[var(--text-muted)]">
                          Potwierdził(a) wspólny koncert{" "}
                          <strong className="text-[var(--text)]">{p.artysta}</strong>
                          {p.event ? ` (${p.event})` : ""} — został automatycznie dodany do Twojej bazy!
                        </p>
                      )}

                      {n.type === "tag_accepted" && (
                        <p className="mt-1 text-[var(--text-muted)]">
                          Zaakceptował(a) Twoje oznaczenie na{" "}
                          <strong className="text-[var(--text)]">{p.artysta}</strong> i dodał(a) koncert do siebie.
                        </p>
                      )}

                      {n.type === "join_declined" && (
                        <p className="mt-1 text-[var(--text-muted)]">
                          Odrzucił(a) prośbę o dodanie koncertu{" "}
                          <strong className="text-[var(--text)]">{p.artysta}</strong>.
                        </p>
                      )}
                    </div>

                    {n.action_status === "accepted" && (
                      <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                        Zaakceptowano
                      </span>
                    )}
                    {n.action_status === "declined" && (
                      <span className="shrink-0 rounded-full bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                        Odrzucono
                      </span>
                    )}
                  </div>

                  {n.type === "concert_tag" && isPending && (
                    <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-2.5">
                      <VisibilityPicker
                        compact
                        label="Widoczność na Twoim profilu:"
                        value={tagVisMap[n.id] || "public"}
                        onChange={(v) => setTagVisMap((prev) => ({ ...prev, [n.id]: v }))}
                      />
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAcceptTag(n)}
                          className="fl-btn fl-btn-primary flex-1 justify-center !py-1.5 !text-xs"
                        >
                          <IconCopyPlus size={14} /> Dodaj do mojego profilu
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeclineTag(n)}
                          className="fl-btn !px-3 !py-1.5 !text-xs"
                        >
                          <IconX size={14} />
                        </button>
                      </div>
                    </div>
                  )}

                  {n.type === "join_request" && isPending && (
                    <div className="mt-3 flex gap-1.5 border-t border-[var(--border)] pt-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRespondJoin(n, true)}
                        className="fl-btn fl-btn-primary flex-1 justify-center !py-1.5 !text-xs"
                      >
                        {p.with_owner ? <IconUsers size={14} /> : <IconCheck size={14} />}
                        {p.with_owner ? "Zatwierdź (Byliśmy razem)" : "Zatwierdź dodanie"}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRespondJoin(n, false)}
                        className="fl-btn !px-3 !py-1.5 !text-xs"
                      >
                        <IconX size={14} /> Odrzuć
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};