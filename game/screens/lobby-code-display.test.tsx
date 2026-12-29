/* oxlint-disable landmines/no-test-doubles -- TODO(landmines): replace 5 existing test doubles with real dependencies. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

import { useLobbyClipboard } from "@/game/hooks/use-lobby-clipboard";
import { View } from "@/game/ui/view";
import { toast } from "@/shared/ui/toast-queue";
import { withIntlEn } from "@/tests/test-intl";

vi.mock("@/shared/ui/toast-queue", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("LobbyCodeDisplay", () => {
  it("shows the lobby code", () => {
    render(withIntlEn(<Display code="ABCD" />));

    expect(screen.getByText("ABCD")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /copy/i })).toBeInTheDocument();
  });

  it("only reports the latest copy while the matching table is mounted", async () => {
    const writes: PromiseWithResolvers<void>[] = [];
    const writeText = vi.fn(() => {
      const write = Promise.withResolvers<void>();
      writes.push(write);
      return write.promise;
    });
    const nav = window.navigator;
    const original = Object.getOwnPropertyDescriptor(nav, "clipboard");
    Object.defineProperty(nav, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      const { rerender, unmount } = render(withIntlEn(<Display key="first" code="PLAY" />));
      const copy = screen.getByRole("button", { name: "Copy" });
      fireEvent.click(copy);
      fireEvent.click(copy);
      expect(writeText).toHaveBeenCalledWith("PLAY");
      await act(async () => writes[1].reject(new Error("Denied")));
      await act(async () => writes[0].resolve());
      expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
      expect(toast.success).not.toHaveBeenCalled();

      fireEvent.click(copy);
      await act(async () => writes[2].resolve());
      expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
      fireEvent.click(copy);
      rerender(withIntlEn(<Display key="second" code="ABCD" />));
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
      await act(async () => writes[3].resolve());
      expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
      unmount();
      await act(async () => writes[4].resolve());
      expect(toast.success).toHaveBeenCalledTimes(1);
    } finally {
      if (original) Object.defineProperty(nav, "clipboard", original);
      else Reflect.deleteProperty(nav, "clipboard");
    }
  });
});

function Display({ code }: { code: string }) {
  const clipboard = useLobbyClipboard();
  return (
    <View
      request={{ code: { code, feedback: clipboard.feedback } }}
      bindings={{ click: { copy: clipboard.copy } }}
    />
  );
}
