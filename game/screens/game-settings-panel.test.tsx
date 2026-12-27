/* oxlint-disable landmines/no-test-doubles -- TODO(landmines): replace 2 existing test doubles with real dependencies. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { MatchRequestProvider } from "@/game/client/match-connection-provider";
import { MatchCommandProvider } from "@/game/hooks/use-match-command";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { GameSettingsPanel } from "@/game/screens/game-settings-panel";
import { buildTestMatchSnapshot } from "@/tests/builders/match-snapshot";
import { withIntlEn } from "@/tests/test-intl";

const updateMatchSettings = vi.fn();

function setupSnapshot(isHost: boolean) {
  return buildTestMatchSnapshot({
    status: "setup",
    version: 7,
    hostPlayerId: "p1",
    viewerPlayerId: isHost ? "p1" : "p2",
    players: [
      { playerId: "p1", displayName: "Host", seatIndex: 0, totalScore: 0, isOnline: true },
      { playerId: "p2", displayName: "Guest", seatIndex: 1, totalScore: 0, isOnline: true },
    ],
  });
}

function renderPanel(snapshot: MatchSnapshot) {
  return render(
    withIntlEn(
      <MatchRequestProvider send={updateMatchSettings}>
        <MatchCommandProvider>
          <GameSettingsPanel snapshot={snapshot} />
        </MatchCommandProvider>
      </MatchRequestProvider>,
    ),
  );
}

describe("GameSettingsPanel", () => {
  beforeEach(() => {
    updateMatchSettings.mockReset();
    updateMatchSettings.mockResolvedValue(null);
  });

  it("renders read-only settings for non-host players", () => {
    renderPanel(setupSnapshot(false));

    expect(screen.getByText("Game settings")).toBeInTheDocument();
    expect(screen.getByText("Points to win")).toBeInTheDocument();
    expect(screen.getByText("0-12")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /classic/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Locked")).not.toBeInTheDocument();
    expect(screen.queryByText(/save settings/i)).not.toBeInTheDocument();
  });

  it("locks the summary without rendering editor controls after setup", () => {
    renderPanel(buildTestMatchSnapshot());

    expect(screen.getByText("Locked")).toBeInTheDocument();
    expect(screen.getByText("0-12")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /classic/i })).not.toBeInTheDocument();
    expect(updateMatchSettings).not.toHaveBeenCalled();
  });

  it("lets the host apply a preset immediately", async () => {
    renderPanel(setupSnapshot(true));

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /extended/i }));
    });

    expect(updateMatchSettings).toHaveBeenCalledWith({
      type: "UPDATE_SETTINGS",
      expectedVersion: 7,
      patch: {
        targetScore: 250,
        maxNumberCardValue: 14,
      },
    });
    expect(screen.queryByText(/save settings/i)).not.toBeInTheDocument();
  });

  it("lets the host change an advanced setting", async () => {
    renderPanel(setupSnapshot(true));

    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Max number card"), { target: { value: "16" } });
    });

    expect(updateMatchSettings).toHaveBeenCalledWith({
      type: "UPDATE_SETTINGS",
      expectedVersion: 7,
      patch: { maxNumberCardValue: 16 },
    });
  });

  it("disables preset controls while a settings update is pending", async () => {
    let resolveUpdate: (value: unknown) => void = () => {};
    const pendingUpdate = new Promise((resolve) => {
      resolveUpdate = resolve;
    });
    updateMatchSettings.mockReturnValue(pendingUpdate);

    renderPanel(setupSnapshot(true));

    const extendedButton = screen.getByRole("button", { name: /extended/i });
    fireEvent.click(extendedButton);

    await waitFor(() => {
      expect(extendedButton).toBeDisabled();
    });

    resolveUpdate(null);
    await waitFor(() => {
      expect(extendedButton).not.toBeDisabled();
    });
  });
});
