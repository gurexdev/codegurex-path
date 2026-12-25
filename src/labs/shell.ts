import { createHash } from 'node:crypto';
import { tr } from '../i18n/index.js';

export interface LabFile { content: string; mode?: number; owner?: string }
export interface LabProcess { pid: number; user: string; cpu: number; command: string }
export interface World { files: Record<string, LabFile>; processes?: LabProcess[]; home?: string }

const HOME = '/home/gurex';
const errors = {
  missing: (path: string): string => tr(`${path}: no such file or directory`, `${path}: no existe el archivo o la carpeta`),
  directory: (path: string): string => tr(`${path}: is a directory`, `${path}: es una carpeta`),
};
class ShellError extends Error {}

/** Splits a line into words and pipes, honoring quotes. Nothing is expanded. */
export function tokenize(line: string): string[][] {
  const stages: string[][] = [[]];
  let word = '', open = false, quote = '';
  const end = (): void => { if (open) stages.at(-1)!.push(word); word = ''; open = false; };
  for (const char of line) {
    if (quote) { if (char === quote) quote = ''; else word += char; }
    else if (char === '"' || char === '\'') { quote = char; open = true; }
    else if (char === '|') { end(); stages.push([]); }
    else if (/\s/.test(char)) end();
    else if (';&<>`$'.includes(char)) throw new ShellError(tr(`This practice shell does not support "${char}".`, `Esta terminal de práctica no admite "${char}".`));
    else { word += char; open = true; }
  }
  if (quote) throw new ShellError(tr('Unclosed quote.', 'Falta cerrar las comillas.'));
  end();
  if (stages.length > 1 && stages.some(s => !s.length)) throw new ShellError(tr('Incomplete pipe.', 'Tubería incompleta.'));
  return stages;
}

/**
 * A tiny in-memory shell for the labs. It never touches the real filesystem,
 * starts programs or opens connections: every command is implemented here.
 */
export class Shell {
  cwd: string;
  readonly files = new Map<string, Required<LabFile>>();
  processes: LabProcess[];
  readonly history: string[] = [];
  submitted: string | undefined;

  constructor(world: World) {
    for (const [path, file] of Object.entries(world.files)) this.files.set(path, { mode: 0o644, owner: 'gurex', ...file });
    this.processes = (world.processes ?? []).map(p => ({ ...p }));
    this.cwd = world.home ?? HOME;
  }
  resolve(path: string): string {
    const full = path === '~' || path.startsWith('~/') ? HOME + path.slice(1) : path.startsWith('/') ? path : `${this.cwd}/${path}`;
    const parts: string[] = [];
    for (const part of full.split('/')) { if (part === '..') parts.pop(); else if (part && part !== '.') parts.push(part); }
    return `/${parts.join('/')}`;
  }
  isDirectory(path: string): boolean {
    return path === '/' || path === this.cwd || [...this.files.keys()].some(file => file.startsWith(`${path}/`));
  }
  children(path: string): string[] {
    const prefix = path === '/' ? '/' : `${path}/`;
    return [...new Set([...this.files.keys()].filter(f => f.startsWith(prefix)).map(f => f.slice(prefix.length).split('/')[0]!))].sort();
  }
  get prompt(): string { return this.cwd === HOME ? '~' : this.cwd.startsWith(`${HOME}/`) ? `~${this.cwd.slice(HOME.length)}` : this.cwd; }

  run(line: string): string[] {
    const clean = line.trim();
    if (!clean) return [];
    this.history.push(clean);
    try {
      let input: string[] | undefined;
      for (const [name, ...args] of tokenize(clean)) input = this.execute(name!, args, input);
      return input ?? [];
    } catch (error) {
      if (error instanceof ShellError) return [error.message];
      throw error;
    }
  }
  /** Completes the last word with a path or a command name. */
  complete(line: string): string {
    const word = /(\S*)$/.exec(line)![1]!;
    const first = !/\s/.test(line.trimStart());
    const slash = word.lastIndexOf('/') + 1;
    const options = first ? [...COMMANDS] : this.children(this.resolve(word.slice(0, slash) || '.')).map(name => word.slice(0, slash) + name);
    const matches = options.filter(option => option.startsWith(word) && (word.slice(slash) || first || !option.startsWith('.')));
    if (!matches.length || !word) return line;
    let common = matches[0]!;
    for (const match of matches) while (!match.startsWith(common)) common = common.slice(0, -1);
    const done = matches.length === 1 ? (!first && this.isDirectory(this.resolve(common)) ? '/' : ' ') : '';
    return line.slice(0, line.length - word.length) + common + done;
  }

  private read(path: string): string[] {
    const full = this.resolve(path);
    const file = this.files.get(full);
    if (!file) throw new ShellError(this.isDirectory(full) ? errors.directory(path) : errors.missing(path));
    return file.content.replace(/\n$/, '').split('\n');
  }
  private lines(paths: string[], input: string[] | undefined): string[] {
    if (paths.length) return paths.flatMap(path => this.read(path));
    if (input) return input;
    throw new ShellError(tr('Give me a file or use a pipe.', 'Indica un archivo o usa una tubería.'));
  }

  private execute(name: string, words: string[], input: string[] | undefined): string[] {
    const flags = new Set(words.filter(w => /^-[a-zA-Z]+$/.test(w)).flatMap(w => [...w.slice(1)]));
    const args = words.filter(w => !/^-[a-zA-Z]+$/.test(w));
    switch (name) {
      case 'help': return [
        tr('Files     ', 'Archivos  ') + 'ls [-la]  cd  pwd  cat  head  tail  find',
        tr('Text      ', 'Texto     ') + "grep [-ivcnr]  sort [-rn]  uniq [-c]  wc [-l]  cut -d' ' -f1",
        tr('System    ', 'Sistema   ') + 'ps  kill PID  chmod 600 FILE  whoami  sha256sum  base64 -d',
        tr('Mission   ', 'Misión    ') + tr('mission  hint  submit ANSWER  clear  exit', 'mission  hint  submit RESPUESTA  clear  exit'),
      ];
      case 'pwd': return [this.cwd];
      case 'whoami': return ['gurex'];
      case 'echo': return [words.join(' ')];
      case 'history': return this.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`);
      case 'cd': {
        const target = this.resolve(args[0] ?? '~');
        if (this.files.has(target)) throw new ShellError(tr(`${args[0]}: not a directory`, `${args[0]}: no es una carpeta`));
        if (!this.isDirectory(target)) throw new ShellError(errors.missing(args[0]!));
        this.cwd = target;
        return [];
      }
      case 'ls': {
        const target = this.resolve(args[0] ?? '.');
        const file = this.files.get(target);
        if (!file && !this.isDirectory(target)) throw new ShellError(errors.missing(args[0]!));
        const names = file ? [args[0]!] : this.children(target).filter(n => flags.has('a') || !n.startsWith('.'));
        if (!flags.has('l')) return names.map(n => !file && this.isDirectory(`${target === '/' ? '' : target}/${n}`) ? `${n}/` : n);
        return names.map(n => {
          const entry = file ?? this.files.get(`${target === '/' ? '' : target}/${n}`);
          if (!entry) return `drwxr-xr-x gurex       - ${n}/`;
          const bits = [...'rwxrwxrwx'].map((bit, i) => entry.mode & (1 << (8 - i)) ? bit : '-').join('');
          return `-${bits} ${entry.owner.padEnd(6)} ${String(Buffer.byteLength(entry.content)).padStart(6)} ${n}`;
        });
      }
      case 'cat': return this.lines(args, input);
      case 'head': case 'tail': {
        const joined = words.find(w => /^-\d+$/.test(w));
        const position = words.indexOf('-n');
        const count = joined ? Number(joined.slice(1)) : position >= 0 ? Number(words[position + 1]) : 10;
        if (!Number.isInteger(count) || count < 1) throw new ShellError(tr('Use a positive number of lines.', 'Usa un número positivo de líneas.'));
        const files = words.filter((w, i) => !w.startsWith('-') && (position < 0 || i !== position + 1));
        const lines = this.lines(files, input);
        return name === 'head' ? lines.slice(0, count) : lines.slice(-count);
      }
      case 'grep': {
        const [pattern, ...paths] = args;
        if (pattern === undefined) throw new ShellError(tr('Usage: grep TEXT FILE', 'Uso: grep TEXTO ARCHIVO'));
        const needle = flags.has('i') ? pattern.toLowerCase() : pattern;
        const matches = (line: string): boolean => (flags.has('i') ? line.toLowerCase() : line).includes(needle) !== flags.has('v');
        let targets = paths;
        if (flags.has('r')) {
          const root = this.resolve(paths[0] ?? '.');
          targets = [...this.files.keys()].filter(f => f === root || f.startsWith(root === '/' ? '/' : `${root}/`)).sort();
        }
        const search = (lines: string[], label: string): string[] => {
          const found = lines.map((line, i) => ({ line, n: i + 1 })).filter(x => matches(x.line));
          return flags.has('c') ? [`${label}${found.length}`] : found.map(x => `${label}${flags.has('n') ? `${x.n}:` : ''}${x.line}`);
        };
        if (!targets.length) return search(this.lines([], input), '');
        const shorten = (path: string): string => path.startsWith(`${this.cwd}/`) ? path.slice(this.cwd.length + 1) : path;
        return targets.flatMap(path => search(this.read(path), targets.length > 1 || flags.has('r') ? `${shorten(path)}:` : ''));
      }
      case 'sort': {
        const lines = [...this.lines(args, input)].sort((a, b) => flags.has('n') ? (parseFloat(a) || 0) - (parseFloat(b) || 0) || (a < b ? -1 : 1) : a < b ? -1 : a > b ? 1 : 0);
        return flags.has('r') ? lines.reverse() : lines;
      }
      case 'uniq': {
        const groups: { line: string; count: number }[] = [];
        for (const line of this.lines(args, input)) { const last = groups.at(-1); if (last?.line === line) last.count++; else groups.push({ line, count: 1 }); }
        return groups.map(g => flags.has('c') ? `${String(g.count).padStart(6)} ${g.line}` : g.line);
      }
      case 'wc': {
        const lines = this.lines(args, input);
        return [flags.has('l') ? String(lines.length) : `${lines.length} ${lines.join(' ').split(/\s+/).filter(Boolean).length} ${Buffer.byteLength(lines.join('\n')) + 1}`];
      }
      case 'cut': {
        let delimiter = '\t', field = 0;
        const files: string[] = [];
        for (let i = 0; i < words.length; i++) {
          const w = words[i]!;
          if (w.startsWith('-d')) delimiter = w.slice(2) || words[++i] || '\t';
          else if (w.startsWith('-f')) field = Number(w.slice(2) || words[++i]);
          else files.push(w);
        }
        if (!Number.isInteger(field) || field < 1) throw new ShellError(tr("Usage: cut -d' ' -f1 FILE", "Uso: cut -d' ' -f1 ARCHIVO"));
        return this.lines(files, input).map(line => line.split(delimiter)[field - 1] ?? '');
      }
      case 'find': {
        const at = words.indexOf('-name');
        const start = words[0] && !words[0].startsWith('-') ? words[0] : '.';
        const root = this.resolve(start);
        const wanted = at >= 0 ? words[at + 1] : undefined;
        const test = wanted === undefined ? undefined : new RegExp(`^${wanted.split('*').map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
        return [...this.files.keys()].filter(f => f.startsWith(root === '/' ? '/' : `${root}/`) && (!test || test.test(f.split('/').at(-1)!))).sort();
      }
      case 'ps': return ['  PID USER      CPU COMMAND', ...this.processes.map(p => `${String(p.pid).padStart(5)} ${p.user.padEnd(8)} ${String(p.cpu).padStart(3)}% ${p.command}`)];
      case 'kill': {
        const pid = Number(args.at(-1));
        if (!this.processes.some(p => p.pid === pid)) throw new ShellError(tr(`No process has PID ${args.at(-1) ?? ''}.`, `Ningún proceso tiene el PID ${args.at(-1) ?? ''}.`));
        this.processes = this.processes.filter(p => p.pid !== pid);
        return [tr(`Process ${pid} stopped.`, `Proceso ${pid} detenido.`)];
      }
      case 'chmod': {
        const [mode, ...paths] = args;
        if (!mode || !/^[0-7]{3}$/.test(mode) || !paths.length) throw new ShellError(tr('Usage: chmod 600 FILE', 'Uso: chmod 600 ARCHIVO'));
        for (const path of paths) { this.read(path); this.files.get(this.resolve(path))!.mode = parseInt(mode, 8); }
        return [];
      }
      case 'sha256sum': {
        if (!args.length) return [`${createHash('sha256').update(this.lines([], input).join('\n') + '\n').digest('hex')}  -`];
        return args.map(path => { this.read(path); return `${createHash('sha256').update(this.files.get(this.resolve(path))!.content).digest('hex')}  ${path}`; });
      }
      case 'base64': {
        const text = this.lines(args, input).join(flags.has('d') ? '' : '\n');
        return flags.has('d') ? Buffer.from(text, 'base64').toString('utf8').replace(/\n$/, '').split('\n') : [Buffer.from(text).toString('base64')];
      }
      case 'submit':
        if (!words.length) throw new ShellError(tr('Usage: submit ANSWER', 'Uso: submit RESPUESTA'));
        this.submitted = words.join(' ').trim();
        return [];
      default: throw new ShellError(tr(`${name}: command not available here. Type help.`, `${name}: comando no disponible aquí. Escribe help.`));
    }
  }
}
export const COMMANDS = ['help', 'mission', 'hint', 'submit', 'clear', 'exit', 'ls', 'cd', 'pwd', 'cat', 'head', 'tail', 'find', 'grep', 'sort', 'uniq', 'wc', 'cut', 'ps', 'kill', 'chmod', 'whoami', 'echo', 'history', 'sha256sum', 'base64'] as const;
