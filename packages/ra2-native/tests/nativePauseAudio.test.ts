import { describe, expect, it, vi } from 'vitest';
import { WebAudioPcmSink } from '../src/upstream/adapter/audio';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((yes) => { resolve = yes; });
  return { promise, resolve };
}

// Strict control-state model only. Actual rendering/cursor semantics are independently
// exercised by browser-pause with real AudioContext/static/ScriptProcessor/AudioWorklet.
function contextModel() {
  const resumeGate = deferred(), suspendGate = deferred();
  const context = {
    state: 'suspended' as AudioContextState,
    currentTime: 0,
    resume: vi.fn(async () => {
      await resumeGate.promise;
      if (context.state === 'closed') throw new Error('InvalidStateError');
      context.state = 'running';
    }),
    suspend: vi.fn(async () => {
      await suspendGate.promise;
      if (context.state === 'closed') throw new Error('InvalidStateError');
      context.state = 'suspended';
    }),
    close: vi.fn(async () => { context.state = 'closed'; }),
  };
  return { context, resumeGate, suspendGate };
}

describe('audio presentation transition races', () => {
  it('waits for an in-flight unlock and then the actual suspend acknowledgement', async () => {
    const { context, resumeGate, suspendGate } = contextModel();
    const sink = new WebAudioPcmSink({ contextFactory: () => context as unknown as AudioContext });
    try {
      const unlocking = sink.unlock();
      await Promise.resolve();
      expect(context.resume).toHaveBeenCalledTimes(1);
      const pausing = sink.setPresentationPaused(true);
      let acknowledged = false;
      void pausing.then(() => { acknowledged = true; });
      resumeGate.resolve();
      expect(await unlocking).toBe(false);
      await Promise.resolve();
      expect(acknowledged).toBe(false);
      expect(context.state).toBe('running');
      suspendGate.resolve(); await pausing;
      expect(context.state).toBe('suspended');
      expect(acknowledged).toBe(true);
      expect(await sink.unlock()).toBe(false);
      expect(context.resume).toHaveBeenCalledTimes(1);
      await sink.setPresentationPaused(false);
      expect(context.resume).toHaveBeenCalledTimes(2);
      expect(context.state).toBe('running');
    } finally { resumeGate.resolve(); suspendGate.resolve(); await sink.destroy(); }
  });

  it('never treats a rejected suspension as a successful pause', async () => {
    const { context, resumeGate } = contextModel();
    context.suspend.mockRejectedValue(new Error('suspend failed'));
    const sink = new WebAudioPcmSink({ contextFactory: () => context as unknown as AudioContext });
    try {
      resumeGate.resolve(); await sink.unlock();
      await expect(sink.setPresentationPaused(true)).rejects.toThrow('suspend failed');
      expect(await sink.unlock()).toBe(false);
      expect(context.state).toBe('running');
    } finally { await sink.destroy(); }
  });

  it('does not create or resume a context for a queued transition after destruction', async () => {
    const { context } = contextModel();
    const factory = vi.fn(() => context as unknown as AudioContext);
    const sink = new WebAudioPcmSink({ contextFactory: factory });
    const pausing = sink.setPresentationPaused(true);
    const observed = expect(pausing).rejects.toThrow('ended');
    await sink.destroy(); await observed;
    expect(await sink.unlock()).toBe(false);
    expect(factory).not.toHaveBeenCalled();
    expect(context.resume).not.toHaveBeenCalled();
  });
});
