const colors = [
  "cyan",
  "mint",
  "emerald",
  "lime",
  "yellow",
  "amber",
  "orange",
  "coral",
  "rose",
  "pink",
  "fuchsia",
  "purple",
  "violet",
  "indigo",
  "blue",
  "sky",
  "teal",
  "slate",
  "stone",
  "red",
] as const;

export type PlayerColorId = (typeof colors)[number];
export const PLAYER_COLOR_IDS: ReadonlySet<string> = new Set(colors);

export function isPlayerColorId(value: string): value is PlayerColorId {
  return PLAYER_COLOR_IDS.has(value);
}
