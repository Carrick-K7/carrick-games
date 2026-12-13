import { expect, type ConsoleMessage, type Page } from '@playwright/test';
import { GAMES } from './catalog';
import { canvasViewportIssues } from './viewport-contract';

/** Shared browser mechanics; never imports a game implementation. */
export async function collectErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err: Error) => pageErrors.push(err.message));
  return { consoleErrors, pageErrors };
}

/** The DOM owner can change before pointerlockchange reaches the shell and
 * the game's input listeners. Wait for both before sending the next gesture.
 * Poll independently of the cost of software-rendered animation frames. */
export async function waitForPointerLock(page: Page, ownerId: 'gameCanvas' | null, timeout = 5_000) {
  await page.waitForFunction(expected => {
    const locked = document.getElementById('gameApp')?.classList.contains('pointer-locked');
    return (document.pointerLockElement?.id ?? null) === expected && locked === (expected !== null);
  }, ownerId, { timeout, polling: 20 });
}

export async function selectGame(page: Page, gameId: string) {
  // Follow the current game's Esc contract before targeting shell controls.
  if (await page.evaluate(() => !!document.pointerLockElement)) {
    await page.keyboard.press('Escape');
    await waitForPointerLock(page, null);
  }
  await page.keyboard.press('Control+k');
  const item = page.locator(`.game-list-item[data-id="${gameId}"]`);
  await item.scrollIntoViewIfNeeded();
  await item.click();
  const meta = GAMES.find((g) => g.id === gameId);
  const zh = await page.locator('html').getAttribute('data-lang') === 'zh';
  if (meta) {
    // A previous game stays intact during preflight. Wait for the requested
    // identity AND successful startup, not an old label or an early ID alone.
    const mountTimeout = ['cs', 'cs-kimi', 'villa', 'armory'].includes(gameId) ? 45_000 : 15_000;
    await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', gameId, { timeout: mountTimeout });
    await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: mountTimeout });
    await expect(page.locator('#loadingOverlay')).not.toHaveClass(/active/, { timeout: mountTimeout });
    await expect(page.locator('#selectedGameLabel')).toHaveText(zh ? meta.nameZh : meta.name);
    // The active release opts into responsive coordinates through the public
    // viewport marker; never infer its mode from a source-game ID allowlist.
    // A software-GL first frame can keep the main thread busy beyond the default
    // 5s assertion window. Use the existing bounded mount budget, not weaker geometry.
    await expect.poll(async () => {
      const sample = await page.locator('#gameCanvas').evaluate((canvas: HTMLCanvasElement) => {
        const rect = canvas.getBoundingClientRect();
        const root = document.getElementById('gameApp')!.getBoundingClientRect();
        return {
          mode: canvas.getAttribute('data-viewport-mode'),
          logicalWidth: Number(canvas.dataset.logicalWidth), logicalHeight: Number(canvas.dataset.logicalHeight),
          backingWidth: canvas.width, backingHeight: canvas.height, pixelRatio: Number(canvas.dataset.pixelRatio),
          cssWidth: rect.width, cssHeight: rect.height, offsetX: rect.x - root.x, offsetY: rect.y - root.y,
          viewportWidth: window.visualViewport?.width ?? window.innerWidth,
          viewportHeight: window.visualViewport?.height ?? window.innerHeight,
          devicePixelRatio: window.devicePixelRatio || 1,
        };
      });
      // Preserve Gacha's existing contained-layout adaptation; all other fixed
      // boards still require their exact catalog dimensions.
      return canvasViewportIssues(sample, meta.canvasSize, gameId === 'gacha');
    }, { timeout: mountTimeout, message: `${gameId}: first rendered frame must satisfy its public viewport contract` }).toEqual([]);
  }
  await expect(page.locator('#gameLibrary')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
}

export async function startGame(page: Page) {
  // Startup is already checked by selectGame. Wait for the next completed paint,
  // not a machine-dependent 300 ms guess.
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
}

export async function openOverflow(page: Page) {
  if (!(await page.locator('#overflowMenu').isVisible())) await page.locator('#overflowBtn').click();
  await expect(page.locator('#overflowMenu')).toBeVisible();
}

export function filterFavicon(errors: string[]) {
  return errors.filter(e => !e.toLowerCase().includes('favicon'));
}

export async function canvasColorCount(page: Page, gridSize = 20): Promise<number> {
  return page.locator('#gameCanvas').evaluate((canvas: HTMLCanvasElement, size: number) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    const colors = new Set<string>();
    const stepX = Math.max(1, Math.floor(canvas.width / size));
    const stepY = Math.max(1, Math.floor(canvas.height / size));
    for (let y = 0; y < canvas.height; y += stepY) {
      for (let x = 0; x < canvas.width; x += stepX) {
        const [r, g, b, a] = Array.from(ctx.getImageData(x, y, 1, 1).data);
        if (a === 0) continue;
        colors.add(`${r},${g},${b}`);
      }
    }
    return colors.size;
  }, gridSize);
}
