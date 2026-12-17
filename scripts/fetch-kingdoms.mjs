// Copies the bot's nightly kingdom numbers from Discord into src/content/kingdomStats.json.
// The BrindleWood bot posts one message in #bot-logs each night that starts with "BW-KINGDOM-DATA v1"
// and holds the numbers as JSON: members, members seen in the last 30 days, and the leader per kingdom.
// Needs DISCORD_BOT_TOKEN (the same secret patch notes use) and KINGDOM_DATA_CHANNEL_ID.
// If anything is missing or Discord does not answer, the site is left unchanged.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const MARKER = "BW-KINGDOM-DATA v1";
const token = process.env.DISCORD_BOT_TOKEN;
const channel = process.env.KINGDOM_DATA_CHANNEL_ID;
if (!token || !channel) {
  console.log("Kingdoms: secret or channel not set, skipping.");
  process.exit(0);
}

const api = async (path) => {
  const res = await fetch(`https://discord.com/api/v10${path}`, { headers: { Authorization: `Bot ${token}` } });
  if (!res.ok) throw new Error(`Discord answered ${res.status} for ${path.split("?")[0]}`);
  return res.json();
};

// The bot posts a fresh copy each night in #bot-logs, so look back through the newest messages
// (up to 1,000, newest first). Pins are checked too, in case the message is ever pinned.
async function findMessage() {
  const has = (m) => (m.content || "").startsWith(MARKER);
  try {
    const pins = (await api(`/channels/${channel}/messages/pins?limit=50`)).items.map((i) => i.message);
    const found = pins.find(has);
    if (found) return found;
  } catch (e) {
    console.log(`Kingdoms: ${e.message}`);
  }
  let before = "";
  for (let page = 0; page < 10; page++) {
    let batch;
    try {
      batch = await api(`/channels/${channel}/messages?limit=100${before ? `&before=${before}` : ""}`);
    } catch (e) {
      console.log(`Kingdoms: ${e.message}`);
      return null;
    }
    const found = batch.find(has);
    if (found) return found;
    if (batch.length < 100) return null;
    before = batch[batch.length - 1].id;
  }
  return null;
}

const msg = await findMessage();
if (!msg) {
  console.log("Kingdoms: no data message found. Leaving the site unchanged.");
  process.exit(0);
}
let data;
try {
  data = JSON.parse(msg.content.match(/```json\n([\s\S]+?)\n```/)[1]);
} catch {
  console.log("Kingdoms: the data message could not be read. Leaving the site unchanged.");
  process.exit(0);
}

// Keep only the fields the page uses, and only sensible values.
const kingdoms = (Array.isArray(data.kingdoms) ? data.kingdoms : [])
  .filter((k) => k && typeof k.id === "string" && Number.isInteger(k.members) && k.members > 0)
  .map((k) => ({
    id: k.id.toLowerCase(),
    members: k.members,
    activeLast30Days: Number.isInteger(k.activeLast30Days) ? Math.min(k.activeLast30Days, k.members) : 0,
    leader: typeof k.leader === "string" && /^[A-Za-z0-9_.\- ]{1,32}$/.test(k.leader) ? k.leader : null,
  }));

// Guild names are chosen by players in game: keep plain names only.
const safeName = (s, max) => (typeof s === "string" && /^[\p{L}\p{N} _.'&!-]{1,60}$/u.test(s) ? s.slice(0, max) : null);
const kingdomIds = new Set(kingdoms.map((k) => k.id));
const guilds = (Array.isArray(data.guilds) ? data.guilds : [])
  .filter((g) => g && safeName(g.name, 32) && Number.isInteger(g.members) && g.members > 0 && !kingdomIds.has(String(g.name).toLowerCase()))
  .map((g) => ({
    name: safeName(g.name, 32),
    members: g.members,
    activeLast30Days: Number.isInteger(g.activeLast30Days) ? Math.min(Math.max(g.activeLast30Days, 0), g.members) : 0,
  }))
  .slice(0, 25);

const minutesOk = (m) => Number.isInteger(m) && m >= 0 && m < 1440;
const events = (Array.isArray(data.events) ? data.events : [])
  .map((e) => {
    const name = e && safeName(e.name, 60);
    const w = e && e.when;
    if (!name || !w) return null;
    if (w.type === "daily" && minutesOk(w.minutes)) return { name, when: { type: "daily", minutes: w.minutes } };
    if (w.type === "weekly" && minutesOk(w.minutes) && Number.isInteger(w.weekday) && w.weekday >= 0 && w.weekday <= 6)
      return { name, when: { type: "weekly", weekday: w.weekday, minutes: w.minutes } };
    if (w.type === "once" && typeof w.at === "string" && !Number.isNaN(Date.parse(w.at)))
      return { name, when: { type: "once", at: new Date(w.at).toISOString() } };
    return null;
  })
  .filter(Boolean)
  .slice(0, 10);

const file = new URL("../src/content/kingdomStats.json", import.meta.url);
const old = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { kingdoms: [] };
const same = (a, b) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
if (same(old.kingdoms, kingdoms) && same(old.guilds, guilds) && same(old.events, events)) {
  console.log("Kingdoms: already up to date.");
  process.exit(0);
}
writeFileSync(file, JSON.stringify({ updated: data.updated ?? null, kingdoms, guilds, events }, null, 2) + "\n");
console.log(`Kingdoms: updated ${kingdoms.map((k) => `${k.id} ${k.members}`).join(", ") || "(none)"}; ${guilds.length} guild(s), ${events.length} event(s).`);
