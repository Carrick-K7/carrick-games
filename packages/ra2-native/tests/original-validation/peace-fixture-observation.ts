// SPDX-License-Identifier: GPL-3.0-or-later
// Read-only native observations plus pre-start, local host FileList map input.
// Does not call guest callbacks or write guest state.
export function appendPrivateScenario({base64, expectedSha256}: {base64: string; expectedSha256: string}) {
  return (async () => {
    const input = document.querySelector<HTMLInputElement>('#installation')!;
    if (input.disabled || (globalThis as any).__sessionTrace?.session) throw new Error('Only before native start');
    const original = [...input.files!];
    if (original.length !== 179 || original.some(file => /(?:^|\/)all01t\.map$/i.test(file.webkitRelativePath || file.name))) throw new Error('Unexpected original installation');
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
    if (digest !== expectedSha256) throw new Error('Derived map transport SHA mismatch');
    const file = new File([bytes], 'ALL01T.MAP', {type: 'application/octet-stream'});
    const prefix = original[0].webkitRelativePath.split('/')[0];
    Object.defineProperty(file, 'webkitRelativePath', {value: prefix + '/ALL01T.MAP'});
    const transfer = new DataTransfer(); for (const entry of original) transfer.items.add(entry); transfer.items.add(file);
    input.files = transfer.files; input.dispatchEvent(new Event('change', {bubbles: true}));
    return {originalFiles: original.length, selectedFiles: input.files.length, added: file.webkitRelativePath, bytes: file.size, sha256: digest, source: 'private derived map, not original'};
  })();
}
export function installPeaceObservation() {
  const g = (globalThis as any).__sessionTrace;
  const readiness = new Map<number, {enabledAt: number; frames: number}>();
  (globalThis as any).__playReady = (text: string, requireCycle = true) => {
    if (!g.core?.shim || !g.session || g.session.failed) return false;
    const ws = g.core.shim.inspectWindowState(), target = ws.find((w: any) => w.text === text);
    if (!target) return false;
    let w = target, dialog: any = null; const seen = new Set();
    while (w && !seen.has(w.hwnd)) {
      seen.add(w.hwnd);
      if (!(w.style & 0x10000000) || (w.style & 0x08000000)) return false;
      if (w.className === '#32770') dialog = w;
      w = ws.find((x: any) => x.hwnd === w.parent);
    }
    if (!dialog) return false;
    const events = g.enableEvents.filter((e: any) => e.args[0] === dialog.hwnd), disabled = events.findLast((e: any) => e.args[1] === 0);
    const enabled = disabled && events.findLast((e: any) => e.args[1] !== 0 && e.at > disabled.at);
    const visible = g.core.shim.inspectVisibleControlContent().some((c: any) => c.text === text);
    if (!visible) return false;
    if (!requireCycle) return true;
    if (!enabled || !(g.lastDraw?.at > enabled.at + 300)) return false;
    // Read-only freshness fence still works after the upstream trace's first-5000-frame cap.
    const sample = readiness.get(dialog.hwnd);
    if (!sample || sample.enabledAt !== enabled.at) {
      readiness.set(dialog.hwnd, {enabledAt: enabled.at, frames: g.sourceFrames}); return false;
    }
    return g.sourceFrames > sample.frames;
  };
  (globalThis as any).__playSnapshot = async (label: string) => {
    const result = await (globalThis as any).__sessionTraceSnapshot(label);
    result.controlItems = g.core?.shim?.inspectControlItems();
    result.fileWrites = g.session ? [...g.session.files.exportWrites()].map(([path, bytes]: any) => ({path, bytes: bytes.length})) : [];
    result.identity = g.session?.identity;
    return result;
  };
}
