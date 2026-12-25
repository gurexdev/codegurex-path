export const theme = {
  bg: 0x0d1b2a, panel: 0x12263a, raised: 0x1a3550, line: 0x2a4a66,
  text: 0xe8f0f6, soft: 0xb9cad8, muted: 0x8ba4b8, faint: 0x4c6981,
  accent: 0x15b8a6, bright: 0x2ee6d0, deep: 0x0e7c7b,
  violet: 0xa78bfa, warn: 0xf5b84b, bad: 0xff7a7a, good: 0x3ddc97, white: 0xffffff,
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
/** Brand gradient: turquoise to bright, with an optional moving highlight. */
export function gradient(position: number, shine = -1): number {
  const base = mix(theme.accent, 0x5aa9ff, position);
  return shine < 0 ? base : mix(base, theme.white, 1 - Math.abs(position - shine) * 9);
}
/** Stable pseudo-random value in [0, 1) for a pair of integers. */
export function noise(x: number, y: number): number {
  let n = Math.imul(x + 101, 374761393) ^ Math.imul(y + 57, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export const ease = (v: number): number => 1 - (1 - clamp(v)) ** 3;
