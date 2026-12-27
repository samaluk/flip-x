import { expect, test } from "./fixtures";
import { waitForHydratedHomeForm } from "./helpers/match";

test("a Spanish mobile host and English guest share settings and the same live round", async ({
  isolated,
}) => {
  const host = await (await isolated.create()).newPage();
  const guest = await (await isolated.create()).newPage();
  await host.setViewportSize({ width: 390, height: 844 });
  await host.goto("/");
  const form = await waitForHydratedHomeForm(host);
  await host.getByRole("button", { name: "Español" }).click();
  await expect(host.locator("html")).toHaveAttribute("lang", "es");
  await waitForHydratedHomeForm(host);
  const name = form.getByRole("textbox", { name: "Tu nombre" });
  await name.pressSequentially("Inés");
  await expect(name).toBeFocused();
  await form.getByRole("button", { name: "Crear nueva partida" }).click();
  const start = host.getByRole("button", { name: "Empezar partida" });
  await expect(start).toBeDisabled();
  await host.getByRole("button", { name: /^Extendido/ }).click();
  await expect(host.getByText("0-14", { exact: true })).toBeVisible();

  await guest.goto(host.url());
  await expect(guest.getByText("0-14", { exact: true })).toBeVisible();
  await expect(guest.getByRole("button", { name: /^Extended/ })).toHaveCount(0);
  await guest.getByPlaceholder("Your name").fill("Brook");
  await guest.getByRole("button", { name: "Join Game" }).click();
  await expect(start).toBeEnabled();
  await start.click();
  await expect(host.getByText("Ronda 1 de una carrera a 250 puntos.")).toBeVisible();
  await expect(guest.getByText("Round 1 of a race to 250 points.")).toBeVisible();
  await expect(host.getByRole("region", { name: "Tu mano" })).toBeVisible();
  await expect(host.getByRole("button", { name: "Puntuación por ronda" })).toBeVisible();
  await expect(host.getByRole("region", { name: "Acciones de turno" })).toHaveCount(1);
});
