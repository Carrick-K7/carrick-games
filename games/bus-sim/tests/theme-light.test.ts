import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * 0.8.1 theme regression: the old 0.3–0.5 dark dashboard CSS must not come back.
 *
 * The captain's report was "亮色模式却一堆暗色元素". The cause was two themes in
 * one stylesheet: the old dark base and the 0.8.x light pages. This contract keeps
 * the stylesheet single-theme and pins the light load card / topbar / footer /
 * manual pad / error bar to the shared page tokens.
 */
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const sceneSource = readFileSync(new URL('../src/scene.ts', import.meta.url), 'utf8');
const gameSource = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
const mainSource = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const lower = css.toLowerCase();

const OLD_DARK = [
  '#0c1d26', // old body
  '#102a36', // old topbar / footer
  '#173844', // old buttons / selects / manual pad
  '#0f2b34', // old loading mask
  '#7f1d1d', // old error bars
  '#0b4f91', // old line badge
  '#eef6f4', // old body text
  '#99f6e4', // old teal-on-dark
  '#3ce6c4', // old dark-HUD accent
  '#062c2c',
  '#a9bfbd',
  '#23505c',
  '#42616a',
];

describe('bus-sim light theme', () => {
  it('does not keep any of the old dark theme tokens', () => {
    for (const token of OLD_DARK) {
      expect(lower, `old dark token ${token} still in style.css`).not.toContain(token);
    }
  });

  it('pins the page to the light --page token', () => {
    expect(css).toMatch(/--page:\s*#f4f6f5/i);
    expect(css).toMatch(/body\s*\{[^}]*background:\s*var\(--page\)/i);
    expect(css).toMatch(/\.topbar\s*\{[^}]*background:\s*var\(--page\)/i);
    expect(css).toMatch(/footer\s*\{[^}]*background:\s*var\(--page\)/i);
  });

  it('uses a light one-line loading card, not a dark mask', () => {
    expect(css).toMatch(/\.bus-loading-mask\s*\{[^}]*background:\s*var\(--page\)/i);
    expect(css).toMatch(/\.bus-loading-card\s*\{[^}]*display:\s*inline-flex/i);
    expect(css).toMatch(/\.bus-loading-card\s*\{[^}]*background:\s*var\(--surface\)/i);
    expect(css).toMatch(/\.bus-loading-card strong\s*\{[^}]*font-size:\s*14px/i);
    expect(css).toMatch(/\.bus-loading-card span\s*\{[^}]*font-size:\s*12px/i);
  });

  it('keeps the manual pad, error bars and scene labels on light surfaces', () => {
    expect(css).toMatch(/\.manual-pad\s*\{[^}]*background:\s*var\(--surface\)/i);
    expect(css).toMatch(/\.manual-pad button\s*\{[^}]*background:\s*var\(--surface\)/i);
    expect(css).toMatch(/\.error,\s*\.bus-error\s*\{[^}]*background:\s*var\(--danger-bg\)/i);
    expect(css).toMatch(/\.landmark-label,\s*\.road-label,\s*\.cross-label\s*\{[^}]*background:\s*rgba\(255,\s*255,\s*255,\s*\.95\)/i);
  });

  it('loading status uses player language, not chunk/engineering words', () => {
    const card = sceneSource.match(/mask\.innerHTML = `([^`]+)`/)?.[1] ?? '';
    expect(card, 'scene loading card').toContain('正在加载沿途街区…');
    expect(card, 'scene loading detail').toContain('线路与街景正在就位');
    expect(card, 'scene loading card must not expose chunk terms').not.toMatch(/500 ?m|分块|车底优先|装载线路/);
    expect(gameSource, 'canvas fallback').toContain('正在加载沿途街区…');
    expect(gameSource, 'canvas fallback must not expose chunk terms').not.toMatch(/500 ?m|分块|车底优先|正在载入本地线路/);
    expect(mainSource, 'standalone progress').toContain('正在加载沿途街区…');
    expect(mainSource).not.toContain('正在装载本地线路');
  });

  it('does not paint a dark translucent background outside the two glass overlays', () => {
    // Batch ① has neither the operation bar nor the minimap yet, so no dark fill may
    // remain. Batch ② may add only .ops-dock / .minimap with opacity <= .72 and 92% white.
    const darkFills = [...css.matchAll(/background(?:-color)?:\s*rgba\(\s*(?:0|1[0-9]|2[0-9]|3[0-9]|4[0-9]|5[0-9]|6[0-9])\s*,\s*[0-9]+\s*,\s*[0-9]+\s*,\s*\.?[0-9]+\)/g)].map(m => m[0]);
    // 0.8.8: only the pause scene dim (32%) remains dark; the operation bar and
    // minimap are white 88% with dark text and a hairline.
    // Black 5–10% alpha is the subtle state/hairline on the white glass, not a dark
    // block; the only real dark translucent fill is the pause scene dim (32%).
    const realDark = darkFills.filter(fill => !/rgba\(0,\s*0,\s*0,\s*\.(?:0[0-9]|10)\)/.test(fill));
    expect(realDark.sort(), 'dark translucent fills in the bright theme').toEqual([
      'background: rgba(17, 19, 21, .32)',
    ]);
    expect(css).toMatch(/\.glass\s*\{[^}]*background:\s*rgba\(255,\s*255,\s*255,\s*\.88\)/);
    expect(css).toMatch(/\.glass\s*\{[^}]*border:\s*1px solid rgba\(0,\s*0,\s*0,\s*\.12\)/);
    expect(css).toMatch(/\.ops-dock\s*\{[^}]*color:\s*var\(--ink\)/);
    expect(css).toMatch(/\.im-map\s*\{[^}]*color:\s*var\(--ink\)/);
    expect(css, 'no dark glass tokens left').not.toMatch(/rgba\(18,\s*20,\s*22,\s*\.54\)/);
    expect(css, 'capsule keeps no drop shadow in the v3 no-projection language').not.toMatch(/\.im-capsule\s*\{[^}]*box-shadow/);
    expect(css, 'HUD text uses the 1px hard ink stroke, not a soft shadow').not.toContain('0 1px 2px rgba(0, 0, 0, .7)');
  });

  it('keeps the existing 0.8.x light pages and teal token', () => {
    expect(css).toContain('--teal: #0f766e');
    expect(css).toContain('.bus-dashboard .start-screen');
    expect(css).toContain('.settings-scroll');
    expect(css).toContain('.im-capsule');
  });
});
