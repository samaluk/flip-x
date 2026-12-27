import * as Schema from "effect/Schema";
import { callEngine } from "./wasm-module";
export type GameSettings = {
  targetScore: number;
  maxNumberCardValue: number;
};

export type GameSettingsSnapshot = GameSettings & {
  numberCardRange: {
    min: 0;
    max: number;
  };
  modifierRange: {
    min: 2;
    max: number;
    includesX2: true;
  };
  modeLabel: string;
};

const PresetId = Schema.Literals(["classic", "extended", "big-table"]);
const decodeEditor = Schema.decodeUnknownSync(
  Schema.Struct({
    editor: Schema.Struct({
      view: Schema.Struct({
        defaultMax: Schema.Number,
        targets: Schema.Array(Schema.Number),
        maxima: Schema.Array(Schema.Number),
        recommended: PresetId,
        presets: Schema.Array(
          Schema.Struct({
            id: PresetId,
            active: Schema.Boolean,
            recommended: Schema.Boolean,
            settings: Schema.Struct({
              targetScore: Schema.Number,
              maxNumberCardValue: Schema.Number,
            }),
          }),
        ),
      }),
    }),
  }),
);

export function settingsEditor(count: number, settings?: GameSettings) {
  return decodeEditor(
    callEngine({
      editor: { count, target: settings?.targetScore ?? 0, max: settings?.maxNumberCardValue ?? 0 },
    }),
  ).editor.view;
}
