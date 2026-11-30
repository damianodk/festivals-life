// Referencyjne kursy średnie względem PLN (działają natychmiast i offline)
const PLN_PER_UNIT: Record<string, number> = {
  PLN: 1.0,
  EUR: 4.30,
  USD: 3.98,
  GBP: 5.05,
  CHF: 4.58,
  CZK: 0.171,
  HUF: 0.0108,
  SEK: 0.376,
  NOK: 0.365,
  DKK: 0.576,
  SGD: 2.96,
  JPY: 0.0262,
  CAD: 2.86,
  AUD: 2.58,
  RON: 0.865,
  RSD: 0.0367,
  BGN: 2.20,
  TRY: 0.115,
  UAH: 0.096,
  ISK: 0.0288,
  HRK: 0.57,
  MXN: 0.198,
  BRL: 0.68,
  KRW: 0.00286,
  AED: 1.08,
  NZD: 2.34,
  ZAR: 0.22,
};

export function normalizeCurrency(code: unknown, fallback = "PLN"): string {
  const clean = String(code || "").trim().toUpperCase();
  return clean || fallback.toUpperCase() || "PLN";
}

export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string
): number {
  if (!Number.isFinite(amount) || amount === 0) return 0;
  const from = normalizeCurrency(fromCurrency, "PLN");
  const to = normalizeCurrency(toCurrency, "PLN");
  if (from === to) return amount;

  const fromRate = PLN_PER_UNIT[from] ?? 1.0;
  const toRate = PLN_PER_UNIT[to] ?? 1.0;
  return (amount * fromRate) / toRate;
}

export function formatMoney(amount: number, currency: string, decimals = 0): string {
  const cur = normalizeCurrency(currency, "PLN");
  const rounded = decimals === 0 ? Math.round(amount) : Number(amount.toFixed(decimals));
  return `${rounded.toLocaleString("pl-PL", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} ${cur}`;
}