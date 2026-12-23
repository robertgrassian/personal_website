"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Flip7Game } from "@/lib/flip7";
import { readGame, type Flip7Result } from "@/lib/flip7Api";

const POLL_MS = 3_000;
// A tab left open after the game should not keep asking every three seconds.
const IDLE_AFTER_MS = 10 * 60_000;
const IDLE_POLL_MS = 30_000;

/** One game, kept in step with every other phone by polling.
 *
 *  Polling rather than a WebSocket or SSE because the API is a serverless function, which cannot
 *  hold a connection open. It pauses while the tab is hidden and catches up on return. */
export function useFlip7Game(code: string) {
  const [game, setGame] = useState<Flip7Game | null>(null);
  const [missing, setMissing] = useState(false);
  const [offline, setOffline] = useState(false);
  const lastChange = useRef(0);
  const latestVersion = useRef(0);

  const apply = useCallback((result: Flip7Result) => {
    if (result.ok) {
      setOffline(false);
      // Drops a poll that was sent before a save and answered after it, which would briefly put
      // the old score back.
      if (result.game.version <= latestVersion.current) return;
      latestVersion.current = result.game.version;
      lastChange.current = Date.now();
      setGame(result.game);
    }
  }, []);

  const refresh = useCallback(async () => {
    const result = await readGame(code);
    apply(result);
    if (!result.ok) {
      if (result.status === 404) setMissing(true);
      else setOffline(true);
    }
  }, [apply, code]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    lastChange.current = Date.now();

    // Each poll schedules the next once it has answered, so a slow network cannot stack them up
    // the way setInterval would.
    const poll = async () => {
      if (document.hidden) return;
      await refresh();
      if (stopped) return;
      const idle = Date.now() - lastChange.current > IDLE_AFTER_MS;
      clearTimeout(timer);
      timer = setTimeout(poll, idle ? IDLE_POLL_MS : POLL_MS);
    };
    const onVisible = () => {
      clearTimeout(timer);
      void poll();
    };

    void poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  /** Send a write. Resolves to an error message, or null when it was saved. */
  const run = useCallback(
    async (write: Promise<Flip7Result>): Promise<string | null> => {
      const result = await write;
      apply(result);
      if (result.ok) return null;
      // Refused because another phone got there first, or unknown because no answer came back.
      // Either way what is on screen may be out of date.
      void refresh();
      return result.message;
    },
    [apply, refresh]
  );

  return { game, missing, offline, run };
}
