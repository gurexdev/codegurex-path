import type { Context } from '../commands/context.js';
import { getLesson, getModule } from '../core/curriculum.js';
import { getMission } from '../labs/missions.js';
import { App, MIN_HEIGHT, MIN_WIDTH, type View } from './app.js';
import { AboutView, BootView, HomeView, ProgressView, SettingsView, WelcomeView } from './views/home.js';
import { LabsView, LabView } from './views/labs.js';
import { ExamView, MapView, ModuleView, ReviewView, SearchView } from './views/learn.js';
import { LessonView } from './views/lesson.js';
import { openTool, ToolsView, type ToolId } from './views/tools.js';

export type Target = { view: 'home' | 'map' | 'labs' | 'tools' | 'review' | 'progress' | 'settings' | 'about' } | { view: 'search'; query: string } | { view: 'module' | 'exam'; module: string }
  | { view: 'lesson'; module: string; lesson: string } | { view: 'lab'; id: string } | { view: 'tool'; id: ToolId };

/** Full screen needs a real terminal with 256 colors and enough room. */
export function canUseFullScreen(ctx: Context, stdout = process.stdout): boolean {
  return !ctx.plain && ctx.ui.caps.tty && !ctx.ui.caps.limited && ctx.ui.caps.color && Boolean(process.stdin.isTTY)
    && (stdout.getColorDepth?.() ?? 1) >= 8 && (stdout.columns || 0) >= MIN_WIDTH && (stdout.rows || 0) >= MIN_HEIGHT;
}
function build(app: App, target: Target): View {
  switch (target.view) {
    case 'map': return new MapView(app);
    case 'labs': return new LabsView(app);
    case 'tools': return new ToolsView(app);
    case 'review': return new ReviewView(app);
    case 'progress': return new ProgressView(app);
    case 'settings': return new SettingsView(app);
    case 'about': return new AboutView(app);
    case 'search': return new SearchView(app, target.query);
    case 'module': return new ModuleView(app, getModule(target.module));
    case 'exam': return new ExamView(app, getModule(target.module));
    case 'lesson': return new LessonView(app, getLesson(target.module, target.lesson));
    case 'lab': return new LabView(app, getMission(target.id));
    case 'tool': return openTool(app, target.id);
    case 'home': {
      const next = (): View => app.state.settings.onboardingDone ? new HomeView(app) : new WelcomeView(app);
      return app.motion ? new BootView(app, next) : next();
    }
  }
}
export async function openFullScreen(ctx: Context, target: Target = { view: 'home' }): Promise<void> {
  const app = new App(ctx);
  await app.run(build(app, target));
}
