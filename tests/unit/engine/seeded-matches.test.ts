import { describe, expect, it } from "vite-plus/test";

import baseline from "../../fixtures/seeded-matches/baseline.json";
import { playSeededMatch } from "@/tests/fixtures/seeded-matches/seeded-match";

describe("seeded matches", () => {
  it.each(Object.entries(baseline))("replays seed %s like the baseline", async (seed, recorded) => {
    const { status, rounds, steps } = await playSeededMatch(Number(seed));

    expect({
      status,
      rounds,
      steps: steps.map(({ command, outcome, events, digest }) =>
        [command, outcome, events.join(" "), digest].join(" | "),
      ),
    }).toEqual(recorded);
  });
});
