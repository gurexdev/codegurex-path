import { Command, Option } from 'commander';
import { readFileSync } from 'node:fs';
import { getLesson, getModule, modules, validateCurriculum } from './core/curriculum.js';
import { initialState } from './core/progress.js';
import { Storage } from './core/storage.js';
import { Terminal } from './ui/terminal.js';
import { start } from './commands/start.js';
import { about, labs, practice, progress, roadmap, search } from './commands/views.js';
import { learn, lessonSession } from './commands/learning.js';
import { quiz } from './commands/quiz.js';
import { reset, settings } from './commands/settings.js';
import { forceLocale, moduleTitle, setLocale, textOf } from './i18n/index.js';
import { getMission } from './labs/missions.js';
import { canUseFullScreen, openFullScreen, type Target } from './tui/index.js';
import { toolIds, type ToolId } from './tui/views/tools.js';
import type { Context } from './commands/context.js';

export async function run(argv = process.argv): Promise<void> {
  validateCurriculum(modules);
  const metadata = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
  const cli = new Command().name('codegurex-path').description('Learn how systems work. Then learn how to secure them. / Aprende cómo funcionan los sistemas y a protegerlos.')
    .version(metadata.version).option('--plain', 'Use plain ASCII output and numbered interactive prompts')
    .option('--no-color', 'Disable colors').addOption(new Option('--lang <code>', 'Language for this run').choices(['es', 'en'])).showHelpAfterError().exitOverride();
  const context = async (readState = true): Promise<Context> => {
    const storage = new Storage();
    const state = readState ? await storage.read() : initialState();
    const options = cli.opts<{ plain?: boolean; color?: boolean; lang?: 'es' | 'en' }>();
    const plain = Boolean(options.plain);
    if (options.color === false) process.env.NO_COLOR = '1';
    forceLocale(options.lang);
    setLocale(state.settings.locale);
    const ui = new Terminal();
    ui.configure(state.settings, plain);
    return { ui, storage, state, plain };
  };
  const readOnly = (): boolean => !process.stdin.isTTY || !process.stdout.isTTY;
  // Opens the full-screen view when the terminal allows it; otherwise the classic one.
  const open = async (ctx: Context, target: Target, classic: () => void | Promise<void>): Promise<void> => {
    if (!readOnly() && canUseFullScreen(ctx)) await openFullScreen(ctx, target); else await classic();
  };
  const begin = async (): Promise<void> => { const ctx = await context(); await open(ctx, { view: 'home' }, () => start(ctx)); };
  cli.action(async () => {
    if (readOnly()) { const ctx = await context(false); ctx.ui.banner(); cli.outputHelp(); return; }
    await begin();
  });
  cli.command('start').description('Open the full-screen experience').action(begin);
  cli.command('roadmap').description('Explore the 13 stages and your completion').action(async () => { const ctx = await context(); await open(ctx, { view: 'map' }, () => roadmap(ctx)); });
  cli.command('learn <module>').description('Choose a lesson; lists lessons when output is redirected').action(async (id: string) => { getModule(id); const ctx = await context(); await open(ctx, { view: 'module', module: id }, () => learn(ctx, id, readOnly())); });
  cli.command('lesson <module> <lesson>').description('Read a lesson and answer its knowledge check')
    .option('--read-only', 'Print the lesson without prompting or saving').action(async (module: string, id: string, options: { readOnly?: boolean }) => {
      const lesson = getLesson(module, id);
      const ctx = await context();
      const print = Boolean(options.readOnly) || readOnly();
      if (print) await lessonSession(ctx, lesson, true); else await open(ctx, { view: 'lesson', module, lesson: id }, () => lessonSession(ctx, lesson));
    });
  cli.command('quiz <module>').description('Take a module quiz; requires an interactive terminal').action(async (id: string) => { getModule(id); const ctx = await context(); await open(ctx, { view: 'exam', module: id }, () => quiz(ctx, id)); });
  cli.command('labs [id]').description('Solve missions in a simulated terminal; lists them outside a terminal').action(async (id?: string) => {
    if (id) getMission(id);
    const ctx = await context(); await open(ctx, id ? { view: 'lab', id } : { view: 'labs' }, () => labs(ctx));
  });
  cli.command('tools [id]').description(`Open a visual simulator: ${toolIds.join(', ')}`).action(async (id?: string) => {
    if (id && !toolIds.includes(id as ToolId)) throw new Error(`Unknown simulator "${id}". Choose: ${toolIds.join(', ')}.`);
    const ctx = await context(); await open(ctx, id ? { view: 'tool', id: id as ToolId } : { view: 'tools' }, () => { throw new Error('Simulators need a color terminal of at least 60x20.'); });
  });
  cli.command('review').description('Review what you are about to forget (spaced repetition)').action(async () => {
    const ctx = await context(); await open(ctx, { view: 'review' }, () => { throw new Error('The review needs a color terminal of at least 60x20.'); });
  });
  cli.command('search <words...>').description('Find lessons in Spanish or English').action(async (words: string[]) => { const ctx = await context(), query = words.join(' '); await open(ctx, { view: 'search', query }, () => search(ctx, query)); });
  cli.command('practice <module> [lesson]').description('Show safe exercises; never runs their commands').action(async (id: string, lessonId?: string) => {
    const module = getModule(id);
    const lessons = lessonId ? [getLesson(id, lessonId)] : module.lessons;
    const ctx = await context();
    for (const lesson of lessons) { ctx.ui.title(`${moduleTitle(module)} / ${textOf(lesson).title}`); practice(ctx, lesson); }
  });
  cli.command('progress').description('Show local completion, XP and latest quiz scores')
    .option('--json', 'Print machine-readable progress').action(async (options: { json?: boolean }) => {
      const ctx = await context(); if (options.json) console.log(JSON.stringify(ctx.state, null, 2)); else await open(ctx, { view: 'progress' }, () => progress(ctx));
    });
  cli.command('settings').description('Edit display preferences; prints settings outside a terminal').action(async () => { const ctx = await context(); await open(ctx, { view: 'settings' }, () => settings(ctx)); });
  cli.command('reset').description('Archive progress and settings, then start fresh; requires confirmation')
    .option('--confirm <word>', 'Explicit non-interactive confirmation: RESET').action(async (options: { confirm?: string }) => { await reset(await context(false), options.confirm); });
  cli.command('about').description('Show the project philosophy and brand').action(async () => { const ctx = await context(); await open(ctx, { view: 'about' }, () => about(ctx)); });
  await cli.parseAsync(argv);
}
