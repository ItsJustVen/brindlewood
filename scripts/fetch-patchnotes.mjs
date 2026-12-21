// Copies recent #patch-notes posts from Discord into src/content/announcements.json.
// Needs two environment variables (set as GitHub secrets, see README):
//   DISCORD_BOT_TOKEN  and  PATCHNOTES_CHANNEL_ID
// If either is missing the script does nothing, so the site is never affected.
// Handles normal text posts and bot embeds. New posts are added to the list and old ones are kept.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const token = process.env.DISCORD_BOT_TOKEN;
const channel = process.env.PATCHNOTES_CHANNEL_ID;
if (!token || !channel) {
  console.log("Patch notes: secrets not set, skipping.");
  process.exit(0);
}

const res = await fetch(`https://discord.com/api/v10/channels/${channel}/messages?limit=30`, {
  headers: { Authorization: `Bot ${token}` },
});
if (!res.ok) {
  console.error(`Patch notes: Discord answered ${res.status}. Leaving the site unchanged.`);
  process.exit(0);
}
const messages = await res.json();

// Plain text only: remove pings, channel links, links and Discord formatting.
const clean = (s) =>
  s
    .replace(/<@[!&]?\d+>|<#\d+>|@everyone|@here/g, "")
    .replace(/<a?:\w+:\d+>/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_~`>|]/g, "")
    .replace(/^#{1,3}\s*/gm, "")
    .replace(/[ \t]+/g, " ")
    .trim();

// Text from Discord's newer "components" layout (text displays inside containers and sections).
function componentText(list) {
  const out = [];
  for (const c of list || []) {
    if (c.type === 10 && c.content) out.push(c.content);
    if (c.components) out.push(componentText(c.components));
  }
  return out.filter(Boolean).join("\n");
}

// The text of one embed, top to bottom: author line, title, description, fields.
// The footer ("BrindleWood · Patch notes") is left out so it doesn't end every note on the site.
function embedText(e) {
  const parts = [e.author?.name, e.title, e.description];
  for (const f of e.fields || []) parts.push(f.name, f.value);
  return parts.filter(Boolean).join("\n");
}

// The text of a post: its message text, a forwarded message's text, the components layout,
// or the text of its embeds.
function textOf(m) {
  const src = m.message_snapshots?.[0]?.message ?? m;
  // Use the message text only if something is left after cleanup: a post whose text is just
  // a role ping (like the patch-note ping) carries its real text in the embed.
  if (clean(src.content || "")) return src.content;
  const comp = componentText(src.components);
  if (comp.trim()) return comp;
  return (src.embeds || []).map(embedText).filter(Boolean).join("\n");
}

// Which parts each embed has, for the log, e.g. "rich: image, footer".
const embedShape = (m) =>
  (m.embeds || [])
    .map((e) => {
      const has = ["author", "title", "description", "fields", "footer", "image", "thumbnail", "video", "url"]
        .filter((k) => (Array.isArray(e[k]) ? e[k].length : e[k]));
      return `${e.type || "embed"}: ${has.join(", ") || "nothing"}`;
    })
    .join("; ");

// A role ping in the title line can leave a stray "ping" word at the end once cleaned up.
// Removing it keeps titles tidy, and keeps an already-fixed title from coming back as a duplicate.
const tidyTitle = (t) => t.replace(/\s+ping$/i, "").trim();

// Only real patch notes go on the site. "Bug fixed" notices and chat stay in Discord.
const isPatchNote = (title) => /patch\s*notes?/i.test(title);

// The date in US Eastern time, so a post made at 8 PM on the 16th is dated the 16th.
const day = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

const found = [];
for (const m of messages) {
  const lines = clean(textOf(m)).split("\n").map((l) => l.trim()).filter(Boolean);
  const who = m.author?.bot ? "a bot" : "a person";
  if (lines.length === 0) {
    // Log what kind of post it was, so the run log shows why it had no text.
    const shape = `flags ${m.flags ?? 0}, ${(m.embeds || []).length} embeds, ${(m.components || []).length} components, ` +
      `${(m.attachments || []).length} attachments, ${(m.message_snapshots || []).length} forwards, type ${m.type}` +
      ((m.embeds || []).length ? `; embed parts ${embedShape(m)}` : "");
    console.log(`Patch notes: skipped a post by ${who} on ${day(m.timestamp)} with no readable text (${shape}).`);
    // The start of the raw text, escaped so hidden characters show, to see what the cleanup removes.
    const raw = (v) =>
      JSON.stringify(String(v ?? "").slice(0, 150))
        .replace(/[^\x20-\x7e]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
    for (const e of m.embeds || []) {
      console.log(`  raw title ${raw(e.title)}, description ${raw(e.description)}, footer ${raw(e.footer?.text)}`);
    }
    continue;
  }
  const title = tidyTitle(lines[0]).slice(0, 90);
  if (!isPatchNote(title)) {
    console.log(`Patch notes: skipped "${title}" (${day(m.timestamp)}), not a patch note.`);
    continue;
  }
  let body = lines.slice(1).join("\n");
  if (body.length > 1800) body = body.slice(0, 1797).replace(/\s+\S*$/, "") + "...";
  if (!body) body = "See #patch-notes in our Discord for the details.";
  found.push({ date: day(m.timestamp), title, body });
}
if (found.length === 0) console.log("Patch notes: no new patch note found.");

const file = new URL("../src/content/announcements.json", import.meta.url);
const existing = existsSync(file) ? JSON.parse(readFileSync(file, "utf8") || "[]") : [];
const key = (a) => `${a.date}|${tidyTitle(a.title)}`;
const seen = new Set(existing.map(key));
const merged = [...existing.filter((a) => isPatchNote(a.title)), ...found.filter((a) => !seen.has(key(a)))]
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, 40);
const next = JSON.stringify(merged, null, 2) + "\n";
if (!existsSync(file) || readFileSync(file, "utf8") !== next) {
  writeFileSync(file, next);
  console.log(`Patch notes: now ${merged.length} posts, newest "${merged[0]?.title ?? "none"}".`);
} else {
  console.log("Patch notes: already up to date.");
}
