import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { allLessons, lessonKey } from '../src/core/curriculum.js';
import { completeLab, completeLesson, initialState, level } from '../src/core/progress.js';
import { dueLessons, recordReview } from '../src/core/review.js';
import { Storage } from '../src/core/storage.js';
import { validateState } from '../src/core/validation.js';
import { detectLocale } from '../src/i18n/index.js';

const day = 86_400_000;
describe('spaced repetition', () => {
  it('brings a completed lesson back the next day and spaces out what is recalled', () => {
    const state = initialState(), lesson = allLessons[0]!, key = lessonKey(lesson), now = new Date('2026-12-01T10:00:00Z');
    const after = (days: number) => new Date(now.getTime() + days * day);
    completeLesson(state, lesson, now);
    expect(dueLessons(state, now)).toEqual([]);
    expect(dueLessons(state, after(1))).toEqual([lesson]);
    recordReview(state, key, true, after(1));
    expect(dueLessons(state, after(3))).toEqual([]);
    expect(dueLessons(state, after(4))).toEqual([lesson]);
    recordReview(state, key, false, after(4));
    expect(dueLessons(state, after(4))).toEqual([lesson]);
    for (let i = 0; i < 9; i++) recordReview(state, key, true, now);
    expect(state.review[key]!.box).toBe(5);
    expect(validateState(state)).toEqual(state);
  });
  it('adds lab experience once and raises the level', () => {
    const state = initialState();
    expect(completeLab(state, 'open-key')).toBe(true);
    expect(completeLab(state, 'open-key')).toBe(false);
    expect(state.xp).toBe(25);
    expect(validateState(state)).toEqual(state);
    expect(level(0).number).toBe(1);
    expect(level(100).number).toBe(2);
    expect(level(99999)).toMatchObject({ number: 6, ratio: 1, next: undefined });
  });
});
describe('upgrade from 0.1.x', () => {
  let dir: string;
  beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'codegurex-upgrade-')); });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
  it('keeps progress and leaves a copy of the old file', async () => {
    const old = JSON.stringify({ version: 1, startedAt: '2026-09-01T00:00:00.000Z', lastOpenedAt: '2026-09-02T00:00:00.000Z', currentModule: 'foundations', currentLesson: 'logic',
      completedLessons: ['foundations/computers', 'networking/dns'], completedModules: [], quizScores: {}, xp: 20, settings: { locale: 'en', color: 'off', unicode: 'auto', onboardingDone: true } });
    await writeFile(join(dir, 'state.json'), old);
    const storage = new Storage(dir);
    const state = await storage.read();
    expect(state).toMatchObject({ version: 2, xp: 20, currentLesson: 'logic', completedLabs: [], settings: { color: 'off', motion: 'auto', onboardingDone: true } });
    expect(Object.keys(state.review)).toHaveLength(2);
    expect(await readFile(join(dir, 'state.json'), 'utf8')).toBe(old);
    await storage.update(s => { completeLesson(s, allLessons[1]!); });
    await storage.update(() => {});
    expect((await storage.read()).xp).toBe(30);
    expect(await readFile(join(dir, 'state-v1.json'), 'utf8')).toBe(old);
  });
});
describe('language detection', () => {
  it('uses the environment and falls back to the system', () => {
    expect(detectLocale({ LANG: 'es_EC.UTF-8' }, 'en-US')).toBe('es');
    expect(detectLocale({ LANG: 'en_US.UTF-8' }, 'es-EC')).toBe('en');
    expect(detectLocale({}, 'es-EC')).toBe('es');
    expect(detectLocale({ LANG: 'C.UTF-8' }, 'es-MX')).toBe('es');
    expect(detectLocale({}, 'pt-BR')).toBe('en');
  });
});
