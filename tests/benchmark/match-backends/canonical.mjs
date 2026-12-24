import { createHash } from "node:crypto";

/** The table without what differs between backends, so that end states can be compared. */
export function canonical(snapshot) {
  const names = new Map(snapshot.players.map((p) => [p.playerId, p.displayName]));
  const skipped = new Set(["matchId", "lobbyCode", "isOnline", "optimisticTurn"]);
  const text = JSON.stringify(snapshot, (key, value) => {
    if (skipped.has(key)) return undefined;
    if (typeof value === "string") return names.get(value) ?? value;
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1)));
  });
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}
