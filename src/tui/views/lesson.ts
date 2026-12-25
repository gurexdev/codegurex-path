import { getModule, lessonKey } from '../../core/curriculum.js';
import { nextLesson } from '../../core/navigation.js';
import { completeLesson, LESSON_XP } from '../../core/progress.js';
import { recordReview } from '../../core/review.js';
import { getLocale, moduleTitle, t, textOf, tr } from '../../i18n/index.js';
import { wrap } from '../../ui/terminal.js';
import type { Lesson } from '../../types/curriculum.js';
import type { App, Key, View } from '../app.js';
import type { Screen } from '../screen.js';
import { theme } from '../theme.js';
import { burst, flow, footer, header, isBack, isEnter, paragraph, QuestionCard, scrollable, stars, type Line } from '../widgets.js';

const tabs = (): string[] => [tr('Idea', 'Idea'), tr('Why', 'Por qué'), tr('Example', 'Ejemplo'), tr('Practice', 'Práctica'), tr('Challenge', 'Reto')];

export class LessonView implements View {
  animated = true;
  private tab = 0;
  private scroll = 0;
  private max = 0;
  private card: QuestionCard;
  private missed = false;
  private wonAt = 0;
  private earned = false;

  constructor(private readonly app: App, private readonly lesson: Lesson) {
    this.card = new QuestionCard(lesson);
  }
  /** Remembers where the learner is, then opens the lesson. */
  static async open(app: App, lesson: Lesson, replace = false): Promise<void> {
    await app.save(state => { state.currentModule = lesson.moduleId; state.currentLesson = lesson.id; });
    const view = new LessonView(app, lesson);
    if (replace) app.replace(view); else app.push(view);
  }

  private body(width: number): Line[] {
    const text = textOf(this.lesson);
    const label = (value: string): Line => ({ text: value, color: theme.accent, bold: true });
    const gap: Line = { text: '' };
    if (this.tab === 0) return [label(t('what')), ...paragraph(text.explanation, width), gap, label(t('concepts')), ...paragraph(text.keyConcepts.map(c => `• ${c}`).join('\n'), width, theme.bright)];
    if (this.tab === 1) return [label(t('why')), ...paragraph(text.whyItMatters, width)];
    if (this.tab === 2) return [label(t('example')), ...paragraph(text.example, width)];
    const commands = this.lesson.practice.commands;
    const own = commands?.[process.platform as 'win32' | 'linux' | 'darwin'] ?? commands?.all;
    return [label(t('try')), ...paragraph(text.practice.instruction, width),
      ...(own ? [gap, { text: `  ${own}`, color: theme.warn, bold: true }] : []),
      ...(commands && !own ? [gap, ...paragraph(tr('This exercise needs a Linux environment of your own. You can also study it without running it.', 'Este ejercicio necesita un entorno Linux propio. También puedes estudiarlo sin ejecutarlo.'), width, theme.muted)] : []),
      gap, label(t('observation')), ...paragraph(text.practice.observation, width), gap, ...paragraph(t('safety'), width, theme.muted)];
  }
  draw(screen: Screen, time: number): void {
    const module = getModule(this.lesson.moduleId);
    if (screen.width > 104) stars(screen, time);
    header(screen, this.app, moduleTitle(module));
    const width = Math.min(screen.width - 6, 84);
    const x = Math.floor((screen.width - width) / 2);
    // Clears the reading column so stars never sit between words.
    if (screen.width > 104) screen.fill(x - 3, 2, width + 6, screen.height - 3, theme.bg);
    const done = this.app.state.completedLessons.includes(lessonKey(this.lesson));
    const mark = `${this.lesson.order}/${module.lessons.length}${done ? ' ✓' : ''}`;
    screen.text(x, 2, textOf(this.lesson).title, theme.white, { bold: true, max: width - 8 });
    screen.text(x + width - mark.length, 2, mark, done ? theme.good : theme.muted, { bold: true });
    let col = x;
    tabs().forEach((name, i) => {
      const on = i === this.tab;
      const label = ` ${i + 1} ${name} `;
      if (col + label.length > x + width) return;
      col = screen.text(col, 4, label, on ? theme.bg : i < this.tab ? theme.accent : theme.muted, { bg: on ? theme.bright : theme.panel, bold: on }) + 1;
    });
    let y = 6;
    const steps = this.lesson.flow?.[getLocale()];
    if (this.tab === 0 && steps && screen.height >= 24) y += flow(screen, steps, x, y, width, time) + 1;
    if (this.tab < 4) {
      this.max = scrollable(screen, this.body(width - 2), x, y, width - 2, screen.height - y - 2, this.scroll);
      this.scroll = Math.min(this.scroll, this.max);
      footer(screen, [['←→', tr('Steps', 'Pasos')], ...(this.max ? [['↑↓', tr('Scroll', 'Desplazar')] as [string, string]] : []), ['Enter', tr('Next', 'Seguir')], ['Esc', t('back')]]);
      return;
    }
    const used = this.card.draw(screen, x, y, width);
    if (this.card.correct) {
      const next = nextLesson(this.lesson);
      const title = this.earned ? `+${LESSON_XP} XP  ${tr('Lesson completed', 'Lección completada')}` : tr('Well remembered', 'Bien recordado');
      if (y + used + 1 < screen.height - 1) screen.text(x, y + used + 1, title, theme.warn, { bold: true });
      if (next && y + used + 2 < screen.height - 1) screen.text(x, y + used + 2, `${tr('Up next', 'Sigue')}: ${textOf(next).title}`, theme.muted, { max: width });
      burst(screen, Math.floor(screen.width / 2), Math.floor(screen.height / 2), (Date.now() - this.wonAt) / 1000);
      footer(screen, [['Enter', next ? t('next') : t('back')], ['←', tr('Reread', 'Releer')], ['Esc', t('back')]]);
    } else if (this.card.answered !== undefined) footer(screen, [['Enter', tr('Try again', 'Intentar de nuevo')], ['←', tr('Reread', 'Releer')], ['Esc', t('back')]]);
    else footer(screen, [['↑↓', tr('Choose', 'Elegir')], ['Enter', tr('Answer', 'Responder')], ['←', tr('Reread', 'Releer')], ['Esc', t('back')]]);
  }
  private go(tab: number): void { this.tab = Math.max(0, Math.min(4, tab)); this.scroll = 0; }
  async key(key: Key): Promise<void> {
    if (isBack(key)) { this.app.back(); return; }
    if (key.name === 'left' || key.name === 'h') { this.go(this.tab - 1); return; }
    if (key.name === 'right' || key.name === 'l') { this.go(this.tab + 1); return; }
    if (this.tab < 4) {
      const digit = Number(key.text);
      if (digit >= 1 && digit <= 5) this.go(digit - 1);
      else if (key.name === 'up') this.scroll = Math.max(0, this.scroll - 1);
      else if (key.name === 'down') this.scroll = Math.min(this.max, this.scroll + 1);
      else if (key.name === 'pagedown' || (isEnter(key) && this.scroll < this.max)) this.scroll = Math.min(this.max, this.scroll + 8);
      else if (key.name === 'pageup') this.scroll = Math.max(0, this.scroll - 8);
      else if (isEnter(key)) this.go(this.tab + 1);
      return;
    }
    if (this.card.correct) {
      if (!isEnter(key)) return;
      const next = nextLesson(this.lesson);
      if (next) await LessonView.open(this.app, next, true); else this.app.back();
      return;
    }
    if (this.card.answered !== undefined) { if (isEnter(key)) this.card.retry(); return; }
    if (!this.card.press(key)) return;
    if (!this.card.correct) { this.missed = true; return; }
    this.earned = !this.app.state.completedLessons.includes(lessonKey(this.lesson));
    const saved = await this.app.save(state => {
      completeLesson(state, this.lesson);
      // A question that needed several attempts comes back for review today.
      if (this.missed) recordReview(state, lessonKey(this.lesson), false);
    });
    if (!saved) { this.earned = false; return; }
    this.wonAt = Date.now();
  }
}
export const lessonPreview = (lesson: Lesson, width: number): Line[] => {
  const text = textOf(lesson);
  return [...paragraph(text.title, width, theme.white, true), { text: '' }, ...wrap(text.explanation, width).split('\n').map(line => ({ text: line, color: theme.soft })), { text: '' }, ...paragraph(text.keyConcepts.map(c => `• ${c}`).join('\n'), width, theme.accent)];
};
