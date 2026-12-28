import * as Schema from "effect/Schema";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { callEngine } from "@/game/logic/wasm-module";
import { AppErrorSchema, type AppError } from "@/shared/lib/errors/domain";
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
  viewer: Schema.NullOr(Schema.String),
  table: Schema.NullOr(Schema.String),
  owner: Schema.NullOr(Schema.String),
  draft: Schema.NullOr(Schema.String),
  seat: Schema.NullOr(RequestEnvelope.request),
  effects: Schema.Struct({
    name: Schema.NullOr(Schema.String),
    color: Schema.NullOr(Schema.String),
    toast: Schema.NullOr(
      Schema.Literals(["code", "empty", "too_long", "no_session", "create", "join", "missing"]),
    ),
    failure: Schema.NullOr(AppErrorSchema),
    navigate: Schema.NullOr(Schema.String),
  }),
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
    | { kind: "init"; code: string | null; session?: string }
    | { kind: "table"; matchId: string; session?: string }
    | { kind: "edit"; name: string }
    | { kind: "session"; session?: string }
    | { kind: "code"; code: string | null }
    | { kind: "open" | "cancel" }
    | {
        kind: "submit";
        revision: number;
        name: string;
        color: PlayerColorId;
        players?: MatchSnapshot["players"];
      }
    | {
        kind: "found";
        revision: number;
        code: string;
        used?: readonly string[];
        missing?: boolean;
        matchId?: string;
        id?: string;
      }
    | {
        kind: "finish";
        revision: number;
        matchId?: string;
        accepted?: boolean;
        failure?: AppError;
      },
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
  ready?: typeof Home.Type.ready;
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
        },
      },
    }),
  );
  const { selectedColorId } = view;
  if (selectedColorId !== null && !isPlayerColorId(selectedColorId))
    throw new Error("Invalid color in Blood setup response");
  return { ...view, selectedColorId };
}
