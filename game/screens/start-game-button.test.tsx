/* oxlint-disable landmines/no-test-doubles -- TODO(landmines): replace 3 existing test doubles with real dependencies. */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { MatchCommandProvider } from "@/game/hooks/use-match-command";
import { StartGameButton } from "@/game/screens/start-game-button";
import { withIntlEn } from "@/tests/test-intl";

const startMatch = vi.fn();

vi.mock("@/shared/lib/confect-hooks", () => ({
  useSessionConfectMutation: () => startMatch,
}));

describe("StartGameButton", () => {
  beforeEach(() => {
    startMatch.mockReset();
    startMatch.mockResolvedValue(null);
  });

  it("shows a pending label while the start action runs", async () => {
    let resolveStart: (value: unknown) => void = () => {};
    const pendingStart = new Promise((resolve) => {
      resolveStart = resolve;
    });
    startMatch.mockReturnValue(pendingStart);

    render(
      withIntlEn(
        <MatchCommandProvider version={3}>
          <StartGameButton matchId="match-1" version={3} isHost playerCount={2} />
        </MatchCommandProvider>,
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: /start game/i }));

    expect(screen.getByRole("button", { name: /starting/i })).toBeDisabled();

    resolveStart(null);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /start game/i })).toBeEnabled();
    });
  });
});
