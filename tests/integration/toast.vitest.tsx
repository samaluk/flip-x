import { render } from "@testing-library/react";
import { act } from "react";
import { afterEach, expect, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { Toaster } from "@/shared/ui/toast";
import { toast } from "@/shared/ui/toast-queue";

afterEach(async () => {
  await act(async () => toast.dismiss());
});

test("expanding the toast stack reveals the earlier notification", async () => {
  render(<Toaster />);

  await act(async () => {
    toast.error("Could not copy the code.", { duration: Infinity });
    toast.success("Lobby code copied!", { duration: Infinity });
  });

  const notifications = page.getByRole("region", { name: "Notifications" });
  const latest = notifications.getByRole("listitem", { name: "Lobby code copied!" });
  const earlier = notifications.getByRole("listitem", { name: "Could not copy the code." });
  await expect.element(latest).toBeVisible();

  await act(async () => userEvent.keyboard("{Alt>}t{/Alt}"));
  await expect.element(latest).toHaveFocus();

  await expect
    .poll(
      () =>
        earlier.element().getBoundingClientRect().top -
        latest.element().getBoundingClientRect().bottom,
    )
    .toBeGreaterThanOrEqual(0);
});
