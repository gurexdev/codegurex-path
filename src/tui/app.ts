import { emitKeypressEvents, type Interface } from 'node:readline';
import type { Context } from '../commands/context.js';
import { refresh, update } from '../commands/context.js';
import type { State } from '../types/progress.js';
import { tr } from '../i18n/index.js';
import { Screen } from './screen.js';
import { theme } from './theme.js';

export interface Key { name: string; text: string; ctrl: boolean }
export interface View {
  /** Redraw continuously while visible. Otherwise a frame is drawn per key press. */
  animated?: boolean;
  /** The view receives every printable key, so global letter shortcuts are off. */
  typing?: boolean;
  draw(screen: Screen, time: number): void;
  key(key: Key): void | Promise<void>;
  resume?(): void;
}
export const MIN_WIDTH = 60;
export const MIN_HEIGHT = 20;
const FRAME = 50;
const IDLE = 90_000;
const DECODE = 0.35;

export class App {
  private stack: View[] = [];
  private screen: Screen;
  private timer: NodeJS.Timeout | undefined;
  private startedAt = 0;
  private changedAt = 0;
  private lastKey = Date.now();
  private blocked = false;
  private queue: Promise<void> = Promise.resolve();
  private notice = '';
  private finish: (() => void) | undefined;
  private fail: ((error: unknown) => void) | undefined;
  private readonly out = process.stdout;

  constructor(readonly ctx: Context) {
    this.screen = new Screen(this.out.columns || 80, this.out.rows || 24, { unicode: ctx.ui.caps.unicode, depth: (this.out.getColorDepth?.() ?? 8) >= 24 ? 24 : 8 });
  }
  get state(): State { return this.ctx.state; }
  get motion(): boolean { return this.ctx.state.settings.motion !== 'off'; }
  /** Seconds since the current view appeared. */
  get age(): number { return (Date.now() - this.changedAt) / 1000; }

  push(view: View): void { this.stack.push(view); this.changedAt = Date.now(); this.render(); }
  replace(view: View): void { this.stack.pop(); this.push(view); }
  back(): void {
    this.stack.pop();
    if (!this.stack.length) { this.finish?.(); return; }
    this.changedAt = Date.now();
    this.stack.at(-1)!.resume?.();
    this.render();
  }
  quit(): void { this.finish?.(); }
  /** Saves a change. A failed save keeps the session open and explains the problem. */
  async save(change: (state: State) => void): Promise<boolean> {
    try { await update(this.ctx, change); this.notice = ''; return true; }
    catch (error) {
      this.notice = tr('Not saved: ', 'No se guardó: ') + (error instanceof Error ? error.message : String(error));
      return false;
    }
  }

  async run(first: View): Promise<void> {
    const onKey = (text: string | undefined, key: { name?: string; ctrl?: boolean; meta?: boolean } | undefined): void => {
      this.handle({ name: key?.name ?? text ?? '', text: text && text >= ' ' && text !== '\x7f' && !key?.ctrl && !key?.meta && !text.startsWith('\x1b') ? text : '', ctrl: Boolean(key?.ctrl) });
    };
    const onResize = (): void => { this.screen.resize(this.out.columns || 80, this.out.rows || 24); this.out.write('\x1b[2J'); this.render(); };
    const onDrain = (): void => { this.blocked = false; };
    const onSignal = (): void => this.quit();
    const restore = (): void => { this.out.write('\x1b[0m\x1b[?25h\x1b[?7h\x1b[?1049l'); };
    // A short escape timeout keeps Esc responsive without breaking arrow-key sequences.
    emitKeypressEvents(process.stdin, { escapeCodeTimeout: 60 } as unknown as Interface);
    process.once('exit', restore);
    this.out.write('\x1b[?1049h\x1b[?25l\x1b[?7l\x1b[2J\x1b]0;CodeGurex Path\x07');
    try {
      await refresh(this.ctx);
      process.stdin.setRawMode(true);
      process.stdin.on('keypress', onKey).resume();
      this.out.on('resize', onResize).on('drain', onDrain);
      for (const signal of ['SIGTERM', 'SIGHUP', 'SIGINT'] as const) process.once(signal, onSignal);
      this.startedAt = Date.now();
      await new Promise<void>((resolve, reject) => {
        this.finish = resolve;
        this.fail = reject;
        this.push(first);
        this.timer = setInterval(() => {
          const view = this.stack.at(-1);
          const active = Date.now() - this.lastKey < IDLE;
          if (!this.blocked && view && this.motion && ((view.animated && active) || this.age < DECODE + 0.1)) this.render();
        }, FRAME);
      });
    } finally {
      clearInterval(this.timer);
      process.stdin.off('keypress', onKey).pause();
      if (process.stdin.isTTY) process.stdin.setRawMode(false);
      this.out.off('resize', onResize).off('drain', onDrain);
      for (const signal of ['SIGTERM', 'SIGHUP', 'SIGINT'] as const) process.off(signal, onSignal);
      process.off('exit', restore);
      restore();
    }
  }

  private handle(key: Key): void {
    if (key.ctrl && key.name === 'c') { this.quit(); return; }
    this.lastKey = Date.now();
    // Keys run one after another, so fast typing and pasted text are never dropped.
    this.queue = this.queue.then(async () => { await this.stack.at(-1)?.key(key); this.render(); }).catch(error => this.fail?.(error));
  }
  /** Draws the current view into the buffer without writing it. */
  compose(screen = this.screen): Screen {
    const time = this.motion ? (Date.now() - this.startedAt) / 1000 : 4;
    screen.clear();
    if (screen.width < MIN_WIDTH || screen.height < MIN_HEIGHT) {
      const middle = Math.floor(screen.height / 2);
      screen.center(middle - 1, 'CODEGUREX PATH', theme.bright, { bold: true });
      screen.center(middle, tr(`Enlarge the window to ${MIN_WIDTH}x${MIN_HEIGHT}`, `Agranda la ventana a ${MIN_WIDTH}x${MIN_HEIGHT}`), theme.soft);
      screen.center(middle + 1, `${screen.width}x${screen.height}`, theme.muted);
      return screen;
    }
    this.stack.at(-1)?.draw(screen, time);
    if (this.notice) { screen.fill(0, screen.height - 1, screen.width, 1, 0x4a1f2a); screen.text(1, screen.height - 1, this.notice, theme.white, { bg: 0x4a1f2a, max: screen.width - 2 }); }
    if (this.motion && this.age < DECODE) screen.decode(this.age / DECODE, Math.floor(time * 20));
    return screen;
  }
  render(): void {
    if (!this.stack.length) return;
    const frame = this.compose().flush();
    if (frame) this.blocked = !this.out.write(frame);
  }
}
