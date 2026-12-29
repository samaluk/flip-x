/* oxlint-disable landmines/no-test-doubles -- TODO(landmines): replace 1 existing test double with real dependencies. */
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

import { settingsEditor } from "@/game/logic/game-settings";

import { FlipXCard } from "./flip-x-card";
import { withIntlEn } from "@/tests/test-intl";

vi.mock("motion/react", () => ({
  LazyMotion: ({ children }: { children?: ReactNode }) => <>{children}</>,
  domAnimation: {},
  m: {
    div: ({ children, className }: { children?: ReactNode; className?: string }) => (
      <div className={className}>{children}</div>
    ),
  },
}));

describe("FlipXCard", () => {
  it("renders number value and labels", () => {
    render(withIntlEn(<FlipXCard kind="number" numberValue={7} label="A" />));

    expect(screen.getAllByText("7").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/number/i)).toBeInTheDocument();
    expect(screen.getByText(/no\. a/i)).toBeInTheDocument();
  });

  it("scopes each zero gradient to its own SVG", () => {
    const { container } = render(
      withIntlEn(
        <>
          <FlipXCard kind="number" numberValue={0} label="A" />
          <FlipXCard kind="number" numberValue={0} label="B" />
        </>,
      ),
    );
    const ids = Array.from(container.querySelectorAll("svg"), (svg) => {
      const id = svg.querySelector("linearGradient")?.id;
      expect(id).toBeTruthy();
      expect(svg.querySelector("text")).toHaveAttribute("fill", `url(#${id})`);
      expect(svg.querySelectorAll("stop")).toHaveLength(6);
      return id;
    });
    expect(new Set(ids).size).toBe(2);
  });

  it("renders every number an extended deck can deal under its own name", () => {
    const names = Array.from({ length: Math.max(...settingsEditor(0).maxima) + 1 }, (_, value) => {
      const { container, unmount } = render(
        withIntlEn(<FlipXCard kind="number" numberValue={value} label="A" />),
      );
      const face = container.textContent;
      unmount();
      return face;
    });

    expect(names.at(-1)).toContain("TWENTY");
    expect(names.filter((name) => name?.includes("ZERO"))).toHaveLength(1);
  });

  it("renders a card from a custom deck past the named numbers", () => {
    render(withIntlEn(<FlipXCard kind="number" numberValue={25} label="A" />));

    expect(screen.getAllByText("25").length).toBeGreaterThan(1);
  });

  it("renders ×2 modifier label", () => {
    render(withIntlEn(<FlipXCard kind="modifier" modifierValue="x2" label="M" />));

    expect(screen.getAllByText("×2").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/bonus/i)).toBeInTheDocument();
  });

  it("renders numeric modifier with plus prefix", () => {
    render(withIntlEn(<FlipXCard kind="modifier" modifierValue={4} label="M" />));

    expect(screen.getAllByText("+4").length).toBeGreaterThanOrEqual(1);
  });

  it("renders action card title", () => {
    render(withIntlEn(<FlipXCard kind="action" actionKind="freeze" label="F" />));

    expect(screen.getAllByText(/freeze/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Action", { exact: true })).toBeInTheDocument();
  });

  it("hides face value when face down", () => {
    render(
      withIntlEn(<FlipXCard kind="number" numberValue={3} label="B" faceDown disableFlip3d />),
    );

    expect(screen.queryByText("3")).not.toBeInTheDocument();
    expect(screen.queryByText(/number/i)).not.toBeInTheDocument();
  });
});
