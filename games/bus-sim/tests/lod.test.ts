import { describe, expect, it } from 'vitest';
import { DETAIL_ENTER_M, DETAIL_EXIT_M, DetailLayerController, detailWanted } from '../src/lod';

function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
async function flush() { await new Promise(resolve => setTimeout(resolve, 0)); }

describe('near-detail hysteresis', () => {
  it('enters at 200 m and only leaves after 260 m', () => {
    expect(DETAIL_ENTER_M).toBe(200);
    expect(DETAIL_EXIT_M).toBe(260);
    expect(detailWanted(false, 199)).toBe(true);
    expect(detailWanted(false, 200)).toBe(true);
    expect(detailWanted(false, 200.1)).toBe(false);
    // A chunk that already has detail survives the whole gap between the radii.
    expect(detailWanted(true, 200.1)).toBe(true);
    expect(detailWanted(true, 259.9)).toBe(true);
    expect(detailWanted(true, 260)).toBe(true);
    expect(detailWanted(true, 260.1)).toBe(false);
  });

  it('a bus jittering across the old hard radius causes zero layer rebuilds', () => {
    // Old rule: detail = distance <= 200. A bus crawling 195->205 flips every crossing.
    let oldDetail = false, oldFlips = 0;
    let detail = false, layerBuilds = 0;
    for (let step = 0; step < 60; step++) {
      const distance = step % 2 ? 205 : 195;
      const oldNext = distance <= 200;
      if (oldNext !== oldDetail) oldFlips += 1;
      oldDetail = oldNext;
      const next = detailWanted(detail, distance);
      if (next && !detail) layerBuilds += 1;
      detail = next;
    }
    expect(oldFlips).toBe(60); // the 0.5.x behaviour: every step was a rebuild
    expect(layerBuilds).toBe(1); // the 0.5.4 behaviour: the first attach, then nothing
    expect(detail).toBe(true);
  });
});

describe('additive near-detail layer controller', () => {
  function harness(options: { ready?: (key: string) => boolean; concurrency?: number } = {}) {
    const built: string[] = [];
    const attached: Array<{ key: string; layer: string }> = [];
    const detached: string[] = [];
    const host = {
      build: async (key: string) => { built.push(key); return `layer:${key}`; },
      attach: (key: string, layer: string) => { attached.push({ key, layer }); },
      detach: (_key: string, layer: string) => { detached.push(layer); },
    };
    const ready = options.ready ?? (() => true);
    const controller = new DetailLayerController<string>(host, ready, options.concurrency ?? 2);
    return { controller, built, attached, detached };
  }

  it('attaches one layer for a jittering bus instead of rebuilding the base', async () => {
    const { controller, built, attached, detached } = harness();
    for (let step = 0; step < 60; step++) {
      controller.sync([{ key: '0,0', distance: step % 2 ? 205 : 195 }]);
      await flush();
    }
    expect(built).toEqual(['0,0']);
    expect(attached).toEqual([{ key: '0,0', layer: 'layer:0,0' }]);
    expect(detached).toEqual([]);
    controller.dispose();
  });

  it('keeps the layer through the gap and drops it only beyond 260 m', async () => {
    const { controller, attached, detached } = harness();
    controller.sync([{ key: '0,0', distance: 199 }]); await flush();
    expect(attached).toHaveLength(1);
    controller.sync([{ key: '0,0', distance: 255 }]); await flush();
    expect(detached).toEqual([]);
    expect(controller.activeKeys).toEqual(['0,0']);
    controller.sync([{ key: '0,0', distance: 261 }]); await flush();
    expect(detached).toEqual(['layer:0,0']);
    expect(controller.activeKeys).toEqual([]);
    // Re-entering needs the inner radius, not the exit radius.
    controller.sync([{ key: '0,0', distance: 250 }]); await flush();
    expect(controller.activeKeys).toEqual([]);
    controller.sync([{ key: '0,0', distance: 200 }]); await flush();
    expect(controller.activeKeys).toEqual(['0,0']);
    controller.dispose();
  });

  it('waits for the base chunk before building its layer', async () => {
    let baseReady = false;
    const { controller, built, attached } = harness({ ready: () => baseReady });
    controller.sync([{ key: '0,0', distance: 10 }]); await flush();
    expect(built).toEqual([]);
    baseReady = true;
    controller.sync([{ key: '0,0', distance: 10 }]); await flush();
    expect(built).toEqual(['0,0']);
    expect(attached).toHaveLength(1);
    controller.dispose();
  });

  it('discards a layer whose chunk left the ring while it was building', async () => {
    const pending = deferred<string | null>();
    const attached: string[] = [];
    const detached: string[] = [];
    const controller = new DetailLayerController<string>({
      build: () => pending.promise,
      attach: (key, layer) => attached.push(`${key}:${layer}`),
      detach: (_key, layer) => detached.push(layer),
    }, () => true, 1);
    controller.sync([{ key: '0,0', distance: 10 }]);
    controller.sync([{ key: '0,0', distance: 400 }]); // left before the build answered
    pending.resolve('late');
    await flush();
    expect(attached).toEqual([]);
    expect(detached).toEqual(['late']);
    controller.dispose();
  });

  it('caps concurrent builds and forgets layers when the base chunk unloads', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<string | null>>>();
    const detached: string[] = [];
    const controller = new DetailLayerController<string>({
      build: key => { const task = deferred<string | null>(); pending.set(key, task); return task.promise; },
      attach: () => {},
      detach: (_key, layer) => detached.push(layer),
    }, () => true, 2);
    controller.sync([
      { key: '0,0', distance: 10 }, { key: '1,0', distance: 10 }, { key: '2,0', distance: 10 },
    ]);
    expect(pending.size).toBe(2);
    pending.get('0,0')!.resolve('a');
    await flush();
    expect(pending.size).toBe(3);
    expect(controller.activeKeys).toHaveLength(1);
    controller.drop('0,0');
    expect(detached).toEqual(['a']);
    expect(controller.activeKeys).toEqual([]);
    controller.dispose();
  });
});
