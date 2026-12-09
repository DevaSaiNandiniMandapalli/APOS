import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiUnavailableError,
  fetchDevStatus,
  type DevStatus,
} from "./api";

interface DevStatusResult {
  status: DevStatus | null;
  error: string | null;
  loading: boolean;
  refresh: () => void;
  lastUpdated: number | null;
}

/**
 * Polls the local APOS API for real process status.
 * Polling stops while the tab is hidden and resumes on focus.
 */
export function useDevStatus(pollMs = 5000, enabled = true): DevStatusResult {
  const [status, setStatus] = useState<DevStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const inFlight = useRef<AbortController | null>(null);

  const refresh = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    if (!enabled) {
      setStatus(null);
      setError(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    let timer: number | undefined;

    const load = async () => {
      inFlight.current?.abort();
      const controller = new AbortController();
      inFlight.current = controller;
      try {
        const next = await fetchDevStatus(controller.signal);
        if (cancelled) return;
        setStatus(next);
        setError(null);
        setLastUpdated(Date.now());
      } catch (cause) {
        if (cancelled || controller.signal.aborted) return;
        setStatus(null);
        setError(
          cause instanceof ApiUnavailableError
            ? cause.message
            : "Could not read development status.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();

    const schedule = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === "visible") {
        timer = window.setTimeout(async () => {
          await load();
          schedule();
        }, pollMs);
      }
    };
    schedule();

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void load();
        schedule();
      } else {
        window.clearTimeout(timer);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      inFlight.current?.abort();
    };
  }, [pollMs, tick, enabled]);

  return { status, error, loading, refresh, lastUpdated };
}
