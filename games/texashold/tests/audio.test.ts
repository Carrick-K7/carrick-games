import { describe, expect, it, vi } from 'vitest';
import { PokerAudio } from '../src/texasholdAudio';

describe('Texas Hold’em procedural foley audio', () => {
  it('safely no-ops every cue when AudioContext is unavailable', () => {
    const audio = new PokerAudio();
    expect(() => {
      audio.unlock();
      audio.cardDeal();
      audio.cardFlip(0.05);
      audio.chipBet(60);
      audio.checkKnock();
      audio.foldMuck();
      audio.allInSplash();
      audio.potWin(true);
      audio.potWin(false);
      audio.tournamentFinish(true);
      audio.sliderTick();
      audio.setPaused(true);
      audio.setEnabled(false);
      audio.dispose();
    }).not.toThrow();
  });

  it('suspends on pause/disable and closes cleanly on dispose when AudioContext exists', () => {
    const suspend = vi.fn().mockResolvedValue(undefined);
    const resume = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn().mockResolvedValue(undefined);
    const disconnect = vi.fn();
    let state: AudioContextState = 'running';

    class FakeAudioContext {
      currentTime = 0;
      sampleRate = 44100;
      destination = {};
      get state() { return state; }
      createDynamicsCompressor() {
        return {
          threshold: { value: 0 },
          knee: { value: 0 },
          ratio: { value: 0 },
          attack: { value: 0 },
          release: { value: 0 },
          connect: vi.fn(),
          disconnect,
        };
      }
      createBuffer(_ch: number, len: number) {
        return { getChannelData: () => new Float32Array(len) };
      }
      createBufferSource() {
        return { buffer: null, connect: vi.fn().mockReturnThis(), start: vi.fn() };
      }
      createBiquadFilter() {
        return { type: '', frequency: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, Q: { value: 0 }, connect: vi.fn().mockReturnThis() };
      }
      createOscillator() {
        return { type: '', frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn().mockReturnThis(), start: vi.fn(), stop: vi.fn() };
      }
      createGain() {
        return { gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn().mockReturnThis() };
      }
      suspend() { state = 'suspended'; return suspend(); }
      resume() { state = 'running'; return resume(); }
      close() { state = 'closed'; return close(); }
    }

    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { AudioContext: FakeAudioContext };
    try {
      const audio = new PokerAudio();
      audio.unlock();
      audio.cardDeal();
      audio.chipBet(120);
      audio.checkKnock();
      audio.foldMuck();
      audio.allInSplash();
      audio.potWin(true);
      audio.setPaused(true);
      expect(suspend).toHaveBeenCalledTimes(1);
      audio.setPaused(false);
      expect(resume).toHaveBeenCalledTimes(1);
      audio.setEnabled(false);
      expect(suspend).toHaveBeenCalledTimes(2);
      audio.dispose();
      expect(disconnect).toHaveBeenCalledTimes(1);
      expect(close).toHaveBeenCalledTimes(1);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });
});
