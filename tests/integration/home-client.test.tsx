/* oxlint-disable landmines/no-test-doubles -- TODO(landmines): replace 15 existing test doubles with real dependencies. */
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as Result from "effect/Result";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Activity, useState } from "react";

import { HomeClient } from "@/app/[locale]/home-client";
import { appError } from "@/game/logic/failure";
import { PLAYER_COLOR_IDS } from "@/shared/lib/player-colors";
import { withIntlEn } from "@/tests/test-intl";

const mockPrefetch = vi.fn();
const mockPush = vi.fn();
let mockSessionId: string | null = "test-session-id";
let mockInitialQueryCode: string | null = null;

const mockCreateMatch = vi.fn();
const mockJoinMatch = vi.fn();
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

vi.mock("@/game/client/use-session-id", () => ({
  useSessionId: () => ({ sessionId: mockSessionId ?? undefined, blocked: false, retry: () => {} }),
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
  joinMatch: (...args: unknown[]) => mockJoinMatch(...args),
  findLobby: (...args: unknown[]) => mockFindLobby(...args),
}));

const homeActivity = (mode: "visible" | "hidden") =>
  withIntlEn(
    <Activity mode={mode}>
      <HomeClient />
    </Activity>,
  );

describe("HomeClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSessionId = "test-session-id";
    mockInitialQueryCode = null;
    mockCreateMatch.mockReset();
    mockJoinMatch.mockReset();
    mockFindLobby.mockReset().mockResolvedValue({ matchId: "match-join-456", usedColorIds: [] });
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

  it("discards a pending result when the browser session changes", async () => {
    const old = Promise.withResolvers<unknown>();
    const current = Promise.withResolvers<unknown>();
    mockCreateMatch.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
    const form = render(withIntlEn(<HomeClient />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Kit" } });
    const create = screen.getByRole("button", { name: "Create New Game" });
    fireEvent.click(create);
    mockSessionId = "another-session";
    form.rerender(withIntlEn(<HomeClient />));
    expect(create).toBeEnabled();
    fireEvent.click(create);
    await act(async () => old.resolve(Result.succeed({ matchId: "old" })));
    expect(create).toBeDisabled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockCreateMatch).toHaveBeenLastCalledWith(
      expect.objectContaining({ sessionId: mockSessionId }),
    );
    await act(async () => current.resolve(Result.succeed({ matchId: "current" })));
    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/game/current");
  });

  it("retains a hidden failure until the form is visible and reports it just once", async () => {
    const pending = Promise.withResolvers<unknown>();
    mockCreateMatch.mockReturnValueOnce(pending.promise);
    const { rerender } = render(homeActivity("visible"));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Kit" } });
    const create = screen.getByRole("button", { name: "Create New Game" });
    fireEvent.click(create);
    rerender(homeActivity("hidden"));
    await act(async () => pending.reject(new Error("Offline")));
    expect(mockToast.error).not.toHaveBeenCalled();
    await act(async () => rerender(homeActivity("visible")));
    expect(create).toBeEnabled();
    rerender(homeActivity("hidden"));
    rerender(homeActivity("visible"));
    expect(mockCreateMatch).toHaveBeenCalledOnce();
    expect(mockToast.error).toHaveBeenCalledExactlyOnceWith("Could not create the match.");
  });

  it.each(["accepted", "rejected"] as const)(
    "applies a hidden Join result exactly once on return when the seat was %s",
    async (outcome) => {
      mockInitialQueryCode = "CODE";
      const pending = Promise.withResolvers<unknown>();
      mockJoinMatch.mockReturnValueOnce(pending.promise);
      const { rerender } = render(homeActivity("visible"));
      fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Kit" } });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Join Game" }));
      });
      expect(mockJoinMatch).toHaveBeenCalledOnce();
      rerender(homeActivity("hidden"));
      await act(async () => {
        pending.resolve(
          outcome === "accepted"
            ? Result.succeed({ matchId: "match-join-456" })
            : Result.fail(appError({ _tag: "NameAlreadyTaken", name: "Kit" })),
        );
      });
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockToast.error).not.toHaveBeenCalled();
      await act(async () => rerender(homeActivity("visible")));
      rerender(homeActivity("hidden"));
      await act(async () => rerender(homeActivity("visible")));
      expect(mockJoinMatch).toHaveBeenCalledOnce();
      if (outcome === "accepted") {
        expect(mockPush).toHaveBeenCalledExactlyOnceWith("/game/match-join-456");
        expect(mockToast.error).not.toHaveBeenCalled();
      } else {
        expect(mockToast.error).toHaveBeenCalledExactlyOnceWith(
          "That name is already taken at this table.",
        );
        expect(mockPush).not.toHaveBeenCalled();
      }
    },
  );

  it("keeps simultaneous requests on different forms separate at the same revision", async () => {
    const first = Promise.withResolvers<unknown>();
    const second = Promise.withResolvers<unknown>();
    mockCreateMatch.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    render(
      withIntlEn(
        <>
          <HomeClient />
          <HomeClient />
        </>,
      ),
    );
    for (const input of screen.getAllByRole("textbox")) {
      fireEvent.change(input, { target: { value: "Kit" } });
    }
    const forms = screen.getAllByRole("button", { name: "Create New Game" });
    for (const create of forms) fireEvent.click(create);
    expect(mockCreateMatch).toHaveBeenCalledTimes(2);
    await act(async () => second.resolve(Result.succeed({ matchId: "second" })));
    expect(forms[0]).toBeDisabled();
    expect(forms[1]).toBeEnabled();
    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/game/second");
    await act(async () => first.reject(new Error("Offline")));
    expect(mockToast.error).toHaveBeenCalledExactlyOnceWith("Could not create the match.");
  });

  function submitTwice(button: HTMLElement) {
    const form = button.closest("form");
    if (!form) throw new Error("Expected a setup form");
    fireEvent.submit(form);
    fireEvent.submit(form);
  }

  function switchFromPendingCreate() {
    const create = Promise.withResolvers<unknown>();
    mockCreateMatch.mockReturnValueOnce(create.promise);
    render(withIntlEn(<HomeClient />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByRole("button", { name: "Create New Game" }));
    expect(mockCreateMatch).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Join Existing Game" }));
    return create;
  }

  it.each(["accepted", "rejected"] as const)(
    "ignores an old %s Create while the new Join is pending",
    async (outcome) => {
      const joining = Promise.withResolvers<unknown>();
      mockJoinMatch.mockReturnValueOnce(joining.promise);
      const create = switchFromPendingCreate();
      fireEvent.change(screen.getByLabelText("Lobby code"), { target: { value: "GAME" } });
      const join = screen.getByRole("button", { name: "Join Game" });
      await act(async () => {
        submitTwice(join);
      });
      expect(mockJoinMatch).toHaveBeenCalledOnce();
      await act(async () =>
        create.resolve(
          outcome === "accepted"
            ? Result.succeed({ matchId: "old" })
            : Result.fail(appError({ _tag: "NameAlreadyTaken", name: "Alex" })),
        ),
      );
      expect(join).toBeDisabled();
      expect(mockToast.error).not.toHaveBeenCalled();
      expect(mockPrefetch).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
      await act(async () => joining.resolve(Result.succeed({ matchId: "new" })));
      expect(mockPush).toHaveBeenCalledExactlyOnceWith("/game/new");
    },
  );

  it.each(["success", "network failure"])(
    "ignores a late Create %s after Join succeeds",
    async (outcome) => {
      mockJoinMatch.mockResolvedValueOnce(Result.succeed({ matchId: "new" }));
      const create = switchFromPendingCreate();
      fireEvent.change(screen.getByLabelText("Lobby code"), { target: { value: "GAME" } });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Join Game" }));
      });
      await act(async () => {
        if (outcome === "success") create.resolve(Result.succeed({ matchId: "old" }));
        else create.reject(new Error("Offline"));
      });
      expect(mockPush).toHaveBeenCalledExactlyOnceWith("/game/new");
      expect(mockToast.error).not.toHaveBeenCalled();
    },
  );

  it("ignores late Create before a lobby code has been entered", async () => {
    const create = switchFromPendingCreate();
    await act(async () => create.resolve(Result.succeed({ matchId: "old" })));
    expect(screen.getByLabelText("Lobby code")).toBeEnabled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("abandons Create on opening Join, even when cancelled without entering a code", async () => {
    const create = switchFromPendingCreate();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await act(async () => create.resolve(Result.succeed({ matchId: "old" })));
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockToast.error).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Create New Game" })).toBeEnabled();
  });

  it("submits a rapid pair of Create events only once", async () => {
    const create = Promise.withResolvers<unknown>();
    mockCreateMatch.mockReturnValue(create.promise);
    render(withIntlEn(<HomeClient />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
    await act(async () => {
      submitTwice(screen.getByRole("button", { name: "Create New Game" }));
    });
    expect(mockCreateMatch).toHaveBeenCalledOnce();
    await act(async () => create.resolve(Result.succeed({ matchId: "new" })));
    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/game/new");
  });

  it("switches to join flow, executes lookup then join, and navigates", async () => {
    mockJoinMatch.mockResolvedValue(Result.succeed({ matchId: "match-join-456" }));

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

    expect(mockJoinMatch).toHaveBeenCalledWith({
      id: expect.any(String),
      sessionId: "test-session-id",
      matchId: "match-join-456",
      request: { type: "JOIN", playerName: "Jordan", playerColorId: "cyan" },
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
    expect(mockJoinMatch).not.toHaveBeenCalled();
  });

  it("translates domain errors returned when creating", async () => {
    mockCreateMatch.mockResolvedValue(
      Result.fail(appError({ _tag: "NameAlreadyTaken", name: "Alex" })),
    );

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
    mockFindLobby.mockResolvedValue(null);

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
    mockJoinMatch.mockResolvedValue(
      Result.fail(appError({ _tag: "NameAlreadyTaken", name: "Alex" })),
    );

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
    const lobby = { matchId: "match-123", usedColorIds: ["mint"] };
    mockFindLobby
      .mockResolvedValue(lobby)
      .mockResolvedValueOnce(lobby)
      .mockResolvedValueOnce(lobby)
      .mockReturnValueOnce(refresh.promise);
    mockJoinMatch.mockResolvedValueOnce(
      Result.fail(appError({ _tag: "PlayerColorAlreadyTaken", colorId: "cyan" })),
    );
    mockJoinMatch.mockResolvedValueOnce(
      Result.fail(appError({ _tag: "NameAlreadyTaken", name: "Alex" })),
    );
    mockJoinMatch.mockResolvedValueOnce(Result.succeed({ matchId: "match-123" }));
    render(withIntlEn(<HomeClient />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
    const join = screen.getByRole("button", { name: "Join Game" });
    const submit = async () => {
      await act(async () => {
        fireEvent.click(join);
      });
    };

    await submit();
    expect(mockFindLobby).toHaveBeenCalledTimes(3);
    expect(join).toBeEnabled();
    await submit();
    await act(async () => refresh.reject(new Error("Disconnected")));
    await submit();

    expect(mockJoinMatch.mock.calls.map(([{ request }]) => request.playerColorId)).toEqual([
      "cyan",
      "emerald",
      "emerald",
    ]);
    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/game/match-123");
  });

  it("explains a full lobby and blocks another submit if the last color is rejected", async () => {
    mockInitialQueryCode = "GAME";
    mockFindLobby
      .mockResolvedValueOnce({ matchId: "match-123", usedColorIds: [] })
      .mockResolvedValueOnce({
        matchId: "match-123",
        usedColorIds: [...PLAYER_COLOR_IDS].filter((id) => id !== "cyan"),
      })
      .mockRejectedValueOnce(new Error("Disconnected"));
    mockJoinMatch.mockResolvedValueOnce(
      Result.fail(appError({ _tag: "PlayerColorAlreadyTaken", colorId: "cyan" })),
    );
    render(withIntlEn(<HomeClient />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
    expect(mockFindLobby).toHaveBeenCalledOnce();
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
    expect(mockJoinMatch.mock.calls.map(([{ request }]) => request.playerColorId)).toEqual([
      "cyan",
    ]);
  });

  it("uses the returned seat when the preview fails and only one color remains", async () => {
    mockInitialQueryCode = "GAME";
    mockFindLobby.mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce({
      matchId: "returning",
      usedColorIds: [...PLAYER_COLOR_IDS].filter((id) => id !== "amber"),
    });
    mockJoinMatch.mockResolvedValueOnce(Result.succeed({ matchId: "returning" }));
    render(withIntlEn(<HomeClient />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Join Game" }));
    });
    expect(mockJoinMatch).toHaveBeenCalledExactlyOnceWith({
      id: expect.any(String),
      sessionId: "test-session-id",
      matchId: "returning",
      request: { type: "JOIN", playerName: "Alex", playerColorId: "amber" },
    });
    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/game/returning");
  });

  it("ignores abandoned submissions even after reopening the same code", async () => {
    const stale = Promise.withResolvers<unknown>();
    const current = Promise.withResolvers<unknown>();
    const open = { matchId: "original", usedColorIds: [] };
    mockInitialQueryCode = "GAME";
    mockFindLobby
      .mockResolvedValueOnce(open)
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValueOnce(open)
      .mockReturnValueOnce(current.promise);
    render(withIntlEn(<HomeClient />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
    const join = () => screen.getByRole("button", { name: "Join Game" });
    fireEvent.click(join());
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Join Existing Game" }));
    fireEvent.change(screen.getByLabelText("Lobby code"), { target: { value: "GAME" } });
    fireEvent.click(join());
    await act(async () => stale.resolve(open));
    expect(join()).toBeDisabled();
    expect(mockJoinMatch).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Lobby code"), { target: { value: "NEXT" } });
    await act(async () => current.resolve(open));
    expect(join()).toBeEnabled();
    expect(mockJoinMatch).not.toHaveBeenCalled();
    expect(mockToast.error).not.toHaveBeenCalled();
  });

  it("does not navigate or release a newer attempt when an earlier JOIN succeeds late", async () => {
    const sent = Promise.withResolvers<unknown>();
    const newer = Promise.withResolvers<unknown>();
    mockInitialQueryCode = "GAME";
    mockJoinMatch.mockReturnValueOnce(sent.promise).mockReturnValueOnce(newer.promise);
    render(withIntlEn(<HomeClient />));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
    const join = screen.getByRole("button", { name: "Join Game" });
    await act(async () => {
      fireEvent.click(join);
    });
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Lobby code"), { target: { value: "NEXT" } });
      fireEvent.click(join);
    });
    expect(mockJoinMatch).toHaveBeenCalledTimes(2);
    await act(async () => sent.resolve(Result.succeed({ matchId: "old" })));
    expect(join).toBeDisabled();
    expect(mockPush).not.toHaveBeenCalled();
    await act(async () => newer.resolve(Result.succeed({ matchId: "new" })));
    expect(mockPush).toHaveBeenCalledExactlyOnceWith("/game/new");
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
      expect(mockJoinMatch).not.toHaveBeenCalled();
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
    mockJoinMatch.mockRejectedValue(new Error("Network disconnect"));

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
    expect(mockJoinMatch).not.toHaveBeenCalled();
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
