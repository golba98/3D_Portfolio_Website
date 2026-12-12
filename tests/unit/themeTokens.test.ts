import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MY_SETUP, type AccentName } from '../../src/config/customisation';
import { ACCENTS, DESKTOP_THEME, LOCK_SCREEN } from '../../src/config/theme';
import { STATUS_ROW } from '../../src/components/desktop/shell/status';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../../src/styles/tokens.css');
const lockCss = read('../../src/components/desktop/shell/LockScreen.module.css');

/** The custom properties (or plain properties) declared in a stretch of CSS. */
function declarations(block: string): Map<string, string> {
  const found = new Map<string, string>();
  const code = block.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const match of code.matchAll(/([\w-]+):\s*([^;{}]+);/g)) {
    found.set(match[1]!, match[2]!.replace(/\s+/g, ' ').trim());
  }
  return found;
}

/** One top-level rule's body, from its selector to the brace that closes it at the start of a line. */
function rule(source: string, selector: string): string {
  const start = source.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no rule ${selector}`);
  return source.slice(start, source.indexOf('\n}', start));
}

const dark = declarations(rule(css, ':root'));
const light = new Map([...dark, ...declarations(rule(css, "[data-desktop-scheme='light']"))]);

type Rgba = [number, number, number, number];

function parse(value: string, vars: Map<string, string>): Rgba {
  const ref = value.match(/^var\((--[\w-]+)\)$/);
  if (ref) return parse(vars.get(ref[1]!)!, vars);
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgb = value.match(/^rgba?\(([^)]+)\)$/);
  if (rgb) {
    const [r, g, b, a = 1] = rgb[1]!
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    return [r!, g!, b!, a];
  }
  throw new Error(`can't read colour ${value}`);
}

/** `top` painted over an opaque `bottom`. */
const over = ([r, g, b, a]: Rgba, [br, bg, bb]: Rgba): Rgba => [
  r * a + br * (1 - a),
  g * a + bg * (1 - a),
  b * a + bb * (1 - a),
  1,
];

function luminance([r, g, b]: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(text: Rgba, background: Rgba): number {
  const [a, b] = [luminance(over(text, background)), luminance(background)].sort((x, y) => y - x);
  return (a! + 0.05) / (b! + 0.05);
}

const AA = 4.5;
const schemes = { dark, light } as const;
const SURFACES = [
  '--desk-window',
  '--desk-view',
  '--desk-headerbar',
  '--desk-sidebar',
  '--desk-popover',
  '--desk-dialog',
];

describe('desktop theme tokens', () => {
  it('match the values canvas previews draw with', () => {
    expect(dark.get('--desk-wallpaper-a')).toBe(DESKTOP_THEME.wallpaperA);
    expect(dark.get('--desk-fg')).toBe(DESKTOP_THEME.fg);
    expect(dark.get('--font-sans')).toContain(DESKTOP_THEME.fontSans.split(', system-ui')[0]!);
  });

  it("default to the owner's accent, as theme.ts describes it", () => {
    expect(dark.get('--desk-accent')).toBe(ACCENTS[MY_SETUP.accent].dark);
    expect(dark.get('--desk-accent-bg')).toBe(ACCENTS[MY_SETUP.accent].bg);
  });

  for (const [name, vars] of Object.entries(schemes)) {
    describe(`${name} style`, () => {
      const window = parse(vars.get('--desk-window')!, vars);
      const surfaces = [
        ...SURFACES.map((token) => [token, parse(vars.get(token)!, vars)] as const),
        ['--desk-card', over(parse(vars.get('--desk-card')!, vars), window)] as const,
      ];

      it('keep body and dim text at WCAG AA on every surface', () => {
        for (const [surface, background] of surfaces) {
          for (const text of ['--desk-fg', '--desk-fg-muted']) {
            const ratio = contrast(parse(vars.get(text)!, vars), background);
            expect(ratio, `${text} on ${surface}`).toBeGreaterThanOrEqual(AA);
          }
        }
      });

      it('keep every accent readable as text and under white text', () => {
        for (const accent of Object.keys(ACCENTS) as AccentName[]) {
          const shades = ACCENTS[accent];
          for (const [surface, background] of surfaces) {
            const ratio = contrast(parse(shades[name as 'dark' | 'light'], vars), background);
            expect(ratio, `${accent} accent on ${surface}`).toBeGreaterThanOrEqual(AA);
          }
          for (const fill of [shades.strong, shades.strongHover, shades.strongActive]) {
            expect(
              contrast([255, 255, 255, 1], parse(fill, vars)),
              `white on ${accent} ${fill}`,
            ).toBeGreaterThanOrEqual(AA);
          }
        }
      });

      it('keep the shell readable: panel, popovers and toasts', () => {
        const popover = parse(vars.get('--shell-popover')!, vars);
        expect(contrast(parse(vars.get('--shell-fg')!, vars), popover)).toBeGreaterThanOrEqual(AA);
        expect(contrast(parse(vars.get('--shell-fg-muted')!, vars), popover)).toBeGreaterThanOrEqual(AA);
        const panel = parse(vars.get('--shell-panel')!, vars);
        expect(contrast(parse(vars.get('--shell-panel-fg')!, vars), panel)).toBeGreaterThanOrEqual(AA);
        expect(contrast([255, 255, 255, 1], parse(vars.get('--desk-toast')!, vars))).toBeGreaterThanOrEqual(AA);
      });
    });
  }
});

describe('lock screen', () => {
  const time = declarations(rule(lockCss, '.time'));
  const date = declarations(rule(lockCss, '.date'));
  const stack = declarations(rule(lockCss, '.stack'));
  const panel = declarations(rule(lockCss, '.panel'));

  it('lays out the clock where the monitor preview paints it', () => {
    expect(time.get('font-size')).toBe(`${LOCK_SCREEN.time.size}px`);
    expect(time.get('font-weight')).toBe(String(LOCK_SCREEN.time.weight));
    expect(time.get('line-height')).toBe(`${LOCK_SCREEN.time.lineHeight}px`);
    expect(dark.get(date.get('font-size')!.slice(4, -1))).toBe(`${LOCK_SCREEN.date.size}px`);
    expect(date.get('font-weight')).toBe(String(LOCK_SCREEN.date.weight));
    expect(date.get('line-height')).toBe(`${LOCK_SCREEN.date.lineHeight}px`);
    expect(stack.get('gap')).toBe(`${LOCK_SCREEN.gap}px`);
    const half = (LOCK_SCREEN.time.lineHeight + LOCK_SCREEN.gap + LOCK_SCREEN.date.lineHeight) / 2;
    expect(stack.get('top')).toBe(`calc(50% - ${LOCK_SCREEN.lift}px - ${half}px)`);
    expect(declarations(rule(lockCss, '.lock')).get('color')).toBe(LOCK_SCREEN.colour);
  });

  it('puts the status icons where the preview paints them', () => {
    expect(panel.get('right')).toBe(`${STATUS_ROW.right}px`);
    expect(panel.get('gap')).toBe(`${STATUS_ROW.gap}px`);
  });
});
