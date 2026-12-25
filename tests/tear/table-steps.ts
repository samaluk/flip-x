import type { CardFace } from "@/tests/builders/cards";

/** The steps of a trial or trace. This module loads nothing, so every runner can share it. */
export type PlayerName = "ada" | "sam" | "kim";
export type PlayerAction =
  | { do: "open"; matchId: string }
  | { do: "click"; control: string }
  | { do: "paint" }
  /** What the browser reports when the network, or the player, comes back. */
  | { do: "return"; event: "online" | "visibilitychange" };

export type ServiceAnswer = { kind: "respond" | "send"; text?: string } | { kind: "end" | "cut" };

export type EnvStep =
  | { kind: "hold" | "release"; link: string }
  | { kind: "cut"; between: [string, string] }
  | { kind: "advance"; by: { ms: number } }
  | { kind: "evict"; node: string }
  | { kind: "restart"; host: string };
export type HttpStep = { method: "POST"; path: string; body: Record<string, unknown> };
/** Drops every room from memory and keeps its sockets, as hibernation does. */
export type HibernateStep = { kind: "reset-isolate"; isolate: "MatchRoom" };
export type DealStep = {
  method: "POST";
  path: string;
  deal: { sessionId: string; cards: CardFace[] };
};

export type TableStep =
  | Partial<Record<PlayerName, PlayerAction>>
  | { env: EnvStep }
  | { worker: HttpStep | DealStep | HibernateStep }
  /** On workerd, `onceArrived` first waits for another call, which Tear always sees in time. */
  | { analytics: { call: string; part: ServiceAnswer; onceArrived?: number } };

/** Follows the generated cards, so that a deck never runs out in the first rounds. */
export const FILLER: CardFace[] = [4, 5, 6, 7, 8, 9, 10, 11, 12, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export const sessionOf = (player: string) => `session-${player}`;
