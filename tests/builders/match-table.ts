import { Effect, Result } from "effect";

import { createMatch, performRequest, snapshotFor } from "@/game/application/match-room";
import type { Card } from "@/game/logic/card-types";
import type { MatchState } from "@/game/logic/match-state";
import type { MatchRequest } from "@/game/protocol/match-protocol";

const NOBODY_ONLINE: ReadonlySet<string> = new Set();

export const sessionOf = (name: string) => `session-${name}`;

/** A match driven directly, by player name, without a server. */
export class MatchTable {
  constructor(public state: MatchState) {}

  static open(...[host = "Host", ...guests]: string[]) {
    const table = new MatchTable(
      Effect.runSync(
        createMatch({
          matchId: "match-1",
          lobbyCode: "ABCD",
          sessionId: sessionOf(host),
          hostName: host,
        }),
      ),
    );
    for (const guest of guests) {
      table.send(guest, { type: "JOIN", playerName: guest });
    }
    return table;
  }

  static started(names: readonly string[], drawPile?: readonly Card[]) {
    const table = MatchTable.open(...names);
    table.send(names[0]!, {
      type: "START_MATCH",
      expectedVersion: 0,
      ...(drawPile ? { deterministicStart: { roundSeed: { drawPile } } } : {}),
    });
    return table;
  }

  get version() {
    return this.state.version;
  }

  /** Performs the request and returns what the player then sees, or throws the rejection. */
  send(name: string, request: MatchRequest) {
    this.state = Effect.runSync(performRequest(this.state, sessionOf(name), request));
    return this.seenBy(name);
  }

  rejection(name: string, request: MatchRequest) {
    const result = Effect.runSync(
      Effect.result(performRequest(this.state, sessionOf(name), request)),
    );
    return Result.isFailure(result) ? result.failure._tag : null;
  }

  seenBy(name: string) {
    return snapshotFor(this.state, sessionOf(name), NOBODY_ONLINE);
  }

  turn(action: "hit" | "stay") {
    return { type: "TAKE_TURN", expectedVersion: this.version, action } as const;
  }

  nameOf(playerId: string | null) {
    return this.state.players.find((player) => player.playerId === playerId)!.displayName;
  }

  /** Plays the shortest legal moves until the round ends. */
  finishRound() {
    while (this.state.round && this.state.round.phase !== "completed") {
      const { pendingAction, pendingFlip3, activePlayerId } = this.state.round;
      if (pendingAction) {
        this.send(this.nameOf(pendingAction.sourcePlayerId), {
          type: "RESOLVE_ACTION",
          expectedVersion: this.version,
          targetPlayerId: pendingAction.eligibleTargetIds[0]!,
        });
      } else {
        this.send(this.nameOf(activePlayerId), this.turn(pendingFlip3 ? "hit" : "stay"));
      }
    }
  }
}
