import { expect, type Page } from '@playwright/test';

// A slow software frame can consume the entire 1.15 s stationary shift.
// Step the browser clock through departure, leaving physics and the HUD intact.
export async function checkDeparture(page: Page, board: () => Promise<void>, forward: string) {
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 3000)));
  try {
    await board();
    for (const [gear, message] of [['R', '倒车出位'], ['P', '停稳换挡'], ['D', forward]]) {
      await expect.poll(async () => {
        await page.clock.fastForward(400);
        return page.evaluate(() => ({
          gear: document.querySelector('#gear')?.textContent,
          task: document.querySelector('#task')?.textContent,
        }));
      }, { message: 'Departure ' + gear, timeout: 80000, intervals: [0] }).toMatchObject({
        gear, task: expect.stringContaining(message),
      });
    }
  } finally {
    await page.clock.resume();
  }
}
