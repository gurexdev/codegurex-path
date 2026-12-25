import { getLocale, textOf, tr } from '../i18n/index.js';
import { level } from '../core/progress.js';
import { lessonKey } from '../core/curriculum.js';
import { wrap } from '../ui/terminal.js';
import type { Lesson } from '../types/curriculum.js';
import type { App, Key } from './app.js';
import { Pixels, type Screen } from './screen.js';
import { theme } from './theme.js';

export interface Line { text: string; color?: number; bold?: boolean }
export const paragraph = (text: string, width: number, color: number = theme.text, bold = false): Line[] =>
  wrap(text, width).split('\n').map(line => ({ text: line, color, bold }));

// Five-by-five pixel letters for the name on the home screen.
const letters: Record<string, string> = {
  C: '11111100001000010000 11111', O: '11111100011000110001 11111', D: '11110100011000110001 11110', E: '11111100001111010000 11111',
  G: '11111100001001110001 11111', U: '10001100011000110001 11111', R: '11111100011111110010 10001', X: '10001010100010001010 10001',
};
export const NAME_WIDTH = 9 * 6 - 1;
/** Draws CODEGUREX in solid blocks, three rows tall. */
export function wordmark(screen: Screen, x: number, y: number): void {
  const pixels = new Pixels(NAME_WIDTH, 6);
  [...'CODEGUREX'].forEach((letter, i) => [...letters[letter]!.replace(' ', '')].forEach((bit, n) => { if (bit === '1') pixels.set(i * 6 + n % 5, Math.floor(n / 5), theme.white); }));
  screen.blit(pixels, x, y);
}
export function header(screen: Screen, app: App, crumb: string): void {
  const at = screen.text(2, 0, 'CodeGurex Path', theme.white, { bold: true });
  const { number, name } = level(app.state.xp);
  const right = `${tr('Lv', 'Nv')} ${number} ${name[getLocale()]}  ${app.state.xp} XP`;
  const start = screen.width - right.length - 2;
  screen.text(start, 0, right, theme.muted);
  if (crumb) screen.text(at + 2, 0, crumb, theme.muted, { max: Math.max(0, start - at - 4) });
}
export function footer(screen: Screen, keys: [key: string, label: string][]): void {
  let x = 2;
  const y = screen.height - 1;
  screen.fill(0, y, screen.width, 1, theme.bg);
  for (const [key, label] of keys) {
    if (x + key.length + label.length + 3 > screen.width) break;
    x = screen.text(x, y, key, theme.soft) + 1;
    x = screen.text(x, y, label, theme.faint) + 3;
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
    screen.put(x + width + 1, y + i, '·', i >= top && i < top + size ? theme.muted : theme.line);
  }
  return max;
}
/** Diagram on one line: a dot travels through the steps. Returns the rows used. */
export function flow(screen: Screen, steps: string[], x: number, y: number, width: number, time: number): number {
  const cycle = (time * 0.9) % (steps.length + 0.6), active = Math.floor(cycle);
  const room = width - steps.join('').length;
  const gap = Math.min(12, Math.floor(room / Math.max(1, steps.length - 1)));
  let col = x;
  steps.forEach((step, i) => {
    const on = i === active;
    col = screen.text(col, y, step, on ? theme.white : theme.muted, { bold: on });
    if (i === steps.length - 1) return;
    const line = gap - 2, dot = on ? Math.floor((cycle - active) * line) : -1;
    for (let c = 0; c < line; c++) screen.put(col + 1 + c, y, c === dot ? '●' : '─', c === dot ? theme.blue : theme.line);
    col += gap;
  });
  return 1;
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
    if (on) screen.fill(x, row, width, 1, theme.blue);
    const style = { bg: on ? theme.blue : theme.bg, bold: on };
    const note = item.note ?? '';
    if (item.mark) screen.text(x + 2, row, item.mark, on ? theme.white : item.color ?? theme.muted, style);
    const start = x + (item.mark === undefined ? 2 : 4);
    screen.text(start, row, item.label, on ? theme.white : theme.soft, { ...style, max: Math.max(1, x + width - start - (note ? note.length + 2 : 1)) });
    if (note) screen.text(x + width - note.length - 1, row, note, on ? theme.white : theme.faint, style);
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
      const picked = on && this.answered === undefined, bg = picked ? theme.blue : theme.bg;
      if (picked) screen.fill(x, row, width, lines.length, bg);
      const tone = right ? theme.good : wrong ? theme.bad : picked ? theme.white : theme.faint;
      lines.forEach((line, n) => screen.text(x + 5, row + n, line, picked || right || wrong ? theme.white : theme.soft, { bg, bold: picked || right }));
      screen.text(x + 2, row, right ? '✓' : wrong ? '×' : String(i + 1), tone, { bg, bold: true });
      row += lines.length + gap;
    });
    for (const line of feedback) screen.text(x, row++, line, this.correct ? theme.good : theme.bad);
    return row - y;
  }
}
