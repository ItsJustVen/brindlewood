import { Fragment } from "react";
import { site } from "../content";

/** Prefix a path in /public (like "logo.png") with the site's base path. */
export function asset(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\//, "")}`;
}

/** Replace {tokens} in content text with values from site.json. */
export function fill(text: string): string {
  const values: Record<string, string> = {
    javaIp: site.javaIp,
    bedrockFriend: site.bedrockFriend ?? "",
    minecraftVersion: site.minecraftVersion,
    name: site.name,
  };
  return text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}

/** Renders text with **bold** and `code` sections and {tokens} filled in. */
export function RichText({ text }: { text: string }) {
  const parts = fill(text).split("**");
  return (
    <>
      {parts.map((part, i) => {
        const inner = part.split("`").map((bit, j) =>
          j % 2 === 1 ? (
            <code key={j} className="rounded bg-panel2 px-1.5 py-0.5 text-[0.92em] text-ember">
              {bit}
            </code>
          ) : (
            <Fragment key={j}>{bit}</Fragment>
          ),
        );
        return i % 2 === 1 ? <strong key={i}>{inner}</strong> : <Fragment key={i}>{inner}</Fragment>;
      })}
    </>
  );
}
