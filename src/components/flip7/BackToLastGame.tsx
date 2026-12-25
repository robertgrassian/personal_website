"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { undoRestart, type Flip7Result } from "@/lib/flip7Api";

type Props = {
  code: string;
  // An open editor may hold a typed score that is not saved yet.
  editing: boolean;
  run: (write: Promise<Flip7Result>) => Promise<string | null>;
};

/** Undo a new game started by mistake. Rendered only while canUndoRestart. No confirmation: the
 *  new game is still empty, so there is nothing to lose. */
export function BackToLastGame({ code, editing, run }: Props) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function goBack() {
    setSaving(true);
    setError(await run(undoRestart(code)));
    setSaving(false);
  }

  return (
    <div className="mt-6">
      <Button
        size="none"
        className="w-full px-4 py-3"
        disabled={saving || editing}
        onClick={goBack}
      >
        Back to last game
      </Button>
      <p className="mt-2 text-sm text-muted">
        Brings the old scores back. Available until someone enters a score or changes the players.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-shelf-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
