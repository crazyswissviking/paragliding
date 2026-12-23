"use client";
// Sprache für Client-Komponenten: Der Server liest sie aus dem Cookie und gibt sie hier hinein.
import { createContext, useCallback, useContext, type ReactNode } from "react";
import { STANDARD, type Sprache } from "./sprachen";
import { uebersetze, type TextSchluessel } from "./uebersetzen";

const Kontext = createContext<Sprache>(STANDARD);

export function SprachProvider({ sprache, children }: { sprache: Sprache; children: ReactNode }) {
  return <Kontext.Provider value={sprache}>{children}</Kontext.Provider>;
}

export function useSprache(): Sprache {
  return useContext(Kontext);
}

export function useT() {
  const sprache = useContext(Kontext);
  const t = useCallback((schluessel: TextSchluessel, werte?: Record<string, string | number>) => uebersetze(sprache, schluessel, werte), [sprache]);
  return { sprache, t };
}
