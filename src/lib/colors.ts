/**
 * Diagrammfarben. Eine Farbe gehört fest zu einer Messgrösse, nie zu einem Rang.
 * Die Kombinationen wurden auf der Kartenfläche #1c1c1e auf Kontrast und
 * Farbfehlsichtigkeit geprüft (Aktivitäten: blau/orange/aqua, Schlaf: Violett-Rampe).
 */
export const COLORS = {
  heart: "#f06a6b",
  hrv: "#00a888",
  steps: "#338ced",
  sleep: "#9887ef",
  active: "#e76624",
  neutral: "#8b8b94",
  grid: "#3a3a3c",
  axis: "#a6a6ad",
  surface: "#1c1c1e",
} as const;

export const CATEGORY_COLORS = {
  run: "#338ced",
  bike: "#e76624",
  swim: "#00a888",
  other: "#8b8b94",
} as const;

export const STAGE_COLORS = {
  DEEP: "#6a53d6",
  LIGHT: "#9a89f0",
  REM: "#d0c8fa",
  AWAKE: "#e76624",
  ASLEEP: "#9a89f0",
  RESTLESS: "#e76624",
} as const;
