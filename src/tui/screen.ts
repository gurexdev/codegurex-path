import { mix, theme } from './theme.js';

export interface Style { bg?: number; bold?: boolean; underline?: boolean }
export interface ScreenOptions { unicode: boolean; depth: 8 | 24 }

// Every non-ASCII glyph the interface draws has a one-cell ASCII stand-in.
const asciiGlyphs: Record<string, string> = {
  '─': '-', '━': '=', '█': '#', '▀': '#', '▄': '#', '·': '.', '•': '*', '●': '*', '○': 'o', '▸': '>',
  '←': '<', '→': '>', '↑': '^', '↓': 'v', '✓': 'x', '×': 'x', '…': '.',
};
export const toAscii = (glyph: string): string => asciiGlyphs[glyph] ?? glyph;

/** Off-screen pixels, two per character cell. -1 is transparent. */
export class Pixels {
  readonly data: Int32Array;
  constructor(readonly width: number, readonly height: number) { this.data = new Int32Array(width * height).fill(-1); }
  set(x: number, y: number, color: number): void {
    const px = Math.round(x), py = Math.round(y);
    if (px >= 0 && py >= 0 && px < this.width && py < this.height) this.data[py * this.width + px] = color;
  }
  get(x: number, y: number): number { return this.data[y * this.width + x] ?? -1; }
}

export class Screen {
  private chars: string[] = [];
  private fg = new Int32Array(0);
  private bg = new Int32Array(0);
  private attr = new Uint8Array(0);
  private last: string[] = [];
  constructor(public width: number, public height: number, readonly options: ScreenOptions) { this.resize(width, height); }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const size = this.width * this.height;
    this.chars = new Array<string>(size).fill(' ');
    this.fg = new Int32Array(size).fill(theme.text);
    this.bg = new Int32Array(size).fill(theme.bg);
    this.attr = new Uint8Array(size);
    this.last = [];
  }
  clear(): void { this.chars.fill(' '); this.fg.fill(theme.text); this.bg.fill(theme.bg); this.attr.fill(0); }

  put(x: number, y: number, char: string, fg: number, style: Style = {}): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = y * this.width + x;
    this.chars[i] = char;
    this.fg[i] = fg;
    if (style.bg !== undefined) this.bg[i] = style.bg;
    this.attr[i] = (style.bold ? 1 : 0) | (style.underline ? 2 : 0);
  }
  isEmpty(x: number, y: number): boolean { return this.chars[y * this.width + x] === ' '; }
  /** Draws one line, cut with an ellipsis at `max`. Returns the column after the text. */
  text(x: number, y: number, value: string, fg: number = theme.text, style: Style & { max?: number } = {}): number {
    const glyphs = [...value];
    const max = Math.max(0, style.max ?? this.width - x);
    const cut = glyphs.length > max;
    const shown = cut ? [...glyphs.slice(0, Math.max(0, max - 1)), ...(max ? ['…'] : [])] : glyphs;
    shown.forEach((glyph, i) => this.put(x + i, y, glyph, fg, style));
    return x + shown.length;
  }
  center(y: number, value: string, fg: number = theme.text, style: Style = {}, x = 0, width = this.width): void {
    const length = [...value].length;
    this.text(x + Math.max(0, Math.floor((width - length) / 2)), y, value, fg, { ...style, max: width });
  }
  fill(x: number, y: number, width: number, height: number, bg: number): void {
    for (let row = y; row < y + height; row++) for (let col = x; col < x + width; col++) this.put(col, row, ' ', theme.text, { bg });
  }
  rule(x: number, y: number, width: number, color: number = theme.line): void {
    for (let i = 0; i < width; i++) this.put(x + i, y, '─', color);
  }
  bar(x: number, y: number, width: number, ratio: number, color: number = theme.blue): void {
    const filled = ratio <= 0 ? 0 : Math.max(1, Math.round(width * Math.min(1, ratio)));
    for (let i = 0; i < width; i++) this.put(x + i, y, i < filled ? '━' : '─', i < filled ? color : theme.line);
  }
  /** Paints pixels as half blocks; ASCII terminals get one shaded character per cell. */
  blit(pixels: Pixels, x: number, y: number): void {
    const ramp = '.:-=+*#%@';
    for (let row = 0; row * 2 < pixels.height; row++) for (let col = 0; col < pixels.width; col++) {
      const top = pixels.get(col, row * 2);
      const bottom = row * 2 + 1 < pixels.height ? pixels.get(col, row * 2 + 1) : -1;
      if (top < 0 && bottom < 0) continue;
      const cell = (y + row) * this.width + x + col;
      if (x + col < 0 || x + col >= this.width || y + row < 0 || y + row >= this.height) continue;
      const under = this.bg[cell]!;
      if (this.options.unicode) {
        this.put(x + col, y + row, top < 0 ? '▄' : '▀', top < 0 ? bottom : top, { bg: top < 0 ? under : bottom < 0 ? under : bottom });
      } else {
        const color = mix(top < 0 ? under : top, bottom < 0 ? under : bottom, 0.5);
        const light = (((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11) / 255;
        this.put(x + col, y + row, ramp[Math.min(ramp.length - 1, Math.floor(light * ramp.length))]!, mix(color, theme.white, 0.15));
      }
    }
  }
  /** Paints pixels as braille dots, eight per cell, for fine shapes on a plain background. */
  dots(pixels: Pixels, x: number, y: number): void {
    const bits = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]];
    for (let row = 0; row * 4 < pixels.height; row++) for (let col = 0; col * 2 < pixels.width; col++) {
      let pattern = 0, color = -1;
      for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 2; dx++) {
        const px = col * 2 + dx, py = row * 4 + dy;
        const dot = px < pixels.width && py < pixels.height ? pixels.get(px, py) : -1;
        if (dot < 0) continue;
        // A cell has one color, so a blue line hides the gray dots next to it and stays thin.
        if (dot === theme.blue && color !== theme.blue) pattern = 0;
        if (color === theme.blue && dot !== theme.blue) continue;
        pattern |= bits[dy]![dx]!;
        color = dot === theme.blue ? dot : Math.max(color, dot);
      }
      if (pattern) this.put(x + col, y + row, String.fromCharCode(0x2800 + pattern), color);
    }
  }
  /** Fades the text in from the background; progress runs from 0 to 1. */
  fade(progress: number): void {
    for (let i = 0; i < this.fg.length; i++) this.fg[i] = mix(this.bg[i]!, this.fg[i]!, progress);
  }
  /** Plain text of the frame, used by tests and screenshots. */
  toLines(): string[] {
    const lines: string[] = [];
    for (let y = 0; y < this.height; y++) lines.push(this.chars.slice(y * this.width, (y + 1) * this.width).map(c => this.options.unicode ? c : toAscii(c)).join(''));
    return lines;
  }
  private color(value: number, base: 38 | 48): string {
    const r = (value >> 16) & 255, g = (value >> 8) & 255, b = value & 255;
    if (this.options.depth === 24) return `${base};2;${r};${g};${b}`;
    // The 256-color cube has no dark blues between black and navy, so dark panels use grays.
    if (Math.max(r, g, b) < 88 || Math.max(r, g, b) - Math.min(r, g, b) < 12) {
      const gray = Math.round(((r + g + b) / 3 - 8) / 10);
      return `${base};5;${gray < 0 ? 16 : gray > 23 ? 231 : 232 + gray}`;
    }
    const step = (v: number): number => v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.floor((v - 35) / 40));
    return `${base};5;${16 + 36 * step(r) + 6 * step(g) + step(b)}`;
  }
  /** Escape sequences for only the cells that changed since the previous flush. */
  flush(): string {
    let out = '';
    let style = '';
    let cursor = -1;
    for (let i = 0; i < this.chars.length; i++) {
      // The bottom-right cell would scroll some terminals.
      if (i === this.chars.length - 1) break;
      const char = this.options.unicode ? this.chars[i]! : toAscii(this.chars[i]!);
      const sgr = `0;${this.attr[i]! & 1 ? '1;' : ''}${this.attr[i]! & 2 ? '4;' : ''}${this.color(this.fg[i]!, 38)};${this.color(this.bg[i]!, 48)}`;
      const signature = `${sgr}${char}`;
      if (this.last[i] === signature) continue;
      this.last[i] = signature;
      if (cursor !== i || i % this.width === 0) out += `\x1b[${Math.floor(i / this.width) + 1};${i % this.width + 1}H`;
      if (style !== sgr) { out += `\x1b[${sgr}m`; style = sgr; }
      out += char;
      cursor = i + 1;
    }
    // Synchronized output: supporting terminals show the frame at once, others ignore it.
    return out ? `\x1b[?2026h${out}\x1b[0m\x1b[?2026l` : '';
  }
}
