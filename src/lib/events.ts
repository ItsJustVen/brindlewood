import type { EventWhen } from "../content/types";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function clock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "Every day at 10:30 PM Eastern", "Fridays at 7:00 PM Eastern" or a date for one-off events. */
export function describeWhen(w: EventWhen): string {
  if (w.type === "daily") return `Every day at ${clock(w.minutes)} Eastern`;
  if (w.type === "weekly") return `${DAYS[w.weekday]}s at ${clock(w.minutes)} Eastern`;
  const d = new Date(w.at);
  return d.toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }) + " Eastern";
}

/** One-off events that have already happened are hidden. */
export function isUpcoming(w: EventWhen, now = Date.now()): boolean {
  return w.type !== "once" || Date.parse(w.at) > now;
}
