import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * Bounded command/snapshot history for small editor state (overlays, page
 * order). It never stores PDF bytes, so undo/redo cannot duplicate documents.
 */
export interface EditorHistory<T> {
  present: T;
  canUndo: boolean;
  canRedo: boolean;
  set: (next: T, record?: boolean) => void;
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
  const [present, setPresent] = useState<T>(() => cloneState(initial));
  const [future, setFuture] = useState<T[]>([]);

  const set = useCallback(
    (next: T, record = true) => {
      if (sameState(present, next)) return;
      if (record) {
        setPast((entries) => [
          ...entries.slice(-(limit - 1)),
          cloneState(present),
        ]);
        setFuture([]);
      }
      setPresent(cloneState(next));
    },
    [present, limit],
  );

  const replace = useCallback((next: T) => {
    setPresent(cloneState(next));
  }, []);

  const pushHistory = useCallback(() => {
    setPast((entries) => [
      ...entries.slice(-(limit - 1)),
      cloneState(present),
    ]);
    setFuture([]);
  }, [present, limit]);

  const undo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast(past.slice(0, -1));
    setFuture((entries) => [cloneState(present), ...entries].slice(0, limit));
    setPresent(cloneState(previous));
  }, [past, present, limit]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setPast((entries) => [
      ...entries.slice(-(limit - 1)),
      cloneState(present),
    ]);
    setFuture(future.slice(1));
    setPresent(cloneState(next));
  }, [future, present, limit]);

  const reset = useCallback((next: T) => {
    setPast([]);
    setFuture([]);
    setPresent(cloneState(next));
  }, []);

  return useMemo(
    () => ({
      present,
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      set,
      replace,
      pushHistory,
      undo,
      redo,
      reset,
    }),
    [present, past.length, future.length, set, replace, pushHistory, undo, redo, reset],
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
