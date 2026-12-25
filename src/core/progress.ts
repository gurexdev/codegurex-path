import { allLessons, lessonKey, modules } from './curriculum.js';
import { schedule } from './review.js';
import { detectLocale } from '../i18n/index.js';
import type { Lesson, Localized } from '../types/curriculum.js';
import type { State } from '../types/progress.js';

export const LESSON_XP = 10;
export const LAB_XP = 25;

export function initialState(): State {
  const now = new Date().toISOString();
  return { version: 2, startedAt: now, lastOpenedAt: now, currentModule: null, currentLesson: null,
    completedLessons: [], completedModules: [], completedLabs: [], quizScores: {}, review: {}, xp: 0,
    settings: { locale: detectLocale(), color: 'auto', unicode: 'auto', motion: 'auto', onboardingDone: false } };
}
export const totalXp = (state: Pick<State, 'completedLessons' | 'completedLabs'>): number =>
  state.completedLessons.length * LESSON_XP + state.completedLabs.length * LAB_XP;
export const finishedModules = (completed: string[]): string[] =>
  modules.filter(m => m.lessons.every(l => completed.includes(lessonKey(l)))).map(m => m.id);

export function percentage(state: State, lessons: Lesson[] = allLessons): number {
  if (!lessons.length) return 0;
  const count = lessons.filter(l => state.completedLessons.includes(lessonKey(l))).length;
  return Math.round(count / lessons.length * 100);
}
export function completeLesson(state: State, lesson: Lesson, now = new Date()): boolean {
  const key = lessonKey(lesson);
  if (state.completedLessons.includes(key)) return false;
  state.completedLessons.push(key);
  state.review[key] ??= schedule(1, now);
  state.xp = totalXp(state);
  state.completedModules = finishedModules(state.completedLessons);
  return true;
}
export function completeLab(state: State, id: string): boolean {
  if (state.completedLabs.includes(id)) return false;
  state.completedLabs.push(id);
  state.xp = totalXp(state);
  return true;
}

const levels: { xp: number; name: Localized }[] = [
  { xp: 0, name: { en: 'Explorer', es: 'Explorador' } },
  { xp: 100, name: { en: 'Operator', es: 'Operador' } },
  { xp: 250, name: { en: 'Builder', es: 'Constructor' } },
  { xp: 450, name: { en: 'Analyst', es: 'Analista' } },
  { xp: 700, name: { en: 'Architect', es: 'Arquitecto' } },
  { xp: 950, name: { en: 'Guardian', es: 'Guardián' } },
];
export function level(xp: number): { number: number; name: Localized; ratio: number; next: number | undefined } {
  let index = 0;
  levels.forEach((l, i) => { if (xp >= l.xp) index = i; });
  const current = levels[index]!, next = levels[index + 1];
  return { number: index + 1, name: current.name, next: next?.xp, ratio: next ? (xp - current.xp) / (next.xp - current.xp) : 1 };
}
