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

const file = new URL("../src/content/kingdomStats.json", import.meta.url);
const old = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { kingdoms: [] };
if (JSON.stringify(old.kingdoms) === JSON.stringify(kingdoms)) {
  console.log("Kingdoms: already up to date.");
  process.exit(0);
}
writeFileSync(file, JSON.stringify({ updated: data.updated ?? null, kingdoms }, null, 2) + "\n");
console.log(`Kingdoms: updated ${kingdoms.map((k) => `${k.id} ${k.members}`).join(", ") || "(none)"}.`);
