// SPDX-License-Identifier: GPL-3.0-or-later
// Guard API execution, not the runner's explicitly allowlisted local bundle load.
export function withZeroNetworkSentinels(run: () => void): void {
  const attempts: string[] = [];
  const saved: Array<{ target: object; name: string; descriptor?: PropertyDescriptor }> = [];
  function block(target: object, name: string): void {
    saved.push({ target, name, descriptor: Object.getOwnPropertyDescriptor(target, name) });
    Object.defineProperty(target, name, { configurable: true, writable: true,
      value: function () { attempts.push(name); throw new Error(`${name} is forbidden during local WSA lifecycle`); } });
  }
  try {
    for (const name of ['fetch', 'WebSocket', 'BroadcastChannel', 'XMLHttpRequest', 'RTCPeerConnection',
      'WebTransport', 'EventSource', 'Worker', 'SharedWorker']) block(globalThis, name);
    if (typeof navigator !== 'undefined') block(navigator, 'sendBeacon');
    run();
  } finally {
    for (const { target, name, descriptor } of saved.reverse()) {
      if (descriptor) Object.defineProperty(target, name, descriptor);
      else Reflect.deleteProperty(target, name);
    }
    if (attempts.length) throw new Error(`Forbidden network/worker API attempts: ${attempts.join(', ')}`);
  }
}
