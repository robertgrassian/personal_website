"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { canBustRest, displayOrder, hasScores, waitingText, type Flip7Game } from "@/lib/flip7";
import { AddPlayer } from "./AddPlayer";
import { BackToLastGame } from "./BackToLastGame";
import { BustRest } from "./BustRest";
import { NewGame } from "./NewGame";
import { ScoreEditor } from "./ScoreEditor";
import { ShareButton } from "./ShareButton";
import { useFlip7Game } from "./useFlip7Game";

// `order` is the row order when the editor opened; see displayOrder.
type Editing = { playerId: number; round: number; order: number[] };

export function Scoreboard({ code }: { code: string }) {
  const { game, missing, offline, run } = useFlip7Game(code);
  const [editing, setEditing] = useState<Editing | null>(null);

  if (missing) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">No game {code}</h1>
        <p className="mt-2 text-muted">
          Check the code. Games are deleted after a week without a change.
        </p>
        <Link href="/flip7" className="mt-6 inline-block text-link hover:underline">
          Start or join a game
        </Link>
      </div>
    );
  }

  // A player removed on another phone takes their open editor with them.
  const editorOpen = game?.players.some((p) => p.id === editing?.playerId) ?? false;

  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Game code</p>
          <h1 className="font-mono text-4xl font-semibold tracking-[0.15em]">{code}</h1>
        </div>
        <ShareButton />
      </header>

      {game ? (
        <>
          {/* aria-live announces the change of round to a screen reader without moving focus. */}
          <div aria-live="polite" className="mt-6 border-y border-divider py-3">
            <Status game={game} />
          </div>
          {canBustRest(game) && <BustRest game={game} editing={editorOpen} run={run} />}
          <PlayerList game={game} editing={editing} setEditing={setEditing} run={run} />
          {game.winnerId === null && <AddPlayer code={code} run={run} />}
          {/* A game that can go back has no scores yet, so there is nothing for New game to clear. */}
          {game.canUndoRestart ? (
            <BackToLastGame code={code} editing={editorOpen} run={run} />
          ) : (
            game.players.length > 0 && (
              <NewGame
                // Remounts when another phone starts the new game, which drops an open confirmation.
                key={String(hasScores(game))}
                game={game}
                editing={editorOpen}
                run={run}
              />
            )
          )}
          {/* A keyboard covers the page without lengthening it, so the last player's editor would
              have nowhere to scroll to. Touch only: a mouse means a real keyboard. */}
          {editorOpen && <div aria-hidden className="hidden h-[60vh] pointer-coarse:block" />}
        </>
      ) : (
        !offline && <p className="mt-6 text-muted">Loading…</p>
      )}

      {offline && (
        <p role="status" className="mt-4 text-sm text-shelf-danger-text">
          Can&apos;t reach the server. Retrying…
        </p>
      )}
    </>
  );
}

function Status({ game }: { game: Flip7Game }) {
  const winner = game.players.find((p) => p.id === game.winnerId);
  if (winner) {
    return (
      <p className="font-semibold text-link">
        {winner.name} wins with {winner.total}
      </p>
    );
  }
  return (
    <p className="flex flex-wrap items-baseline justify-between gap-x-4">
      <span className="font-semibold">Round {game.round}</span>
      <span className="text-sm text-muted">
        {game.players.length === 0 ? "Add everyone who is playing" : waitingText(game)}
      </span>
    </p>
  );
}

type PlayerListProps = {
  game: Flip7Game;
  editing: Editing | null;
  setEditing: (editing: Editing | null) => void;
  run: ReturnType<typeof useFlip7Game>["run"];
};

function PlayerList({ game, editing, setEditing, run }: PlayerListProps) {
  const rows = displayOrder(game.players, editing?.order ?? null);
  const edit = (playerId: number, round: number) =>
    setEditing({ playerId, round, order: rows.map((p) => p.id) });

  return (
    <ol className="divide-y divide-divider">
      {rows.map((player) => {
        const open = editing?.playerId === player.id ? editing : null;
        return (
          <li key={player.id} className="py-3">
            <div className="flex items-center gap-3">
              <span className="w-5 shrink-0 text-sm tabular-nums text-subtle">{player.place}</span>
              <span
                className={`min-w-0 flex-1 truncate text-lg ${
                  player.id === game.winnerId ? "font-semibold text-link" : ""
                }`}
              >
                {player.name}
              </span>
              {game.waitingOn.includes(player.id) && !open && (
                <Button
                  aria-label={`Add ${player.name}'s score for round ${game.round}`}
                  className="shrink-0"
                  onClick={() => edit(player.id, game.round)}
                >
                  Add score
                </Button>
              )}
              <span className="w-14 shrink-0 text-right text-2xl font-semibold tabular-nums">
                {player.total}
              </span>
            </div>

            {player.scores.length > 0 && (
              <ul className="ml-6 mt-1 flex flex-wrap gap-1" aria-label="Scores by round">
                {player.scores.map((points, i) => (
                  // The index is the round, so it is a stable identity here.
                  <li key={i}>
                    <Button
                      variant="subtle"
                      size="none"
                      className={`min-w-10 px-2 py-2 text-sm tabular-nums ${
                        open?.round === i + 1 ? "bg-shelf-input text-link" : ""
                      }`}
                      aria-label={`${player.name}, round ${i + 1}: ${points ?? "no score"}. Edit`}
                      onClick={() => edit(player.id, i + 1)}
                    >
                      {points ?? "–"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {open && (
              <ScoreEditor
                // A new key remounts the editor, so another round starts from its own score.
                key={open.round}
                code={game.code}
                player={player}
                round={open.round}
                run={run}
                onClose={() => setEditing(null)}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
