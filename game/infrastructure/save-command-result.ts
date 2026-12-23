import type { Doc, Id } from "../../convex/_generated/dataModel";
import type { MutationCtx } from "../../convex/_generated/server";
import type { GameTransition } from "../application/game-transition";
import type { RoundEvent } from "../logic/events";
import type { PlayerRoundState, RoundRuntime, ScoreBreakdown } from "../logic/round-state";
import {
  serializePlayerRoundState,
  serializePlayerRoundStatePatch,
  serializeRoundEvent,
  serializeRoundRuntime,
} from "./serializers";

export type SaveCommandResultInput = {
  match: Doc<"matches">;
  playerIdMap: Map<string, Id<"players">>;
  transition: GameTransition;
  nowMillis?: number;
};

async function createRound(
  ctx: MutationCtx,
  matchId: Id<"matches">,
  round: RoundRuntime,
  startedAt: number,
  playerIdMap: Map<string, Id<"players">>,
  nowMillis: number,
) {
  return await ctx.db.insert("rounds", {
    matchId,
    roundNumber: round.roundNumber,
    ...serializeRoundRuntime(round, playerIdMap),
    startedAt,
    endedAt: round.phase === "completed" ? nowMillis : undefined,
  });
}

async function persistRoundRuntime(
  ctx: MutationCtx,
  roundId: Id<"rounds">,
  round: RoundRuntime,
  playerIdMap: Map<string, Id<"players">>,
  nowMillis: number,
) {
  await ctx.db.patch(roundId, {
    ...serializeRoundRuntime(round, playerIdMap),
    endedAt: round.phase === "completed" ? nowMillis : undefined,
  });
}

async function persistPlayerStates(
  ctx: MutationCtx,
  roundId: Id<"rounds">,
  playerStates: Record<string, PlayerRoundState>,
  playerIdMap: Map<string, Id<"players">>,
) {
  const stateDocs = await ctx.db
    .query("roundPlayerStates")
    .withIndex("by_round", (query) => query.eq("roundId", roundId))
    .collect();
  const docMap = new Map(stateDocs.map((doc) => [String(doc.playerId), doc]));

  for (const [playerId, playerState] of Object.entries(playerStates)) {
    const existing = docMap.get(playerId);

    if (!existing) {
      await ctx.db.insert(
        "roundPlayerStates",
        serializePlayerRoundState(roundId, playerState, playerIdMap),
      );
      continue;
    }

    await ctx.db.patch(existing._id, serializePlayerRoundStatePatch(playerState));
  }
}

async function persistEvents(
  ctx: MutationCtx,
  roundId: Id<"rounds">,
  events: RoundEvent[],
  playerIdMap: Map<string, Id<"players">>,
  nowMillis: number,
) {
  if (events.length === 0) {
    return;
  }

  const existingEvents = await ctx.db
    .query("roundEvents")
    .withIndex("by_round", (query) => query.eq("roundId", roundId))
    .collect();
  let sequence = existingEvents.length;

  // Event sequence must be assigned sequentially; parallel inserts race on `sequence`.
  for (const event of events) {
    const persistedEvent = serializeRoundEvent(event, playerIdMap);
    sequence += 1;
    await ctx.db.insert("roundEvents", {
      roundId,
      sequence,
      eventType: persistedEvent.eventType,
      actorPlayerId: persistedEvent.actorPlayerId,
      targetPlayerId: persistedEvent.targetPlayerId,
      payload: persistedEvent.payload,
      createdAt: nowMillis,
    });
  }
}

async function rewriteScoreBreakdowns(
  ctx: MutationCtx,
  roundId: Id<"rounds">,
  scoreBreakdowns: Record<string, ScoreBreakdown>,
  playerIdMap: Map<string, Id<"players">>,
) {
  const existingBreakdowns = await ctx.db
    .query("scoreBreakdowns")
    .withIndex("by_round", (query) => query.eq("roundId", roundId))
    .collect();

  for (const breakdown of existingBreakdowns) {
    await ctx.db.delete(breakdown._id);
  }

  for (const [playerId, scoreBreakdown] of Object.entries(scoreBreakdowns)) {
    await ctx.db.insert("scoreBreakdowns", {
      roundId,
      // oxlint-disable-next-line typescript/no-non-null-assertion
      playerId: playerIdMap.get(playerId)!,
      ...scoreBreakdown,
    });
  }
}

async function persistPlayerTotals(
  ctx: MutationCtx,
  { match, players }: GameTransition,
  playerIdMap: Map<string, Id<"players">>,
) {
  for (const player of players) {
    // oxlint-disable-next-line typescript/no-non-null-assertion
    await ctx.db.patch(playerIdMap.get(player.playerId)!, {
      totalScore: player.totalScore,
      hasWon: player.playerId === match.winnerPlayerId,
    });
  }
}

export function resolveMatchPatch(
  match: Doc<"matches">,
  next: GameTransition["match"],
  playerIdMap: Map<string, Id<"players">>,
  nowMillis: number,
): Partial<Doc<"matches">> {
  const winnerPlayerId = next.winnerPlayerId ? playerIdMap.get(next.winnerPlayerId) : undefined;
  return {
    version: match.version + 1,
    updatedAt: nowMillis,
    status: next.status,
    currentRoundNumber: next.currentRoundNumber,
    dealerSeat: next.dealerSeat,
    ...(winnerPlayerId ? { winnerPlayerId } : {}),
  };
}

export async function saveCommandResult(ctx: MutationCtx, input: SaveCommandResultInput) {
  const { match, playerIdMap, transition } = input;
  const { round, roundWrite, scoreBreakdowns } = transition;
  const nowMillis = input.nowMillis ?? Date.now();
  const roundId =
    roundWrite.kind === "create"
      ? await createRound(ctx, match._id, round, roundWrite.startedAt, playerIdMap, nowMillis)
      : roundWrite.roundId;

  await persistPlayerStates(ctx, roundId, transition.playerStates, playerIdMap);
  if (roundWrite.kind === "update") {
    await persistRoundRuntime(ctx, roundId, round, playerIdMap, nowMillis);
  }
  await persistEvents(ctx, roundId, transition.events, playerIdMap, nowMillis);

  if (scoreBreakdowns) {
    await rewriteScoreBreakdowns(ctx, roundId, scoreBreakdowns, playerIdMap);
    await persistPlayerTotals(ctx, transition, playerIdMap);
  }

  await ctx.db.patch(match._id, resolveMatchPatch(match, transition.match, playerIdMap, nowMillis));
}
