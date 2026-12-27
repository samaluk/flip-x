import * as Schema from "effect/Schema";

import { callEngine } from "../logic/wasm-module";
import type { MatchRequest } from "../protocol/match-protocol";

const Bucket = Schema.Struct({ tokens: Schema.Number, updatedAt: Schema.Number });
export const LimitedAction = Schema.Literals(["createMatch", "joinMatch", "startMatch"]);
export type LimitedAction = (typeof LimitedAction)["Type"];
export const Visitor = Schema.Struct({ sessionId: Schema.String, lastSeenAt: Schema.Number });
type Visitor = (typeof Visitor)["Type"];

const decodeLimit = Schema.decodeUnknownSync(
  Schema.Struct({ limit: Schema.Struct({ action: Schema.NullOr(LimitedAction) }) }),
);
const decodeSpend = Schema.decodeUnknownSync(
  Schema.Struct({ spend: Schema.Struct({ next: Schema.NullOr(Bucket) }) }),
);
const decodeBucket = Schema.decodeUnknownSync(Schema.UndefinedOr(Bucket));
const decodePresence = Schema.decodeUnknownSync(
  Schema.Struct({
    presence: Schema.Struct({
      plan: Schema.Struct({
        online: Schema.Array(Schema.String),
        silent: Schema.Array(Schema.Number),
        recipients: Schema.Array(Schema.Number),
      }),
    }),
  }),
);
const decodeValid = Schema.decodeUnknownSync(
  Schema.Struct({ valid: Schema.Struct({ code: Schema.Boolean }) }),
);

export function validLobbyCode(code: string) {
  return decodeValid(callEngine({ validate: { code } })).valid.code;
}

export function limitedAction(kind: MatchRequest["type"]) {
  return decodeLimit(callEngine({ limit: { kind } })).limit.action;
}

export function spend(action: LimitedAction, now: number, stored: unknown) {
  const bucket = decodeBucket(stored);
  return decodeSpend(callEngine({ spend: { action, now, bucket } })).spend.next;
}

export function presence(
  visitors: readonly Visitor[],
  now: number,
  event: "hello" | "ping" | "leave" | "change",
  index?: number,
  previous?: Visitor | null,
) {
  return decodePresence(callEngine({ presence: { visitors, now, event, index, previous } }))
    .presence.plan;
}

const Reservation = Schema.Struct({
  step: Schema.Literals(["claim", "create", "release", "done", "limited", "unavailable"]),
  attempt: Schema.Number,
  code: Schema.String,
});
const decodeReservation = Schema.decodeUnknownSync(
  Schema.Struct({ reserve: Schema.Struct({ plan: Reservation }) }),
);
const decodeClaim = Schema.decodeUnknownSync(
  Schema.Struct({ claim: Schema.Struct({ claimed: Schema.Boolean, write: Schema.Boolean }) }),
);

export function reserve(success: boolean, previous?: typeof Reservation.Type) {
  const random = crypto.getRandomValues(new Uint32Array(1))[0];
  return decodeReservation(callEngine({ reserve: { previous, success, random } })).reserve.plan;
}

export function claimCode(owner: string | null, id: string) {
  return decodeClaim(callEngine({ claim: { owner, id } })).claim;
}
