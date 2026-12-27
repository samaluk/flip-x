import * as Schema from "effect/Schema";
import { callEngine } from "@/game/logic/wasm-module";
import { CreateMatchBody } from "@/game/protocol/match-http";
import { isPlayerColorId, type PlayerColorId } from "@/shared/lib/player-colors";

const decodeSetup = Schema.decodeUnknownSync(
  Schema.Struct({
    setup: Schema.Struct({
      view: Schema.Struct({
        form: Schema.Literals(["create", "join"]),
        disabled: Schema.Boolean,
        lookup: Schema.NullOr(Schema.String),
        selectedColorId: Schema.String,
        issue: Schema.NullOr(Schema.Literals(["empty", "too_long", "no_session", "code"])),
        create: Schema.NullOr(CreateMatchBody),
        join: Schema.NullOr(
          Schema.Struct({
            sessionId: Schema.String,
            lobbyCode: Schema.String,
            playerName: Schema.String,
            playerColorId: Schema.String,
          }),
        ),
      }),
    }),
  }),
);

export function setupScreen(input: {
  name: string;
  color: PlayerColorId;
  session: string | undefined;
  used: readonly string[];
  code?: string | null;
  opened?: boolean;
  busy?: boolean;
}) {
  const {
    setup: { view },
  } = decodeSetup(
    callEngine({
      setup: {
        input: {
          busy: false,
          opened: false,
          ...input,
          name: input.name.trim(),
          code: input.code?.trim(),
        },
      },
    }),
  );
  const { selectedColorId } = view;
  if (!isPlayerColorId(selectedColorId)) throw new Error("Invalid color in Blood setup response");
  return { ...view, selectedColorId };
}
