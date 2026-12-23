"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { MAX_NAME_LENGTH } from "@/lib/flip7";
import { addPlayer, type Flip7Result } from "@/lib/flip7Api";
import { fieldClass } from "./styles";

type Props = {
  code: string;
  run: (write: Promise<Flip7Result>) => Promise<string | null>;
};

export function AddPlayer({ code, run }: Props) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (name.trim() === "" || saving) return;
    setSaving(true);
    const message = await run(addPlayer(code, name));
    setError(message);
    if (message === null) setName("");
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className="mt-6">
      <div className="flex gap-2">
        <input
          aria-label="Player name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={MAX_NAME_LENGTH}
          placeholder="Add a player"
          autoComplete="off"
          className={`${fieldClass} min-w-0 flex-1`}
        />
        <Button type="submit" size="none" className="px-5" disabled={saving || name.trim() === ""}>
          Add
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-shelf-danger-text">
          {error}
        </p>
      )}
    </form>
  );
}
