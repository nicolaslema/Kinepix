import type { Rgb } from "@kinepix/gpu";

const hex = (color: string): Rgb => [
  parseInt(color.slice(1, 3), 16),
  parseInt(color.slice(3, 5), 16),
  parseInt(color.slice(5, 7), 16)
];

export const SKY = ["#1b1e52", "#23296b", "#28408c", "#2b66a8", "#2f97b5", "#4cc7ac", "#a5e39a", "#ffe39a"].map(hex);
export const NEAR_HILLS = ["#3fae7c", "#26837a", "#1c5c72"].map(hex);
export const FAR_HILLS = ["#ffb067", "#ff8a55", "#e96a52"].map(hex);

export const CYAN = hex("#5fe0e0");
export const DEEP_CYAN = hex("#2f97b5");
export const ORANGE = hex("#ff9452");
export const DEEP_ORANGE = hex("#d9623f");
export const CREAM = hex("#ffe0a3");
export const PURPLE = hex("#5a3f8a");
export const INDIGO = hex("#23296b");
export const WHITE = hex("#fff6e6");
export const SUN = hex("#fff3c4");

export const STARS: readonly [Rgb, Rgb, Rgb] = [PURPLE, ORANGE, DEEP_CYAN];
