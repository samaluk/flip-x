/** Navy used across card line art */
export const CARD_NAVY = "#2D368E";

type NumberCardPalette = {
  fill: string;
};

/** Number card digit colors (from physical deck), indexed by card value */
const NUMBER_CARD_PALETTES: readonly NumberCardPalette[] = [
  { fill: "#ffffff" },
  { fill: "#c4b896" },
  { fill: "#d4e82a" },
  { fill: "#ef5966" },
  { fill: "#00a6b6" },
  { fill: "#00985f" },
  { fill: "#b660a8" },
  { fill: "#f39192" },
  { fill: "#8cc63f" },
  { fill: "#f27023" },
  { fill: "#ed1c24" },
  { fill: "#6ca8d2" },
  { fill: "#9a8b7a" },
];

/** Extended decks go past the physical deck's 12, so higher cards cycle through its colors from 1. */
export function numberCardPalette(numberValue: number) {
  const highestPrinted = NUMBER_CARD_PALETTES.length - 1;
  return NUMBER_CARD_PALETTES[
    numberValue > highestPrinted ? ((numberValue - 1) % highestPrinted) + 1 : numberValue
  ];
}

export type ModifierCardPalette = {
  border: string;
  bg: string;
  bgGradient: string;
  centerInk: string;
  centerStroke: string;
  fanFill: string;
  fanStroke: string;
  smallText: string;
};

export const MODIFIER_CARD_PALETTE: ModifierCardPalette = {
  border: CARD_NAVY,
  bg: "#ffb347",
  bgGradient: "linear-gradient(180deg, #fff2a8 0%, #ff9a3c 45%, #ff7a1a 100%)",
  centerInk: "#c41e3a",
  centerStroke: CARD_NAVY,
  fanFill: "#f03a94",
  fanStroke: CARD_NAVY,
  smallText: CARD_NAVY,
};

export type ActionCardPalette = {
  border: string;
  bg: string;
  bgGradient?: string;
  bannerFill: string;
  bannerStroke: string;
  titleFill: string;
  titleStroke: string;
  smallText: string;
  /** Flip three / freeze accents */
  orange: string;
  lightningFill: string;
  lockBody: string;
  lockShackle: string;
  heartFill: string;
};

export const ACTION_CARD_PALETTES: Record<
  "flip_three" | "freeze" | "second_chance",
  ActionCardPalette
> = {
  flip_three: {
    border: "#374b99",
    bg: "#fae13c",
    bgGradient: undefined,
    bannerFill: "#f8f4ea",
    bannerStroke: "#374b99",
    titleFill: "#f8f4ea",
    titleStroke: "#374b99",
    smallText: "#374b99",
    orange: "#f39220",
    lightningFill: "#f39220",
    lockBody: "#c8b9a0",
    lockShackle: "#fde96b",
    heartFill: "#e89997",
  },
  freeze: {
    border: "#2E4095",
    bg: "#80d0e0",
    bannerFill: "#fff9e5",
    bannerStroke: "#fde96b",
    titleFill: "#2E4095",
    titleStroke: "#fde96b",
    smallText: "#2E4095",
    orange: "#fde96b",
    lightningFill: "#5aa8e0",
    lockBody: "#c8b9a0",
    lockShackle: "#fde96b",
    heartFill: "#e89997",
  },
  second_chance: {
    border: "#3d4b8e",
    bg: "#f2745f",
    bgGradient: "radial-gradient(ellipse at 50% 45%, #ff9a85 0%, #f2745f 55%, #e85a42 100%)",
    bannerFill: "#f9f4d7",
    bannerStroke: "#3d4b8e",
    titleFill: "#f9f4d7",
    titleStroke: "#3d4b8e",
    smallText: "#3d4b8e",
    orange: "#f2d052",
    lightningFill: "#5aa8e0",
    lockBody: "#c8b9a0",
    lockShackle: "#fde96b",
    heartFill: "#e89997",
  },
};
