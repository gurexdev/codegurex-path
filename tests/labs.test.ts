import { afterEach, describe, expect, it } from 'vitest';
import { missions } from '../src/labs/missions.js';
import { Shell } from '../src/labs/shell.js';
import { setLocale } from '../src/i18n/index.js';

const solutions: Record<string, { en: string[]; es: string[] }> = {
  'first-contact': { en: ['ls -a', 'cat .signal', 'submit TURQUOISE-42'], es: ['cat .signal', 'submit turquesa-42'] },
  'open-key': { en: ['ls -la .ssh', 'chmod 600 .ssh/id_ed25519'], es: ['cd .ssh', 'chmod 600 id_ed25519'] },
  'night-visitor': { en: ['submit 203.0.113.45'], es: ['submit 203.0.113.45'] },
  'poisoned-package': { en: ['submit setup.js'], es: ['submit package/setup.js'] },
  'runaway-process': { en: ['kill 4242'], es: ['kill 4242'] },
  'plain-sight': { en: ['submit auditor'], es: ['submit auditor'] },
  'hijacked-agent': { en: ['submit docs/catalog.txt'], es: ['submit catalog.txt'] },
  'quantum-inventory': { en: ['submit clinic'], es: ['submit clinic'] },
};
const open = (id: string, locale: 'en' | 'es' = 'en') => new Shell(missions.find(m => m.id === id)!.world(locale));
afterEach(() => setLocale('en'));

describe('labs', () => {
  it('start unsolved and can be solved in both languages', () => {
    for (const locale of ['en', 'es'] as const) for (const mission of missions) {
      setLocale(locale);
      const shell = new Shell(mission.world(locale));
      expect(mission.solved(shell), mission.id).toBe(false);
      for (const line of solutions[mission.id]![locale]) shell.run(line);
      expect(mission.solved(shell), `${mission.id} ${locale}`).toBe(true);
    }
  });
  it('give the evidence that their hints promise', () => {
    expect(open('night-visitor').run("grep FAILED auth.log | cut -d' ' -f6 | sort | uniq -c | sort -rn")[0]!.trim()).toMatch(/^\d+ 203\.0\.113\.45$/);
    expect(open('night-visitor').run('wc -l auth.log')).toEqual(['63']);
    expect(open('plain-sight').run('base64 -d token.part')[0]).toContain('"role":"auditor"');
    expect(open('hijacked-agent').run('grep -r collector docs')).toHaveLength(1);
    const shell = open('poisoned-package');
    const trusted = shell.run('cat manifest.txt').sort();
    shell.run('cd package');
    const actual = shell.run('sha256sum index.js format.js setup.js colors.js').sort();
    expect(actual.filter(line => !trusted.includes(line))).toEqual([expect.stringContaining('setup.js')]);
  });
  it('does not accept stopping a legitimate service', () => {
    const shell = open('runaway-process');
    shell.run('kill 3055');
    shell.run('kill 4242');
    expect(missions.find(m => m.id === 'runaway-process')!.solved(shell)).toBe(false);
  });
});

describe('simulated shell', () => {
  it('stays inside its own world and explains mistakes', () => {
    const shell = open('first-contact');
    expect(shell.run('cat /etc/passwd')[0]).toContain('no such file');
    expect(shell.run('cat ../../../../etc/passwd')[0]).toContain('no such file');
    expect(shell.run('rm -rf /')[0]).toContain('not available');
    expect(shell.run('echo $HOME')[0]).toContain('does not support');
    expect(shell.run('cat "open')[0]).toContain('quote');
    expect(shell.run('cat docs')[0]).toContain('directory');
    expect(shell.run('| cat')[0]).toContain('pipe');
  });
  it('navigates, filters and completes paths', () => {
    const shell = open('first-contact');
    expect(shell.run('ls')).toEqual(['docs/', 'readme.txt']);
    shell.run('cd docs');
    expect(shell.prompt).toBe('~/docs');
    expect(shell.run('ls')).toEqual(['notes.txt']);
    shell.run('cd');
    expect(shell.complete('cat re')).toBe('cat readme.txt ');
    expect(shell.complete('cat do')).toBe('cat docs/');
    expect(shell.complete('who')).toBe('whoami ');
    expect(open('night-visitor').run('head -n 2 auth.log')).toHaveLength(2);
    expect(open('night-visitor').run('tail -3 auth.log')).toHaveLength(3);
    expect(open('night-visitor').run('grep -c ACCEPTED auth.log')).toEqual(['7']);
    expect(shell.run('find . -name "*.txt"')).toEqual(['/home/gurex/docs/notes.txt', '/home/gurex/readme.txt']);
  });
});
