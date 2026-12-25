import type { Lesson, LessonText, Localized, Practice } from '../types/curriculum.js';

export type LessonSeed = [id: string, title: string, explanation: string, why: string,
  example: string, concepts: string[], practice: Practice, prompt: string,
  choices: string[], answer: number, feedback: string];

/** Text of one locale for lessons written in both languages side by side. */
export type TextSeed = [title: string, explanation: string, why: string, example: string,
  concepts: string[], instruction: string, observation: string, prompt: string,
  choices: string[], feedback: string];
export interface BilingualSeed {
  id: string;
  answer: number;
  en: TextSeed;
  es: TextSeed;
  flow?: Localized<string[]>;
  commands?: NonNullable<Practice['commands']>;
}

function text(seed: TextSeed, answer: number, commands?: Practice['commands']): LessonText {
  const [title, explanation, whyItMatters, example, keyConcepts, instruction, observation, prompt, choices, feedback] = seed;
  return { title, explanation, whyItMatters, example, keyConcepts,
    practice: { instruction, observation, ...(commands ? { commands } : {}) },
    question: { prompt, choices, answer, explanation: feedback } };
}

/** English lessons with their Spanish translation keyed by lesson ID. */
export function lessons(moduleId: string, seeds: LessonSeed[], translation: Record<string, TextSeed>, flows: Record<string, Localized<string[]>> = {}): Lesson[] {
  return seeds.map(([id, title, explanation, whyItMatters, example, keyConcepts, practice,
    prompt, choices, answer, feedback], index) => {
    const seed = translation[id];
    if (!seed) throw new Error(`Missing Spanish text for ${moduleId}/${id}.`);
    const flow = flows[id];
    return {
      id, moduleId, order: index + 1, title, explanation, whyItMatters, example, keyConcepts,
      practice, question: { prompt, choices, answer, explanation: feedback },
      es: text(seed, answer, practice.commands), ...(flow ? { flow } : {}),
    };
  });
}

export function bilingual(moduleId: string, seeds: BilingualSeed[]): Lesson[] {
  return seeds.map((seed, index) => ({
    id: seed.id, moduleId, order: index + 1, ...text(seed.en, seed.answer, seed.commands),
    es: text(seed.es, seed.answer, seed.commands), ...(seed.flow ? { flow: seed.flow } : {}),
  }));
}
