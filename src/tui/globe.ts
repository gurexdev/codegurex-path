import { LAND_BITS, LAND_HEIGHT, LAND_WIDTH } from './land.js';
import { Pixels } from './screen.js';
import { mix, theme } from './theme.js';

const land = Buffer.from(LAND_BITS, 'base64');
const RAD = Math.PI / 180;
type Vec = [number, number, number];

export function isLand(latitude: number, longitude: number): boolean {
  const x = Math.floor((((longitude + 180) % 360 + 360) % 360) / 360 * LAND_WIDTH);
  const y = Math.max(0, Math.min(LAND_HEIGHT - 1, Math.floor((90 - latitude) / 180 * LAND_HEIGHT)));
  const bit = y * LAND_WIDTH + x;
  return Boolean(land[bit >> 3]! & (1 << (bit & 7)));
}
const vector = (latitude: number, longitude: number): Vec =>
  [Math.cos(latitude * RAD) * Math.sin(longitude * RAD), Math.sin(latitude * RAD), Math.cos(latitude * RAD) * Math.cos(longitude * RAD)];

// Decorative links between real cities. They do not represent live traffic.
const cities: Record<string, Vec> = {
  quito: vector(-0.2, -78.5), mexico: vector(19.4, -99.1), newyork: vector(40.7, -74), saopaulo: vector(-23.5, -46.6),
  madrid: vector(40.4, -3.7), lagos: vector(6.5, 3.4), nairobi: vector(-1.3, 36.8), delhi: vector(28.6, 77.2),
  tokyo: vector(35.7, 139.7), sydney: vector(-33.9, 151.2), singapore: vector(1.3, 103.8), losangeles: vector(34, -118.2),
};
const links: [string, string][] = [['quito', 'madrid'], ['quito', 'newyork'], ['mexico', 'saopaulo'], ['newyork', 'madrid'],
  ['madrid', 'nairobi'], ['lagos', 'saopaulo'], ['delhi', 'singapore'], ['tokyo', 'singapore'], ['sydney', 'tokyo'], ['losangeles', 'tokyo'], ['madrid', 'delhi']];

/** Renders a rotating Earth into a square of `size` pixels. */
export function globe(size: number, time: number): Pixels {
  const pixels = new Pixels(size, size);
  const center = (size - 1) / 2;
  const radius = size * 0.43;
  const spin = -80 + time * 9;
  const tilt = 12 * RAD;
  const cosT = Math.cos(tilt), sinT = Math.sin(tilt), cosS = Math.cos(spin * RAD), sinS = Math.sin(spin * RAD);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px - center) / radius, y = (center - py) / radius;
    const d = x * x + y * y;
    if (d > 1) {
      const glow = 1 - (Math.sqrt(d) - 1) / 0.13;
      if (glow > 0) pixels.set(px, py, mix(theme.bg, theme.accent, glow * glow * 0.45));
      continue;
    }
    const z = Math.sqrt(1 - d);
    const wy = y * cosT + z * sinT, wz = -y * sinT + z * cosT;
    const latitude = Math.asin(Math.max(-1, Math.min(1, wy))) / RAD;
    const longitude = Math.atan2(x, wz) / RAD + spin;
    const light = Math.max(0, x * -0.45 + y * 0.45 + z * 0.77);
    const grid = Math.abs(((latitude + 90) % 30) - 15) > 14 || Math.abs((((longitude % 30) + 30) % 30) - 15) > 14.2;
    let color = isLand(latitude, longitude)
      ? mix(0x0a4b52, theme.bright, light ** 1.4)
      : mix(0x0b1f33, 0x1d5276, light * (grid ? 0.95 : 0.6));
    color = mix(color, theme.bright, (1 - z) ** 4 * 0.5);
    pixels.set(px, py, color);
  }
  const project = ([x, y, z]: Vec, height: number): { x: number; y: number; z: number } => {
    const rx = x * cosS - z * sinS, rz = x * sinS + z * cosS;
    return { x: center + rx * radius * height, y: center - (y * cosT - rz * sinT) * radius * height, z: y * sinT + rz * cosT };
  };
  links.forEach(([from, to], index) => {
    const a = cities[from]!, b = cities[to]!;
    const angle = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
    const head = ((time * 0.35 + index * 0.37) % 1.7);
    const steps = Math.ceil(size * angle * 0.8);
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const behind = head - f;
      if (behind < 0 || behind > 0.45) continue;
      const wa = Math.sin((1 - f) * angle) / Math.sin(angle), wb = Math.sin(f * angle) / Math.sin(angle);
      const point = project([a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb], 1 + Math.sin(f * Math.PI) * 0.16);
      if (point.z > 0) pixels.set(point.x, point.y, mix(theme.warn, theme.accent, behind / 0.45));
    }
  });
  Object.values(cities).forEach((city, index) => {
    const point = project(city, 1);
    if (point.z > 0.1) pixels.set(point.x, point.y, mix(theme.white, theme.warn, (Math.sin(time * 3 + index) + 1) / 2));
  });
  return pixels;
}
