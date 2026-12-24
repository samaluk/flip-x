import { createHash } from "node:crypto";

import { Effect, Random as EffectRandom, Result } from "effect";

import { performRequest } from "@/game/application/match-room";
import type { Card } from "@/game/logic/card-types";
import type { MatchState } from "@/game/logic/match-state";
import type { MatchRequest } from "@/game/protocol/match-protocol";

import { seededRandom, type Random } from "./random";

export type SeededStep = {
  move: string;
  outcome: string;
  digest: string;
};

export type SeededMatch = {
  seed: number;
  status: string;
  rounds: number;
  steps: SeededStep[];
};

const MAX_STEPS = 400;

function deckCards(maxNumber: number): Card[] {
  const cards: Card[] = [{ id: "n-0", type: "number", label: "0", numberValue: 0 }];
  for (let value = 1; value <= maxNumber; value += 1) {
    for (let copy = 0; copy < value; copy += 1) {
      cards.push({
        id: `n-${value}-${copy}`,
        type: "number",
        label: String(value),
        numberValue: value,
      });
    }
  }
  for (let value = 2; value <= maxNumber - 2; value += 2) {
    cards.push({ id: `m-${value}`, type: "modifier", label: `+${value}`, modifierValue: value });
  }
  cards.push({ id: "m-x2", type: "modifier", label: "x2", modifierValue: "x2" });
  return cards;
}

function actionCards(copies: number): Card[] {
  return (["flip_three", "freeze", "second_chance"] as const).flatMap((actionKind) =>
    Array.from({ length: copies }, (_, copy) => ({
      id: `a-${actionKind}-${copy}`,
      type: "action" as const,
      label: actionKind,
      actionKind,
    })),
  );
}

function stackedDeck(random: Random, maxNumber: number) {
  const copies = random.pick([3, 3, 8, 30]);
  const deck = random.shuffle([...deckCards(maxNumber), ...actionCards(copies)]);
  return random.chance(0.15) ? deck.slice(0, random.below(14)) : deck;
}

const player = (seatIndex: number) => ({
  playerId: `p${seatIndex}`,
  sessionId: `p${seatIndex}`,
  displayName: `Player ${seatIndex}`,
  seatIndex,
  totalScore: 0,
});

function setupMatch(random: Random): MatchState {
  const playerCount = random.chance(0.05) ? 1 : 2 + random.below(6);
  const settings = {
    targetScore: random.pick([30, 60, 120, 200]),
    maxNumberCardValue: random.pick([12, 14, 16, 20]),
  };
  return {
    matchId: "match",
    lobbyCode: "SEED",
    status: "setup",
    version: 0,
    hostPlayerId: "p0",
    winnerPlayerId: null,
    currentRoundNumber: 0,
    dealerSeat: 0,
    ...settings,
    ...(random.chance(0.1) ? { maxNumberCardValue: 12 } : {}),
    players: Array.from({ length: playerCount }, (_, seatIndex) => player(seatIndex)),
    round: null,
    hands: [],
    latestEvent: null,
    completedRounds: [],
  };
}

type GameRequest = Exclude<MatchRequest, { type: "JOIN" | "UPDATE_SETTINGS" }>;
type Move = { viewer: string; request: GameRequest };

function chooseMove(match: MatchState, random: Random): Move {
  const { round } = match;
  const playerIds = match.players.map(({ playerId }) => playerId);
  const expectedVersion = match.version - (random.chance(0.01) ? 1 : 0);
  const drawPile = stackedDeck(random, match.maxNumberCardValue);
  const deterministicStart = { roundSeed: { drawPile } };
  const start: GameRequest = {
    type: match.status === "setup" ? "START_MATCH" : "START_NEXT_ROUND",
    expectedVersion,
    ...(random.chance(0.6) ? {} : { deterministicStart }),
  };

  if (random.chance(0.08)) {
    return {
      viewer: random.pick([...playerIds, "stranger"]),
      request: random.pick<GameRequest>([
        { type: "TAKE_TURN", action: "hit", expectedVersion },
        { type: "TAKE_TURN", action: "stay", expectedVersion },
        {
          type: "RESOLVE_ACTION",
          targetPlayerId: random.pick([...playerIds, "stranger"]),
          expectedVersion,
        },
        { type: "START_MATCH", deterministicStart, expectedVersion },
        start,
      ]),
    };
  }
  if (!round || round.phase === "completed") {
    return { viewer: "p0", request: start };
  }
  if (round.pendingAction) {
    return {
      viewer: round.pendingAction.sourcePlayerId,
      request: {
        type: "RESOLVE_ACTION",
        targetPlayerId: random.chance(0.05)
          ? random.pick(playerIds)
          : random.pick(round.pendingAction.eligibleTargetIds),
        expectedVersion,
      },
    };
  }
  const mustHit = round.pendingFlip3 && random.chance(0.95);
  return {
    viewer: round.activePlayerId ?? "p0",
    request: {
      type: "TAKE_TURN",
      action: mustHit || random.chance(0.75) ? "hit" : "stay",
      expectedVersion,
    },
  };
}

function maybeSeatLatePlayer(match: MatchState, random: Random): MatchState {
  const { players } = match;
  if (players.length >= 9 || !random.chance(players.length === 1 ? 0.3 : 0.01)) return match;
  return { ...match, players: [...players, player(players.length)] };
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  return `{${Object.entries(value)
    .filter(([, entry]) => entry !== undefined)
    .toSorted(([left], [right]) => (left < right ? -1 : 1))
    .map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`)
    .join(",")}}`;
}

function digest(value: unknown) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex").slice(0, 16);
}

function describeMove({ viewer, request }: Move) {
  switch (request.type) {
    case "TAKE_TURN":
      return `${viewer} ${request.action}`;
    case "RESOLVE_ACTION":
      return `${viewer} resolves on ${request.targetPlayerId}`;
    case "START_MATCH":
      return `${viewer} starts match`;
    case "START_NEXT_ROUND":
      return `${viewer} starts next round`;
  }
}

export function playSeededMatch(seed: number): SeededMatch {
  const random = seededRandom(seed);
  let match = setupMatch(random);
  const steps: SeededStep[] = [];

  const isOver = () =>
    match.status === "completed" ||
    steps.filter((step) => step.outcome === "DeckExhausted").length === 3;

  while (steps.length < MAX_STEPS && !isOver()) {
    match = maybeSeatLatePlayer(match, random);
    const move = chooseMove(match, random);
    const entropy = seededRandom(seed * MAX_STEPS + steps.length);
    const result = Effect.runSync(
      Effect.result(performRequest(match, move.viewer, move.request)).pipe(
        Effect.provideService(EffectRandom.Random, {
          nextIntUnsafe: () => entropy.below(2 ** 32),
          nextDoubleUnsafe: entropy.next,
        }),
      ),
    );
    match = Result.getOrElse(result, () => match);
    steps.push({
      move: describeMove(move),
      outcome: Result.isFailure(result) ? result.failure._tag : "accepted",
      digest: digest(match),
    });
  }

  return { seed, status: match.status, rounds: match.round?.roundNumber ?? 0, steps };
}
