import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Context } from '../src/commands/context.js';
import { allLessons, getLesson, getModule, lessonKey, modules } from '../src/core/curriculum.js';
import { Storage } from '../src/core/storage.js';
import { setLocale, textOf } from '../src/i18n/index.js';
import { getMission } from '../src/labs/missions.js';
import { App, type Key, type View } from '../src/tui/app.js';
import { isLand } from '../src/tui/globe.js';
import { Screen } from '../src/tui/screen.js';
import { QuestionCard } from '../src/tui/widgets.js';
import { AboutView, HomeView, ProgressView, SettingsView, WelcomeView } from '../src/tui/views/home.js';
import { LabsView, LabView } from '../src/tui/views/labs.js';
import { ExamView, MapView, ModuleView, ReviewView, SearchView } from '../src/tui/views/learn.js';
import { LessonView } from '../src/tui/views/lesson.js';
import { agentOutcome, AgentView, AvalancheView, hashBits, parseSubnet, SubnetView, TlsView, ToolsView } from '../src/tui/views/tools.js';
import { Terminal } from '../src/ui/terminal.js';

let ctx: Context, app: App;
const key = (name: string, text = ''): Key => ({ name, text, ctrl: false });
const type = async (view: View, text: string): Promise<void> => { for (const c of text) await view.key(key(c, c)); await view.key(key('return')); };
const draw = (view: View, width = 80, height = 24, unicode = true): string => {
  const screen = new Screen(width, height, { unicode, depth: 24 });
  view.draw(screen, 2);
  return screen.toLines().join('\n');
};
beforeEach(async () => {
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  const storage = new Storage(await mkdtemp(join(tmpdir(), 'codegurex-tui-')));
  ctx = { storage, state: await storage.read(), ui: new Terminal(), plain: false };
  setLocale('en');
  ctx.state.settings.locale = 'en';
  await storage.update(state => { state.settings.locale = 'en'; });
  app = new App(ctx);
});
afterEach(async () => { vi.restoreAllMocks(); setLocale('en'); await rm(ctx.storage.directory, { recursive: true, force: true }); });

describe('screen', () => {
  it('writes only what changed and never the last cell', () => {
    const screen = new Screen(10, 3, { unicode: true, depth: 24 });
    expect(screen.flush()).toContain('\x1b[1;1H');
    expect(screen.flush()).toBe('');
    screen.text(2, 1, 'ñ');
    expect(screen.flush()).toMatch(/\x1b\[2;3H.*ñ/);
    screen.put(9, 2, 'X', 0xffffff);
    expect(screen.flush()).toBe('');
  });
  it('cuts long text and maps glyphs to ASCII', () => {
    const screen = new Screen(12, 3, { unicode: false, depth: 8 });
    screen.text(0, 0, 'abcdefghijklmnop');
    screen.bar(0, 1, 12, 0.5);
    const out = screen.toLines();
    expect(out[0]).toBe('abcdefghijk.');
    expect(out[1]).toBe('======------');
    expect(screen.flush()).toMatch(/38;5;\d+/);
  });
  it('knows where the continents are', () => {
    expect(isLand(-1.5, -78)).toBe(true);
    expect(isLand(40, -4)).toBe(true);
    expect(isLand(0, -30)).toBe(false);
  });
});

describe('views', () => {
  const sizes = [[60, 20], [80, 24], [120, 36], [200, 60]] as const;
  it('draw at every supported size, in both languages and in ASCII', () => {
    const views = [new HomeView(app), new WelcomeView(app), new MapView(app), new LabsView(app), new ToolsView(app), new ReviewView(app), new SearchView(app), new ProgressView(app), new SettingsView(app), new AboutView(app),
      new SubnetView(app), new AvalancheView(app), new TlsView(app), new AgentView(app), new ModuleView(app, getModule('networking')), new ExamView(app, getModule('future')), new LabView(app, getMission('hijacked-agent'))];
    for (const locale of ['en', 'es'] as const) { setLocale(locale); for (const view of views) for (const [w, h] of sizes) for (const unicode of [true, false]) {
      const text = draw(view, w, h, unicode);
      expect(text.trim().length).toBeGreaterThan(40);
      if (!unicode) expect(text).not.toMatch(/[\u2190-\u28ff]/);
    } }
  });
  it('fits every question and its feedback in the smallest window', () => {
    for (const locale of ['en', 'es'] as const) { setLocale(locale); for (const lesson of allLessons) {
      const card = new QuestionCard(lesson, () => 0);
      const screen = new Screen(60, 20, { unicode: true, depth: 24 });
      expect(6 + card.draw(screen, 3, 6, 54), `${lessonKey(lesson)} ${locale}`).toBeLessThanOrEqual(19);
      card.answered = lesson.question.answer;
      expect(6 + card.draw(screen, 3, 6, 54), `${lessonKey(lesson)} ${locale} answered`).toBeLessThanOrEqual(19);
    } }
  });
  it('shows every diagram label at the standard size', () => {
    for (const locale of ['en', 'es'] as const) { setLocale(locale); for (const lesson of allLessons) {
      const text = draw(new LessonView(app, lesson));
      expect(text).toContain(textOf(lesson).title.slice(0, 20));
      for (const step of lesson.flow?.[locale] ?? []) expect(text, lessonKey(lesson)).toContain(step);
    } }
  });
  it('asks for a larger window instead of breaking', () => {
    app.push(new HomeView(app));
    expect(app.compose(new Screen(40, 10, { unicode: true, depth: 24 })).toLines().join('\n')).toContain('60x20');
  });
});

describe('learning flow', () => {
  it('completes a lesson, awards XP once and schedules a missed question', async () => {
    const lesson = getLesson('future', 'passkeys');
    await LessonView.open(app, lesson);
    const view = new LessonView(app, lesson);
    await view.key(key('5', '5'));
    const press = async (correct: boolean): Promise<void> => {
      const card = (view as unknown as { card: QuestionCard }).card;
      const wanted = card.order.findIndex(choice => (choice === lesson.question.answer) === correct);
      await view.key(key(String(wanted + 1), String(wanted + 1)));
    };
    await press(false);
    expect(draw(view)).toContain('Not quite');
    expect((await ctx.storage.read()).xp).toBe(0);
    await view.key(key('return'));
    await press(true);
    const state = await ctx.storage.read();
    expect(state).toMatchObject({ xp: 10, currentLesson: 'passkeys', completedLessons: ['future/passkeys'] });
    expect(Date.parse(state.review['future/passkeys']!.due)).toBeLessThanOrEqual(Date.now());
    expect(draw(new ReviewView(app))).toContain('1/1');
  });
  it('saves an exam and sends mistakes to the review', async () => {
    const module = getModule('cloud'), view = new ExamView(app, module);
    const cards = (view as unknown as { cards: QuestionCard[] }).cards;
    for (const [i, card] of cards.entries()) {
      const position = card.order.findIndex(c => (c === card.lesson.question.answer) === (i > 0));
      await view.key(key(String(position + 1), String(position + 1)));
      await view.key(key('return'));
    }
    const state = await ctx.storage.read();
    expect(state.quizScores.cloud).toMatchObject({ score: 3, total: 4, review: ['shared-responsibility'] });
    expect(Object.keys(state.review)).toEqual(['cloud/shared-responsibility']);
    expect(state.xp).toBe(0);
  });
  it('solves a lab from the keyboard', async () => {
    const view = new LabView(app, getMission('runaway-process'));
    await type(view, 'ps');
    expect(draw(view)).toContain('kworkerd');
    await type(view, 'kill 3055');
    expect(draw(view)).toContain('restart');
    await type(view, 'restart');
    await type(view, 'kill 4242');
    expect(await ctx.storage.read()).toMatchObject({ completedLabs: ['runaway-process'], xp: 25 });
    expect(draw(view)).toContain('accomplished');
  });
  it('keeps the session open when progress cannot be saved', async () => {
    ctx.state.settings.motion = 'off';
    app = new App(ctx);
    vi.spyOn(ctx.storage, 'update').mockRejectedValue(new Error('disk full'));
    app.push(new HomeView(app));
    expect(await app.save(() => {})).toBe(false);
    expect(app.compose(new Screen(80, 24, { unicode: true, depth: 24 })).toLines().at(-1)).toContain('disk full');
  });
  it('changes the language and remembers it', async () => {
    const home = new HomeView(app);
    await home.key(key('l', 'l'));
    expect(draw(home)).toContain('Seguir aprendiendo');
    expect((await ctx.storage.read()).settings.locale).toBe('es');
  });
  it('walks the map through every stage', async () => {
    const map = new MapView(app);
    draw(map, 80, 24);
    const at = (): number => (map as unknown as { selected: number }).selected;
    await map.key(key('left'));
    expect(at()).toBe(0);
    await map.key(key('down'));
    expect(at()).toBe(4);
    for (let i = 0; i < 20; i++) await map.key(key('right'));
    expect(at()).toBe(modules.length);
  });
});

describe('simulators', () => {
  it('compute subnets, including the edges', () => {
    expect(parseSubnet('192.168.10.42/26')).toMatchObject({ network: '192.168.10.0', last: '192.168.10.63', mask: '255.255.255.192', total: 64 });
    expect(parseSubnet('255.255.255.255/0')).toMatchObject({ network: '0.0.0.0', last: '255.255.255.255', mask: '0.0.0.0', total: 2 ** 32 });
    expect(parseSubnet('10.0.0.1/32')).toMatchObject({ network: '10.0.0.1', last: '10.0.0.1', total: 1 });
    for (const bad of ['', '1.2.3/8', '256.0.0.1/8', '1.2.3.4/33']) expect(parseSubnet(bad)).toBeUndefined();
  });
  it('model the hash and the agent honestly', () => {
    expect(hashBits('a')).toHaveLength(256);
    const none = { marking: false, privilege: false, allowlist: false, approval: false };
    expect(agentOutcome(none)).toBeUndefined();
    expect(agentOutcome({ ...none, marking: true })).toBeUndefined();
    expect(agentOutcome({ ...none, privilege: true })).toBe(2);
    expect(agentOutcome({ ...none, approval: true })).toBe(3);
  });
});
