"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { MAX_ROUND_SCORE, type Flip7Player } from "@/lib/flip7";
import { clearScore, removePlayer, setScore, type Flip7Result } from "@/lib/flip7Api";
import { fieldClass } from "./styles";
import { useRevealAboveKeyboard } from "./useRevealAboveKeyboard";

type Props = {
  code: string;
  player: Flip7Player;
  round: number;
  run: (write: Promise<Flip7Result>) => Promise<string | null>;
  onClose: () => void;
};

/** Enter, correct or clear one player's score for one round, in place under their row. */
export function ScoreEditor({ code, player, round, run, onClose }: Props) {
  const existing = player.scores[round - 1] ?? null;
  // Read once, on mount: a poll must not overwrite what is being typed.
  const [value, setValue] = useState(existing === null ? "" : String(existing));
  const [saving, setSaving] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  useRevealAboveKeyboard(formRef);

  async function send(write: Promise<Flip7Result>) {
    setSaving(true);
    setError(null);
    const message = await run(write);
    if (message === null) {
      onClose();
      return;
    }
    setError(message);
    setSaving(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (value === "" || saving) return;
    const points = Number(value);
    if (points > MAX_ROUND_SCORE) {
      setError(`The most a round can score is ${MAX_ROUND_SCORE}.`);
      return;
    }
    void send(setScore(code, player.id, round, points));
  }

  const inputId = `flip7-score-${player.id}`;
  return (
    <form
      ref={formRef}
      onSubmit={submit}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="mt-3 rounded-md bg-shelf-input p-3"
    >
      <label htmlFor={inputId} className="text-sm text-muted">
        {player.name}, round {round}
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id={inputId}
          // Mounted by a tap, so iOS accepts the focus and opens the keyboard.
          autoFocus
          onFocus={(e) => e.target.select()}
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, "").slice(0, 3))}
          // Not type="number", which accepts "e" and "-" and changes value on scroll.
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          className={`${fieldClass} w-20 min-w-0 flex-1 tabular-nums`}
        />
        <Button
          size="none"
          className="px-4"
          disabled={saving}
          onClick={() => send(setScore(code, player.id, round, 0))}
        >
          Bust
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="none"
          className="px-5"
          disabled={saving || value === ""}
        >
          Save
        </Button>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-sm text-shelf-danger-text">
          {error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Button variant="ghost" size="md" className="py-1" onClick={onClose}>
          Cancel
        </Button>
        {existing !== null && (
          <Button
            variant="ghost"
            size="md"
            className="py-1"
            disabled={saving}
            onClick={() => send(clearScore(code, player.id, round))}
          >
            Clear score
          </Button>
        )}
        {confirmingRemove ? (
          <Button
            variant="danger"
            className="ml-auto"
            disabled={saving}
            onClick={() => send(removePlayer(code, player.id))}
          >
            Remove {player.name} and all their scores
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="md"
            className="ml-auto py-1"
            onClick={() => setConfirmingRemove(true)}
          >
            Remove player
          </Button>
        )}
      </div>
    </form>
  );
}
