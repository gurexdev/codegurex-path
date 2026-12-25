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
import { theme } from '../theme.js';
import { footer, header, isBack, isEnter, menu, move, QuestionCard, scrollable } from '../widgets.js';
import { LabsView } from './labs.js';
import { LessonView, lessonPreview } from './lesson.js';

/** The route as a grid of stages in reading order, ending in the labs. */
export class MapView implements View {
  private selected: number;
  private columns = 4;
  constructor(private readonly app: App) {
    this.selected = Math.max(0, modules.findIndex(m => m.id === app.state.currentModule));
  }
  draw(screen: Screen): void {
    const { state } = this.app;
    header(screen, this.app, `${tr('The route', 'La ruta')}  ${percentage(state)}%`);
    const total = modules.length + 1;
    this.columns = screen.width >= 118 ? 5 : screen.width >= 76 ? 4 : 3;
    const gap = 2, height = 3;
    const width = Math.min(26, Math.floor((screen.width - 4 - gap * (this.columns - 1)) / this.columns));
    const rows = Math.ceil(total / this.columns);
    const cell = screen.height - 4 >= rows * 5 ? 5 : 4;
    const visible = Math.max(1, Math.floor((screen.height - 3) / cell));
    const first = Math.max(0, Math.min(rows - visible, Math.floor(this.selected / this.columns) - Math.floor(visible / 2)));
    for (let i = first * this.columns; i < Math.min(total, (first + visible) * this.columns); i++) {
      const x = 2 + (i % this.columns) * (width + gap), y = 2 + (Math.floor(i / this.columns) - first) * cell;
      const module = modules[i], on = i === this.selected, bg = on ? theme.blue : theme.bg;
      if (on) screen.fill(x, y, width, height, bg);
      const done = module ? module.lessons.filter(l => state.completedLessons.includes(lessonKey(l))).length : state.completedLabs.length;
      const size = module ? module.lessons.length : missions.length;
      const count = `${done}/${size}`, quiet = on ? theme.white : theme.faint;
      screen.text(x + 2, y, module ? String(i + 1).padStart(2, '0') : '+', quiet, { bg });
      screen.text(x + width - count.length - 2, y, done === size ? '✓'.padStart(count.length) : count, quiet, { bg });
      const title = module ? moduleTitle(module) : tr('Labs', 'Laboratorios');
      const short = title.length > width - 3 ? title.replace('Seguridad', 'Seg.').replace('Security Fundamentals', 'Sec. Basics').replace(/^Infra.*/, 'Infra') : title;
      screen.text(x + 2, y + 1, short, on ? theme.white : theme.text, { bg, bold: true, max: width - 3 });
      const bar = width - 4, filled = done ? Math.max(1, Math.round(bar * done / size)) : 0;
      for (let c = 0; c < bar; c++) screen.put(x + 2 + c, y + 2, c < filled ? '━' : '─', c < filled ? (on ? theme.white : theme.blue) : on ? 0x6f8cf8 : theme.line, { bg });
    }
    footer(screen, [['←↑↓→', tr('Move', 'Mover')], ['Enter', tr('Open', 'Abrir')], ['Esc', t('back')]]);
  }
  key(key: Key): void {
    if (isBack(key)) { this.app.back(); return; }
    if (isEnter(key)) {
      const module = modules[this.selected];
      this.app.push(module ? new ModuleView(this.app, module) : new LabsView(this.app));
      return;
    }
    const step = { left: -1, right: 1, up: -this.columns, down: this.columns }[key.name];
    if (step === undefined) return;
    const last = modules.length, target = this.selected + step;
    // The last row may be incomplete: going down from above it lands on its last stage.
    if (target >= 0 && target <= last) this.selected = target;
    else if (key.name === 'down' && Math.floor(this.selected / this.columns) < Math.floor(last / this.columns)) this.selected = last;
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
      return { label: textOf(l).title, mark: done ? '✓' : '○', color: done ? theme.white : theme.faint };
    }), { label: tr('Module exam', 'Examen del módulo'), mark: '▸', color: theme.muted, note: score ? `${score.score}/${score.total}` : '' }];
    menu(screen, items, this.selected, 2, 5, width, Math.min(items.length, screen.height - 7));
    if (wide) {
      const x = width + 5, w = screen.width - x - 4;
      const lesson = this.module.lessons[this.selected];
      const lines = lesson ? lessonPreview(lesson, w - 1) : wrap(tr(`${this.module.lessons.length} questions, one per lesson. Your latest result is saved, and what you miss goes to your review.`, `${this.module.lessons.length} preguntas, una por lección. Se guarda tu último resultado, y lo que falles pasa a tu repaso.`), w - 1).split('\n').map(text => ({ text, color: theme.soft }));
      scrollable(screen, lines, x + 1, 2, w - 1, screen.height - 4, 0);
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
  wrap(`${tr('Answer', 'Respuesta')}: ${question.choices[question.answer]}`, width).split('\n').slice(0, 2).forEach((line, i) => screen.text(x, y + i, line, theme.white));
}

export class ExamView implements View {
  private readonly cards: QuestionCard[];
  private index = 0;
  private result: QuizScore | undefined;
  constructor(private readonly app: App, private readonly module: LearningModule) { this.cards = module.lessons.map(l => new QuestionCard(l)); }
  draw(screen: Screen): void {
    header(screen, this.app, `${moduleTitle(this.module)} / ${tr('Exam', 'Examen')}`);
    const width = Math.min(screen.width - 6, 84), x = Math.floor((screen.width - width) / 2);
    if (this.result) {
      const { score, total, review } = this.result;
      const ratio = score / total;
      screen.center(4, `${score} / ${total}`, theme.white, { bold: true });
      screen.bar(x, 6, width, ratio);
      screen.center(8, ratio === 1 ? tr('Perfect. Every idea is in place.', 'Perfecto. Todas las ideas en su sitio.') : ratio >= 0.8 ? tr('Very good. A quick review and it is yours.', 'Muy bien. Un repaso corto y es tuyo.') : tr('Good start. These lessons deserve another look:', 'Buen comienzo. Estas lecciones merecen otra mirada:'), theme.white);
      review.slice(0, screen.height - 13).forEach((id, i) => screen.text(x, 10 + i, `• ${textOf(this.module.lessons.find(l => l.id === id)!).title}`, theme.soft, { max: width }));
      footer(screen, [['Enter', t('back')]]);
      return;
    }
    screen.text(x, 2, `${tr('Question', 'Pregunta')} ${this.index + 1} ${tr('of', 'de')} ${this.cards.length}`, theme.muted);
    this.cards.forEach((c, i) => { if (i * 2 < width - 22) screen.put(x + width - (this.cards.length - i) * 2, 2, i === this.index ? '●' : c.answered === undefined ? '○' : '●', c.answered === undefined ? (i === this.index ? theme.blue : theme.faint) : c.correct ? theme.good : theme.bad); });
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
      screen.center(5, finished ? `${this.recalled} / ${this.cards.length}` : '✓', theme.white, { bold: true });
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
    screen.rule(x, 4, width);
    const text = this.query || tr('Try: agent, quantum, dns, passwords', 'Prueba: agente, cuántica, dns, contraseñas');
    screen.text(x, 3, text, this.query ? theme.white : theme.faint, { bold: Boolean(this.query), max: width - 2 });
    if (this.query) screen.put(x + Math.min(this.query.length, width - 2), 3, '█', theme.blue);
    const items = this.results.map(l => ({ label: textOf(l).title, note: moduleTitle(getModule(l.moduleId)) }));
    if (items.length) menu(screen, items, this.selected, x, 6, width, Math.min(items.length, screen.height - 8));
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
