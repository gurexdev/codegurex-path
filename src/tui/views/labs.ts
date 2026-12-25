import { completeLab, LAB_XP } from '../../core/progress.js';
import { missions, type Mission } from '../../labs/missions.js';
import { Shell } from '../../labs/shell.js';
import { getLocale, t, tr } from '../../i18n/index.js';
import { wrap } from '../../ui/terminal.js';
import type { App, Key, View } from '../app.js';
import type { Screen } from '../screen.js';
import { theme } from '../theme.js';
import { burst, footer, header, isBack, isEnter, menu, move, paragraph, scrollable, type Line } from '../widgets.js';

export class LabsView implements View {
  private selected: number;
  constructor(private readonly app: App) { this.selected = Math.max(0, missions.findIndex(m => !app.state.completedLabs.includes(m.id))); }
  draw(screen: Screen): void {
    const locale = getLocale();
    header(screen, this.app, tr('Labs', 'Laboratorios'));
    screen.text(2, 2, tr('Missions in a simulated terminal. Nothing touches your computer.', 'Misiones en una terminal simulada. Nada toca tu computadora.'), theme.muted, { max: screen.width - 4 });
    const wide = screen.width >= 84;
    const width = wide ? 42 : screen.width - 4;
    menu(screen, missions.map(m => {
      const done = this.app.state.completedLabs.includes(m.id);
      return { label: m.title[locale], mark: done ? '✓' : '○', color: done ? theme.good : theme.faint, note: '◆'.repeat(m.level) };
    }), this.selected, 2, 4, width, Math.min(missions.length, screen.height - 6));
    const mission = missions[this.selected]!;
    const lines: Line[] = [{ text: mission.title[locale], color: theme.white, bold: true }, { text: '' }];
    const area = wide ? { x: 47, y: 4, w: screen.width - 51, h: screen.height - 6 } : { x: 2, y: 5 + missions.length, w: screen.width - 5, h: screen.height - missions.length - 7 };
    lines.push(...paragraph(mission.brief[locale], area.w, theme.soft), { text: '' }, ...paragraph(mission.goal[locale], area.w, theme.bright));
    if (area.h > 0) scrollable(screen, wide ? lines : lines.slice(2), area.x, area.y, area.w, area.h, 0);
    footer(screen, [['↑↓', tr('Choose', 'Elegir')], ['Enter', tr('Start mission', 'Empezar misión')], ['Esc', t('back')], [`+${LAB_XP} XP`, tr('each', 'cada una')]]);
  }
  key(key: Key): void {
    if (isBack(key)) { this.app.back(); return; }
    this.selected = move(this.selected, key, missions.length);
    if (isEnter(key)) this.app.push(new LabView(this.app, missions[this.selected]!));
  }
}

export class LabView implements View {
  typing = true;
  animated = true;
  private shell: Shell;
  private output: Line[] = [];
  private input = '';
  private recall = 0;
  private hints = 0;
  private scroll = 0;
  private wonAt = 0;
  private earned = false;
  constructor(private readonly app: App, private readonly mission: Mission) { this.shell = new Shell(mission.world(getLocale())); this.intro(); }
  private intro(): void {
    this.output = [{ text: tr('Type help to see the commands, hint for a clue.', 'Escribe help para ver los comandos, hint para una pista.'), color: theme.muted }];
  }
  private get won(): boolean { return this.wonAt > 0; }
  draw(screen: Screen, time: number): void {
    const locale = getLocale();
    header(screen, this.app, `${tr('Lab', 'Laboratorio')}: ${this.mission.title[locale]}`);
    const width = screen.width - 4;
    let y = 2;
    const brief = [...(screen.height >= 28 ? paragraph(this.mission.brief[locale], width - 4, theme.soft) : []), ...paragraph(this.mission.goal[locale], width - 4, theme.bright, true)];
    screen.box(2, y, width, brief.length + 2, theme.deep, theme.panel, tr('MISSION', 'MISIÓN'));
    brief.forEach((line, i) => screen.text(4, y + 1 + i, line.text, line.color, { bg: theme.panel, bold: Boolean(line.bold) }));
    y += brief.length + 2;
    const height = screen.height - y - 1;
    screen.box(2, y, width, height, theme.line, 0x08131f, tr('SIMULATED TERMINAL', 'TERMINAL SIMULADA'));
    const inner = width - 4;
    const chars = (text: string): string[] => { const out: string[] = []; for (let i = 0; i < Math.max(1, text.length); i += inner) out.push(text.slice(i, i + inner)); return out; };
    const lines = this.output.flatMap(line => chars(line.text).map(text => ({ ...line, text })));
    const rows = height - 3;
    const max = Math.max(0, lines.length - rows);
    this.scroll = Math.min(this.scroll, max);
    const from = max - this.scroll;
    lines.slice(from, from + rows).forEach((line, i) => screen.text(4, y + 1 + i, line.text, line.color ?? theme.soft, { bg: 0x08131f, bold: Boolean(line.bold) }));
    const row = y + 1 + Math.min(rows, lines.length);
    if (!this.won) {
      const prompt = `gurex@lab ${this.shell.prompt} $ `;
      const room = Math.max(4, inner - prompt.length - 1);
      const shown = this.input.slice(-room);
      const at = screen.text(4, row, prompt, theme.accent, { bg: 0x08131f, bold: true });
      const end = screen.text(at, row, shown, theme.white, { bg: 0x08131f });
      if (!this.app.motion || Math.floor(time * 2) % 2 === 0) screen.put(end, row, '█', theme.bright, { bg: 0x08131f });
      footer(screen, [['Enter', tr('Run', 'Ejecutar')], ['Tab', tr('Complete', 'Completar')], ['↑', tr('History', 'Historial')], ['PgUp', tr('Scroll', 'Desplazar')], ['Esc', tr('Leave', 'Salir')]]);
      return;
    }
    const w = Math.min(screen.width - 8, 70), text = wrap(this.mission.lesson[locale], w - 6).split('\n');
    const x = Math.floor((screen.width - w) / 2), top = Math.max(2, Math.floor((screen.height - text.length - 6) / 2));
    screen.box(x, top, w, text.length + 6, theme.good, 0x10342f);
    screen.center(top + 1, `${tr('MISSION ACCOMPLISHED', 'MISIÓN CUMPLIDA')}${this.earned ? `  +${LAB_XP} XP` : ''}`, theme.white, { bg: 0x10342f, bold: true }, x, w);
    text.forEach((line, i) => screen.text(x + 3, top + 3 + i, line, theme.text, { bg: 0x10342f }));
    screen.center(top + text.length + 4, tr('Enter to continue', 'Enter para continuar'), theme.bright, { bg: 0x10342f }, x, w);
    burst(screen, Math.floor(screen.width / 2), top, (Date.now() - this.wonAt) / 1000);
    footer(screen, [['Enter', tr('Continue', 'Continuar')]]);
  }
  private print(text: string, color?: number): void { this.output.push(...text.split('\n').map(line => ({ text: line, ...(color === undefined ? {} : { color }) }))); }

  private async enter(): Promise<void> {
    const line = this.input.trim();
    this.print(`${this.shell.prompt} $ ${this.input}`, theme.accent);
    this.input = '';
    this.recall = 0;
    this.scroll = 0;
    if (line === 'clear') { this.output = []; return; }
    if (line === 'exit') { this.app.back(); return; }
    if (line === 'mission') { this.print(`${this.mission.brief[getLocale()]}\n${this.mission.goal[getLocale()]}`, theme.bright); return; }
    if (line === 'restart') { this.shell = new Shell(this.mission.world(getLocale())); this.intro(); return; }
    if (line === 'hint') {
      const index = Math.min(this.hints, this.mission.hints.length - 1);
      this.print(`${tr('Hint', 'Pista')} ${index + 1}/${this.mission.hints.length}: ${this.mission.hints[index]![getLocale()]}`, theme.warn);
      this.hints++;
      return;
    }
    const before = this.shell.processes.length;
    this.shell.submitted = undefined;
    this.shell.run(line).forEach(text => this.print(text));
    if (this.mission.solved(this.shell)) {
      this.earned = !this.app.state.completedLabs.includes(this.mission.id);
      if (!await this.app.save(state => { completeLab(state, this.mission.id); })) this.earned = false;
      this.wonAt = Date.now();
    } else if (this.shell.submitted !== undefined) this.print(tr('That is not it. Keep investigating.', 'No es eso. Sigue investigando.'), theme.bad);
    else if (this.shell.processes.length < before) this.print(tr('That was a legitimate service. Type restart to begin again.', 'Ese era un servicio legítimo. Escribe restart para empezar de nuevo.'), theme.bad);
  }
  async key(key: Key): Promise<void> {
    if (this.won) { if (isEnter(key) || key.name === 'escape') this.app.back(); return; }
    if (key.name === 'escape') { this.app.back(); return; }
    if (key.name === 'return' || key.name === 'enter') { await this.enter(); return; }
    if (key.name === 'backspace') this.input = this.input.slice(0, -1);
    else if (key.ctrl && key.name === 'u') this.input = '';
    else if (key.ctrl && key.name === 'l') this.output = [];
    else if (key.name === 'tab') this.input = this.shell.complete(this.input);
    else if (key.name === 'pageup') this.scroll += 5;
    else if (key.name === 'pagedown') this.scroll = Math.max(0, this.scroll - 5);
    else if (key.name === 'up' || key.name === 'down') {
      this.recall = Math.max(0, Math.min(this.shell.history.length, this.recall + (key.name === 'up' ? 1 : -1)));
      this.input = this.recall ? this.shell.history.at(-this.recall)! : '';
    } else if (key.text && this.input.length < 200) this.input += key.text;
  }
}
