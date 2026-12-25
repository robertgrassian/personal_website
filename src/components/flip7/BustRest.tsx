"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { canBustRest, type Flip7Game } from "@/lib/flip7";
import { bustRest, type Flip7Result } from "@/lib/flip7Api";

type Props = {
  game: Flip7Game;
  // An open editor may hold a typed score that is not saved yet.
  editing: boolean;
  run: (write: Promise<Flip7Result>) => Promise<string | null>;
};

/** Finish the round by busting everyone without a score. Disabled rather than hidden when it does
 *  not apply, so the rows below do not jump after the first score of each round. */
export function BustRest({ game, editing, run }: Props) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function bust() {
    setSaving(true);
    setError(await run(bustRest(game.code, game.round)));
    setSaving(false);
  }

  return (
    <div className="mt-3">
      <Button
        variant="danger"
        size="none"
        className="w-full px-4 py-3"
        disabled={saving || editing || !canBustRest(game)}
        onClick={bust}
      >
        Everyone else busted
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-shelf-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
