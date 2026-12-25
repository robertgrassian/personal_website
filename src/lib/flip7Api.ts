// API client for the Flip 7 scoreboard, called from the browser.
//
// Writes go straight to the API rather than through a Server Action. The two things an action is
// for here, turning the session cookie into a token and calling revalidateTag, do not apply: there
// is no sign-in and nothing is cached. Skipping it also saves a hop on every save.
import { API_PREFIX } from "./apiPrefix";
import type { Flip7Game } from "./flip7";

export type Flip7Result =
  | { ok: true; game: Flip7Game }
  | { ok: false; status: number; message: string };

const TIMEOUT_MS = 10_000;

async function call(path: string, method: string, body?: object): Promise<Flip7Result> {
  try {
    const res = await fetch(`${API_PREFIX}/flip7/games${path}`, {
      method,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(body && {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
    if (res.ok) return { ok: true, game: (await res.json()) as Flip7Game };
    const detail: unknown = (await res.json().catch(() => null))?.detail;
    return {
      ok: false,
      status: res.status,
      // FastAPI's own validation errors put an array here, which is not worth showing.
      message: typeof detail === "string" ? detail : "Something went wrong. Try again.",
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Couldn't reach the server. Check your connection and try again.",
    };
  }
}

const playerPath = (code: string, playerId: number) => `/${code}/players/${playerId}`;

export const createGame = () => call("", "POST");
export const readGame = (code: string) => call(`/${code}`, "GET");
export const addPlayer = (code: string, name: string) => call(`/${code}/players`, "POST", { name });
export const removePlayer = (code: string, playerId: number) =>
  call(playerPath(code, playerId), "DELETE");
export const setScore = (code: string, playerId: number, round: number, points: number) =>
  call(`${playerPath(code, playerId)}/scores/${round}`, "PUT", { points });
export const clearScore = (code: string, playerId: number, round: number) =>
  call(`${playerPath(code, playerId)}/scores/${round}`, "DELETE");
// `version` is the one on screen. The API refuses an older one.
export const restartGame = (code: string, version: number) =>
  call(`/${code}/restart`, "POST", { version });
export const undoRestart = (code: string) => call(`/${code}/undo-restart`, "POST");
export const bustRest = (code: string, round: number) =>
  call(`/${code}/rounds/${round}/bust-rest`, "POST");
