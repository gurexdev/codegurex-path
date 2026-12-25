import { findLesson } from './curriculum.js';
import type { Lesson } from '../types/curriculum.js';
import type { ReviewCard, State } from '../types/progress.js';

// Leitner system: every correct recall moves a card to a box with a longer wait.
const waitDays = [0, 1, 3, 7, 16, 35];
export const LAST_BOX = waitDays.length - 1;

export function schedule(box: number, now = new Date()): ReviewCard {
  const safe = Math.max(0, Math.min(LAST_BOX, box));
  return { box: safe, due: new Date(now.getTime() + waitDays[safe]! * 86_400_000).toISOString() };
}
export function recordReview(state: State, key: string, correct: boolean, now = new Date()): void {
  // A missed card is due again right away; a recalled one waits longer than before.
  state.review[key] = schedule(correct ? (state.review[key]?.box ?? 0) + 1 : 0, now);
}
export function dueLessons(state: State, now = new Date()): Lesson[] {
  return Object.entries(state.review)
    .filter(([, card]) => Date.parse(card.due) <= now.getTime())
    .sort(([, a], [, b]) => Date.parse(a.due) - Date.parse(b.due))
    .map(([key]) => findLesson(key)).filter(l => l !== undefined);
}
