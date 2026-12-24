import { ANALYTICS_EVENTS, type AnalyticsEventName } from "../../shared/analytics/events";
import type { AnalyticsEvent, AnalyticsProperties } from "../../shared/analytics/types";
import type { MatchState } from "../logic/match-state";
import type { MatchRequest } from "../protocol/match-protocol";
import { playerForSession } from "./match-room";

const REQUEST_EVENTS = {
  START_MATCH: ANALYTICS_EVENTS.matchStarted,
  START_NEXT_ROUND: ANALYTICS_EVENTS.roundStarted,
  TAKE_TURN: ANALYTICS_EVENTS.turnTaken,
  RESOLVE_ACTION: ANALYTICS_EVENTS.actionResolved,
} as const;

function detailsOf(request: MatchRequest): AnalyticsProperties {
  switch (request.type) {
    case "TAKE_TURN":
      return { action: request.action };
    case "RESOLVE_ACTION":
      return { targetPlayerId: request.targetPlayerId };
    default:
      return {};
  }
}

export function matchCreatedEvent(match: MatchState, sessionId: string): AnalyticsEvent {
  const { matchId, targetScore, maxNumberCardValue } = match;
  return {
    distinctId: sessionId,
    event: ANALYTICS_EVENTS.matchCreated,
    properties: {
      matchId,
      playerId: match.hostPlayerId,
      playerCount: match.players.length,
      targetScore,
      maxNumberCardValue,
    },
  };
}

/** What to report after a request took the match from `before` to `after`. */
export function eventsAfter(
  before: MatchState,
  after: MatchState,
  sessionId: string,
  request: MatchRequest,
): AnalyticsEvent[] {
  const { matchId } = after;
  const player = playerForSession(after, sessionId);
  const report = (event: AnalyticsEventName, properties: AnalyticsProperties) => ({
    distinctId: sessionId,
    event,
    properties,
  });
  if (request.type === "JOIN") {
    return player && after.players.length > before.players.length
      ? [
          report(ANALYTICS_EVENTS.matchJoined, {
            matchId,
            playerId: player.playerId,
            seatIndex: player.seatIndex,
            playerCount: after.players.length,
          }),
        ]
      : [];
  }
  if (request.type === "UPDATE_SETTINGS") {
    return [];
  }
  const properties = {
    matchId,
    command: request.type,
    matchStatus: after.status,
    roundNumber: after.currentRoundNumber,
    playerCount: after.players.length,
    targetScore: after.targetScore,
    maxNumberCardValue: after.maxNumberCardValue,
    ...detailsOf(request),
    ...(player ? { playerId: player.playerId } : {}),
  };
  const isRoundOver = after.round?.phase === "completed";
  return [
    report(REQUEST_EVENTS[request.type], properties),
    ...(isRoundOver ? [report(ANALYTICS_EVENTS.roundCompleted, properties)] : []),
    ...(after.status === "completed" ? [report(ANALYTICS_EVENTS.matchCompleted, properties)] : []),
  ];
}
