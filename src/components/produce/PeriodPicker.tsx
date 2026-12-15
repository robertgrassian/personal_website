import {
  MONTH_ABBR,
  MONTH_NAMES,
  SEASONS,
  SEASON_IDS,
  seasonOf,
  type SeasonId,
  type View,
} from "@/lib/produce/season";

// The page opens on a season; a month is the finer grain underneath it. Stateless: the view lives
// in ProduceBrowser, which also decides what "now" is. Two lists that wrap as one line of type:
// the four seasons, then the open season's three months.
export function PeriodPicker({
  view,
  nowMonth,
  onSeason,
  onMonth,
}: {
  view: View;
  nowMonth: number;
  onSeason: (season: SeasonId) => void;
  // null is the whole season.
  onMonth: (month: number | null) => void;
}) {
  const nowSeason = seasonOf(nowMonth);
  const { label, months } = SEASONS[view.season];

  return (
    <div className="produce-period">
      <ul className="produce-tabs produce-tabs--seasons" aria-label="Season">
        {SEASON_IDS.map((id) => (
          <li key={id}>
            <button
              type="button"
              className="produce-tab"
              aria-pressed={id === view.season}
              // aria-current marks the real season even while another is being viewed.
              aria-current={id === nowSeason ? "date" : undefined}
              onClick={() => onSeason(id)}
            >
              {SEASONS[id].label}
            </button>
          </li>
        ))}
      </ul>

      <ol
        className="produce-tabs produce-tabs--months"
        aria-label={`Months of ${label.toLowerCase()}`}
      >
        <li>
          <button
            type="button"
            className="produce-tab"
            aria-pressed={view.month === null}
            onClick={() => onMonth(null)}
          >
            All {label.toLowerCase()}
          </button>
        </li>
        {months.map((m) => (
          <li key={m}>
            <button
              type="button"
              className="produce-tab"
              aria-pressed={m === view.month}
              aria-label={MONTH_NAMES[m]}
              aria-current={m === nowMonth ? "date" : undefined}
              onClick={() => onMonth(m)}
            >
              {MONTH_ABBR[m]}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
