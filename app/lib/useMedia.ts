"use client";
import { useSyncExternalStore } from "react";

/** Liefert, ob eine CSS-Media-Query zutrifft (auf dem Server immer `serverWert`). */
export function useMedia(query: string, serverWert = false): boolean {
  return useSyncExternalStore(
    (melden) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", melden);
      return () => m.removeEventListener("change", melden);
    },
    () => window.matchMedia(query).matches,
    () => serverWert,
  );
}
