/**
 * Diagrammfarben. Eine Farbe gehört fest zu einer Messgrösse, nie zu einem Rang.
 * Die Kombinationen wurden auf der Kartenfläche #161618 auf Kontrast und
 * Farbfehlsichtigkeit geprüft (Aktivitäten: blau/orange/aqua, Schlaf: Violett-Rampe).
 */
export const COLORS = {
  heart: "#eb6263",
  hrv: "#00a888",
  steps: "#338ced",
  sleep: "#9887ef",
  active: "#e76624",
  neutral: "#8b8b94",
  grid: "#2a2a2e",
  axis: "#a0a0a8",
  surface: "#161618",
} as const;

export const CATEGORY_COLORS = {
  run: "#338ced",
  bike: "#e76624",
  swim: "#00a888",
  other: "#8b8b94",
} as const;

export const STAGE_COLORS = {
  DEEP: "#5a43c4",
  LIGHT: "#8b78ea",
  REM: "#c5bbf8",
  AWAKE: "#e76624",
  ASLEEP: "#8b78ea",
  RESTLESS: "#e76624",
} as const;
