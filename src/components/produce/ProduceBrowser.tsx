"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AuthButton } from "@/components/AuthButton";
import { MenuItem } from "@/components/ui/MenuItem";
import { matchesQuery, type ProduceItem } from "@/lib/produce/browse";
import { CATEGORY_LABELS } from "@/lib/produce/categories";
import type { ProduceCategory } from "@/lib/produce/types";
import {
  GROUP_IDS,
  GROUP_LABELS,
  MONTH_NAMES,
  SEASONS,
  currentMonth,
  runNote,
  groupForPeriod,
  periodOf,
  seasonOf,
  type GroupId,
  type Period,
  type SeasonId,
  type View,
} from "@/lib/produce/season";
import { basketCount } from "@/lib/produce/tastings";
import { PeriodPicker } from "./PeriodPicker";
import { SeedPacket } from "./SeedPacket";
import { ProduceDetail } from "./ProduceDetail";
import { useTastings, type Tastings } from "./useTastings";

type Filter = "all" | ProduceCategory;

type Props = {
  items: ProduceItem[];
  categories: ProduceCategory[];
  // Computed by the server render in the region's zone. See the effect below for why it can lag.
  initialMonth: number;
  timeZone: string;
  regionName: string;
  // The Tried stamp's rough ring. Only this one path crosses to the client: rough.js stays on the
  // server (see sketch.ts), and the other sketch paths are not drawn on this page.
  ring: string;
};

// "this fall", "this month", "in spring", "in October": the real season or month reads as "this".
function whenLabel(view: View, nowMonth: number): string {
  if (view.month !== null) {
    return view.month === nowMonth ? "this month" : `in ${MONTH_NAMES[view.month]}`;
  }
  const label = SEASONS[view.season].label.toLowerCase();
  return view.season === seasonOf(nowMonth) ? `this ${label}` : `in ${label}`;
}

// "You've tried 7 of the 31 things in season this fall." Counts the whole region for the period
// on show, ignoring the category chip, and always against this year's tastings.
function basketLine(
  tracking: Tastings,
  items: readonly ProduceItem[],
  period: Period,
  when: string
): string {
  if (tracking.status === "error") {
    return "Couldn't load what you've tried. Refresh the page to try again.";
  }
  // A non-breaking space holds the line's height while the read is out, so the groups below do
  // not jump when the sentence arrives.
  if (tracking.status !== "ready") return "\u00a0";
  const { tried, total } = basketCount(items, period, tracking.tastings);
  if (total === 0) return "\u00a0";
  return `You've tried ${tried} of the ${total} ${total === 1 ? "thing" : "things"} in season ${when}.`;
}

function emptyMessage({
  searching,
  query,
  filterLabel,
  when,
  outCount,
}: {
  searching: boolean;
  query: string;
  filterLabel: string | null;
  when: string;
  outCount: number;
}): string {
  const what = filterLabel ? filterLabel.toLowerCase() : null;
  if (!searching) {
    return `${what ? `No ${what}` : "Nothing"} in season ${when}. Try another season or month.`;
  }
  const q = `\u201c${query.trim()}\u201d`;
  if (outCount > 0) return `No matches for ${q} in season ${when}.`;
  return what ? `No ${what} match ${q}. Try All.` : `Nothing matches ${q}.`;
}

export function ProduceBrowser({
  items,
  categories,
  initialMonth,
  timeZone,
  regionName,
  ring,
}: Props) {
  // Initialised from the server's prop, never from the browser clock: the first client render has
  // to produce the same HTML the server did, or React reports a hydration mismatch.
  // Opens on the whole current season: the month is the drill-down underneath it.
  const [view, setView] = useState<View>({ season: seasonOf(initialMonth), month: null });
  const [nowMonth, setNowMonth] = useState(initialMonth);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  // A ref, not state: whether the visitor has scrubbed never affects what renders, only whether
  // the effect may move the scrubber, so changing it should not re-render.
  const touched = useRef(false);
  // Called once, here, and handed down: one read and one optimistic state for cards and dialog.
  const tracking = useTastings(timeZone);

  // ISR serves a stale page to the first visitor after it expires, so a page last built on the
  // 30th can arrive on the 1st showing last month. Effects run only after hydration, so
  // correcting here cannot cause a mismatch. A visitor who has already scrubbed keeps their pick.
  useEffect(() => {
    const now = currentMonth(timeZone, new Date());
    if (now === initialMonth) return;
    setNowMonth(now);
    if (!touched.current) setView({ season: seasonOf(now), month: null });
  }, [timeZone, initialMonth]);

  const pickSeason = (season: SeasonId) => {
    touched.current = true;
    setView({ season, month: null });
  };
  const pickMonth = (month: number | null) => {
    touched.current = true;
    setView((v) => ({ season: v.season, month }));
  };
  const nowSeason = seasonOf(nowMonth);

  const period = useMemo(() => periodOf(view), [view]);
  const when = whenLabel(view, nowMonth);
  const showingNow = view.season === nowSeason && view.month === null;

  const searching = query.trim() !== "";

  // Group once per period/filter/query change rather than on every render (opening the dialog
  // re-renders this component too). A search also collects its out-of-season matches, which
  // without a search are never shown.
  const { groups, outOfSeason } = useMemo(() => {
    const byGroup = new Map<GroupId, ProduceItem[]>(GROUP_IDS.map((g) => [g, []]));
    const out: ProduceItem[] = [];
    for (const item of items) {
      if (filter !== "all" && item.category !== filter) continue;
      if (!matchesQuery(item, query)) continue;
      const group = groupForPeriod(item.season, period);
      if (group) byGroup.get(group)!.push(item);
      else if (searching) out.push(item);
    }
    return {
      groups: GROUP_IDS.map((id) => ({ id, items: byGroup.get(id)! })).filter(
        (g) => g.items.length
      ),
      outOfSeason: out,
    };
  }, [items, filter, query, searching, period]);

  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const open = openSlug ? items.find((i) => i.slug === openSlug) : undefined;
  const filterLabel = filter === "all" ? null : CATEGORY_LABELS[filter];

  return (
    <>
      {/* The whole control panel is two lines of type: when, then what. The legend for the
          season strips lives in the detail dialog, where the strip is large enough to need one. */}
      <section aria-label="Season and filters" className="produce-controls">
        <PeriodPicker view={view} nowMonth={nowMonth} onSeason={pickSeason} onMonth={pickMonth} />
        <div className="produce-filters">
          <ul className="produce-tabs" aria-label="Show">
            {(["all", ...categories] as Filter[]).map((c) => (
              <li key={c}>
                <button
                  type="button"
                  className="produce-tab"
                  aria-pressed={filter === c}
                  onClick={() => setFilter(c)}
                >
                  {c === "all" ? "All" : CATEGORY_LABELS[c]}
                </button>
              </li>
            ))}
          </ul>
          {/* Searches past the season: a match that is out of season for the period on show lists
              under the groups, dimmed but still openable, rather than vanishing. */}
          <input
            type="search"
            className="produce-search"
            aria-label="Search produce"
            placeholder="Find…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {/* Sighted readers see the result in the group counts; this says it once for a screen
            reader after each change. */}
        <p className="sr-only" aria-live="polite">
          {searching ? `Matches for \u201c${query.trim()}\u201d` : (filterLabel ?? "Everything")} in
          season {when}: {total}
        </p>
      </section>

      {/* Both halves are in the static HTML for every visitor. The pre-paint data-authed flag and
          the data-hide-* rules in globals.css drop the one that does not apply, so neither
          flashes. */}
      <section aria-label="Your basket" className="produce-basket">
        <p data-hide-anon="">{basketLine(tracking, items, period, when)}</p>
        <p data-hide-authed="">Sign in to keep track of what you&apos;ve eaten this year.</p>
        <div className="produce-account">
          <MenuItem href="/account" data-hide-anon="">
            Account
          </MenuItem>
          <AuthButton />
        </div>
      </section>

      {groups.length === 0 ? (
        <p className="produce-empty">
          {emptyMessage({ searching, query, filterLabel, when, outCount: outOfSeason.length })}
        </p>
      ) : (
        groups.map((group) => (
          <section key={group.id} aria-labelledby={`group-${group.id}`} className="produce-group">
            <h2 id={`group-${group.id}`} className="produce-group-heading">
              {GROUP_LABELS[group.id]}
              <span className="produce-group-count">{group.items.length}</span>
            </h2>
            <ul className="produce-grid">
              {group.items.map((item) => (
                <li key={item.slug}>
                  <SeedPacket
                    item={item}
                    period={period}
                    // A single month has no need of the note: its groups already say it.
                    note={
                      period.length > 1
                        ? runNote(item.season, period, showingNow ? nowMonth : null)
                        : null
                    }
                    ring={ring}
                    tried={tracking.tastings.has(item.slug)}
                    onOpen={setOpenSlug}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {outOfSeason.length > 0 && (
        <section aria-labelledby="group-out" className="produce-group produce-group--out">
          <h2 id="group-out" className="produce-group-heading">
            Not in season {when}
            <span className="produce-group-count">{outOfSeason.length}</span>
          </h2>
          <ul className="produce-grid">
            {outOfSeason.map((item) => (
              <li key={item.slug}>
                <SeedPacket
                  item={item}
                  period={period}
                  note={null}
                  ring={ring}
                  tried={tracking.tastings.has(item.slug)}
                  onOpen={setOpenSlug}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Mounted only while open: ModalShell's chrome runs on mount and cleans up on unmount. */}
      {open && (
        <ProduceDetail
          item={open}
          period={period}
          regionName={regionName}
          ring={ring}
          tracking={tracking}
          onClose={() => {
            // A failed write's message belongs to the dialog it happened in.
            tracking.clearError();
            setOpenSlug(null);
          }}
        />
      )}
    </>
  );
}
