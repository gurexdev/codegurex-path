import { getLocale, textOf, tr } from '../i18n/index.js';
import { level } from '../core/progress.js';
import { lessonKey } from '../core/curriculum.js';
import { wrap } from '../ui/terminal.js';
import type { Lesson } from '../types/curriculum.js';
import type { App, Key } from './app.js';
import type { Screen } from './screen.js';
import { gradient, mix, noise, theme } from './theme.js';

export interface Line { text: string; color?: number; bold?: boolean }
export const paragraph = (text: string, width: number, color: number = theme.text, bold = false): Line[] =>
  wrap(text, width).split('\n').map(line => ({ text: line, color, bold }));

export function brand(screen: Screen, x: number, y: number, text: string, time = -1): void {
  const glyphs = [...text];
  const shine = time < 0 ? -1 : (time * 0.35) % 2.2 - 0.2;
  glyphs.forEach((glyph, i) => screen.put(x + i, y, glyph, gradient(i / glyphs.length, shine), { bold: true }));
}
export function stars(screen: Screen, time: number): void {
  for (let y = 0; y < screen.height; y++) for (let x = 0; x < screen.width; x++) {
    const seed = noise(x * 3, y * 7);
    if (seed > 0.985) screen.put(x, y, seed > 0.997 ? '•' : '·', mix(theme.bg, theme.soft, 0.25 + 0.35 * (1 + Math.sin(time * 1.6 + seed * 9000)) / 2));
  }
}
export function header(screen: Screen, app: App, crumb: string): void {
  screen.text(2, 0, '◢◣', theme.bright, { bold: true });
  brand(screen, 5, 0, 'CODEGUREX PATH');
  const { number, name } = level(app.state.xp);
  const right = `${tr('Lv', 'Nv')} ${number} ${name[getLocale()]}  ${app.state.xp} XP`;
  const start = screen.width - right.length - 2;
  screen.text(start, 0, right, theme.accent, { bold: true });
  if (crumb) screen.text(20, 0, `/ ${crumb}`, theme.muted, { max: Math.max(0, start - 22) });
  for (let x = 0; x < screen.width; x++) screen.put(x, 1, '─', mix(theme.accent, theme.bg, x / screen.width));
}
export function footer(screen: Screen, keys: [key: string, label: string][]): void {
  let x = 2;
  const y = screen.height - 1;
  screen.fill(0, y, screen.width, 1, theme.bg);
  for (const [key, label] of keys) {
    if (x + key.length + label.length + 3 > screen.width) break;
    x = screen.text(x, y, key, theme.bright, { bold: true }) + 1;
    x = screen.text(x, y, label, theme.muted) + 3;
  }
}
/** Draws lines with a scroll offset and returns the largest valid offset. */
export function scrollable(screen: Screen, lines: Line[], x: number, y: number, width: number, height: number, offset: number): number {
  const max = Math.max(0, lines.length - height);
  const from = Math.max(0, Math.min(max, offset));
  lines.slice(from, from + height).forEach((line, i) => screen.text(x, y + i, line.text, line.color, { bold: Boolean(line.bold), max: width }));
  if (max) for (let i = 0; i < height; i++) {
    const size = Math.max(1, Math.round(height * height / lines.length));
    const top = Math.round((height - size) * from / max);
    screen.put(x + width + 1, y + i, '│', i >= top && i < top + size ? theme.accent : theme.line);
  }
  return max;
}
/** Animated diagram: a pulse travels through the steps. Returns the rows used. */
export function flow(screen: Screen, steps: string[], x: number, y: number, width: number, time: number): number {
  const gap = 4;
  const box = Math.min(20, Math.floor((width - gap * (steps.length - 1)) / steps.length));
  const cycle = (time * 1.1) % (steps.length + 0.6);
  const active = Math.floor(cycle);
  if (steps.some(step => step.length > box - 2)) {
    let col = x;
    steps.forEach((step, i) => {
      if (col + step.length > x + width) return;
      col = screen.text(col, y, step, i === active ? theme.white : theme.accent, { bold: i === active });
      if (i < steps.length - 1) col = screen.text(col, y, ' → ', theme.faint);
    });
    return 1;
  }
  const total = box * steps.length + gap * (steps.length - 1);
  const left = x + Math.floor((width - total) / 2);
  steps.forEach((step, i) => {
    const bx = left + i * (box + gap);
    const on = i === active;
    screen.box(bx, y, box, 3, on ? theme.bright : theme.deep, on ? 0x123f4a : theme.panel);
    screen.center(y + 1, step, on ? theme.white : theme.soft, { bg: on ? 0x123f4a : theme.panel, bold: on }, bx + 1, box - 2);
    if (i === steps.length - 1) return;
    const dot = on ? Math.floor((cycle - active) * gap) : -1;
    for (let c = 0; c < gap; c++) screen.put(bx + box + c, y + 1, c === dot ? '●' : c === gap - 1 ? '▸' : '─', c === dot ? theme.warn : i < active ? theme.accent : theme.faint);
  });
  return 3;
}
/** A short burst of particles that celebrates an achievement. */
export function burst(screen: Screen, x: number, y: number, age: number): void {
  if (age < 0 || age > 1.3) return;
  for (let i = 0; i < 70; i++) {
    const angle = noise(i, 1) * Math.PI * 2, speed = 8 + noise(i, 2) * 30;
    const px = Math.round(x + Math.cos(angle) * speed * age), py = Math.round(y + Math.sin(angle) * speed * 0.45 * age + age * age * 4);
    if (py < 2 || py >= screen.height - 1 || px < 2 || px >= screen.width - 2) continue;
    // Sparks stay out of the text, including the spaces between words.
    if (![-2, -1, 0, 1, 2].every(offset => screen.isEmpty(px + offset, py))) continue;
    screen.put(px, py, '•·*+'[i % 4]!, mix([theme.bright, theme.warn, theme.violet, theme.good][i % 4]!, theme.bg, age / 1.3));
  }
}
export function move(index: number, key: Key, length: number): number {
  if (!length) return 0;
  if (key.name === 'up' || key.name === 'k') return (index + length - 1) % length;
  if (key.name === 'down' || key.name === 'j') return (index + 1) % length;
  if (key.name === 'home') return 0;
  if (key.name === 'end') return length - 1;
  return index;
}
export const isBack = (key: Key): boolean => ['escape', 'backspace', 'q'].includes(key.name);
export const isEnter = (key: Key): boolean => key.name === 'return' || key.name === 'enter' || key.name === 'space';

export interface MenuItem { label: string; note?: string; mark?: string; color?: number }
export function menu(screen: Screen, items: MenuItem[], selected: number, x: number, y: number, width: number, height = items.length): void {
  const from = Math.max(0, Math.min(items.length - height, selected - Math.floor(height / 2)));
  items.slice(from, from + height).forEach((item, i) => {
    const on = from + i === selected, row = y + i;
    if (on) { screen.fill(x, row, width, 1, theme.raised); screen.put(x, row, '▌', theme.bright, { bg: theme.raised }); }
    const style = { bg: on ? theme.raised : theme.bg, bold: on };
    const note = item.note ?? '';
    if (item.mark) screen.text(x + 2, row, item.mark, item.color ?? theme.muted, style);
    const start = x + (item.mark === undefined ? 2 : 4);
    screen.text(start, row, item.label, on ? theme.white : theme.soft, { ...style, max: Math.max(1, x + width - start - (note ? note.length + 2 : 1)) });
    if (note) screen.text(x + width - note.length - 1, row, note, on ? theme.bright : theme.faint, style);
  });
}

/** One multiple-choice question. Choices are shuffled so their position gives no clue. */
export class QuestionCard {
  readonly order: number[];
  selected = 0;
  answered: number | undefined;
  constructor(readonly lesson: Lesson, random = Math.random) {
    this.order = lesson.question.choices.map((_, i) => i);
    for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j]!, this.order[i]!]; }
  }
  get key(): string { return lessonKey(this.lesson); }
  get correct(): boolean { return this.answered === this.lesson.question.answer; }
  /** Returns true when this key answered the question. */
  press(key: Key): boolean {
    if (this.answered !== undefined) return false;
    const digit = Number(key.text);
    if (Number.isInteger(digit) && digit >= 1 && digit <= this.order.length) this.selected = digit - 1;
    else if (!isEnter(key)) { this.selected = move(this.selected, key, this.order.length); return false; }
    this.answered = this.order[this.selected]!;
    return true;
  }
  retry(): void { this.answered = undefined; }
  /** Draws within `height` rows, dropping blank rows and then discarded choices if space is short. */
  draw(screen: Screen, x: number, y: number, width: number, height = screen.height - y - 1, retry = true): number {
    const { question } = textOf(this.lesson);
    const prompt = paragraph(question.prompt, width, theme.white, true);
    const choices = this.order.map(choice => wrap(question.choices[choice]!, width - 8).split('\n'));
    // A wrong answer gets a nudge, not the solution, so trying again still means something.
    const feedback = this.answered === undefined ? [] : wrap(this.correct ? `${tr('Correct.', 'Correcto.')} ${question.explanation}` : retry ? tr('Not quite. Think it over and try again.', 'Todavía no. Piénsalo e inténtalo de nuevo.') : tr('Not quite.', 'Todavía no.'), width).split('\n');
    const needed = prompt.length + choices.flat().length + feedback.length;
    const gap = needed + choices.length + 1 <= height ? 1 : 0;
    const onlyAnswer = this.answered !== undefined && needed > height;
    let row = y;
    for (const line of prompt) screen.text(x, row++, line.text, line.color, { bold: true });
    row += gap;
    this.order.forEach((choice, i) => {
      if (onlyAnswer && choice !== this.answered) return;
      const lines = choices[i]!;
      const on = i === this.selected;
      const right = this.answered !== undefined && choice === question.answer && this.correct;
      const wrong = this.answered === choice && !this.correct;
      const color = right ? theme.good : wrong ? theme.bad : on ? theme.bright : theme.line;
      const bg = right ? 0x123d36 : wrong ? 0x42242f : on ? theme.raised : theme.panel;
      screen.fill(x, row, width, lines.length, bg);
      lines.forEach((line, n) => { screen.put(x, row + n, '▌', color, { bg }); screen.text(x + 6, row + n, line, on || right ? theme.white : theme.soft, { bg, bold: on }); });
      screen.text(x + 2, row, right ? '✓' : wrong ? '×' : String(i + 1), right || wrong ? color : theme.accent, { bg, bold: true });
      row += lines.length + gap;
    });
    for (const line of feedback) screen.text(x, row++, line, this.correct ? theme.good : theme.bad);
    return row - y;
  }
}
