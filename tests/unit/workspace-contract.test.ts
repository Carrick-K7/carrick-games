import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { isReleaseRelativePath } from '@carrick/game-sdk/catalog';
import { filesUnder, gameIds, gameWorkspace, isFile, json, ROOT } from '../../scripts/workspaces.mjs';

// Do not import the catalog or browser profiles here: both discover every game.
// Runtime imports are checked by scripts/check.mjs in typecheck and build;
// workspace-boundaries.test.ts exercises that implementation with invalid imports.
const selected = process.env.CG_WORKSPACE_ID;
const ids = selected ? [selected] : await gameIds();

async function inspectWorkspace(id: string) {
  const workspace = await gameWorkspace(id);
  const classes: { file: string; source: string }[] = [];
  const oversizedFonts: string[] = [];
  const fontRegex = /ctx\.font\s*=\s*(['"`])(?:[^'"`]*?\s)?(\d+)px\b/g;
  for (const file of await filesUnder(join(workspace.dir, 'src'))) {
    if (!/\.(?:ts|js)$/.test(file)) continue;
    const source = readFileSync(file, 'utf8');
    if (/export class \w+ extends BaseGame/.test(source)) classes.push({ file, source });
    if (!file.endsWith('.ts')) continue;
    for (const match of source.matchAll(fontRegex)) {
      const size = Number(match[2]);
      if (size > 56) oversizedFonts.push(`${relative(ROOT, file)}: ${size}px`);
    }
  }
  return { ...workspace, classes, oversizedFonts };
}
const workspaces = await Promise.all(ids.map(inspectWorkspace));

describe('game workspace contracts', () => {
  it('canvas font literals stay within UI bounds', () => {
    expect(workspaces.flatMap(workspace => workspace.oversizedFonts)).toEqual([]);
  });

  it('games use shared terminal, input, locale, and score infrastructure', () => {
    const terminalGameFiles = [
      'aimlab.ts', 'asteroids.ts', 'breakout.ts', 'bubbleshooter.ts', 'checkers.ts',
      'chess.ts', 'connectfour.ts', 'doodlejump.ts', 'flappybird.ts', 'galaga.ts',
      'game2048.ts', 'counterstrike.ts', 'cs.ts', 'iwanna.ts', 'minesweeper.ts',
      'parking.ts', 'pong.ts', 'simon.ts', 'snake.ts', 'solitaire.ts', 'spaceshooter.ts',
      'stacker.ts', 'sudoku.ts', 'tetris.ts', 'texashold.ts', 'wordle.ts',
    ];
    const selectedFile = selected === '2048' ? 'game2048.ts' : selected === 'cs-kimi' ? 'counterstrike.ts' : `${selected}.ts`;
    const gameClassFiles = workspaces.flatMap(({ id, classes }) => {
      expect(classes.map(({ file }) => file), `${id}: expected one BaseGame source`).toHaveLength(1);
      return classes;
    });
    const bypasses: string[] = [];
    for (const { file, source } of gameClassFiles) {
      if (/window\.reportScore/.test(source)) bypasses.push(`${file}: direct score callback`);
      if (/document\.documentElement.*data-lang/.test(source)) bypasses.push(`${file}: direct locale lookup`);
      if (/getBoundingClientRect\(/.test(source)) bypasses.push(`${file}: manual pointer mapping`);
    }
    expect(bypasses).toEqual([]);
    for (const name of terminalGameFiles) {
      if (selected && name !== selectedFile) continue;
      const candidates = gameClassFiles.filter(({ file }) => basename(file) === name);
      expect(candidates, name).toHaveLength(1);
      const { source } = candidates[0];
      if (name === 'cs.ts') {
        // The port's interactive result HUD is retained, not painted twice.
        expect(source).toContain('this.publishResult(');
        expect(source).not.toContain('this.drawResultOverlay(');
      } else expect(source, `${name} should use the shared result overlay`).toContain('this.drawResultOverlay(');
      expect(source, `${name} should use the shared restart action`).toContain('this.isRestartInput(');
      expect(source, `${name} should reset one-shot score reporting on restart`).toContain('this.resetScoreReport(');
    }
  });

  it('workspace metadata, assets, and entrypoints are independent', async () => {
    for (const { id, dir, pkg, meta } of workspaces) {
      // Check the unsanitized source as parseGameMeta discards unknown fields.
      expect(await json(join(dir, 'game.json'))).not.toHaveProperty('loader');
      expect(meta.id).toBe(id);
      expect(pkg.name).toBe(`@carrick/game-${id}`);
      expect(pkg.private).toBe(true);
      expect(pkg.version).toMatch(/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/);
      for (const asset of [meta.icon, ...(meta.cover ? [meta.cover.src] : [])]) {
        expect(isReleaseRelativePath(asset), `${id}: invalid asset ${asset}`).toBe(true);
        expect(await isFile(join(dir, 'public', asset)), `${id}: missing asset ${asset}`).toBe(true);
      }
      const entry = readFileSync(join(dir, 'src/index.ts'), 'utf8');
      expect(entry).toContain('export const apiVersion = 1');
      expect(entry).toContain(`export const id = '${id}'`);
      expect(entry).toContain('export const version = packageJson.version');
      expect(entry).toContain('export function create(host: GameHost)');
    }
  });
});
