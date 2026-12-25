import { describe, expect, it } from 'vitest';
import { capabilities, wrap } from '../src/ui/terminal.js';
import { brandBanner, centerLines } from '../src/ui/banner.js';

describe('terminal fallbacks', () => {
  it('uses plain output for pipes and dumb terminals', () => {
    expect(capabilities(undefined, { TERM: 'xterm', LANG: 'en_US.UTF-8' }, 'linux', false).unicode).toBe(false);
    const dumb = capabilities(undefined, { TERM: 'dumb' }, 'win32', true);
    expect(dumb.color).toBe(false);
    expect(dumb.limited).toBe(true);
  });
  it('honors NO_COLOR, ASCII preference and conservative encoding detection', () => {
    expect(capabilities(undefined, { NO_COLOR: '', WT_SESSION: 'test' }, 'win32', true).color).toBe(false);
    expect(capabilities(undefined, {}, 'win32', true, 80, '10.0.19045').unicode).toBe(false);
    expect(capabilities(undefined, {}, 'win32', true, 80, '10.0.26100').unicode).toBe(true);
    expect(capabilities(undefined, { LANG: 'C' }, 'linux', true).unicode).toBe(false);
    expect(capabilities(undefined, { LANG: 'en_US.UTF-8' }, 'linux', true).unicode).toBe(true);
    expect(capabilities(undefined, { LANG: 'en_US.UTF-8', CODEGUREX_ASCII: '1' }, 'linux', true).unicode).toBe(false);
  });
  it('wraps prose to even narrow terminal widths', () => {
    for (const width of [1, 12, 40, 80]) expect(wrap('A long explanation with extraordinarilylongwords and new\nlines.', width).split('\n').every(l => l.length <= width)).toBe(true);
  });
  it('renders the full brand and verified channels at standard widths', () => {
    const banner = brandBanner(80, true);
    expect(banner.wordmark.join('\n')).toContain('██████╗');
    expect(banner.product).toBe('P A T H  /  SECURITY LEARNING EXPERIENCE');
    expect(banner.details.join('\n')).toContain('github.com/codegurex');
    expect(centerLines(banner.wordmark, 80).every(line => line.length <= 80)).toBe(true);
  });
  it('uses an unboxed compact identity in narrow terminals', () => {
    for (const width of [1, 20, 40]) {
      const banner = brandBanner(width, false);
      expect(banner.wordmark).toEqual(['CODEGUREX']);
      expect(banner.product).toContain('P A T H');
      expect(banner.details.join('\n')).toContain('codegurex.com');
    }
  });
  it('selects readable ASCII wordmarks for medium terminal widths', () => {
    expect(brandBanner(46, false).wordmark[0]).toContain('___');
    expect(brandBanner(57, false).wordmark[0]).toContain('____');
  });
});
