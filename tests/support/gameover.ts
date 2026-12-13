import { test, expect, type Page } from '@playwright/test';
import { collectErrors, filterFavicon, selectGame } from './gameplay';
import { builtCatalog } from './releases';

interface Scenario {
  id: string;
  timeout?: number;
}

// The existing game-owned terminal strategies and restart callbacks use this ABI.
// A scenario without a provable end belongs in runInputExercise instead.
export interface GameProfile extends Scenario {
  suicide?: (page: Page) => Promise<void>;
  expectScore: true;
  tone?: 'success' | 'danger' | 'neutral';
  score?: number;
  afterRestart?: (page: Page) => Promise<void>;
}

export interface InputProfile extends Scenario {
  exercise: (page: Page) => Promise<void>;
}

async function expectRunning(page: Page, id: string) {
  const release = builtCatalog().games.find(game => game.id === id);
  if (!release) throw new Error(`Missing release for ${id}`);
  const canvas = page.locator('#gameCanvas');
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('data-game-id', id);
  await expect(canvas).toHaveAttribute('data-game-version', release.version);
  await expect(canvas).toHaveAttribute('data-game-revision', release.revision);
  await expect(canvas).toHaveAttribute('data-game-running', 'true');
  await expect(canvas).toHaveAttribute('data-game-presentation', 'active');
}

async function startScenario(page: Page, profile: Scenario) {
  test.setTimeout(profile.timeout ?? 20_000);
  const { consoleErrors, pageErrors } = await collectErrors(page);
  await page.goto(`/#/${profile.id}`);
  await selectGame(page, profile.id);
  await expectRunning(page, profile.id);
  return async () => {
    await expectRunning(page, profile.id);
    expect(filterFavicon(consoleErrors)).toEqual([]);
    expect(pageErrors).toEqual([]);
  };
}

/** Synchronize with a real update/draw before sending an input that could restart. */
export async function nextResult(page: Page) {
  return page.locator('#gameCanvas').evaluate(async canvas => {
    await new Promise(requestAnimationFrame);
    return canvas.getAttribute('data-game-result');
  });
}

/** Observe only text actually drawn on this canvas in the next frame, never a private instance. */
export async function frameLabels(page: Page) {
  return page.locator('#gameCanvas').evaluate(async (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d')!;
    const labels: { text: string; x: number; y: number }[] = [];
    const fill = ctx.fillText;
    ctx.fillText = function (text, x, y, ...rest) {
      labels.push({ text, x, y });
      fill.call(this, text, x, y, ...rest);
    };
    try {
      await new Promise(requestAnimationFrame);
      return labels;
    } finally {
      ctx.fillText = fill;
    }
  });
}

async function clickCanvas(page: Page) {
  await page.locator('#gameCanvas').click({ position: { x: 12, y: 12 } });
}

async function expectCleared(page: Page) {
  const canvas = page.locator('#gameCanvas');
  await expect(canvas).not.toHaveAttribute('data-game-result');
  await expect(canvas).not.toHaveAttribute('data-game-result-title');
  expect(await nextResult(page)).toBeNull();
}

/** Exercise the real shell and the game's own input path, not just a score event. */
export async function runGameover(
  page: Page,
  profile: GameProfile,
  restart: (page: Page) => Promise<void> = clickCanvas,
) {
  await page.addInitScript(() => {
    sessionStorage.setItem('test-scores', '[]');
    window.addEventListener('carrick:score', event => {
      const scores = JSON.parse(sessionStorage.getItem('test-scores')!) as number[];
      scores.push((event as CustomEvent<number>).detail);
      sessionStorage.setItem('test-scores', JSON.stringify(scores));
    });
  });
  const readScores = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('test-scores')!) as number[]);
  const finish = await startScenario(page, profile);
  await profile.suicide?.(page);
  const canvas = page.locator('#gameCanvas');
  await expect(canvas).toHaveAttribute('data-game-result', profile.tone ?? /^(success|danger|neutral)$/);
  await expect(canvas).toHaveAttribute('data-game-result-title', /\S/);
  // Many games submit from draw(). Observe another terminal frame to catch double submissions.
  expect(await nextResult(page)).toMatch(profile.tone ?? /^(success|danger|neutral)$/);
  const scores = await readScores();
  expect(scores, `${profile.id}: exactly one terminal score`).toHaveLength(1);
  expect(Number.isFinite(scores[0])).toBe(true);
  if (profile.score !== undefined) expect(scores[0]).toBe(profile.score);

  await restart(page);
  await expectCleared(page);
  await profile.afterRestart?.(page);
  await finish();
  expect(await readScores(), `${profile.id}: restarting must not score again`).toEqual(scores);
}

/** A follow-up canvas click is not evidence of a restart unless a result was visible. */
export async function runInputExercise(page: Page, profile: InputProfile) {
  const finish = await startScenario(page, profile);
  await profile.exercise(page);
  const result = await nextResult(page);
  await clickCanvas(page);
  if (result !== null) await expectCleared(page);
  expect((await frameLabels(page)).length, `${profile.id}: HUD redraw after input`).toBeGreaterThan(0);
  await finish();
}
