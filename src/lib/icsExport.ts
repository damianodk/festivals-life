import type { TravelInfo, UpcomingConcert } from "../types";

function escapeIcs(text: string): string {
  return String(text || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function downloadUpcomingIcs(item: UpcomingConcert, travel?: TravelInfo): void {
  const dateRaw = String(item.data || "").trim();
  const dateMatch = dateRaw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const now = new Date();
  const y = dateMatch ? Number(dateMatch[1]) : item.rok || now.getFullYear();
  const m = dateMatch ? Number(dateMatch[2]) : now.getMonth() + 1;
  const d = dateMatch ? Number(dateMatch[3]) : now.getDate();

  const timeMatch = String(item.godzina || "").match(/(\d{1,2}):(\d{2})/);
  const hasTime = Boolean(timeMatch);

  let dtStart = "";
  let dtEnd = "";
  if (hasTime) {
    const startH = Number(timeMatch![1]);
    const startM = Number(timeMatch![2]);
    const startDate = new Date(y, m - 1, d, startH, startM, 0);
    const endDate = new Date(startDate.getTime() + 3 * 60 * 60 * 1000);
    const fmtLocal = (dt: Date) =>
      `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}T${pad2(dt.getHours())}${pad2(dt.getMinutes())}00`;
    dtStart = `DTSTART:${fmtLocal(startDate)}`;
    dtEnd = `DTEND:${fmtLocal(endDate)}`;
  } else {
    const nextDay = new Date(y, m - 1, d + 1);
    dtStart = `DTSTART;VALUE=DATE:${y}${pad2(m)}${pad2(d)}`;
    dtEnd = `DTEND;VALUE=DATE:${nextDay.getFullYear()}${pad2(nextDay.getMonth() + 1)}${pad2(nextDay.getDate())}`;
  }

  const stamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;

  const title = item.event && item.event.toLowerCase() !== item.artysta.toLowerCase()
    ? `${item.artysta} — ${item.event}`
    : item.artysta || item.event || "Koncert";

  const locationParts = [item.miejsce, item.miasto, item.kraj].filter(Boolean);
  const descParts: string[] = [];
  if (item.status_biletu) descParts.push(`Bilet: ${item.status_biletu}`);
  if (item.z_kim) descParts.push(`Ekipa: ${item.z_kim}`);
  if (travel?.hotel) descParts.push(`Nocleg: ${travel.hotel}`);
  if (travel?.transport) descParts.push(`Dojazd: ${travel.transport}`);
  if (item.uwagi) descParts.push(`Uwagi: ${item.uwagi}`);
  descParts.push("Dodane przez FEST LIFE");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FEST LIFE//Concert Calendar//PL",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:festlife-${item.id || Date.now()}@festlife.app`,
    `DTSTAMP:${stamp}`,
    dtStart,
    dtEnd,
    `SUMMARY:${escapeIcs(title)}`,
    `LOCATION:${escapeIcs(locationParts.join(", "))}`,
    `DESCRIPTION:${escapeIcs(descParts.join("\n"))}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const safeName = title.replace(/[^a-z0-9\-_]+/gi, "_").slice(0, 36);
  link.href = url;
  link.download = `${safeName || "Koncert"}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}