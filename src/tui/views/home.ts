import { allLessons, lessonKey, modules } from '../../core/curriculum.js';
import { continueLesson } from '../../core/navigation.js';
import { level, percentage } from '../../core/progress.js';
import { dueLessons } from '../../core/review.js';
import { missions } from '../../labs/missions.js';
import { getLocale, moduleTitle, setLocale, forceLocale, t, textOf, tr } from '../../i18n/index.js';
import { unicodeWordmark } from '../../ui/banner.js';
import type { Settings } from '../../types/progress.js';
import type { App, Key, View } from '../app.js';
import { globe } from '../globe.js';
import type { Screen } from '../screen.js';
import { ease, gradient, mix, noise, theme } from '../theme.js';
import { brand, footer, header, isBack, isEnter, menu, move, paragraph, scrollable, stars } from '../widgets.js';
import { LabsView } from './labs.js';
import { MapView, ReviewView, SearchView } from './learn.js';
import { LessonView } from './lesson.js';
import { ToolsView } from './tools.js';

function wordmark(screen: Screen, y: number, time: number, progress = 1): void {
  const width = unicodeWordmark[0]!.length, x = Math.floor((screen.width - width) / 2);
  const shine = (time * 0.35) % 2.4 - 0.2;
  unicodeWordmark.forEach((line, row) => [...line].forEach((glyph, col) => {
    if (glyph === ' ') return;
    const at = noise(col, row) * 0.35 + (col / width) * 0.65;
    if (at > progress) { if (at < progress + 0.18) screen.put(x + col, y + row, '01<>/#*+'[Math.floor(noise(col, row + Math.floor(time * 20)) * 8)]!, theme.deep); return; }
    screen.put(x + col, y + row, glyph, gradient(col / width, shine), { bold: true });
  }));
}

/** Opening sequence: the planet arrives, the name decodes and the tagline is typed. */
export class BootView implements View {
  animated = true;
  private readonly start = Date.now();
  private leaving = false;
  constructor(private readonly app: App, private readonly next: () => View) {}
  draw(screen: Screen, time: number): void {
    const age = (Date.now() - this.start) / 1000;
    stars(screen, time);
    const big = screen.width >= 80 && this.app.ctx.ui.caps.unicode;
    const nameRows = big ? 6 : 1;
    const room = Math.max(8, screen.height - nameRows - 5);
    const size = Math.max(4, Math.round(Math.min(screen.width - 4, room * 2) * ease(age / 1.2)));
    const even = size - size % 2;
    const top = Math.max(0, Math.floor((room - even / 2) / 2));
    screen.blit(globe(even, 6 + age * 5 * (1 - ease(age / 2.4) * 0.6)), Math.floor((screen.width - even) / 2), top);
    const y = room + 1;
    const reveal = Math.max(0, (age - 0.7) / 1);
    if (big) wordmark(screen, y, time, reveal);
    else { const name = 'CODEGUREX'; brand(screen, Math.floor((screen.width - name.length) / 2), y, name.slice(0, Math.ceil(name.length * Math.min(1, reveal))), time); }
    if (age > 1.5) screen.center(y + nameRows, 'P A T H', theme.bright, { bold: true });
    if (age > 1.7) { const text = t('tagline'); screen.center(y + nameRows + 1, text.slice(0, Math.ceil(text.length * Math.min(1, (age - 1.7) / 0.8))).padEnd(text.length), theme.soft); }
    if (age > 3.4) this.leave();
  }
  private leave(): void { if (this.leaving) return; this.leaving = true; setImmediate(() => this.app.replace(this.next())); }
  key(): void { this.leave(); }
}

/** First run: language, then where to begin. */
export class WelcomeView implements View {
  animated = true;
  private step = 0;
  private selected = getLocale() === 'es' ? 0 : 1;
  constructor(private readonly app: App) {}
  private options(): string[] { return this.step === 0 ? ['Español', 'English'] : [t('start'), t('roadmap'), t('experienced')]; }
  draw(screen: Screen, time: number): void {
    stars(screen, time);
    const size = Math.min(screen.width - 4, (screen.height - 11) * 2);
    if (size >= 12) screen.blit(globe(size - size % 2, time), Math.floor((screen.width - size) / 2), 1);
    const y = screen.height - 9;
    screen.center(y, this.step === 0 ? 'Elige tu idioma / Choose your language' : tr('Where do we begin?', '¿Por dónde empezamos?'), theme.white, { bold: true });
    const width = 40;
    menu(screen, this.options().map(label => ({ label })), this.selected, Math.floor((screen.width - width) / 2), y + 2, width);
    footer(screen, [['↑↓', tr('Choose', 'Elegir')], ['Enter', tr('Continue', 'Continuar')]]);
  }
  async key(key: Key): Promise<void> {
    if (key.name === 'escape' && this.step === 1) { this.step = 0; this.selected = getLocale() === 'es' ? 0 : 1; return; }
    this.selected = move(this.selected, key, this.options().length);
    if (!isEnter(key)) return;
    if (this.step === 0) { await chooseLocale(this.app, this.selected === 0 ? 'es' : 'en'); this.step = 1; this.selected = 0; return; }
    const choice = this.selected;
    await this.app.save(state => { state.settings.onboardingDone = true; });
    this.app.replace(new HomeView(this.app));
    if (choice === 0) await LessonView.open(this.app, allLessons[0]!); else this.app.push(new MapView(this.app));
  }
}
async function chooseLocale(app: App, locale: Settings['locale']): Promise<void> {
  forceLocale(undefined);
  setLocale(locale);
  await app.save(state => { state.settings.locale = locale; });
}

export class HomeView implements View {
  animated = true;
  private selected = 0;
  constructor(private readonly app: App) {}
  private items(): { label: string; note?: string; run: () => void | Promise<void> }[] {
    const { app } = this, due = dueLessons(app.state).length, next = continueLesson(app.state);
    return [
      { label: t('continue'), run: () => next ? LessonView.open(app, next) : app.push(new MapView(app)) },
      { label: tr('Map of the route', 'Mapa de la ruta'), note: `${percentage(app.state)}%`, run: () => app.push(new MapView(app)) },
      { label: tr('Labs', 'Laboratorios'), note: `${app.state.completedLabs.length}/${missions.length}`, run: () => app.push(new LabsView(app)) },
      { label: tr('Simulators', 'Simuladores'), run: () => app.push(new ToolsView(app)) },
      { label: tr('Smart review', 'Repaso inteligente'), note: due ? tr(`${due} due`, due === 1 ? '1 pendiente' : `${due} pendientes`) : '', run: () => app.push(new ReviewView(app)) },
      { label: tr('Search', 'Buscar'), note: '/', run: () => app.push(new SearchView(app)) },
      { label: tr('My progress', 'Mi progreso'), run: () => app.push(new ProgressView(app)) },
      { label: t('settings'), run: () => app.push(new SettingsView(app)) },
      { label: tr('About', 'Acerca de'), run: () => app.push(new AboutView(app)) },
      { label: t('exit'), run: () => app.quit() },
    ];
  }
  draw(screen: Screen, time: number): void {
    const items = this.items();
    stars(screen, time);
    const tall = screen.height >= 32 && screen.width >= 84 && this.app.ctx.ui.caps.unicode;
    let y = 2;
    if (tall) { wordmark(screen, 1, time); screen.center(7, `P A T H   ·   ${t('tagline')}`, theme.soft); y = 9; }
    else header(screen, this.app, '');
    const left = 34, room = screen.height - y - 1;
    const size = Math.min(screen.width - left - 4, room * 2);
    const even = size - size % 2;
    screen.blit(globe(even, time), left + 2 + Math.floor((screen.width - left - 4 - even) / 2), y + Math.floor((room - even / 2) / 2));
    const extra = room - items.length;
    const top = y + Math.max(0, Math.min(3, Math.floor((extra - 6) / 2)));
    screen.fill(0, y, left + 1, room, theme.bg);
    menu(screen, items, this.selected, 2, top, left - 2);
    const next = continueLesson(this.app.state);
    if (extra >= 5) {
      const row = Math.min(screen.height - 6, top + items.length + 1), state = this.app.state, rank = level(state.xp);
      screen.text(3, row, next ? tr('Your next step', 'Tu siguiente paso') : tr('Route completed', 'Ruta completada'), theme.muted);
      if (next) { screen.text(3, row + 1, textOf(next).title, theme.bright, { bold: true, max: left - 3 }); }
      screen.bar(3, row + 3, left - 4, rank.ratio);
      screen.text(3, row + 4, rank.next ? `${rank.name[getLocale()]}  ${state.xp}/${rank.next} XP` : `${rank.name[getLocale()]}  ${state.xp} XP`, theme.soft, { max: left - 3 });
    }
    footer(screen, [['↑↓', tr('Move', 'Mover')], ['Enter', tr('Open', 'Abrir')], ['/', tr('Search', 'Buscar')], ['L', tr('Español', 'English')], ['Q', t('exit')]]);
  }
  async key(key: Key): Promise<void> {
    if (key.name === 'q') { this.app.quit(); return; }
    if (key.text === '/') { this.app.push(new SearchView(this.app)); return; }
    if (key.name === 'l') { await chooseLocale(this.app, getLocale() === 'es' ? 'en' : 'es'); return; }
    const items = this.items();
    this.selected = move(this.selected, key, items.length);
    if (isEnter(key)) await items[this.selected]!.run();
  }
}

export class ProgressView implements View {
  private scroll = 0;
  constructor(private readonly app: App) {}
  draw(screen: Screen): void {
    const { state } = this.app, rank = level(state.xp), locale = getLocale();
    header(screen, this.app, tr('My progress', 'Mi progreso'));
    const width = Math.min(screen.width - 6, 90), x = Math.floor((screen.width - width) / 2);
    screen.text(x, 2, rank.name[locale], theme.white, { bold: true });
    const goal = rank.next ? tr(`${rank.next - state.xp} XP to the next level`, `Faltan ${rank.next - state.xp} XP para el siguiente nivel`) : tr('Highest level', 'Nivel máximo');
    screen.text(x + width - goal.length, 2, goal, theme.muted);
    screen.bar(x, 3, width, rank.ratio, theme.warn);
    const cards: [string, string][] = [[`${state.completedLessons.length}/${allLessons.length}`, tr('lessons', 'lecciones')], [`${state.completedLabs.length}/${missions.length}`, tr('labs', 'laboratorios')], [`${state.completedModules.length}/${modules.length}`, tr('stages', 'etapas')], [String(dueLessons(state).length), tr('to review', 'por repasar')]];
    const cell = Math.floor(width / 4);
    cards.forEach(([value, label], i) => { screen.center(5, value, theme.bright, { bold: true }, x + i * cell, cell); screen.center(6, label, theme.muted, {}, x + i * cell, cell); });
    const rows = screen.height - 10;
    this.scroll = Math.max(0, Math.min(modules.length - rows, this.scroll));
    modules.slice(this.scroll, this.scroll + rows).forEach((module, i) => {
      const value = percentage(state, module.lessons), y = 8 + i, bar = Math.max(8, width - 40), score = state.quizScores[module.id];
      screen.text(x, y, moduleTitle(module), value === 100 ? theme.good : theme.soft, { max: 23 });
      screen.bar(x + 24, y, bar, value / 100, mix(theme.accent, 0x5aa9ff, (i + this.scroll) / modules.length));
      screen.text(x + 25 + bar, y, `${value}%`.padStart(4), theme.white);
      if (score) screen.text(x + 31 + bar, y, `◆ ${score.score}/${score.total}`, theme.warn);
    });
    footer(screen, [...(modules.length > rows ? [['↑↓', tr('Scroll', 'Desplazar')] as [string, string]] : []), ['Esc', t('back')], ['◆', tr('latest exam', 'último examen')]]);
  }
  key(key: Key): void {
    if (key.name === 'down') this.scroll++;
    else if (key.name === 'up') this.scroll--;
    else if (isBack(key) || isEnter(key)) this.app.back();
  }
}

export class SettingsView implements View {
  private selected = 0;
  constructor(private readonly app: App) {}
  draw(screen: Screen): void {
    const { settings } = this.app.state;
    const value = (v: string): string => v === 'off' ? tr('off', 'no') : tr('on', 'sí');
    header(screen, this.app, t('settings'));
    menu(screen, [
      { label: tr('Language', 'Idioma'), note: getLocale() === 'es' ? 'Español' : 'English' },
      { label: tr('Animations', 'Animaciones'), note: value(settings.motion) },
      { label: tr('Color', 'Color'), note: value(settings.color) },
      { label: tr('Special characters', 'Caracteres especiales'), note: value(settings.unicode) },
      { label: t('back') },
    ], this.selected, 2, 3, Math.min(50, screen.width - 4));
    scrollable(screen, paragraph(this.selected === 1 ? tr('Turn animations off for slow connections or if movement bothers you.', 'Quita las animaciones si tu conexión es lenta o si el movimiento te molesta.')
      : this.selected === 2 || this.selected === 3 ? tr('Applies the next time you open CodeGurex Path. Without color it opens in simple mode.', 'Se aplica la próxima vez que abras CodeGurex Path. Sin color se abre en modo sencillo.') : '', Math.min(60, screen.width - 6), theme.muted), 4, 10, Math.min(60, screen.width - 6), 4, 0);
    footer(screen, [['↑↓', tr('Choose', 'Elegir')], ['Enter', tr('Change', 'Cambiar')], ['Esc', t('back')]]);
  }
  async key(key: Key): Promise<void> {
    if (isBack(key)) { this.app.back(); return; }
    this.selected = move(this.selected, key, 5);
    if (!isEnter(key)) return;
    if (this.selected === 4) { this.app.back(); return; }
    if (this.selected === 0) { await chooseLocale(this.app, getLocale() === 'es' ? 'en' : 'es'); return; }
    const name = (['motion', 'color', 'unicode'] as const)[this.selected - 1]!;
    await this.app.save(state => { state.settings[name] = state.settings[name] === 'off' ? 'auto' : 'off'; });
  }
}

export class AboutView implements View {
  animated = true;
  constructor(private readonly app: App) {}
  draw(screen: Screen, time: number): void {
    stars(screen, time);
    header(screen, this.app, t('about'));
    const width = Math.min(screen.width - 6, 76), x = Math.floor((screen.width - width) / 2);
    const lines = [
      ...paragraph(tr('A free and open learning path by CodeGurex. Understand how systems work before protecting them.', 'Una ruta de aprendizaje libre y abierta de CodeGurex. Entiende cómo funcionan los sistemas antes de protegerlos.'), width, theme.white, true), { text: '' },
      ...paragraph(tr('Build before attacking.\nUnderstand the protocol, not only the tool.\nAutomate what you understand.\nPractice only in authorized environments.\nDocument everything.\nSecurity is engineering.', 'Construye antes de atacar.\nEntiende el protocolo, no solo la herramienta.\nAutomatiza lo que entiendes.\nPractica solo en entornos autorizados.\nDocumenta todo.\nLa seguridad es ingeniería.').split('\n').map(line => `• ${line}`).join('\n'), width, theme.soft), { text: '' },
      ...paragraph(tr('Works offline. No account, no tracking. Your progress stays on this computer.', 'Funciona sin conexión. Sin cuenta ni rastreo. Tu progreso se queda en esta computadora.'), width, theme.accent), { text: '' },
      { text: 'codegurex.com', color: theme.bright, bold: true }, { text: 'github.com/codegurex/codegurex-path', color: theme.muted },
    ];
    scrollable(screen, lines, x, 3, width, screen.height - 5, 0);
    footer(screen, [['Esc', t('back')]]);
  }
  key(key: Key): void { if (isBack(key) || isEnter(key)) this.app.back(); }
}
