const isOutsideSnapshot = (badge: Element) =>
  badge.querySelector(".animate-spin") !== null || badge.textContent === "Online";

function readRegion(region: Element) {
  const outside = [...region.querySelectorAll("[data-slot='badge']")].filter(isOutsideSnapshot);
  return outside.reduce(
    (text, badge) => text.replace(badge.textContent ?? "", ""),
    region.textContent ?? "",
  );
}

/**
 * What a player reads on the page, without the parts that don't come from the match snapshot: who is
 * online, the pending badge and the score panel, which stays open once the player has seen it.
 */
export function readPage(page: Element) {
  const [history] = page.querySelectorAll("table");
  const sections = [...page.querySelectorAll("section")].filter(
    (section) => !section.closest("[data-slot=card]"),
  );
  return [...sections, ...(history ? [history] : [])].map(readRegion);
}

export type VisibleDifference = { shown: string; expected: string };

export function firstDifference(shown: string[], expected: string[]): VisibleDifference | null {
  const index = Array.from({ length: Math.max(shown.length, expected.length) }).findIndex(
    (_, region) => shown[region] !== expected[region],
  );
  return index === -1
    ? null
    : { shown: shown[index] ?? "nothing", expected: expected[index] ?? "nothing" };
}
