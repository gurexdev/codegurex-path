import { getModule, lessonKey } from '../core/curriculum.js';
import { completeLesson } from '../core/progress.js';
import { nextLesson } from '../core/navigation.js';
import { choose } from '../ui/prompts.js';
import { moduleTitle, t, textOf, tr } from '../i18n/index.js';
import type { Lesson } from '../types/curriculum.js';
import type { Context } from './context.js';
import { update } from './context.js';
import { practice } from './views.js';

export function renderLesson(ctx: Context, lesson: Lesson): void {
  const module = getModule(lesson.moduleId);
  const text = textOf(lesson);
  ctx.ui.title(`${moduleTitle(module).toUpperCase()} / ${lesson.order} ${tr('of', 'de')} ${module.lessons.length}\n${text.title}`);
  ctx.ui.section(t('what'), text.explanation);
  ctx.ui.section(t('why'), text.whyItMatters);
  ctx.ui.section(t('example'), text.example);
  ctx.ui.section(t('concepts'), text.keyConcepts.join(' | '));
  practice(ctx, lesson);
}

export async function lessonSession(ctx: Context, first: Lesson, readOnly = false): Promise<void> {
  let lesson: Lesson | undefined = first;
  while (lesson) {
    const current = lesson;
    if (!readOnly) await update(ctx, state => { state.currentModule = current.moduleId; state.currentLesson = current.id; });
    renderLesson(ctx, current);
    const { question } = textOf(current);
    if (readOnly) {
      ctx.ui.section(t('question'), question.prompt);
      question.choices.forEach((value, index) => ctx.ui.line(`${index + 1}. ${value}`));
      ctx.ui.line(tr('\nRead-only view. Open this lesson in an interactive terminal to answer and save progress.', '\nVista de solo lectura. Abre esta lección en una terminal interactiva para responder y guardar el progreso.'));
      return;
    }
    let passed = false;
    while (!passed) {
      const answer = await choose(question.prompt, [
        ...question.choices.map((name, index) => ({ name, value: String(index) })),
        { name: t('back'), value: 'back' },
      ], ctx.ui);
      if (answer === 'back') return;
      passed = Number(answer) === question.answer;
      ctx.ui.line(`${passed ? t('correct') : t('incorrect')} ${question.explanation}`);
      if (!passed) {
        const action = await choose(tr('Review and try again?', '¿Repasar e intentar de nuevo?'), [{ name: tr('Try again', 'Intentar de nuevo'), value: 'retry' }, { name: t('back'), value: 'back' }], ctx.ui);
        if (action === 'back') return;
      }
    }
    let earned = false;
    await update(ctx, state => { earned = completeLesson(state, current); });
    ctx.ui.line(`${t('completed')} ${earned ? t('earned') : t('already')}`);
    const next = nextLesson(current);
    const action = await choose(tr('Continue?', '¿Continuar?'), [
      ...(next ? [{ name: `${t('next')}: ${textOf(next).title}`, value: 'next' }] : []),
      { name: t('back'), value: 'back' },
    ], ctx.ui);
    if (action === 'back') return;
    lesson = next;
    ctx.ui.clear();
  }
}

export async function learn(ctx: Context, moduleId: string, readOnly = false): Promise<void> {
  const module = getModule(moduleId);
  if (readOnly) {
    ctx.ui.title(moduleTitle(module));
    module.lessons.forEach(l => ctx.ui.line(`${ctx.state.completedLessons.includes(lessonKey(l)) ? '[x]' : '[ ]'} ${l.order}. ${textOf(l).title}\n  codegurex-path lesson ${module.id} ${l.id}`));
    return;
  }
  while (true) {
    const id = await choose(`${moduleTitle(module)} / ${tr('Choose a lesson', 'Elige una lección')}`, [
      ...module.lessons.map(l => ({ name: `${ctx.state.completedLessons.includes(lessonKey(l)) ? '[x]' : '[ ]'} ${textOf(l).title}`, value: l.id })),
      { name: t('back'), value: 'back' },
    ], ctx.ui);
    if (id === 'back') return;
    await lessonSession(ctx, module.lessons.find(l => l.id === id)!);
  }
}
