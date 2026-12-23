import {
  createDefaultPlayerRoundState,
  type PlayerRoundState,
  type RoundRuntime,
} from "@/game/logic/round-state";

export type Mutable<T> = { -readonly [Key in keyof T]: T[Key] };
export type MutableStates = Record<string, Mutable<PlayerRoundState>>;

const testPlayers = [
  { playerId: "p1", seatIndex: 0 },
  { playerId: "p2", seatIndex: 1 },
  { playerId: "p3", seatIndex: 2 },
];

export function createRoundRuntime(overrides: Partial<RoundRuntime> = {}): Mutable<RoundRuntime> {
  return {
    phase: "dealing",
    roundNumber: 1,
    dealerSeat: 0,
    drawPile: [],
    discardPile: [],
    openingSeatIndex: 0,
    turnSeatIndex: 0,
    activePlayerId: "p1",
    endedBy: "unknown",
    pendingAction: null,
    pendingFlip3: null,
    setAsideCardIds: [],
    ...overrides,
  };
}

export function createPlayerRoundStates(players = testPlayers): MutableStates {
  return Object.fromEntries(
    players.map(({ playerId }) => [playerId, createDefaultPlayerRoundState(playerId)]),
  );
}

export function createTurnRound(): Mutable<RoundRuntime> {
  return createRoundRuntime({ phase: "player_turns", openingSeatIndex: testPlayers.length });
}

export function createActivePlayerStates(players = testPlayers): MutableStates {
  const playerStates = createPlayerRoundStates(players);
  for (const state of Object.values(playerStates)) state.status = "active";
  return playerStates;
}

export const testPlayers3P = testPlayers;

export const testPlayers2P = testPlayers.slice(0, 2);

export const testPlayers4P = [...testPlayers, { playerId: "p4", seatIndex: 3 }];
