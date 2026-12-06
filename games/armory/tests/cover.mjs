/**
 * Cover recipe: the real studio frame of the AKM, captured from the built game.
 *
 * The 3D viewport is dark in both shell themes, so the capture needs no theme or language
 * input; the recipe only waits for the model to be mounted, because the cover script's own
 * readiness check only sees the shell's running flag.
 */
export async function prepare(page) {
  await page.waitForFunction(() => {
    const hook = window.__CARRICK_ARMORY__;
    return !!hook && hook.state().ready === true && hook.state().loading === false;
  }, null, { timeout: 60_000 });
}

export const settleMs = 900;
