export type Locale = 'en' | 'es';
export type Localized<T = string> = Record<Locale, T>;
export interface Question {
  prompt: string;
  choices: string[];
  answer: number;
  explanation: string;
}
export interface Practice {
  instruction: string;
  observation: string;
  commands?: Partial<Record<'win32' | 'linux' | 'darwin' | 'all', string>>;
}
/** The translatable part of a lesson. The correct answer index is shared by every locale. */
export interface LessonText {
  title: string;
  explanation: string;
  whyItMatters: string;
  example: string;
  keyConcepts: string[];
  practice: Practice;
  question: Question;
}
export interface Lesson extends LessonText {
  id: string;
  moduleId: string;
  order: number;
  /** Spanish text. The base fields hold the English text. */
  es: LessonText;
  /** Steps of the animated diagram shown in the full-screen reader. */
  flow?: Localized<string[]>;
}
export interface LearningModule {
  id: string;
  title: string;
  es: string;
  lessons: Lesson[];
}
