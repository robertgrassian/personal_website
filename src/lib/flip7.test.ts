import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canBustRest,
  displayOrder,
  hasScores,
  isCode,
  normalizeCode,
  scrollToReveal,
  waitingText,
  type Flip7Game,
  type Flip7Player,
} from "./flip7.ts";

const player = (id: number, name: string, total: number): Flip7Player => ({
  id,
  name,
  place: 1,
  total,
  scores: [total],
});
const PLAYERS = [player(3, "Cat", 50), player(1, "Alice", 30), player(2, "Bob", 30)];
const game = (waitingOn: number[], players = PLAYERS): Flip7Game => ({
  code: "BCDF",
  version: 1,
  round: 2,
  waitingOn,
  winnerId: null,
  canUndoRestart: false,
  players,
});
const ids = (players: Flip7Player[]) => players.map((p) => p.id);

test("normalizeCode keeps four letters, uppercased", () => {
  assert.equal(normalizeCode(" bc-d1fgh"), "BCDF");
  assert.equal(isCode("bcdf"), true);
  assert.equal(isCode("bcd"), false);
  assert.equal(isCode("bcd1"), false);
});

test("displayOrder holds rows still while editing, with new players last", () => {
  assert.deepEqual(ids(displayOrder(PLAYERS, null)), [3, 1, 2]);
  assert.deepEqual(ids(displayOrder(PLAYERS, [1, 2])), [1, 2, 3]);
});

test("waitingText names a few players and counts many", () => {
  assert.equal(waitingText(game([])), "");
  assert.equal(waitingText(game([1])), "Waiting on Alice");
  assert.equal(waitingText(game([1, 2])), "Waiting on Alice and Bob");
  assert.equal(waitingText(game([1, 2, 3])), "Waiting on everyone");
  const many = [1, 2, 3, 4, 5].map((i) => player(i, `P${i}`, 0));
  assert.equal(waitingText(game([1, 2, 3, 4], many)), "Waiting on 4 players");
});

test("canBustRest needs one score in the round and someone still to enter", () => {
  const scored = (id: number, scores: (number | null)[]) => ({
    ...player(id, `P${id}`, 0),
    scores,
  });
  // game() is in round 2.
  assert.equal(canBustRest(game([1, 2], [scored(1, [5]), scored(2, [5])])), false);
  assert.equal(canBustRest(game([1], [scored(1, [5, null]), scored(2, [5, 30])])), true);
  // A bust is a score too.
  assert.equal(canBustRest(game([1], [scored(1, [5, null]), scored(2, [5, 0])])), true);
  assert.equal(canBustRest(game([], [scored(1, [5, 1]), scored(2, [5, 30])])), false);
});

test("hasScores is false until the first score, and a bust counts", () => {
  const unscored = { ...player(1, "Alice", 0), scores: [] };
  assert.equal(hasScores(game([], [])), false);
  assert.equal(hasScores(game([1], [unscored])), false);
  assert.equal(hasScores(game([], [player(1, "Alice", 0)])), true);
});

test("scrollToReveal centres a covered box and leaves a visible one alone", () => {
  const band = { top: 64, bottom: 364 };
  assert.equal(scrollToReveal({ top: 100, bottom: 200 }, band), 0);
  // 100 tall in a 300 band: 100 of room above it, so its top should land at 164.
  assert.equal(scrollToReveal({ top: 500, bottom: 600 }, band), 336);
  assert.equal(scrollToReveal({ top: 0, bottom: 100 }, band), -164);
  // Too tall to fit: its top goes to the top of the band.
  assert.equal(scrollToReveal({ top: 300, bottom: 700 }, band), 236);
});
