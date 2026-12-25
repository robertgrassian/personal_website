"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { hasScores, type Flip7Game } from "@/lib/flip7";
import { restartGame, type Flip7Result } from "@/lib/flip7Api";

type Props = {
  game: Flip7Game;
  // An open editor may hold a typed score that is not saved yet.
  editing: boolean;
  run: (write: Promise<Flip7Result>) => Promise<string | null>;
};

/** Start over with the same code and players. Offered whether or not there is a winner, since a
 *  table can finish a game without entering every score. Asks first: the scores go for everyone,
 *  and BackToLastGame can only bring them back until the new game changes. */
export function NewGame({ game, editing, run }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function restart() {
    setSaving(true);
    const message = await run(restartGame(game.code, game.version));
    setError(message);
    if (message === null) setConfirming(false);
    setSaving(false);
  }

  function cancel() {
    setConfirming(false);
    setError(null);
  }

  return (
    <div className="mt-6">
      {confirming ? (
        <>
          <p className="text-sm text-muted">
            Start a new game with the same players? This clears everyone&apos;s scores.
          </p>
          <div className="mt-2 flex gap-2">
            <Button size="none" className="flex-1 px-4 py-3" disabled={saving} onClick={cancel}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="none"
              className="flex-1 px-4 py-3"
              disabled={saving || editing}
              onClick={restart}
            >
              Clear scores
            </Button>
          </div>
        </>
      ) : (
        <Button
          variant={game.winnerId === null ? "secondary" : "primary"}
          size="none"
          className="w-full px-4 py-3"
          disabled={editing || !hasScores(game)}
          onClick={() => setConfirming(true)}
        >
          New game
        </Button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-shelf-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
