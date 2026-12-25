import { allLessons, lessonKey, modules, searchLessons } from '../core/curriculum.js';
import { missions } from '../labs/missions.js';
import { percentage } from '../core/progress.js';
import { getLocale, moduleTitle, t, textOf, tr } from '../i18n/index.js';
import type { Lesson } from '../types/curriculum.js';
import type { Context } from './context.js';

export function roadmap({ ui, state }: Context): void {
  ui.title(tr('CODEGUREX PATH ROADMAP', 'RUTA DE CODEGUREX PATH'));
  ui.line(tr('[x] Completed  [~] In progress  [ ] Available', '[x] Completada  [~] En curso  [ ] Disponible'));
  modules.forEach((m, index) => {
    const count = m.lessons.filter(l => state.completedLessons.includes(lessonKey(l))).length;
    ui.section(`${String(index + 1).padStart(2, '0')} / ${moduleTitle(m)} ${count === m.lessons.length ? '[x]' : count || state.currentModule === m.id ? '[~]' : '[ ]'}`, `${count}/${m.lessons.length} ${tr('lessons', 'lecciones')} (${m.id})`);
    m.lessons.forEach(l => ui.line(`  ${state.completedLessons.includes(lessonKey(l)) ? '[x]' : '[ ]'} ${textOf(l).title} (${l.id})`));
  });
}
export function labs({ ui, state }: Context): void {
  ui.title(tr('LABS', 'LABORATORIOS'));
  for (const m of missions) ui.section(`${state.completedLabs.includes(m.id) ? '[x]' : '[ ]'} ${m.title[getLocale()]} (${m.id})`, `${m.brief[getLocale()]} ${m.goal[getLocale()]}`);
  ui.line(tr('\nOpen one in a color terminal of at least 60x20: codegurex-path labs first-contact', '\nAbre uno en una terminal a color de al menos 60x20: codegurex-path labs first-contact'));
}
export function search({ ui }: Context, query: string): void {
  const found = searchLessons(query);
  if (!found.length) ui.line(tr(`No lessons match "${query}".`, `Ninguna lección coincide con "${query}".`));
  for (const l of found) ui.line(`${textOf(l).title}\n  codegurex-path lesson ${l.moduleId} ${l.id}`);
}
export function progress({ ui, state }: Context): void {
  ui.title(tr('YOUR PROGRESS', 'TU PROGRESO'));
  ui.line(`${tr('Overall', 'Total')} ${ui.bar(percentage(state))}`);
  for (const m of modules) ui.line(`${moduleTitle(m)}\n${ui.bar(percentage(state, m.lessons))}`);
  ui.line(`\n${tr('Completed lessons', 'Lecciones completadas')}: ${state.completedLessons.length}/${allLessons.length}\n${tr('Labs', 'Laboratorios')}: ${state.completedLabs.length}/${missions.length}\nXP: ${state.xp}`);
  for (const [module, score] of Object.entries(state.quizScores)) ui.line(`${tr('Latest quiz', 'Último examen')} ${module}: ${score.score}/${score.total} (${Math.round(score.score / score.total * 100)}%)`);
}
export function about({ ui }: Context): void {
  ui.title(t('about').toUpperCase());
  ui.line(tr('A free learning path by CodeGurex.\nHelp people understand how modern systems work before teaching them how to secure them.', 'Una ruta de aprendizaje gratuita de CodeGurex.\nAyuda a entender cómo funcionan los sistemas modernos antes de enseñar a protegerlos.') + '\n\nWeb: codegurex.com\nGitHub: github.com/gurexdev/codegurex-path\n' + tr('© 2026 CodeGurex. All rights reserved.', '© 2026 CodeGurex. Todos los derechos reservados.'));
  ui.section(tr('OUR PHILOSOPHY', 'NUESTRA FILOSOFÍA'), tr('Learn how systems work before trying to break them.\nBuild before attacking.\nUnderstand the protocol, not only the tool.\nAutomate what you understand.\nPractice only in authorized environments.\nDocument everything.\nSecurity is engineering.', 'Aprende cómo funcionan los sistemas antes de intentar romperlos.\nConstruye antes de atacar.\nEntiende el protocolo, no solo la herramienta.\nAutomatiza lo que entiendes.\nPractica solo en entornos autorizados.\nDocumenta todo.\nLa seguridad es ingeniería.'));
}
export function practice(ctx: Context, lesson: Lesson): void {
  const { ui } = ctx;
  const text = textOf(lesson).practice;
  ui.section(t('try'), text.instruction);
  const commands = lesson.practice.commands;
  if (commands) {
    const platform = process.platform as 'win32' | 'linux' | 'darwin';
    const command = commands[platform] || commands.all;
    if (command) { ui.line(tr(`For ${process.platform}:`, `Para ${process.platform}:`)); ui.code(command); }
    else ui.line(tr('Use an existing Linux/Bash learning environment for this exercise, or study it conceptually.', 'Usa un entorno Linux/Bash propio para este ejercicio, o estúdialo sin ejecutarlo.'));
    for (const [os, value] of Object.entries(commands)) if (os !== platform && os !== 'all') { ui.line(`${tr('Alternative', 'Alternativa')} (${os}):`); ui.code(value); }
  }
  ui.section(t('observation'), text.observation);
  ui.line(t('safety'));
}
