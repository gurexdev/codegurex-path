import { LAND_BITS, LAND_HEIGHT, LAND_WIDTH } from './land.js';
import { Pixels, type Screen } from './screen.js';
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
const cities = {
  quito: vector(-0.2, -78.5), newyork: vector(40.7, -74), saopaulo: vector(-23.5, -46.6), madrid: vector(40.4, -3.7),
  nairobi: vector(-1.3, 36.8), delhi: vector(28.6, 77.2), tokyo: vector(35.7, 139.7), sydney: vector(-33.9, 151.2),
};
const links: [Vec, Vec][] = [[cities.quito, cities.madrid], [cities.newyork, cities.saopaulo], [cities.madrid, cities.nairobi],
  [cities.nairobi, cities.delhi], [cities.delhi, cities.tokyo], [cities.tokyo, cities.sydney], [cities.tokyo, cities.quito]];

/** Renders a rotating Earth into a square of `size` pixels: gray land, a thin outline and blue links. */
export function globe(size: number, time: number): Pixels {
  const pixels = new Pixels(size, size);
  const center = (size - 1) / 2, radius = size * 0.46;
  const spin = -80 + time * 8, tilt = 12 * RAD;
  const cosT = Math.cos(tilt), sinT = Math.sin(tilt), cosS = Math.cos(spin * RAD), sinS = Math.sin(spin * RAD);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px - center) / radius, y = (center - py) / radius;
    const d = x * x + y * y;
    if (d > 1) continue;
    const z = Math.sqrt(1 - d);
    const wy = y * cosT + z * sinT, wz = -y * sinT + z * cosT;
    const latitude = Math.asin(Math.max(-1, Math.min(1, wy))) / RAD;
    const longitude = Math.atan2(x, wz) / RAD + spin;
    const light = Math.max(0, x * -0.45 + y * 0.45 + z * 0.77);
    if (isLand(latitude, longitude)) pixels.set(px, py, mix(theme.line, theme.white, light ** 1.5));
    else if ((1 - Math.sqrt(d)) * radius < 1) pixels.set(px, py, theme.line);
  }
  links.forEach(([a, b], index) => {
    const angle = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
    const head = (time * 0.3 + index * 0.41) % 1.9;
    const steps = Math.ceil(size * angle * 0.8);
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      if (f > head || head - f > 0.7) continue;
      const wa = Math.sin((1 - f) * angle) / Math.sin(angle), wb = Math.sin(f * angle) / Math.sin(angle);
      const height = 1 + Math.sin(f * Math.PI) * 0.08;
      const x = (a[0] * wa + b[0] * wb) * height, y = (a[1] * wa + b[1] * wb) * height, z = (a[2] * wa + b[2] * wb) * height;
      const rx = x * cosS - z * sinS, rz = x * sinS + z * cosS;
      if (y * sinT + rz * cosT > 0) pixels.set(center + rx * radius, center - (y * cosT - rz * sinT) * radius, theme.blue);
    }
  });
  return pixels;
}
/** Draws the globe `columns` cells wide and half as many rows tall. */
export function drawGlobe(screen: Screen, x: number, y: number, columns: number, time: number): void {
  if (screen.options.unicode) screen.dots(globe(columns * 2, time), x, y); else screen.blit(globe(columns, time), x, y);
}
