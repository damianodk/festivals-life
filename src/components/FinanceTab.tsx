import React, { useMemo, useState } from "react";
import {
  IconChartBar,
  IconLock,
  IconMusic,
  IconReceipt,
  IconSparkles,
  IconWallet,
} from "@tabler/icons-react";
import type { Concert, EventMeta, TripExpense } from "../types";
import { convertCurrency, formatMoney, normalizeCurrency } from "../lib/currency";
import { getConcertKind } from "../lib/concertKind";

interface FinanceTabProps {
  allConcerts: Concert[];
  tripExpenses: TripExpense[];
  eventsMeta: Record<string, EventMeta>;
  defaultCurrency: string;
}

interface EventCostRow {
  key: string;
  event: string;
  rok: number | null;
  miasto: string;
  kind: "solo" | "festival";
  setsCount: number;
  ticketsCost: number;
  splitwiseCost: number;
  totalCost: number;
  costPerSet: number;
}

export const FinanceTab: React.FC<FinanceTabProps> = ({
  allConcerts,
  tripExpenses,
  eventsMeta,
  defaultCurrency,
}) => {
  const targetCur = normalizeCurrency(defaultCurrency, "PLN");
  const [showAllTrips, setShowAllTrips] = useState(false);

  const finance = useMemo(() => {
    let totalTickets = 0;
    let pricedConcertsCount = 0;

    let soloSum = 0;
    let soloPricedCount = 0;
    let festSum = 0;
    let festSetsWithCost = 0;

    const byYear = new Map<number, { year: number; tickets: number; splitwise: number; count: number }>();
    const byEvent = new Map<string, EventCostRow>();
    const currenciesUsed = new Set<string>();

    for (const c of allConcerts) {
      const rawPrice = c.cena !== "" && c.cena != null ? Number(c.cena) : 0;
      const fromCur = normalizeCurrency((c as any).waluta, "PLN");
      const converted = rawPrice > 0 ? convertCurrency(rawPrice, fromCur, targetCur) : 0;
      const kind = getConcertKind(c, undefined, eventsMeta, allConcerts);
      const ek = `${c.event || "Koncert"}|${c.rok || "?"}`;

      if (converted > 0) {
        totalTickets += converted;
        pricedConcertsCount += 1;
        currenciesUsed.add(fromCur);
        if (kind === "solo") {
          soloSum += converted;
          soloPricedCount += 1;
        } else {
          festSum += converted;
        }
      }

      if (c.rok) {
        const yRow = byYear.get(c.rok) || { year: c.rok, tickets: 0, splitwise: 0, count: 0 };
        yRow.tickets += converted;
        yRow.count += 1;
        byYear.set(c.rok, yRow);
      }

      const existing = byEvent.get(ek);
      if (existing) {
        existing.setsCount += 1;
        existing.ticketsCost += converted;
        if (kind === "festival") existing.kind = "festival";
      } else {
        byEvent.set(ek, {
          key: ek,
          event: c.event || c.artysta || "Koncert",
          rok: c.rok || null,
          miasto: c.miasto || "",
          kind,
          setsCount: 1,
          ticketsCost: converted,
          splitwiseCost: 0,
          totalCost: converted,
          costPerSet: converted,
        });
      }
    }

    // Dołącz wydatki ze Splitwise (przeliczone z PLN na domyślną walutę)
    let totalSplitwise = 0;
    for (const exp of tripExpenses) {
      const rawAmt = Number(exp.amount_pln || 0);
      if (rawAmt <= 0) continue;
      const converted = convertCurrency(rawAmt, "PLN", targetCur);
      totalSplitwise += converted;

      const ek = exp.event_key || "";
      const row = byEvent.get(ek);
      if (row) {
        row.splitwiseCost += converted;
        if (row.rok) {
          const yRow = byYear.get(row.rok);
          if (yRow) yRow.splitwise += converted;
        }
      } else if (ek) {
        const [evName, yrStr] = ek.split("|");
        const yr = parseInt(yrStr, 10) || null;
        byEvent.set(ek, {
          key: ek,
          event: evName || ek,
          rok: yr,
          miasto: "",
          kind: "festival",
          setsCount: 1,
          ticketsCost: 0,
          splitwiseCost: converted,
          totalCost: converted,
          costPerSet: converted,
        });
        if (yr) {
          const yRow = byYear.get(yr) || { year: yr, tickets: 0, splitwise: 0, count: 0 };
          yRow.splitwise += converted;
          byYear.set(yr, yRow);
        }
      }
    }

    let pricedFestEventsCount = 0;
    let festTotalPasses = 0;

    for (const row of byEvent.values()) {
      row.totalCost = row.ticketsCost + row.splitwiseCost;
      row.costPerSet = row.setsCount > 0 ? row.totalCost / row.setsCount : row.totalCost;

      if (row.kind === "festival" && row.ticketsCost > 0) {
        pricedFestEventsCount += 1;
        festTotalPasses += row.ticketsCost;
        festSetsWithCost += row.setsCount;
      }
    }

    const avgSoloTicket = soloPricedCount > 0 ? soloSum / soloPricedCount : 0;
    const avgFestPass = pricedFestEventsCount > 0 ? festTotalPasses / pricedFestEventsCount : 0;
    const costPerFestivalSet = festSetsWithCost > 0 ? festSum / festSetsWithCost : 0;

    const yearRows = [...byYear.values()]
      .filter((y) => y.tickets > 0 || y.splitwise > 0)
      .sort((a, b) => b.year - a.year);
    const maxYearTotal = Math.max(1, ...yearRows.map((y) => y.tickets + y.splitwise));

    const tripRows = [...byEvent.values()]
      .filter((r) => r.totalCost > 0)
      .sort((a, b) => b.totalCost - a.totalCost);

    return {
      totalTickets,
      totalSplitwise,
      grandTotal: totalTickets + totalSplitwise,
      pricedConcertsCount,
      avgSoloTicket,
      soloPricedCount,
      avgFestPass,
      pricedFestEventsCount,
      costPerFestivalSet,
      festSetsWithCost,
      yearRows,
      maxYearTotal,
      tripRows,
      currenciesUsed: [...currenciesUsed],
    };
  }, [allConcerts, tripExpenses, eventsMeta, targetCur]);

  const visibleTrips = showAllTrips ? finance.tripRows : finance.tripRows.slice(0, 8);

  return (
    <div className="space-y-4">
      {/* Pasek prywatności */}
      <div className="fl-surface flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-[var(--text-muted)]">
          <IconLock size={15} className="shrink-0 text-[var(--accent)]" />
          <span>
            Zakładka <strong className="text-[var(--text)]">prywatna</strong> — Twoje finanse i ceny biletów są widoczne wyłącznie dla Ciebie.
          </span>
        </div>
        <span className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-0.5 font-mono text-[11px] font-bold">
          Waluta bazowa: {targetCur}
        </span>
      </div>

      {/* 4 główne KPI finansowe */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <IconWallet size={14} className="text-[var(--accent)]" /> Pełny koszt wyjazdów
          </div>
          <div className="tabular-nums mt-1.5 font-display text-xl font-extrabold sm:text-2xl">
            {formatMoney(finance.grandTotal, targetCur)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Bilety + Splitwise razem
          </div>
        </div>

        <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Wydatki na bilety</div>
          <div className="tabular-nums mt-1.5 font-display text-xl font-extrabold sm:text-2xl">
            {formatMoney(finance.totalTickets, targetCur)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {finance.pricedConcertsCount} wpisów z ceną
          </div>
        </div>

        <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Wydatki Splitwise</div>
          <div className="tabular-nums mt-1.5 font-display text-xl font-extrabold sm:text-2xl">
            {formatMoney(finance.totalSplitwise, targetCur)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Noclegi, dojazd, na miejscu
          </div>
        </div>

        <div className="fl-surface rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Koszt 1 setu na festiwalu</div>
          <div className="tabular-nums mt-1.5 font-display text-xl font-extrabold sm:text-2xl text-[var(--accent)]">
            {finance.costPerFestivalSet > 0
              ? formatMoney(finance.costPerFestivalSet, targetCur)
              : "—"}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {finance.festSetsWithCost > 0
              ? `z ${finance.festSetsWithCost} obejrzanych setów`
              : "Uzupełnij ceny karnetów"}
          </div>
        </div>
      </div>

      {/* Porównanie: Średnia cena Solowe vs Festiwale */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="fl-surface flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
              <IconMusic size={14} className="text-[var(--accent)]" /> Średnia cena — Koncert solowy
            </div>
            <div className="tabular-nums mt-1 font-display text-2xl font-extrabold">
              {finance.avgSoloTicket > 0 ? formatMoney(finance.avgSoloTicket, targetCur) : "—"}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Na podstawie {finance.soloPricedCount} biletów solowych
            </div>
          </div>
        </div>

        <div className="fl-surface flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
              <IconSparkles size={14} className="text-[var(--accent)]" /> Średni koszt karnetu — Festiwal
            </div>
            <div className="tabular-nums mt-1 font-display text-2xl font-extrabold">
              {finance.avgFestPass > 0 ? formatMoney(finance.avgFestPass, targetCur) : "—"}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Na podstawie {finance.pricedFestEventsCount} festiwali z wpisaną ceną
            </div>
          </div>
        </div>
      </div>

      {/* Wydatki roczne */}
      <section className="fl-surface space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 font-display text-base font-bold">
              <IconChartBar size={16} className="text-[var(--accent)]" /> Wydatki rok po roku
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Automatycznie przeliczone na {targetCur}
              {finance.currenciesUsed.length > 1
                ? ` (z walut: ${finance.currenciesUsed.join(", ")})`
                : ""}
            </p>
          </div>
        </div>

        {finance.yearRows.length === 0 ? (
          <p className="py-4 text-center text-xs text-[var(--text-muted)]">
            Dodaj ceny biletów w zakładce Dodaj lub koszty wyjazdów w Splitwise, aby zobaczyć wykres roczny.
          </p>
        ) : (
          <div className="space-y-3">
            {finance.yearRows.map((row) => {
              const total = row.tickets + row.splitwise;
              const ticketPct = Math.round((row.tickets / finance.maxYearTotal) * 100);
              const splitPct = Math.round((row.splitwise / finance.maxYearTotal) * 100);
              return (
                <div key={row.year} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold">{row.year}</span>
                    <span className="tabular-nums font-mono font-semibold">
                      {formatMoney(total, targetCur)}
                      {row.splitwise > 0 && (
                        <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">
                          (bilety {formatMoney(row.tickets, targetCur)} + wyjazd {formatMoney(row.splitwise, targetCur)})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                    {ticketPct > 0 && (
                      <div
                        className="h-full bg-[var(--accent)]"
                        style={{ width: `${ticketPct}%` }}
                      />
                    )}
                    {splitPct > 0 && (
                      <div
                        className="h-full bg-[var(--chart-2,var(--text-muted))] opacity-75"
                        style={{ width: `${splitPct}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Pełny realny koszt każdego wyjazdu (Bilety + Splitwise) */}
      <section className="fl-surface space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 font-display text-base font-bold">
              <IconReceipt size={16} className="text-[var(--accent)]" /> Realny koszt wyjazdów ({finance.tripRows.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Połączenie ceny biletów z wydatkami zapisanymi w Rozliczeniu (Splitwise)
            </p>
          </div>
        </div>

        {visibleTrips.length === 0 ? (
          <p className="py-4 text-center text-xs text-[var(--text-muted)]">
            Brak wyjazdów z wpisanymi kosztami.
          </p>
        ) : (
          <div className="space-y-2">
            {visibleTrips.map((tr) => (
              <div
                key={tr.key}
                className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate font-display text-sm font-bold">{tr.event}</span>
                    {tr.rok && (
                      <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-muted)]">
                        {tr.rok}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-2.5 text-[11px] text-[var(--text-muted)]">
                    {tr.miasto && <span>{tr.miasto}</span>}
                    <span>{tr.setsCount} {tr.setsCount === 1 ? "koncert" : "koncertów"}</span>
                    <span>Bilety: {formatMoney(tr.ticketsCost, targetCur)}</span>
                    {tr.splitwiseCost > 0 && (
                      <span>Splitwise: {formatMoney(tr.splitwiseCost, targetCur)}</span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-baseline justify-between gap-3 border-t border-[var(--border)] pt-2 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                  <div className="tabular-nums font-display text-base font-extrabold text-[var(--accent)]">
                    {formatMoney(tr.totalCost, targetCur)}
                  </div>
                  {tr.setsCount > 1 && (
                    <div className="tabular-nums font-mono text-[10px] text-[var(--text-muted)]">
                      {formatMoney(tr.costPerSet, targetCur)} / występ
                    </div>
                  )}
                </div>
              </div>
            ))}

            {finance.tripRows.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllTrips((v) => !v)}
                className="fl-btn w-full justify-center !text-xs"
              >
                {showAllTrips
                  ? "Pokaż mniej"
                  : `Pokaż wszystkie wyjazdy (${finance.tripRows.length})`}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
};