/**
 * Neutral grays and one blue, the one of codegurex.com. Blue only means "you are here" or
 * "this much is done"; green and red appear only to grade an answer.
 */
export const theme = {
  bg: 0x101010, panel: 0x1c1c1c, line: 0x383838, faint: 0x707070, muted: 0x929292,
  soft: 0xc6c6c6, text: 0xdedede, white: 0xffffff, blue: 0x2350f5, good: 0x6fbf73, bad: 0xe5645a,
} as const;

const clamp = (v: number): number => v < 0 ? 0 : v > 1 ? 1 : v;
export function mix(a: number, b: number, amount: number): number {
  const p = clamp(amount);
  const channel = (shift: number): number => {
    const from = (a >> shift) & 255;
    return Math.round(from + (((b >> shift) & 255) - from) * p) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}
export const ease = (v: number): number => 1 - (1 - clamp(v)) ** 3;
