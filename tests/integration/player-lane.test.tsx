import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { PlayerLane } from "@/game/ui/player-lane";
import type { MatchSnapshot } from "@/game/logic/match-snapshot";
import { withIntlEn } from "@/tests/test-intl";

function player(
  overrides: Partial<MatchSnapshot["players"][number]> = {},
): MatchSnapshot["players"][number] {
  return {
    playerId: "p1",
    displayName: "Alex",
    seatIndex: 0,
    totalScore: 12,
    isOnline: true,
    roundStatus: "active",
    pointsAtRisk: 12,
    numberCards: [],
    modifierCards: [],
    heldActionCards: [],
    receivedActionCards: [],
    scoreBreakdown: {
      additiveModifierTotal: 0,
      finalRoundScore: 12,
      flip7Bonus: 0,
      multipliedTotal: 12,
      multiplierApplied: false,
      numberCardTotal: 12,
    },
    bustCard: null,
    ...overrides,
  };
}

const LANE_NUMBER = { id: "n1", type: "number" as const, label: "7", numberValue: 7 };
const BUSTED_LANE_CARD = { id: "dup", type: "number" as const, label: "7", numberValue: 7 };

function renderBustedLane(
  roundStatus: "busted" | "completed",
  options: { compact?: boolean } = {},
) {
  return render(
    withIntlEn(
      <PlayerLane
        player={player({
          roundStatus,
          numberCards: [LANE_NUMBER],
          bustCard: BUSTED_LANE_CARD,
        })}
        isActive={false}
        compact={options.compact}
      />,
    ),
  );
}

describe("player lane", () => {
  it.each([
    ["🙂 Sam", "🙂S"],
    ["🙂sam", "🙂S"],
    ["👨‍👩‍👧 Jo", "👨‍👩‍👧J"],
    ["e\u0301mile\ufeffde Leon", "E\u0301D"],
    ["ß eta", "SSE"],
    ["\ufeff ", "?"],
  ])("shows intact avatar initials for %s", (displayName, initials) => {
    render(withIntlEn(<PlayerLane player={player({ displayName })} isActive={false} />));
    expect(screen.getByText(initials, { exact: true })).toBeVisible();
  });

  it.each([
    { seatIndex: 21, expected: "mint" },
    { seatIndex: -1, colorId: "unknown", expected: "red" },
    { seatIndex: 2, colorId: "violet", expected: "violet" },
  ])("uses $expected for the avatar at seat $seatIndex", ({ expected, ...seat }) => {
    render(withIntlEn(<PlayerLane player={player(seat)} isActive={false} />));
    expect(screen.getByText("AL")).toHaveClass(`bg-player-${expected}`);
  });

  it("rerenders when targeting state changes", () => {
    const onSelectTarget = vi.fn();
    const { rerender } = render(
      withIntlEn(<PlayerLane player={player()} isActive={false} onSelectTarget={onSelectTarget} />),
    );

    expect(
      screen.queryByRole("button", { name: /select alex as target/i }),
    ).not.toBeInTheDocument();

    rerender(
      withIntlEn(
        <PlayerLane
          player={player()}
          isActive={false}
          isTargetable
          onSelectTarget={onSelectTarget}
        />,
      ),
    );

    expect(screen.getByRole("button", { name: /select alex as target/i })).toBeInTheDocument();
  });

  it("exposes target selection to keyboard and only when actionable", () => {
    const onSelectTarget = vi.fn();
    const { rerender } = render(
      withIntlEn(<PlayerLane player={player()} isActive={false} isTargetable />),
    );
    expect(
      screen.queryByRole("button", { name: /select alex as target/i }),
    ).not.toBeInTheDocument();

    rerender(
      withIntlEn(
        <PlayerLane
          player={player()}
          isActive={false}
          isSelfTargeting
          onSelectTarget={onSelectTarget}
        />,
      ),
    );
    const target = screen.getByRole("button", { name: /select alex as target/i });
    expect(target).toHaveAttribute("tabindex", "0");
    fireEvent.keyDown(target, { key: "Enter" });
    fireEvent.keyDown(target, { key: " " });
    fireEvent.click(target);
    expect(onSelectTarget).toHaveBeenCalledTimes(3);
    expect(onSelectTarget).toHaveBeenCalledWith("p1");
  });

  it("updates status labels through bank, bust, and completed transitions", () => {
    const { rerender } = render(withIntlEn(<PlayerLane player={player()} isActive={false} />));
    expect(screen.queryByText("Banked")).not.toBeInTheDocument();
    rerender(
      withIntlEn(<PlayerLane player={player({ roundStatus: "stayed" })} isActive={false} />),
    );
    expect(screen.getByText("Banked")).toBeInTheDocument();
    rerender(
      withIntlEn(<PlayerLane player={player({ roundStatus: "busted" })} isActive={false} />),
    );
    expect(screen.getByText("Busted")).toBeInTheDocument();
    rerender(
      withIntlEn(<PlayerLane player={player({ roundStatus: "completed" })} isActive={false} />),
    );
    expect(screen.getByText("Scored")).toBeInTheDocument();
  });

  it("rerenders the Flip Three badge and received action cards", () => {
    const { rerender } = render(withIntlEn(<PlayerLane player={player()} isActive={false} />));

    expect(screen.queryByText(/2 to draw/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/freeze/i)).not.toBeInTheDocument();

    rerender(
      withIntlEn(
        <PlayerLane
          player={player({
            receivedActionCards: [{ label: "freeze", actionKind: "freeze" }],
          })}
          isActive={false}
          flip3Remaining={2}
          incomingActionKind="freeze"
        />,
      ),
    );

    expect(screen.getByText(/2 to draw/i)).toBeInTheDocument();
    expect(screen.getByText(/incoming/i)).toBeInTheDocument();
    expect(screen.getAllByText(/freeze/i).length).toBeGreaterThan(0);
  });

  it("renders bust card in a busted lane", () => {
    renderBustedLane("busted");

    expect(screen.getByText(/Busted/i)).toBeInTheDocument();
    expect(screen.getAllByText("7").length).toBeGreaterThanOrEqual(1);
  });

  it("preserves busted label after round is completed with bustCard present", () => {
    renderBustedLane("completed");

    expect(screen.getByText(/Busted/i)).toBeInTheDocument();
    expect(screen.queryByText(/Scored/i)).not.toBeInTheDocument();
  });

  it("shows busted badge in compact mode when bustCard is present", () => {
    renderBustedLane("completed", { compact: true });

    expect(screen.getByText(/Busted/i)).toBeInTheDocument();
  });

  it("removes a resolved action card when the player holds another of the same kind", () => {
    const flipThree = { label: "flip_three", actionKind: "flip_three" as const };
    const lane = (overrides: Parameters<typeof player>[0]) =>
      withIntlEn(<PlayerLane player={player(overrides)} isActive={false} />);
    const { rerender } = render(lane({ heldActionCards: [flipThree, flipThree] }));
    expect(screen.getAllByText("Action", { exact: true })).toHaveLength(2);

    rerender(lane({ numberCards: [LANE_NUMBER], heldActionCards: [flipThree] }));

    expect(screen.getAllByText("Action", { exact: true })).toHaveLength(1);
  });
});

it("deals only newly added cards and preserves the first face across snapshots", () => {
  const lane = (numbers: MatchSnapshot["players"][number]["numberCards"]) =>
    withIntlEn(<PlayerLane player={player({ numberCards: numbers })} isActive={false} />);
  const { container, rerender } = render(lane([LANE_NUMBER]));
  const first = container.querySelector(".flip-x-card-shell");
  expect(first).not.toHaveClass("flip-x-card-deal");
  rerender(lane([LANE_NUMBER, { ...LANE_NUMBER, id: "n2", label: "8", numberValue: 8 }]));
  const cards = container.querySelectorAll(".flip-x-card-shell");
  expect(cards[0]).toBe(first);
  expect(cards[0]).not.toHaveClass("flip-x-card-deal");
  expect(cards[1]).toHaveClass("flip-x-card-deal");
});
