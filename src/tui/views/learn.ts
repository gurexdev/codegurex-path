import { allLessons, getModule, lessonKey, modules, searchLessons } from '../../core/curriculum.js';
import { percentage } from '../../core/progress.js';
import { gradeQuiz } from '../../core/quiz.js';
import { dueLessons, recordReview } from '../../core/review.js';
import { missions } from '../../labs/missions.js';
import { moduleTitle, t, textOf, tr } from '../../i18n/index.js';
import { wrap } from '../../ui/terminal.js';
import type { LearningModule, Lesson } from '../../types/curriculum.js';
import type { QuizScore } from '../../types/progress.js';
import type { App, Key, View } from '../app.js';
import type { Screen } from '../screen.js';
import { mix, theme } from '../theme.js';
import { burst, footer, header, isBack, isEnter, menu, move, QuestionCard, scrollable, stars } from '../widgets.js';
import { LabsView } from './labs.js';
import { LessonView, lessonPreview } from './lesson.js';

/** The route as a winding path of stages, ending in the labs. */
export class MapView implements View {
  animated = true;
  private selected: number;
  private columns = 4;
  constructor(private readonly app: App) {
    this.selected = Math.max(0, modules.findIndex(m => m.id === app.state.currentModule));
  }
  /** Odd rows run right to left, so consecutive stages always touch. */
  private place(index: number): { row: number; col: number } {
    const row = Math.floor(index / this.columns), step = index % this.columns;
    return { row, col: row % 2 ? this.columns - 1 - step : step };
  }
  draw(screen: Screen, time: number): void {
    stars(screen, time);
    header(screen, this.app, tr('The route', 'La ruta'));
    const { state } = this.app;
    const total = modules.length + 1;
    this.columns = screen.width >= 118 ? 5 : screen.width >= 76 ? 4 : 3;
    const gap = 2;
    const width = Math.min(26, Math.floor((screen.width - 4 - gap * (this.columns - 1)) / this.columns));
    const left = Math.floor((screen.width - (width * this.columns + gap * (this.columns - 1))) / 2);
    const rows = Math.ceil(total / this.columns);
    const cell = screen.height - 4 >= rows * 6 ? 6 : 5;
    const visible = Math.max(1, Math.floor((screen.height - 3) / cell));
    const first = Math.max(0, Math.min(rows - visible, this.place(this.selected).row - Math.floor(visible / 2)));
    for (let i = 0; i < total; i++) {
      const { row, col } = this.place(i);
      if (row < first || row >= first + visible) continue;
      const x = left + col * (width + gap), y = 2 + (row - first) * cell + (visible >= rows ? Math.floor((screen.height - 3 - rows * cell) / 2) : 0);
      const module = modules[i];
      const ratio = module ? percentage(state, module.lessons) / 100 : state.completedLabs.length / missions.length;
      const on = i === this.selected, done = ratio === 1;
      const hue = !module ? theme.warn : module.id === 'future' ? theme.violet : mix(theme.accent, 0x5aa9ff, i / modules.length);
      const bg = on ? theme.raised : theme.panel;
      screen.box(x, y, width, cell - 1, on ? mix(hue, theme.white, 0.25 + 0.25 * Math.sin(time * 5)) : done ? hue : theme.line, bg);
      const label = module ? String(i + 1).padStart(2, '0') : '▸▸';
      const count = module ? `${module.lessons.filter(l => state.completedLessons.includes(lessonKey(l))).length}/${module.lessons.length}` : `${state.completedLabs.length}/${missions.length}`;
      screen.text(x + 2, y + 1, label, hue, { bg, bold: true });
      screen.text(x + width - count.length - 2, y + 1, done ? `${count}`.replace(/.$/, '✓') : count, done ? theme.good : theme.muted, { bg });
      const title = module ? moduleTitle(module) : tr('Labs', 'Laboratorios');
      const short = title.length > width - 3 ? title.replace('Seguridad', 'Seg.').replace('Security Fundamentals', 'Sec. Basics').replace(/^Infra.*/, 'Infra') : title;
      screen.text(x + 2, y + 2, short, theme.white, { bg, bold: on, max: width - 3 });
      if (cell === 6) for (let c = 0; c < width - 4; c++) screen.put(x + 2 + c, y + 3, '━', c < Math.round((width - 4) * ratio) ? hue : theme.line, { bg });
      else for (let c = 1; c < width - 1; c++) if (c <= Math.round((width - 2) * ratio)) screen.put(x + c, y + 3, '━', hue, { bg });
      if (i === total - 1) continue;
      const pulse = Math.floor(time * 6) % (total * 3) === i * 3;
      const color = done ? hue : pulse ? theme.warn : theme.faint;
      const next = this.place(i + 1);
      if (next.row === row) { const cx = next.col > col ? x + width : x - gap; for (let c = 0; c < gap; c++) screen.put(cx + c, y + 1, done || pulse ? '━' : '─', color); }
      else if (next.row < first + visible) screen.put(x + Math.floor(width / 2), y + cell - 1, '│', color);
    }
    footer(screen, [['←↑↓→', tr('Move', 'Mover')], ['Enter', tr('Open', 'Abrir')], ['Esc', t('back')], [`${percentage(state)}%`, tr('of the route', 'de la ruta')]]);
  }
  key(key: Key): void {
    const total = modules.length + 1;
    if (isBack(key)) { this.app.back(); return; }
    if (isEnter(key)) {
      const module = modules[this.selected];
      this.app.push(module ? new ModuleView(this.app, module) : new LabsView(this.app));
      return;
    }
    const { row, col } = this.place(this.selected);
    const target = key.name === 'left' ? { row, col: col - 1 } : key.name === 'right' ? { row, col: col + 1 }
      : key.name === 'up' ? { row: row - 1, col } : key.name === 'down' ? { row: row + 1, col } : undefined;
    if (!target) return;
    const found = Array.from({ length: total }, (_, i) => i).find(i => { const p = this.place(i); return p.row === target.row && p.col === target.col; });
    if (found !== undefined) this.selected = found;
    // The last row may be incomplete: jump to its closest stage.
    else if (key.name === 'down' && row < Math.floor((total - 1) / this.columns)) this.selected = total - 1;
  }
}

export class ModuleView implements View {
  private selected = 0;
  constructor(private readonly app: App, private readonly module: LearningModule) {
    const pending = module.lessons.findIndex(l => !app.state.completedLessons.includes(lessonKey(l)));
    this.selected = Math.max(0, pending);
  }
  draw(screen: Screen): void {
    const { state } = this.app;
    header(screen, this.app, moduleTitle(this.module));
    const wide = screen.width >= 84;
    const width = wide ? Math.min(46, Math.floor(screen.width * 0.45)) : screen.width - 4;
    screen.text(2, 2, moduleTitle(this.module), theme.white, { bold: true });
    screen.bar(2, 3, width, percentage(state, this.module.lessons) / 100);
    const score = state.quizScores[this.module.id];
    const items = [...this.module.lessons.map(l => {
      const done = state.completedLessons.includes(lessonKey(l));
      return { label: textOf(l).title, mark: done ? '✓' : '○', color: done ? theme.good : theme.faint };
    }), { label: tr('Module exam', 'Examen del módulo'), mark: '◆', color: theme.warn, note: score ? `${score.score}/${score.total}` : '' }];
    menu(screen, items, this.selected, 2, 5, width, Math.min(items.length, screen.height - 7));
    if (wide) {
      const x = width + 5, w = screen.width - x - 4;
      screen.box(x - 1, 2, w + 4, screen.height - 4, theme.line, theme.bg);
      const lesson = this.module.lessons[this.selected];
      const lines = lesson ? lessonPreview(lesson, w - 1) : wrap(tr(`${this.module.lessons.length} questions, one per lesson. Your latest result is saved, and what you miss goes to your review.`, `${this.module.lessons.length} preguntas, una por lección. Se guarda tu último resultado, y lo que falles pasa a tu repaso.`), w - 1).split('\n').map(text => ({ text, color: theme.soft }));
      scrollable(screen, lines, x + 1, 3, w - 1, screen.height - 6, 0);
    }
    footer(screen, [['↑↓', tr('Choose', 'Elegir')], ['Enter', tr('Open', 'Abrir')], ['Esc', t('back')]]);
  }
  async key(key: Key): Promise<void> {
    if (isBack(key)) { this.app.back(); return; }
    this.selected = move(this.selected, key, this.module.lessons.length + 1);
    if (!isEnter(key)) return;
    const lesson = this.module.lessons[this.selected];
    if (lesson) await LessonView.open(this.app, lesson); else this.app.push(new ExamView(this.app, this.module));
  }
}

/** Exams and reviews move on after a mistake, so they show the right choice. */
function solution(screen: Screen, card: QuestionCard, x: number, y: number, width: number): void {
  const { question } = textOf(card.lesson);
  wrap(`${tr('Answer', 'Respuesta')}: ${question.choices[question.answer]}`, width).split('\n').slice(0, 2).forEach((line, i) => screen.text(x, y + i, line, theme.warn));
}

export class ExamView implements View {
  animated = true;
  private readonly cards: QuestionCard[];
  private index = 0;
  private result: QuizScore | undefined;
  private finishedAt = 0;
  constructor(private readonly app: App, private readonly module: LearningModule) { this.cards = module.lessons.map(l => new QuestionCard(l)); }
  draw(screen: Screen): void {
    header(screen, this.app, `${moduleTitle(this.module)} / ${tr('Exam', 'Examen')}`);
    const width = Math.min(screen.width - 6, 84), x = Math.floor((screen.width - width) / 2);
    if (this.result) {
      const { score, total, review } = this.result;
      const ratio = score / total;
      screen.center(4, `${score} / ${total}`, ratio >= 0.8 ? theme.good : theme.warn, { bold: true });
      screen.bar(x, 6, width, ratio, ratio >= 0.8 ? theme.good : theme.warn);
      screen.center(8, ratio === 1 ? tr('Perfect. Every idea is in place.', 'Perfecto. Todas las ideas en su sitio.') : ratio >= 0.8 ? tr('Very good. A quick review and it is yours.', 'Muy bien. Un repaso corto y es tuyo.') : tr('Good start. These lessons deserve another look:', 'Buen comienzo. Estas lecciones merecen otra mirada:'), theme.white);
      review.slice(0, screen.height - 13).forEach((id, i) => screen.text(x, 10 + i, `• ${textOf(this.module.lessons.find(l => l.id === id)!).title}`, theme.soft, { max: width }));
      if (ratio >= 0.8) burst(screen, Math.floor(screen.width / 2), 6, (Date.now() - this.finishedAt) / 1000);
      footer(screen, [['Enter', t('back')]]);
      return;
    }
    screen.text(x, 2, `${tr('Question', 'Pregunta')} ${this.index + 1} ${tr('of', 'de')} ${this.cards.length}`, theme.muted);
    this.cards.forEach((c, i) => { if (i * 2 < width - 22) screen.put(x + width - (this.cards.length - i) * 2, 2, i === this.index ? '●' : c.answered === undefined ? '○' : '●', c.answered === undefined ? (i === this.index ? theme.bright : theme.faint) : c.correct ? theme.good : theme.bad); });
    const card = this.cards[this.index]!, used = card.draw(screen, x, 4, width, screen.height - 7, false);
    if (card.answered !== undefined && !card.correct) solution(screen, card, x, 4 + used, width);
    footer(screen, this.cards[this.index]!.answered === undefined ? [['↑↓', tr('Choose', 'Elegir')], ['Enter', tr('Answer', 'Responder')], ['Esc', tr('Leave without saving', 'Salir sin guardar')]] : [['Enter', tr('Continue', 'Continuar')]]);
  }
  async key(key: Key): Promise<void> {
    if (this.result) { if (isEnter(key) || isBack(key)) this.app.back(); return; }
    if (isBack(key)) { this.app.back(); return; }
    const card = this.cards[this.index]!;
    if (card.answered === undefined) { card.press(key); return; }
    if (!isEnter(key)) return;
    if (this.index < this.cards.length - 1) { this.index++; return; }
    const result = gradeQuiz(this.module, this.cards.map(c => c.answered!));
    await this.app.save(state => {
      state.quizScores[this.module.id] = result;
      for (const c of this.cards) if (!c.correct) recordReview(state, c.key, false);
    });
    this.result = result;
    this.finishedAt = Date.now();
  }
}

/** Spaced repetition session with the questions that are due. */
export class ReviewView implements View {
  private cards: QuestionCard[];
  private index = 0;
  private recalled = 0;
  constructor(private readonly app: App) { this.cards = dueLessons(app.state).slice(0, 10).map(l => new QuestionCard(l)); }
  draw(screen: Screen): void {
    header(screen, this.app, tr('Smart review', 'Repaso inteligente'));
    const width = Math.min(screen.width - 6, 84), x = Math.floor((screen.width - width) / 2);
    const card = this.cards[this.index];
    if (!card) {
      const finished = this.cards.length > 0;
      screen.center(5, finished ? `${this.recalled} / ${this.cards.length}` : '✓', theme.good, { bold: true });
      const waiting = Object.values(this.app.state.review).map(c => Date.parse(c.due)).sort((a, b) => a - b)[0];
      const text = finished ? tr('Session finished. What you recalled will take longer to come back; what you missed returns soon.', 'Sesión terminada. Lo que recordaste tardará más en volver; lo que fallaste regresa pronto.')
        : waiting === undefined ? tr('Your review is built from the lessons you complete. Finish the first one and it will appear here tomorrow.', 'Tu repaso se arma con las lecciones que completas. Termina la primera y mañana aparecerá aquí.')
          : tr('Nothing due right now. Each idea returns just before you would forget it.', 'No hay nada pendiente ahora. Cada idea vuelve justo antes de que la olvides.');
      wrap(text, Math.min(width, 60)).split('\n').forEach((line, i) => screen.center(7 + i, line, theme.soft));
      footer(screen, [['Enter', t('back')]]);
      return;
    }
    screen.text(x, 2, `${this.index + 1}/${this.cards.length}  ${textOf(card.lesson).title}`, theme.muted, { max: width });
    const used = card.draw(screen, x, 4, width, screen.height - 7, false);
    if (card.answered !== undefined && !card.correct) solution(screen, card, x, 4 + used, width);
    footer(screen, card.answered === undefined ? [['↑↓', tr('Choose', 'Elegir')], ['Enter', tr('Answer', 'Responder')], ['Esc', t('back')]] : [['Enter', tr('Continue', 'Continuar')], ['Esc', t('back')]]);
  }
  async key(key: Key): Promise<void> {
    const card = this.cards[this.index];
    if (isBack(key) || (!card && isEnter(key))) { this.app.back(); return; }
    if (!card) return;
    if (card.answered !== undefined) { if (isEnter(key)) this.index++; return; }
    if (!card.press(key)) return;
    if (card.correct) this.recalled++;
    await this.app.save(state => recordReview(state, card.key, card.correct));
  }
}

export class SearchView implements View {
  typing = true;
  private selected = 0;
  private results: Lesson[] = [];
  constructor(private readonly app: App, private query = '') { this.results = searchLessons(query); }
  draw(screen: Screen): void {
    header(screen, this.app, tr('Search', 'Buscar'));
    const width = Math.min(screen.width - 6, 90), x = Math.floor((screen.width - width) / 2);
    screen.box(x, 3, width, 3, theme.accent, theme.panel);
    const text = this.query || tr('Try: agent, quantum, dns, passwords', 'Prueba: agente, cuántica, dns, contraseñas');
    screen.text(x + 2, 4, text, this.query ? theme.white : theme.faint, { bg: theme.panel, max: width - 5 });
    if (this.query) screen.put(x + 2 + Math.min(this.query.length, width - 5), 4, '▌', theme.bright, { bg: theme.panel });
    const items = this.results.map(l => ({ label: textOf(l).title, note: moduleTitle(getModule(l.moduleId)) }));
    if (items.length) menu(screen, items, this.selected, x, 7, width, Math.min(items.length, screen.height - 9));
    else screen.center(8, this.query ? tr('No results. Try a shorter word.', 'Sin resultados. Prueba una palabra más corta.') : tr(`${allLessons.length} lessons in Spanish and English`, `${allLessons.length} lecciones en español e inglés`), theme.muted);
    footer(screen, [['↑↓', tr('Choose', 'Elegir')], ['Enter', tr('Open', 'Abrir')], ['Esc', t('back')]]);
  }
  async key(key: Key): Promise<void> {
    if (key.name === 'escape') { this.app.back(); return; }
    if (key.name === 'up' || key.name === 'down') { this.selected = move(this.selected, key, this.results.length); return; }
    if (key.name === 'return' || key.name === 'enter') { const lesson = this.results[this.selected]; if (lesson) await LessonView.open(this.app, lesson); return; }
    if (key.name === 'backspace') this.query = this.query.slice(0, -1);
    else if (key.text && this.query.length < 40) this.query += key.text;
    else return;
    this.results = searchLessons(this.query);
    this.selected = 0;
  }
}
