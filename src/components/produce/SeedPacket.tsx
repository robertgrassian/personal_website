import Image from "next/image";
import type { ProduceItem } from "@/lib/produce/browse";
import type { Period } from "@/lib/produce/season";
import { CIRCLE_VIEWBOX } from "@/lib/produce/sketchBoxes";
import { Drawing } from "./Drawing";
import { RoughFrame } from "./RoughFrame";
import { SeasonStrip } from "./SeasonStrip";

// The packet's picture: a real one from the art registry, else the item's drawing. Every catalog
// item has a drawing (drawings.test.ts), so there is no third case.
export function PacketWindow({ item, large = false }: { item: ProduceItem; large?: boolean }) {
  const modifier = item.art ? `produce-window--${item.art.kind}` : "";
  return (
    <span className={`produce-window ${large ? "produce-window--large" : ""} ${modifier}`}>
      {item.art ? (
        <Image
          src={item.art.src}
          alt=""
          fill
          sizes={large ? "20rem" : "10rem"}
          className="produce-art object-contain p-2"
        />
      ) : (
        <Drawing slug={item.slug} />
      )}
    </span>
  );
}

// The ink stamp on something already eaten this year: the page's one hand-drawn mark, kept so a
// tasting reads as something done by hand rather than a checkbox ticked. The word is real text: it
// is what a screen reader hears.
export function TriedStamp({ ring, className = "" }: { ring: string; className?: string }) {
  return (
    <span className={`produce-stamp ${className}`}>
      <RoughFrame d={ring} viewBox={CIRCLE_VIEWBOX} />
      Tried
    </span>
  );
}

export function SeedPacket({
  item,
  period,
  note,
  ring,
  tried,
  onOpen,
}: {
  item: ProduceItem;
  period: Period;
  // "Ends in October" and the like on a season view, else null.
  note: string | null;
  tried: boolean;
  // The stamp's rough ring, as SVG path data drawn on the server.
  ring: string;
  onOpen: (slug: string) => void;
}) {
  return (
    <button
      type="button"
      className="produce-entry"
      onClick={() => onOpen(item.slug)}
      aria-haspopup="dialog"
    >
      <PacketWindow item={item} />
      {tried && <TriedStamp ring={ring} className="produce-stamp--card" />}
      <span className="produce-entry-name">{item.name}</span>
      {note !== null && <span className="produce-entry-note">{note}</span>}
      <SeasonStrip season={item.season} period={period} />
    </button>
  );
}
