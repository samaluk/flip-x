import { render } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { withIntlEn } from "@/tests/test-intl";

import { useLobbyClipboard } from "@/game/hooks/use-lobby-clipboard";
import { LobbyCodeDisplay } from "./lobby-code-display";

describe("LobbyCodeDisplay VRT", () => {
  test("lobby code display", async () => {
    render(
      withIntlEn(
        <div data-testid="vrt-lobby-preview" className="bg-background p-8 text-foreground">
          <Display code="PLAY" />
        </div>,
      ),
    );

    await page.viewport(1280, 720);
    await expect(page.getByTestId("vrt-lobby-preview")).toMatchScreenshot("lobby-code-display");
  });
});

function Display({ code }: { code: string }) {
  const clipboard = useLobbyClipboard();
  return <LobbyCodeDisplay key={code} code={code} clipboard={clipboard} />;
}
