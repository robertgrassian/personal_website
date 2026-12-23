import { Drawing } from "@/components/produce/Drawing";
import "@/app/produce/produce.css";

// Decorative stand-ins for each app, drawn in that app's own palette. Both are aria-hidden: the
// card's title and description already say everything a screen reader needs.

const DRAWN = ["strawberry", "carrot", "tomato"];

export function ProducePreview() {
  return (
    // data-app opts this box, and nothing around it, into the produce palette.
    <div
      data-app="produce"
      aria-hidden="true"
      className="flex h-full items-center justify-center gap-5 bg-[var(--p-paper)] [background-image:var(--p-texture)]"
    >
      {DRAWN.map((slug) => (
        <span key={slug} className="relative size-16">
          <Drawing slug={slug} />
        </span>
      ))}
    </div>
  );
}

const PLAYERS = [
  { name: "Kirby", total: 142 },
  { name: "Robert", total: 118 },
  { name: "Julie", total: 96 },
];

export function Flip7Preview() {
  return (
    <div
      aria-hidden="true"
      className="flex h-full items-center justify-center bg-foreground/[0.04] px-8"
    >
      <ol className="w-full max-w-56 divide-y divide-divider">
        {PLAYERS.map((player, i) => (
          <li key={player.name} className="flex items-baseline gap-3 py-1.5">
            <span className="w-3 text-xs tabular-nums text-subtle">{i + 1}</span>
            <span className="flex-1 text-sm text-body">{player.name}</span>
            <span className="text-lg font-semibold tabular-nums text-foreground">
              {player.total}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
