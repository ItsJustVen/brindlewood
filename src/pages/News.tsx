import PageHead from "../components/PageHead";
import Section from "../components/Section";
import { announcements, kingdomStats, site } from "../content";
import { describeWhen, isUpcoming } from "../lib/events";
import { usePageTitle } from "../hooks/usePageTitle";

export default function News() {
  usePageTitle("News and Patch Notes");
  const posts = [...announcements].sort((a, b) => b.date.localeCompare(a.date));
  const events = (kingdomStats.events ?? []).filter((e) => isUpcoming(e.when));

  return (
    <>
      <PageHead title="News and Patch Notes" eyebrow="What's new">
        Newest first. The same posts appear in #patch-notes on our Discord.
      </PageHead>
      {events.length > 0 && (
        <Section title="Regular events" intro="Scheduled in game. Updated from the bot every day.">
          <ul className="grid max-w-3xl gap-3 sm:grid-cols-2">
            {events.map((e) => (
              <li key={e.name} className="rounded-xl border border-panel2 bg-panel px-5 py-4">
                <p className="text-lg font-bold">{e.name}</p>
                <p className="mt-1 text-sm text-muted">{describeWhen(e.when)}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section>
        {posts.length === 0 ? (
          <p className="text-muted">
            No posts yet. Patch notes show up here as soon as we post them in{" "}
            <a href={site.discordUrl} target="_blank" rel="noopener noreferrer">our Discord</a>.
          </p>
        ) : (
          <div className="grid max-w-3xl gap-3">
            {posts.map((a, i) => (
              <details
                key={`${a.date}-${a.title}`}
                open={i === 0}
                className="rounded-xl border border-panel2 bg-panel px-5 py-4 open:border-ember/40"
              >
                <summary className="cursor-pointer">
                  <span className="eyebrow mr-3">{a.date}</span>
                  <span className="text-lg font-extrabold">{a.title}</span>
                </summary>
                <p className="mt-3 whitespace-pre-line text-muted">{a.body}</p>
              </details>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}
