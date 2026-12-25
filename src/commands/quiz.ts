import { getModule } from '../core/curriculum.js';
import { gradeQuiz } from '../core/quiz.js';
import { choose, requireInteractive } from '../ui/prompts.js';
import { moduleTitle, t, textOf, tr } from '../i18n/index.js';
import { update, type Context } from './context.js';

export async function quiz(ctx: Context, moduleId: string): Promise<void> {
  const module = getModule(moduleId);
  requireInteractive();
  const answers: number[] = [];
  const name = moduleTitle(module).toUpperCase();
  for (const lesson of module.lessons) {
    const { question } = textOf(lesson);
    ctx.ui.title(`${name} ${tr('QUIZ', 'EXAMEN')} / ${answers.length + 1} ${tr('of', 'de')} ${module.lessons.length}`);
    const answer = await choose(question.prompt, [
      ...question.choices.map((name, index) => ({ name, value: String(index) })),
      { name: tr('Back (discard this attempt)', 'Volver (descartar este intento)'), value: 'back' },
    ], ctx.ui);
    if (answer === 'back') { ctx.ui.line(t('cancelled')); return; }
    answers.push(Number(answer));
    ctx.ui.line(`${Number(answer) === question.answer ? t('correct') : t('incorrect')} ${question.explanation}`);
  }
  const score = gradeQuiz(module, answers);
  await update(ctx, state => { state.quizScores[moduleId] = score; });
  ctx.ui.title(`${name} ${tr('QUIZ COMPLETE', 'EXAMEN COMPLETO')}`);
  ctx.ui.line(`${tr('Score', 'Puntaje')}: ${score.score}/${score.total}\n${tr('Accuracy', 'Aciertos')}: ${Math.round(score.score / score.total * 100)}%`);
  const titles = (ids: string[]): string => ids.map(id => textOf(module.lessons.find(l => l.id === id)!).title).join('\n') || tr('None', 'Ninguna');
  ctx.ui.section(tr('STRONG AREAS', 'PUNTOS FUERTES'), titles(score.strong));
  ctx.ui.section(tr('REVIEW', 'PARA REPASAR'), titles(score.review));
  ctx.ui.line(tr('Quiz scores do not mark lessons complete or award additional XP.', 'El examen no completa lecciones ni da XP adicional.'));
}
