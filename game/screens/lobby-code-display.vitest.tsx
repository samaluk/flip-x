import { render } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { withIntlEn } from "@/tests/test-intl";

import { View } from "@/game/ui/view";

describe("LobbyCodeDisplay VRT", () => {
  test("lobby code display", async () => {
    render(
      withIntlEn(
        <div data-testid="vrt-lobby-preview" className="bg-background p-8 text-foreground">
          <View request={{ code: { code: "PLAY" } }} />
        </div>,
      ),
    );

    await page.viewport(1280, 720);
    await expect(page.getByTestId("vrt-lobby-preview")).toMatchScreenshot("lobby-code-display");
  });
});
