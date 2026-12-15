import { chooseProduceState } from "@/app/produce/actions";
import { STATES } from "@/lib/produce/states";
import type { UsState } from "@/lib/produce/types";

// The masthead's place line: "California", with the state switch tucked behind a <details>.
// A Server Component: <details> opens without JavaScript, and a <form> whose action is a Server
// Action posts without it too (React progressive enhancement), so this ships no client code.
export function StateSticker({ state, regionName }: { state: UsState; regionName: string | null }) {
  return (
    <div className="produce-place">
      <span className="produce-place-name">{state.name}</span>
      {/* Only when it says something: a state that is its own region would read "season data
          for California". */}
      {regionName && regionName !== state.name && (
        <span className="produce-place-region">season data for {regionName}</span>
      )}
      <details className="produce-change">
        <summary>change</summary>
        <form action={chooseProduceState} className="produce-change-form">
          <label htmlFor="produce-state" className="sr-only">
            State
          </label>
          <select id="produce-state" name="state" defaultValue={state.code}>
            {STATES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>
          <button type="submit">Go</button>
        </form>
      </details>
    </div>
  );
}
