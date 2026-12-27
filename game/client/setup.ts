import * as Schema from "effect/Schema";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { callEngine } from "@/game/logic/wasm-module";
import { RequestEnvelope } from "@/game/protocol/match-protocol";
import { CreateMatchBody } from "@/game/protocol/match-http";
import { isPlayerColorId, type PlayerColorId } from "@/shared/lib/player-colors";

const Guest = Schema.Struct({
  sessionId: Schema.String,
  lobbyCode: Schema.String,
  playerName: Schema.String,
  playerColorId: Schema.String,
});
const JoinCommand = Schema.Struct({
  id: Schema.String,
  matchId: Schema.String,
  sessionId: Schema.String,
  request: Schema.Struct({
    type: Schema.Literal("JOIN"),
    playerName: Schema.String,
    playerColorId: Schema.String,
  }),
});
export type JoinCommand = typeof JoinCommand.Type;

const Home = Schema.Struct({
  busy: Schema.Boolean,
  opened: Schema.Boolean,
  used: Schema.Array(Schema.String),
  lobby: Schema.NullOr(Schema.String),
  revision: Schema.Number,
  pending: Schema.NullOr(Guest),
  ready: Schema.NullOr(
    Schema.Union([
      Schema.Struct({ create: Schema.Struct({ body: CreateMatchBody }) }),
      Schema.Struct({ join: Schema.Struct({ body: JoinCommand }) }),
    ]),
  ),
});
const decodeHome = Schema.decodeUnknownSync(
  Schema.Struct({ home: Schema.Struct({ state: Home }) }),
);

export function updateHome(
  state: typeof Home.Type | undefined,
  event:
    | { kind: "init" | "code"; code: string | null }
    | { kind: "open" | "cancel" }
    | { kind: "submit"; create: CreateMatchBody | null; join: typeof Guest.Type | null }
    | {
        kind: "found";
        revision: number;
        code: string;
        used?: readonly string[];
        matchId?: string;
        id?: string;
      }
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
        join: Schema.NullOr(Guest),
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
