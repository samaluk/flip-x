import * as Schema from "effect/Schema";

const message = Schema.String;
export const AppErrorSchema = Schema.Union([
  Schema.TaggedStruct("MatchNotFound", { message, matchId: Schema.String }),
  Schema.TaggedStruct("InvalidTurn", { message }),
  Schema.TaggedStruct("InvalidAction", { message }),
  Schema.TaggedStruct("InvalidTarget", { message }),
  Schema.TaggedStruct("DeckExhausted", { message }),
  Schema.TaggedStruct("InvalidHostName", { message }),
  Schema.TaggedStruct("InvalidGameSettings", { message }),
  Schema.TaggedStruct("LobbyCodeUnavailable", { message }),
  Schema.TaggedStruct("LobbyNotFound", { message }),
  Schema.TaggedStruct("InvalidPlayerName", { message }),
  Schema.TaggedStruct("NameAlreadyTaken", { message, name: Schema.String }),
  Schema.TaggedStruct("InvalidPlayerColor", { message, colorId: Schema.String }),
  Schema.TaggedStruct("PlayerColorAlreadyTaken", { message, colorId: Schema.String }),
  Schema.TaggedStruct("NotHost", { message }),
  Schema.TaggedStruct("InsufficientPlayers", { message, minPlayers: Schema.Number }),
  Schema.TaggedStruct("PlayerNotJoined", { message }),
  Schema.TaggedStruct("RateLimited", { message }),
  Schema.TaggedStruct("InvalidMatchState", { message }),
  Schema.TaggedStruct("StaleGameState", {
    message,
    expectedVersion: Schema.Number,
    actualVersion: Schema.Number,
  }),
  Schema.TaggedStruct("InvalidConfirmation", { message }),
]);
export type AppError = typeof AppErrorSchema.Type;
