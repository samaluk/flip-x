/** @vitest-environment jsdom */

import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import type { AppError } from "@/shared/lib/errors/domain";
import { appError } from "@/game/logic/failure";
import { useAppErrors } from "@/game/ui/use-app-errors";
import { IntlEnProvider } from "@/tests/test-intl";

describe("AppError wire codes and Errors.* messages", () => {
  const errors: AppError[] = [
    appError({ _tag: "MatchNotFound", matchId: "match-1" }),
    appError({ _tag: "InvalidTurn" }),
    appError({ _tag: "InvalidAction" }),
    appError({ _tag: "InvalidTarget" }),
    appError({ _tag: "DeckExhausted" }),
    appError({ _tag: "InvalidHostName" }),
    appError({ _tag: "LobbyCodeUnavailable" }),
    appError({ _tag: "LobbyNotFound" }),
    appError({ _tag: "InvalidPlayerName" }),
    appError({ _tag: "NameAlreadyTaken", name: "Sam" }),
    appError({ _tag: "InvalidPlayerColor", colorId: "pink" }),
    appError({ _tag: "PlayerColorAlreadyTaken", colorId: "blue" }),
    appError({ _tag: "NotHost" }),
    appError({ _tag: "InsufficientPlayers" }),
    appError({ _tag: "PlayerNotJoined" }),
    appError({ _tag: "RateLimited" }),
    appError({ _tag: "InvalidMatchState" }),
    appError({ _tag: "StaleGameState", expectedVersion: 1, actualVersion: 2 }),
    appError({ _tag: "InvalidConfirmation" }),
    appError({ _tag: "InvalidGameSettings" }),
  ];

  it("maps every AppError tag to a stable wire code on .message", () => {
    const expected = {
      MatchNotFound: "MATCH_NOT_FOUND",
      InvalidTurn: "INVALID_TURN",
      InvalidAction: "INVALID_ACTION",
      InvalidTarget: "INVALID_TARGET",
      DeckExhausted: "DECK_EXHAUSTED",
      InvalidHostName: "INVALID_HOST_NAME",
      InvalidGameSettings: "INVALID_GAME_SETTINGS",
      LobbyCodeUnavailable: "LOBBY_CODE_UNAVAILABLE",
      LobbyNotFound: "LOBBY_NOT_FOUND",
      InvalidPlayerName: "INVALID_PLAYER_NAME",
      NameAlreadyTaken: "NAME_ALREADY_TAKEN",
      InvalidPlayerColor: "INVALID_PLAYER_COLOR",
      PlayerColorAlreadyTaken: "PLAYER_COLOR_ALREADY_TAKEN",
      NotHost: "NOT_HOST",
      InsufficientPlayers: "INSUFFICIENT_PLAYERS",
      PlayerNotJoined: "PLAYER_NOT_JOINED",
      RateLimited: "RATE_LIMITED",
      InvalidMatchState: "INVALID_MATCH_STATE",
      StaleGameState: "STALE_GAME_STATE",
      InvalidConfirmation: "INVALID_CONFIRMATION",
    } satisfies Record<AppError["_tag"], string>;
    expect(Object.fromEntries(errors.map((error) => [error._tag, error.message]))).toEqual(
      expected,
    );
  });

  it("keeps tags and payload fields stable", () => {
    expect(appError({ _tag: "MatchNotFound", matchId: "m1" })).toMatchObject({
      _tag: "MatchNotFound",
      matchId: "m1",
    });
    expect(appError({ _tag: "NameAlreadyTaken", name: "Ada" })).toMatchObject({
      _tag: "NameAlreadyTaken",
      name: "Ada",
    });
    expect(appError({ _tag: "InvalidPlayerColor", colorId: "gold" })).toMatchObject({
      _tag: "InvalidPlayerColor",
      colorId: "gold",
    });
    expect(appError({ _tag: "PlayerColorAlreadyTaken", colorId: "cyan" })).toMatchObject({
      _tag: "PlayerColorAlreadyTaken",
      colorId: "cyan",
    });
    expect(appError({ _tag: "InsufficientPlayers" })).toMatchObject({
      _tag: "InsufficientPlayers",
      minPlayers: 2,
    });
    expect(
      appError({ _tag: "StaleGameState", expectedVersion: 7, actualVersion: 8 }),
    ).toMatchObject({
      _tag: "StaleGameState",
      expectedVersion: 7,
      actualVersion: 8,
    });
  });

  it("useAppErrors maps wire codes to extracted English messages", () => {
    const { result } = renderHook(() => useAppErrors(), { wrapper: IntlEnProvider });

    expect(result.current.translateToast(appError({ _tag: "MatchNotFound", matchId: "m1" }))).toBe(
      "Match not found.",
    );
    expect(result.current.translateToast(appError({ _tag: "NameAlreadyTaken", name: "Sam" }))).toBe(
      "That name is already taken at this table.",
    );
    expect(result.current.translateToast(appError({ _tag: "InsufficientPlayers" }))).toBe(
      "At least two players need to join before the game can start.",
    );
    expect(result.current.matchNotFoundTitle).toBe("Match not found.");
    expect(result.current.gameActionFailed).toBe("Game action failed.");
  });

  it("preserves unknown wire messages", () => {
    const { result } = renderHook(() => useAppErrors(), { wrapper: IntlEnProvider });
    expect(result.current.translateToast({ _tag: "InvalidAction", message: "unknown-code" })).toBe(
      "unknown-code",
    );
  });
});
