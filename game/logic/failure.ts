import * as Schema from "effect/Schema";
import { AppErrorSchema, type AppError } from "../../shared/lib/errors/domain";
import { callEngine } from "./wasm-module";

const decodeFailure = Schema.decodeUnknownSync(
  Schema.Struct({ failure: Schema.Struct({ error: AppErrorSchema }) }),
);

export type Failure = {
  [K in AppError["_tag"]]: Omit<Extract<AppError, { _tag: K }>, "message" | "minPlayers">;
}[AppError["_tag"]];

export function appError(failure: Failure): AppError {
  return decodeFailure(callEngine({ failure })).failure.error;
}
