import { expect, it } from "vite-plus/test";
import { planCopy } from "@/game/client/clipboard";

it("lets only the latest write report a result and expire the shared feedback", () => {
  const code = planCopy(null, { kind: "code", data: "PLAY" });
  expect(code.write).toBe("PLAY");
  const first = planCopy(code.state, { kind: "success", attempt: code.state.attempt });
  expect(first.expire).toBe(2000);
  const invite = planCopy(first.state, {
    kind: "invite",
    data: "?code=PLAY",
    origin: "https://table.test",
  });
  expect(invite).toMatchObject({ write: "https://table.test?code=PLAY", clear: true });
  const copied = planCopy(invite.state, { kind: "success", attempt: invite.state.attempt });
  expect(copied.success).toBe("Game.invited");
  for (const kind of ["success", "failure", "expire"] as const) {
    expect(planCopy(copied.state, { kind, attempt: first.state.attempt })).toEqual({
      state: copied.state,
      clear: false,
      write: null,
      success: null,
      expire: null,
    });
  }
  const expired = planCopy(copied.state, { kind: "expire", attempt: copied.state.attempt });
  expect(expired).toMatchObject({ clear: true, state: { phase: "idle", value: "" } });
});

it("offers the current match URL when a lobby has no code and ignores an old completion after reset", () => {
  const href = "https://table.test/game/abc";
  const start = planCopy(null, { kind: "invite", data: "", href });
  expect(start.write).toBe(href);
  const failure = planCopy(start.state, { kind: "failure", attempt: start.state.attempt });
  expect(failure.state).toMatchObject({ phase: "manual", value: href });
  const reset = planCopy(failure.state, { kind: "reset" });
  const retry = planCopy(reset.state, { kind: "code", data: "NEXT" });
  expect(planCopy(retry.state, { kind: "success", attempt: start.state.attempt }).state).toEqual(
    retry.state,
  );
});
