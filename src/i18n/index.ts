import type { LearningModule, Lesson, LessonText, Locale } from '../types/curriculum.js';
import { en, type MessageKey } from './en.js';
import { es } from './es.js';

const catalogs: Record<Locale, Record<MessageKey, string>> = { en, es };
let current: Locale = 'en';
let forced: Locale | undefined;

// navigator.language avoids Intl.DateTimeFormat, which can take seconds on a cold Windows start.
export function detectLocale(env = process.env, system = navigator.language): Locale {
  const value = env.LC_ALL || env.LC_MESSAGES || env.LANG || '';
  return /^es/i.test(/^(c|posix)?([._-]|$)/i.test(value) ? system : value) ? 'es' : 'en';
}
export function getLocale(): Locale { return forced ?? current; }
export function setLocale(locale: Locale): void { current = locale; }
/** Overrides the saved language for this run (--lang). */
export function forceLocale(locale: Locale | undefined): void { forced = locale; }
export function t(key: MessageKey, locale: Locale = getLocale()): string { return catalogs[locale][key]; }
/** Inline pair for copy that is used once. */
export function tr(english: string, spanish: string): string { return getLocale() === 'es' ? spanish : english; }
export function textOf(lesson: Lesson, locale: Locale = getLocale()): LessonText { return locale === 'es' ? lesson.es : lesson; }
export function moduleTitle(module: LearningModule, locale: Locale = getLocale()): string { return locale === 'es' ? module.es : module.title; }
