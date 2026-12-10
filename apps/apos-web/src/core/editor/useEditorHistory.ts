import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * Bounded command/snapshot history for small editor state (overlays, page
 * order). It never stores PDF bytes, so undo/redo cannot duplicate documents.
 */
export interface EditorHistory<T> {
  present: T;
  canUndo: boolean;
  canRedo: boolean;
  set: (next: T, record?: boolean) => void;
  /** Derive the next state from the latest snapshot (safe for rapid updates). */
  update: (updater: (prev: T) => T, record?: boolean) => void;
  replace: (next: T) => void;
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  reset: (next: T) => void;
}

function cloneState<T>(value: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function sameState<T>(a: T, b: T): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

export function useEditorHistory<T>(
  initial: T,
  limit = 50,
): EditorHistory<T> {
  const [past, setPast] = useState<T[]>([]);
  const [present, setPresentState] = useState<T>(() => cloneState(initial));
  const [future, setFuture] = useState<T[]>([]);
  // Synchronous mirror of `present`: two updates fired within one React
  // commit window (e.g. rapid keystrokes) must never build on a stale
  // snapshot and silently drop each other's changes.
  const presentRef = useRef<T>(present);

  const commit = useCallback((next: T) => {
    const cloned = cloneState(next);
    presentRef.current = cloned;
    setPresentState(cloned);
  }, []);

  const set = useCallback(
    (next: T, record = true) => {
      const current = presentRef.current;
      if (sameState(current, next)) return;
      if (record) {
        setPast((entries) => [
          ...entries.slice(-(limit - 1)),
          cloneState(current),
        ]);
        setFuture([]);
      }
      commit(next);
    },
    [commit, limit],
  );

  const update = useCallback(
    (updater: (prev: T) => T, record = true) => {
      set(updater(presentRef.current), record);
    },
    [set],
  );

  const replace = useCallback((next: T) => {
    commit(next);
  }, [commit]);

  const pushHistory = useCallback(() => {
    setPast((entries) => [
      ...entries.slice(-(limit - 1)),
      cloneState(presentRef.current),
    ]);
    setFuture([]);
  }, [limit]);

  const undo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast(past.slice(0, -1));
    setFuture((entries) => [cloneState(presentRef.current), ...entries].slice(0, limit));
    commit(previous);
  }, [past, commit, limit]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setPast((entries) => [
      ...entries.slice(-(limit - 1)),
      cloneState(presentRef.current),
    ]);
    setFuture(future.slice(1));
    commit(next);
  }, [future, commit, limit]);

  const reset = useCallback((next: T) => {
    setPast([]);
    setFuture([]);
    commit(next);
  }, [commit]);

  return useMemo(
    () => ({
      present,
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      set,
      update,
      replace,
      pushHistory,
      undo,
      redo,
      reset,
    }),
    [present, past.length, future.length, set, update, replace, pushHistory, undo, redo, reset],
  );
}

export function useUnsavedChangesWarning(dirty: boolean): void {
  useEffect(() => {
    if (!dirty || typeof window === "undefined") return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
}
