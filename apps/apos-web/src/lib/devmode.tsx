import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const STORAGE_KEY = "apos.devMode";

/**
 * Development surfaces (acquired projects, repository inventory, license
 * audit, build status) are hidden from ordinary users. They are enabled by
 * default only in a Vite dev build, or explicitly via the footer toggle.
 */
interface DevModeContextValue {
  devMode: boolean;
  setDevMode: (value: boolean) => void;
  toggle: () => void;
}

const DevModeContext = createContext<DevModeContextValue | null>(null);

function initialDevMode(): boolean {
  // Production builds never expose development surfaces, even if an old
  // localStorage value exists from a preview origin.
  if (!import.meta.env.DEV) return false;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "1") return true;
    if (stored === "0") return false;
  } catch {
    // ignore
  }
  return true;
}

export function DevModeProvider({ children }: { children: ReactNode }) {
  const [devMode, setDevModeState] = useState<boolean>(() => initialDevMode());

  const setDevMode = useCallback((value: boolean) => {
    const next = import.meta.env.DEV ? value : false;
    setDevModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
  }, []);

  const toggle = useCallback(
    () => setDevMode(!devMode),
    [devMode, setDevMode],
  );

  const value = useMemo(
    () => ({ devMode, setDevMode, toggle }),
    [devMode, setDevMode, toggle],
  );

  return (
    <DevModeContext.Provider value={value}>{children}</DevModeContext.Provider>
  );
}

export function useDevMode(): DevModeContextValue {
  const context = useContext(DevModeContext);
  if (!context) {
    throw new Error("useDevMode must be used inside DevModeProvider");
  }
  return context;
}
