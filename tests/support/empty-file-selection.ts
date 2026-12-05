import assert from 'node:assert/strict';
import type { Locator, Page } from '@playwright/test';

/** Exercise the actual interactive control with no installation input. Playwright's
 * setFiles([]) rejects directory inputs; setFiles(anEmptyDirectory) instead waits
 * for an input event an unchanged empty FileList never emits. In our Chromium
 * gate use the browser's own chooser interception + native cancel, not a fake event.
 */
export async function openChooserWithoutFiles(page: Page, input: Locator): Promise<void> {
  const id = await input.getAttribute('id'); assert(id);
  if (!await input.evaluate(node => node.hasAttribute('webkitdirectory'))) {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), input.click()]);
    assert.equal(await chooser.element().getAttribute('id'), id);
    await chooser.setFiles([]);
  } else {
    const watch = await input.evaluateHandle(node => {
      const controller = new AbortController();
      const result = { cancelled: false, trusted: false, unbind: () => controller.abort() };
      node.addEventListener('cancel', event => { result.cancelled = event.target === node; result.trusted = event.isTrusted; },
        { once: true, signal: controller.signal });
      return result;
    });
    const session = await page.context().newCDPSession(page);
    try {
      let backendNodeId: number | undefined;
      session.on('Page.fileChooserOpened', event => { backendNodeId = event.backendNodeId; });
      await session.send('Page.enable');
      await session.send('Page.setInterceptFileChooserDialog', { enabled: true, cancel: true });
      await input.click();
      await page.waitForFunction(observed => observed.cancelled, watch);
      assert.equal(await watch.evaluate(observed => observed.trusted), true, 'Expected browser-generated cancel');
      assert(backendNodeId !== undefined, 'Browser did not open a chooser');
      const { node } = await session.send('DOM.describeNode', { backendNodeId });
      const attributes = node.attributes ?? [];
      assert(attributes.some((name, i) => i % 2 === 0 && name === 'id' && attributes[i + 1] === id), 'Wrong native chooser target');
    } finally {
      try { await session.send('Page.setInterceptFileChooserDialog', { enabled: false }); }
      finally { await session.detach(); await watch.evaluate(observed => observed.unbind()); await watch.dispose(); }
    }
  }
  assert.equal(await input.evaluate(node => (node as HTMLInputElement).files?.length), 0, 'The chooser must not supply user files');
}
