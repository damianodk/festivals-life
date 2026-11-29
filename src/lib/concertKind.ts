import type { Concert, EventMeta } from "../types";

export type ConcertKind = "solo" | "festival";

export const CONCERT_TYPE_STORAGE_KEY = "festlife_concert_types_v1";

const FESTIVAL_KEYWORDS_RE =
  /festi[wv]al|open['’]?er|opener|m[eę]skie\s*granie|pol['’]?and['’]?rock|polandrock|woodstock|audioriver|orange\s*warsaw|tauron|colours|sziget|primavera|coachella|glastonbury|rock\s*am\s*ring|rock\s*im\s*park|nova\s*rock|pohoda|nos\s*alive|roskilde|werchter|pukkelpop|tomorrowland|sunrise|sun\s*festival|clout|bitter\s?sweet|salt\s*wave|next\s*fest|great\s*september|soundrive|up\s*to\s*date|inside\s*seaside|mystic|jarocin|ultra|exit|off\s+/i;

function normalizeStoredKind(val: unknown): ConcertKind | null {
  const s = String(val || "").trim().toLowerCase();
  if (s === "festival" || s === "festiwal" || s === "fest") return "festival";
  if (s === "solo" || s === "solowy" || s === "koncert solowy" || s === "klubowy") return "solo";
  return null;
}

export function loadTypeOverrides(): Record<string, ConcertKind> {
  try {
    const raw = localStorage.getItem(CONCERT_TYPE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const normalized: Record<string, ConcertKind> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const nk = normalizeStoredKind(v);
      if (nk) normalized[k] = nk;
    }
    return normalized;
  } catch {
    return {};
  }
}

export function getConcertCompositeKey(c: Partial<Concert>): string {
  return `meta:${(c.artysta || "").trim().toLowerCase()}|${String(
    c.data || c.rok || ""
  ).trim()}|${(c.event || "").trim().toLowerCase()}|${(c.miasto || "")
    .trim()
    .toLowerCase()}`;
}

export function saveConcertKindLocal(
  c: Partial<Concert>,
  kind: ConcertKind
): Record<string, ConcertKind> {
  const next = { ...loadTypeOverrides() };
  if (c.id !== undefined && c.id !== null) {
    next[String(c.id)] = kind;
  }
  next[getConcertCompositeKey(c)] = kind;
  try {
    localStorage.setItem(CONCERT_TYPE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new Event("festlife:concert-updated"));
  return next;
}

export function kindToLabel(kind: ConcertKind): "Festiwal" | "Koncert solowy" {
  return kind === "festival" ? "Festiwal" : "Koncert solowy";
}

export function detectEventKindFromName(
  eventName: string,
  eventsMeta?: Record<string, EventMeta>,
  rok?: string | number | null
): ConcertKind {
  const ev = eventName.trim();
  if (!ev || /^koncert(\s+solowy)?$/i.test(ev)) return "solo";
  if (FESTIVAL_KEYWORDS_RE.test(ev)) return "festival";

  if (eventsMeta) {
    const lower = ev.toLowerCase();
    const yr = rok ? String(rok).trim() : "";
    const exactKey = yr
      ? Object.keys(eventsMeta).find((k) => k.toLowerCase() === `${lower}|${yr}`)
      : undefined;
    if (exactKey && (eventsMeta[exactKey]?.lineup?.length || 0) > 1) return "festival";
    const anyMatch = Object.keys(eventsMeta).some(
      (k) => k.toLowerCase().startsWith(`${lower}|`) && (eventsMeta[k]?.lineup?.length || 0) > 1
    );
    if (anyMatch) return "festival";
  }

  return "solo";
}

export function getConcertKind(
  c: Partial<Concert> & { rodzaj?: string; typ?: string; type?: string },
  overrides?: Record<string, ConcertKind>,
  eventsMeta?: Record<string, EventMeta>,
  allConcerts?: Partial<Concert>[]
): ConcertKind {
  const map = overrides || loadTypeOverrides();
  if (c.id !== undefined && c.id !== null && map[String(c.id)]) {
    return map[String(c.id)];
  }
  const compKey = getConcertCompositeKey(c);
  if (map[compKey]) {
    return map[compKey];
  }

  const explicit = normalizeStoredKind(c.podgatunek || c.rodzaj || c.typ || c.type);
  if (explicit) return explicit;

  const ev = (c.event || "").trim();
  const art = (c.artysta || "").trim();
  if (!ev || ev.toLowerCase() === art.toLowerCase() || /^koncert(\s+solowy)?$/i.test(ev)) {
    return "solo";
  }

  if (detectEventKindFromName(ev, eventsMeta, c.rok) === "festival") {
    return "festival";
  }

  if (allConcerts && allConcerts.length > 0) {
    const sameEventArtists = new Set(
      allConcerts
        .filter(
          (other) =>
            (other.event || "").trim().toLowerCase() === ev.toLowerCase() &&
            String(other.rok || "") === String(c.rok || "")
        )
        .map((other) => (other.artysta || "").trim().toLowerCase())
        .filter(Boolean)
    );
    if (sameEventArtists.size > 1) return "festival";
  }

  return "solo";
}