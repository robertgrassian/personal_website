import assert from "node:assert/strict";
import { test } from "node:test";
import {
  displayOrder,
  isCode,
  normalizeCode,
  placeOf,
  waitingText,
  type Flip7Game,
  type Flip7Player,
} from "./flip7.ts";

const player = (id: number, name: string, total: number): Flip7Player => ({
  id,
  name,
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
  players,
});
const ids = (players: Flip7Player[]) => players.map((p) => p.id);

test("normalizeCode keeps four letters, uppercased", () => {
  assert.equal(normalizeCode(" bc-d1fgh"), "BCDF");
  assert.equal(isCode("bcdf"), true);
  assert.equal(isCode("bcd"), false);
  assert.equal(isCode("bcd1"), false);
});

test("tied players share a place", () => {
  assert.deepEqual(
    PLAYERS.map((p) => placeOf(p, PLAYERS)),
    [1, 2, 2]
  );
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
