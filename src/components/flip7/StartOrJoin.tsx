"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { CODE_LENGTH, gamePath, normalizeCode } from "@/lib/flip7";
import { createGame } from "@/lib/flip7Api";
import { fieldClass } from "./styles";

export function StartOrJoin() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setStarting(true);
    setError(null);
    const result = await createGame();
    if (result.ok) {
      // Left disabled on purpose: the button goes away with the page.
      router.push(gamePath(result.game.code));
      return;
    }
    setError(result.message);
    setStarting(false);
  }

  function join(event: FormEvent) {
    event.preventDefault();
    if (code.length === CODE_LENGTH) router.push(gamePath(code));
  }

  return (
    <div className="mt-8 space-y-8">
      <Button
        variant="primary"
        size="none"
        className="w-full py-3"
        onClick={start}
        disabled={starting}
      >
        {starting ? "Starting…" : "New game"}
      </Button>

      <form onSubmit={join}>
        <label htmlFor="flip7-code" className="text-sm text-muted">
          Or join with a code
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="flip7-code"
            value={code}
            // Not maxLength, which would cut off a pasted code that has a space in front of it.
            onChange={(e) => setCode(normalizeCode(e.target.value))}
            placeholder="ABCD"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className={`${fieldClass} min-w-0 flex-1 font-mono text-xl tracking-[0.3em]`}
          />
          <Button type="submit" size="none" className="px-6" disabled={code.length !== CODE_LENGTH}>
            Join
          </Button>
        </div>
      </form>

      {error && (
        <p role="alert" className="text-sm text-shelf-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
