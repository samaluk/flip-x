import * as Schema from "effect/Schema";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { callEngine } from "@/game/logic/wasm-module";
import { RequestEnvelope } from "@/game/protocol/match-protocol";
import { CreateMatchBody } from "@/game/protocol/match-http";
import { isPlayerColorId, type PlayerColorId } from "@/shared/lib/player-colors";

const Home = Schema.Struct({
  busy: Schema.Boolean,
  opened: Schema.Boolean,
  used: Schema.Array(Schema.String),
  lobby: Schema.NullOr(Schema.String),
  revision: Schema.Number,
});
const decodeHome = Schema.decodeUnknownSync(
  Schema.Struct({ home: Schema.Struct({ state: Home }) }),
);

export function updateHome(
  state: typeof Home.Type | undefined,
  event:
    | { kind: "init" | "code"; code: string | null }
    | { kind: "open" | "cancel" | "submit" }
    | { kind: "found"; revision: number; code: string; used?: readonly string[] }
    | { kind: "finish"; revision: number; reason?: string; color?: string },
) {
  return decodeHome(callEngine({ home: { state, event } })).home.state;
}

const decodeSetup = Schema.decodeUnknownSync(
  Schema.Struct({
    setup: Schema.Struct({
      view: Schema.Struct({
        form: Schema.Literals(["create", "join", "seat"]),
        disabled: Schema.Boolean,
        lookup: Schema.NullOr(Schema.String),
        usedColorIds: Schema.Array(Schema.String),
        selectedColorId: Schema.NullOr(Schema.String),
        issue: Schema.NullOr(Schema.Literals(["empty", "too_long", "no_session", "code"])),
        create: Schema.NullOr(CreateMatchBody),
        seat: Schema.NullOr(RequestEnvelope.request),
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
  used?: readonly string[];
  lobby?: string | null;
  players?: MatchSnapshot["players"];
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
          used: [],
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
  if (selectedColorId !== null && !isPlayerColorId(selectedColorId))
    throw new Error("Invalid color in Blood setup response");
  return { ...view, selectedColorId };
}
