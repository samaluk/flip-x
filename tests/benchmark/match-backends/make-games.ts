/** Writes the seeded games that every run plays. Needs no server: `bun make-games.ts`. */
import { writeFileSync } from "node:fs";
import path from "node:path";

import { MatchTable } from "@/tests/builders/match-table";
import { seededRandom } from "@/tests/fixtures/seeded-matches/random";
import { actionCard, modifierCard, numberCard } from "@/tests/builders/cards";
import type { Card } from "@/game/logic/card-types";

import { canonical } from "./canonical.mjs";

const GAMES = 40;
const MAX_ROUNDS = 12;
const PLAYERS = ["Ada", "Sam"];

function officialDeck(): Card[] {
  const cards: Card[] = [numberCard("n-0", 0)];
  for (let value = 1; value <= 12; value += 1) {
    for (let copy = 0; copy < value; copy += 1) cards.push(numberCard(`n-${value}-${copy}`, value));
  }
  for (const value of [2, 4, 6, 8, 10, "x2"] as const)
    cards.push(modifierCard(`m-${value}`, value));
  for (const kind of ["flip_three", "freeze", "second_chance"] as const) {
    for (let copy = 0; copy < 3; copy += 1) cards.push(actionCard(`a-${kind}-${copy}`, kind));
  }
  return cards;
}

function play(seed: number) {
  const random = seededRandom(seed);
  const firstDeck = random.shuffle(officialDeck());
  const table = MatchTable.started(PLAYERS, firstDeck);
  const seatOf = (id: string | null) => table.state.players.findIndex((p) => p.playerId === id);
  const commands: object[] = [];
  const perform = (seat: number, request: any, wire: object) => {
    table.send(PLAYERS[seat]!, { expectedVersion: table.version, ...request });
    commands.push({ seat, round: table.state.currentRoundNumber, ...wire });
  };
  while (table.state.status !== "completed") {
    const { phase, pendingAction, pendingFlip3, activePlayerId } = table.state.round!;
    if (phase === "completed") {
      if (table.state.currentRoundNumber === MAX_ROUNDS) break;
      const drawPile = random.shuffle(officialDeck());
      const request = { type: "START_NEXT_ROUND", deterministicStart: { roundSeed: { drawPile } } };
      perform(0, request, request);
    } else if (pendingAction) {
      const targetPlayerId = random.pick(pendingAction.eligibleTargetIds);
      const seat = seatOf(pendingAction.sourcePlayerId);
      const target = seatOf(targetPlayerId);
      perform(seat, { type: "RESOLVE_ACTION", targetPlayerId }, { type: "RESOLVE_ACTION", target });
    } else {
      const seat = seatOf(activePlayerId);
      const hand = table.state.hands.find((h) => h.playerId === activePlayerId)!;
      const action = pendingFlip3 || hand.pointsAtRisk < 17 ? "hit" : "stay";
      perform(seat, { type: "TAKE_TURN", action }, { type: "TAKE_TURN", action });
    }
  }
  return {
    seed,
    firstDeck,
    commands,
    end: canonical(table.seenBy("Ada")),
    endSam: canonical(table.seenBy("Sam")),
  };
}

if (import.meta.main) {
  const games = Array.from({ length: GAMES }, (_, index) => play(index + 1));
  writeFileSync(path.join(import.meta.dirname, "games.json"), `${JSON.stringify(games)}\n`);
}
