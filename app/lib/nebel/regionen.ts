import type { RegionId } from "./typen";

// Regionen der Nebel-Vorschau. Höhen und Radien sind Annahmen und lassen sich hier anpassen.
export type RegionDef = {
  id: RegionId;
  name: string;
  lat: number;
  lng: number;
  tal: number; // typische Höhe von Tal/Landeplatz, m ü. M.
  startMin: number; // tiefste gängige Starthöhe in der Region (Annahme), m ü. M.
  radiusKm: number; // Umkreis für Messstationen und Kartenzone
};

export const REGIONEN: RegionDef[] = [
  { id: "thun", name: "Thun", lat: 46.758, lng: 7.628, tal: 560, startMin: 1100, radiusKm: 9 },
  { id: "interlaken", name: "Interlaken", lat: 46.686, lng: 7.863, tal: 570, startMin: 1150, radiusKm: 9 },
  { id: "simmental", name: "Simmental", lat: 46.555, lng: 7.373, tal: 950, startMin: 1500, radiusKm: 12 },
  { id: "lauterbrunnental", name: "Lauterbrunnental", lat: 46.594, lng: 7.907, tal: 800, startMin: 1650, radiusKm: 7 },
  { id: "grindelwald", name: "Grindelwald", lat: 46.624, lng: 8.041, tal: 1035, startMin: 1400, radiusKm: 8 },
];

export const regionDef = (id: RegionId) => REGIONEN.find((r) => r.id === id) as RegionDef;

export function distanzKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}
