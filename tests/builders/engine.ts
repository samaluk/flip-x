import { Effect } from "effect";

import {
  type CommandRejected,
  type EngineCommand,
  type EngineOutcome,
  type EnginePosition,
  executeCommand,
} from "@/game/engine/engine";
import type { Card } from "@/game/logic/card-types";
import type { PlayerRoundState, RoundRuntime } from "@/game/logic/round-state";

export type SeatedPlayer = { playerId: string; seatIndex: number; totalScore?: number };

export function enginePosition(
  players: SeatedPlayer[],
  overrides: Partial<Omit<EnginePosition, "match">> & { match?: Partial<EnginePosition["match"]> },
): EnginePosition {
  return {
    players: players.map((player) => ({ totalScore: 0, ...player })),
    viewerPlayerId: "p1",
    playerStates: {},
    round: null,
    ...overrides,
    match: {
      status: "in_progress",
      hostPlayerId: "p1",
      winnerPlayerId: null,
      dealerSeat: 0,
      currentRoundNumber: 1,
      targetScore: 200,
      maxNumberCardValue: 12,
      ...overrides.match,
    },
  };
}

export function accept(position: EnginePosition, command: EngineCommand): EngineOutcome {
  return Effect.runSync(executeCommand(position, command));
}

export function rejectionOf(
  position: EnginePosition,
  command: EngineCommand,
): CommandRejected["reason"] {
  return Effect.runSync(Effect.flip(executeCommand(position, command))).reason;
}

export function dealRound(players: SeatedPlayer[], drawPile: readonly Card[], dealerSeat = 0) {
  return accept(enginePosition(players, { match: { status: "setup", dealerSeat } }), {
    type: "START_MATCH",
    drawPile,
  });
}

export function takeTurn(
  players: SeatedPlayer[],
  round: RoundRuntime,
  playerStates: Record<string, PlayerRoundState>,
  playerId: string,
  action: "hit" | "stay",
) {
  return accept(enginePosition(players, { round, playerStates, viewerPlayerId: playerId }), {
    type: "TAKE_TURN",
    action,
  });
}

export function resolveAction(
  players: SeatedPlayer[],
  round: RoundRuntime,
  playerStates: Record<string, PlayerRoundState>,
  targetPlayerId: string,
) {
  const viewerPlayerId = round.pendingAction?.sourcePlayerId ?? null;
  return accept(enginePosition(players, { round, playerStates, viewerPlayerId }), {
    type: "RESOLVE_ACTION",
    targetPlayerId,
  });
}
