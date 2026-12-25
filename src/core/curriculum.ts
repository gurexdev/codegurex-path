import foundations from '../content/foundations.js';
import networking from '../content/networking.js';
import linux from '../content/linux.js';
import programming from '../content/programming.js';
import softwareWeb from '../content/software-web.js';
import securityFundamentals from '../content/security-fundamentals.js';
import webSecurity from '../content/web-security.js';
import apiSecurity from '../content/api-security.js';
import infrastructure from '../content/infrastructure.js';
import cloud from '../content/cloud.js';
import devsecops from '../content/devsecops.js';
import aiSecurity from '../content/ai-security.js';
import future from '../content/future.js';
import type { LearningModule, Lesson, LessonText } from '../types/curriculum.js';

export const modules: LearningModule[] = [
  { id: 'foundations', title: 'Foundations', es: 'Fundamentos', lessons: foundations },
  { id: 'networking', title: 'Networking', es: 'Redes', lessons: networking },
  { id: 'linux', title: 'Linux', es: 'Linux', lessons: linux },
  { id: 'programming', title: 'Programming', es: 'Programación', lessons: programming },
  { id: 'software-web', title: 'Software & Web', es: 'Software y web', lessons: softwareWeb },
  { id: 'security-fundamentals', title: 'Security Fundamentals', es: 'Seguridad básica', lessons: securityFundamentals },
  { id: 'web-security', title: 'Web Security', es: 'Seguridad web', lessons: webSecurity },
  { id: 'api-security', title: 'API Security', es: 'Seguridad de API', lessons: apiSecurity },
  { id: 'infrastructure', title: 'Infrastructure', es: 'Infraestructura', lessons: infrastructure },
  { id: 'cloud', title: 'Cloud', es: 'Nube', lessons: cloud },
  { id: 'devsecops', title: 'DevSecOps', es: 'DevSecOps', lessons: devsecops },
  { id: 'ai-security', title: 'AI Security', es: 'Seguridad de IA', lessons: aiSecurity },
  { id: 'future', title: 'The Future', es: 'El futuro', lessons: future },
];
export const allLessons = modules.flatMap(m => m.lessons);
export const lessonKey = (lesson: Lesson): string => `${lesson.moduleId}/${lesson.id}`;
const byKey = new Map(allLessons.map(l => [lessonKey(l), l]));
export const findLesson = (key: string): Lesson | undefined => byKey.get(key);

export function getModule(id: string): LearningModule {
  const module = modules.find(m => m.id === id);
  if (!module) throw new Error(`Module "${id}" is unavailable. Choose: ${modules.map(m => m.id).join(', ')}.`);
  return module;
}
export function getLesson(moduleId: string, id: string): Lesson {
  const module = getModule(moduleId);
  const lesson = module.lessons.find(l => l.id === id);
  if (!lesson) throw new Error(`Unknown lesson "${id}". Run: codegurex-path learn ${moduleId}`);
  return lesson;
}
const normalize = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Searches titles, concepts and explanations in both languages, ignoring accents. */
export function searchLessons(query: string): Lesson[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return allLessons.map(lesson => {
    const texts: LessonText[] = [lesson, lesson.es];
    const titles = normalize(texts.map(x => x.title).join(' '));
    const concepts = normalize(texts.flatMap(x => x.keyConcepts).join(' '));
    const body = normalize(texts.map(x => `${x.explanation} ${x.whyItMatters} ${x.example}`).join(' '));
    let score = 0;
    for (const word of words) {
      const points = titles.includes(word) ? 10 : concepts.includes(word) ? 5 : body.includes(word) ? 1 : 0;
      if (!points) return { lesson, score: 0 };
      score += points;
    }
    return { lesson, score };
  }).filter(x => x.score).sort((a, b) => b.score - a.score).map(x => x.lesson);
}
function validateText(l: LessonText): void {
  if ([l.title, l.explanation, l.whyItMatters, l.example, l.practice.instruction, l.practice.observation, l.question.prompt, l.question.explanation].some(s => !s?.trim()) || !l.keyConcepts.length) throw new Error('Lesson content is incomplete.');
  const q = l.question;
  if (q.choices.length < 2 || new Set(q.choices).size !== q.choices.length || q.choices.some(s => !s.trim()) || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) throw new Error('Invalid question.');
}
export function validateCurriculum(curriculum: LearningModule[]): void {
  const ids = new Set<string>();
  for (const module of curriculum) {
    if (!/^[a-z][a-z0-9-]*$/.test(module.id) || ids.has(module.id) || !module.title || !module.es || !module.lessons.length) throw new Error('Invalid or duplicate module.');
    ids.add(module.id);
    const lessons = new Set<string>();
    module.lessons.forEach((l, index) => {
      if (!/^[a-z][a-z0-9-]*$/.test(l.id) || lessons.has(l.id) || l.moduleId !== module.id || l.order !== index + 1) throw new Error('Invalid lesson identity or order.');
      lessons.add(l.id);
      validateText(l);
      validateText(l.es);
      if (l.question.choices.length !== l.es.question.choices.length || l.keyConcepts.length !== l.es.keyConcepts.length) throw new Error('Translations do not match.');
      if (l.flow && (l.flow.en.length < 2 || l.flow.en.length !== l.flow.es.length)) throw new Error('Invalid diagram.');
    });
  }
}
