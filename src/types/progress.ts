export interface QuizScore {
  score: number;
  total: number;
  at: string;
  strong: string[];
  review: string[];
}
/** Spaced repetition card: a higher box means a longer wait until `due`. */
export interface ReviewCard { box: number; due: string }
export interface Settings {
  locale: 'en' | 'es';
  color: 'auto' | 'off';
  unicode: 'auto' | 'off';
  motion: 'auto' | 'off';
  onboardingDone: boolean;
}
export interface State {
  version: 2;
  startedAt: string;
  lastOpenedAt: string;
  currentModule: string | null;
  currentLesson: string | null;
  completedLessons: string[];
  completedModules: string[];
  completedLabs: string[];
  quizScores: Record<string, QuizScore>;
  review: Record<string, ReviewCard>;
  xp: number;
  settings: Settings;
}
