/* oxlint-disable landmines/no-test-doubles -- TODO(landmines): replace 15 existing test doubles with real dependencies. */
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as Result from "effect/Result";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useState } from "react";

import { HomeClient } from "@/app/[locale]/home-client";
import {
  lobbyNotFound,
  nameAlreadyTaken,
  playerColorAlreadyTaken,
} from "@/shared/lib/errors/domain";
import { getPlayerColor } from "@/shared/lib/player-colors";
import { withIntlEn } from "@/tests/test-intl";

const mockPrefetch = vi.fn();
const mockPush = vi.fn();
let mockSessionId: string | null = "test-session-id";
let mockInitialQueryCode: string | null = null;

const mockCreateMatch = vi.fn();
const mockJoinByCode = vi.fn();
const mockFindLobby = vi.fn();

const mockToast = {
  error: vi.fn(),
  success: vi.fn(),
};

vi.mock("@/shared/ui/toast-queue", () => ({
  toast: {
    error: (...args: unknown[]) => mockToast.error(...args),
    success: (...args: unknown[]) => mockToast.success(...args),
  },
}));

vi.mock("@/shared/i18n/navigation", () => ({
  useRouter: () => ({ prefetch: mockPrefetch, push: mockPush }),
}));

vi.mock("@/shared/lib/use-session-id", () => ({
  useSessionId: () => mockSessionId ?? undefined,
}));

vi.mock("nuqs", () => ({
  parseAsString: {
    parse: (v: string) => v,
    serialize: (v: string) => v,
  },
  useQueryState: (_key: string, _options?: unknown) => {
    return useState<string | null>(mockInitialQueryCode);
  },
}));

vi.mock("@/game/client/match-server", () => ({
  createMatch: (...args: unknown[]) => mockCreateMatch(...args),
  joinByCode: (...args: unknown[]) => mockJoinByCode(...args),
  findLobby: (...args: unknown[]) => mockFindLobby(...args),
}));

describe("HomeClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSessionId = "test-session-id";
    mockInitialQueryCode = null;
    mockCreateMatch.mockReset();
    mockJoinByCode.mockReset();
    mockFindLobby.mockReset().mockResolvedValue(null);
    mockPush.mockReset();
    mockPrefetch.mockReset();
    mockToast.error.mockReset();
    mockToast.success.mockReset();
    window.localStorage.clear();
  });

  it("renders default create game flow and handles successful creation", async () => {
    mockCreateMatch.mockResolvedValue(Result.succeed({ matchId: "match-123" }));

    render(withIntlEn(<HomeClient />));

    expect(screen.getByRole("main")).toHaveAttribute("data-session-ready", "true");
    expect(screen.getByRole("heading", { name: "flip-x" })).toBeInTheDocument();
    expect(screen.getByText("Create a game or join an existing one")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create New Game" })).toBeInTheDocument();

    const nameInput = screen.getByLabelText("Your name");
    fireEvent.change(nameInput, { target: { value: "Alex" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create New Game" }));
    });

    expect(mockCreateMatch).toHaveBeenCalledWith({
      sessionId: "test-session-id",
      hostName: "Alex",
      hostColorId: "cyan",
    });

    await waitFor(() => {
      expect(mockPrefetch).toHaveBeenCalledWith("/game/match-123", { kind: PrefetchKind.FULL });
      expect(mockPush).toHaveBeenCalledWith("/game/match-123");
    });
    expect(screen.getByRole("button", { name: "Create New Game" })).toBeEnabled();
  });

  it("switches to join flow, executes lookup then join, and navigates", async () => {
    mockJoinByCode.mockResolvedValue(Result.succeed({ matchId: "match-join-456" }));

    render(withIntlEn(<HomeClient />));

    fireEvent.click(screen.getByRole("button", { name: "Join Existing Game" }));

    expect(screen.getByText("Enter your name and join the game")).toBeInTheDocument();
    expect(screen.getByLabelText("Lobby code")).toBeInTheDocument();

    const nameInput = screen.getByLabelText("Your name");
    fireEvent.change(nameInput, { target: { value: "Jordan" } });

    const codeInput = screen.getByLabelText("Lobby code");
    fireEvent.change(codeInput, { target: { value: "join" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Join Game" }));
    });

    expect(mockJoinByCode).toHaveBeenCalledWith({
      sessionId: "test-session-id",
      lobbyCode: "JOIN",
      playerName: "Jordan",
      playerColorId: "cyan",
    });

    await waitFor(() => {
      expect(mockPrefetch).toHaveBeenCalledWith("/game/match-join-456", {
        kind: PrefetchKind.FULL,
      });
      expect(mockPush).toHaveBeenCalledWith("/game/match-join-456");
    });
    expect(screen.getByRole("button", { name: "Join Game" })).toBeEnabled();
  });

  it("cancels join flow and returns to create flow", () => {
    render(withIntlEn(<HomeClient />));

    fireEvent.click(screen.getByRole("button", { name: "Join Existing Game" }));
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Create New Game" })).toBeInTheDocument();
  });

  it("initializes in join mode when a query code is present", () => {
    mockInitialQueryCode = "CODE";

    render(withIntlEn(<HomeClient />));

    expect(screen.getByLabelText("Lobby code")).toHaveValue("CODE");
    expect(screen.getByRole("button", { name: "Join Game" })).toBeInTheDocument();
  });

  it("shows error toast when session is not available", async () => {
    mockSessionId = null;

    render(withIntlEn(<HomeClient />));

    expect(screen.getByRole("main")).toHaveAttribute("data-session-ready", "false");

    const nameInput = screen.getByLabelText("Your name");
    fireEvent.change(nameInput, { target: { value: "Taylor" } });

    await act(async () => {
      fireEvent.submit(
        nameInput.closest("form") ?? screen.getByRole("button", { name: "Create New Game" }),
      );
    });

    expect(mockToast.error).toHaveBeenCalledWith("Session not available.");
    expect(mockCreateMatch).not.toHaveBeenCalled();
  });

  it("shows error toast when join code length is invalid", async () => {
    render(withIntlEn(<HomeClient />));

    fireEvent.click(screen.getByRole("button", { name: "Join Existing Game" }));

    const nameInput = screen.getByLabelText("Your name");
    fireEvent.change(nameInput, { target: { value: "Taylor" } });

    const codeInput = screen.getByLabelText("Lobby code");
    fireEvent.change(codeInput, { target: { value: "ABC" } });

    await act(async () => {
      fireEvent.submit(codeInput.closest("form")!);
    });

    expect(mockToast.error).toHaveBeenCalledWith("Please enter a 4-character code.");
    expect(mockJoinByCode).not.toHaveBeenCalled();
  });

  it("translates domain errors returned when creating", async () => {
    mockCreateMatch.mockResolvedValue(Result.fail(nameAlreadyTaken({ name: "Alex" })));

    render(withIntlEn(<HomeClient />));

    const nameInput = screen.getByLabelText("Your name");
    fireEvent.change(nameInput, { target: { value: "Alex" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create New Game" }));
    });

    expect(mockToast.error).toHaveBeenCalledWith("That name is already taken at this table.");
    expect(screen.getByRole("button", { name: "Create New Game" })).toBeEnabled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("translates domain errors for an unknown code", async () => {
    mockJoinByCode.mockResolvedValue(Result.fail(lobbyNotFound()));

    render(withIntlEn(<HomeClient />));

    fireEvent.click(screen.getByRole("button", { name: "Join Existing Game" }));

    const nameInput = screen.getByLabelText("Your name");
    fireEvent.change(nameInput, { target: { value: "Alex" } });

    const codeInput = screen.getByLabelText("Lobby code");
    fireEvent.change(codeInput, { target: { value: "NONE" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Join Game" }));
    });

    expect(mockToast.error).toHaveBeenCalledWith("No lobby found for that code.");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("translates domain errors for a taken name", async () => {
    mockJoinByCode.mockResolvedValue(Result.fail(nameAlreadyTaken({ name: "Alex" })));

    render(withIntlEn(<HomeClient />));

    fireEvent.click(screen.getByRole("button", { name: "Join Existing Game" }));

    const nameInput = screen.getByLabelText("Your name");
    fireEvent.change(nameInput, { target: { value: "Alex" } });

    const codeInput = screen.getByLabelText("Lobby code");
    fireEvent.change(codeInput, { target: { value: "GAME" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Join Game" }));
    });

    expect(mockToast.error).toHaveBeenCalledWith("That name is already taken at this table.");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("retries with a free color before the lobby refresh finishes, even if it fails", async () => {
    const refresh = Promise.withResolvers<never>();
    mockInitialQueryCode = "GAME";
    mockFindLobby
      .mockResolvedValueOnce({ usedColorIds: ["mint"] })
      .mockReturnValueOnce(refresh.promise);
    mockJoinByCode.mockResolvedValueOnce(Result.fail(playerColorAlreadyTaken({ colorId: "cyan" })));
    mockJoinByCode.mockResolvedValueOnce(Result.fail(nameAlreadyTaken({ name: "Alex" })));
    mockJoinByCode.mockResolvedValueOnce(Result.succeed({ matchId: "match-123" }));
    render(withIntlEn(<HomeClient />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
    const join = screen.getByRole("button", { name: "Join Game" });
    const submit = async () => {
      await act(async () => {
        fireEvent.click(join);
      });
    };

    await submit();
    expect(mockFindLobby).toHaveBeenCalledTimes(2);
    expect(join).toBeEnabled();
    await submit();
    await act(async () => refresh.reject(new Error("Disconnected")));
    await submit();

    expect(mockJoinByCode.mock.calls.map(([request]) => request.playerColorId)).toEqual([
      "cyan",
      "emerald",
      "emerald",
    ]);
    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/game/match-123");
  });

  it("explains a full lobby and blocks another submit if the last color is rejected", async () => {
    mockInitialQueryCode = "GAME";
    mockFindLobby
      .mockResolvedValueOnce({
        usedColorIds: Array.from({ length: 19 }, (_, i) => getPlayerColor(null, i + 1)!.id),
      })
      .mockRejectedValueOnce(new Error("Disconnected"));
    mockJoinByCode.mockResolvedValueOnce(Result.fail(playerColorAlreadyTaken({ colorId: "cyan" })));
    render(withIntlEn(<HomeClient />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
    await waitFor(() => expect(screen.getByRole("radio", { name: "Mint" })).toBeDisabled());
    const join = screen.getByRole("button", { name: "Join Game" });
    await act(async () => {
      fireEvent.click(join);
    });
    expect(join).toBeDisabled();
    expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription(
      "All player colors are taken. This game is full.",
    );
    expect(screen.queryByRole("radio", { checked: true })).toBeNull();
    await act(async () => {
      fireEvent.submit(join.closest("form")!);
    });
    expect(mockJoinByCode.mock.calls.map(([request]) => request.playerColorId)).toEqual(["cyan"]);
  });

  it.each(["🎲", "ÁBC", "A!BC"])(
    "blocks invalid code %s before lookup or submission",
    async (code) => {
      mockInitialQueryCode = code;
      render(withIntlEn(<HomeClient />));
      fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
      expect(screen.getByRole("button", { name: "Join Game" })).toBeDisabled();
      const field = screen.getByLabelText("Lobby code");
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(field).toHaveAccessibleDescription("Enter 4 characters using A–Z or 0–9.");
      await act(async () => {
        fireEvent.submit(field.closest("form")!);
      });
      expect(mockToast.error).toHaveBeenCalledWith("Please enter a 4-character code.");
      expect(mockFindLobby).not.toHaveBeenCalled();
      expect(mockJoinByCode).not.toHaveBeenCalled();
      await act(async () => {
        fireEvent.change(field, { target: { value: "ab12" } });
      });
      expect(field).not.toHaveAttribute("aria-invalid", "true");
      expect(field).not.toHaveAccessibleDescription();
      expect(screen.getByRole("button", { name: "Join Game" })).toBeEnabled();
      expect(mockFindLobby.mock.calls.map(([code]) => code)).toEqual(["AB12"]);
    },
  );

  it("allows a retry when the submission returns no result", async () => {
    mockCreateMatch.mockResolvedValueOnce(undefined);
    mockCreateMatch.mockResolvedValueOnce(Result.succeed({ matchId: "retry" }));
    render(withIntlEn(<HomeClient />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
    const create = screen.getByRole("button", { name: "Create New Game" });

    await act(async () => {
      fireEvent.click(create);
    });
    expect(mockToast.error).toHaveBeenCalledExactlyOnceWith("Could not create the match.");
    expect(mockPush).not.toHaveBeenCalled();
    expect(create).toBeEnabled();

    await act(async () => {
      fireEvent.click(create);
    });
    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/game/retry");
  });

  it("shows fallback toast error on unexpected mutation exceptions for create", async () => {
    mockCreateMatch.mockRejectedValue(new Error("Network disconnect"));

    render(withIntlEn(<HomeClient />));

    const nameInput = screen.getByLabelText("Your name");
    fireEvent.change(nameInput, { target: { value: "Alex" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create New Game" }));
    });

    expect(mockToast.error).toHaveBeenCalledWith("Could not create the match.");
    expect(screen.getByRole("button", { name: "Create New Game" })).toBeEnabled();
  });

  it("shows fallback toast error on unexpected mutation exceptions for join", async () => {
    mockJoinByCode.mockRejectedValue(new Error("Network disconnect"));

    render(withIntlEn(<HomeClient />));

    fireEvent.click(screen.getByRole("button", { name: "Join Existing Game" }));

    const nameInput = screen.getByLabelText("Your name");
    fireEvent.change(nameInput, { target: { value: "Alex" } });

    const codeInput = screen.getByLabelText("Lobby code");
    fireEvent.change(codeInput, { target: { value: "ABCD" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Join Game" }));
    });

    expect(mockToast.error).toHaveBeenCalledWith("Could not join the game.");
    expect(screen.getByRole("button", { name: "Join Game" })).toBeEnabled();
  });

  it("shows error toast when name exceeds maximum length", async () => {
    render(withIntlEn(<HomeClient />));

    const nameInput = screen.getByLabelText("Your name");
    fireEvent.change(nameInput, { target: { value: "A".repeat(21) } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create New Game" }));
    });

    expect(mockToast.error).toHaveBeenCalledWith("Name must be 20 characters or less.");
    expect(mockCreateMatch).not.toHaveBeenCalled();
  });

  it("shows error toast when name is empty in join flow", async () => {
    render(withIntlEn(<HomeClient />));

    fireEvent.click(screen.getByRole("button", { name: "Join Existing Game" }));

    const codeInput = screen.getByLabelText("Lobby code");
    fireEvent.change(codeInput, { target: { value: "ABCD" } });

    await act(async () => {
      fireEvent.submit(codeInput.closest("form")!);
    });

    expect(mockToast.error).toHaveBeenCalledWith("Please enter your name.");
    expect(mockJoinByCode).not.toHaveBeenCalled();
  });
});

it("keeps typed markup literal and preserves focus while the home view changes", () => {
  render(withIntlEn(<HomeClient />));
  const field = screen.getByLabelText("Your name");
  field.focus();
  fireEvent.change(field, { target: { value: "<b>Ada</b>" } });
  expect(field).toHaveFocus();
  expect(field).toHaveValue("<b>Ada</b>");
  fireEvent.click(screen.getByRole("button", { name: "Join Existing Game" }));
  expect(screen.getByLabelText("Your name")).toBe(field);
  expect(document.querySelector("b")).toBeNull();
});
