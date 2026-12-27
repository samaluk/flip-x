import * as Schema from "effect/Schema";

import { callEngine } from "./wasm-module";

const decodeValid = Schema.decodeUnknownSync(
  Schema.Struct({ valid: Schema.Struct({ code: Schema.Boolean, normalized: Schema.String }) }),
);

export function readLobbyCode(code: string) {
  const { valid } = decodeValid(callEngine({ validate: { code } }));
  return { valid: valid.code, normalized: valid.normalized };
}
