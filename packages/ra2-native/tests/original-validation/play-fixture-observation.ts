// SPDX-License-Identifier: GPL-3.0-or-later
// Serialized read-only observation. No guest writes, handlers, scheduling or return values changed.
export function installPlayObservation() {
  const g = (globalThis as any).__sessionTrace;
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
    const events = g.enableEvents.filter((e: any) => e.args[0] === dialog.hwnd);
    const disabled = events.findLast((e: any) => e.args[1] === 0);
    const enabled = disabled && events.findLast((e: any) => e.args[1] !== 0 && e.at > disabled.at);
    const visible = g.core.shim.inspectVisibleControlContent().some((c: any) => c.text === text);
    return visible && (!requireCycle || (enabled && g.lastDraw?.at > enabled.at + 300 && g.frameEvents.some((f: any) => f.at > enabled.at + 300)));
  };
  (globalThis as any).__playSnapshot = async (label: string) => {
    const result = await (globalThis as any).__sessionTraceSnapshot(label);
    result.controlItems = g.core?.shim?.inspectControlItems();
    result.fileWrites = g.session ? [...g.session.files.exportWrites()].map(([path, bytes]: any) => ({path, bytes: bytes.length})) : [];
    return result;
  };
}
