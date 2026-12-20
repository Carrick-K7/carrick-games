// Native mono table recordings. The sample rate here is the hardware rate
// after decodeAudioData resampling. Keep processing off the per-shot path.
export const soundSamples = {
  cue: ['cue-strike-1', 'cue-strike-2'],
  ball: ['ball-contact-soft', 'ball-contact', 'ball-contact-firm'],
  cushion: ['cushion-contact-soft', 'cushion-contact'],
  pot: ['ball-pocket'],
} as const;
export type Sound = keyof typeof soundSamples;
export type Sample = (typeof soundSamples)[Sound][number];

// Peaking EQ (constant-Q biquad). A narrow correction leaves the initial
// click intact instead of dulling the entire high end with a low-pass.
function peakEQ(samples: Float32Array, rate: number, frequency: number, q: number, db: number) {
  if (frequency >= rate * 0.48) return;
  const w = (2 * Math.PI * frequency) / rate;
  const a = 10 ** (db / 40);
  const alpha = Math.sin(w) / (2 * q);
  const norm = 1 / (1 + alpha / a);
  const b0 = (1 + alpha * a) * norm;
  const b1 = -2 * Math.cos(w) * norm;
  const b2 = (1 - alpha * a) * norm;
  const a2 = (1 - alpha / a) * norm;
  let s1 = 0,
    s2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    const y = x * b0 + s1;
    s1 = b1 * (x - y) + s2;
    s2 = b2 * x - a2 * y;
    samples[i] = y;
  }
}

export function prepareImpact(name: Sample, samples: Float32Array, rate: number) {
  const body = name === 'cue-strike-1';
  const tip = name === 'cue-strike-2';
  const ball = name.startsWith('ball-contact');
  const trimMs = body ? 9.1 : tip ? 16.2 : ball ? 0 : name === 'ball-pocket' ? 2 : 7.6;
  const skip = Math.round((trimMs * rate) / 1000);
  samples.copyWithin(0, skip);
  samples.fill(0, samples.length - skip);
  if (body) {
    peakEQ(samples, rate, 195, 0.65, -5);
    peakEQ(samples, rate, 492, 1.4, -1.3);
    peakEQ(samples, rate, 1510, 2.3, -3);
    peakEQ(samples, rate, 3600, 0.74, 2.4);
    peakEQ(samples, rate, 8000, 0.94, 2.4);
  }
  if (tip) {
    peakEQ(samples, rate, 2100, 1.4, -6);
    peakEQ(samples, rate, 6900, 0.85, 1.4);
  }
  if (ball) {
    // The three velocity layers come from one take. Treat the shared
    // ringing mode before blending them, retaining the initial crack.
    peakEQ(samples, rate, 2270, 5.5, -6.8);
    peakEQ(samples, rate, 2070, 3.4, -5.7);
    peakEQ(samples, rate, 4050, 0.92, 4.8);
    peakEQ(samples, rate, 7200, 0.74, 2);
  }
  if (name === 'ball-pocket') peakEQ(samples, rate, 275, 1.15, -4.5);

  // Retain the pocket's own secondary knocks and the cloth-covered rail.
  // A short tip accent gains weight as the stroke speeds up.
  const decayMs = body ? 42 : tip ? 9 : ball ? 35 : Infinity;
  const transient = body ? 0.43 : ball ? 0.36 : 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const ms = (i * 1000) / rate;
    const decay = Math.exp(-Math.max(0, ms - (tip ? 3 : 10)) / decayMs);
    const attack = 1 - transient + transient * Math.exp(-Math.max(0, ms - 3) / 4);
    samples[i] *= Math.min(1, ms / 0.35) * decay * attack;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  if (!peak) return;
  const gain = (body || tip ? 0.66 : 0.7) / peak;
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
}

// Always use the same cue body. Changing the order or seeking a replay must
// never change the timbre of an otherwise identical shot.
export function impactLayer(type: Sound, speed: number) {
  if (type === 'ball') return Math.min(2, Math.max(0, (speed - 0.15) / 1.5));
  if (type === 'cushion') return Math.min(1, Math.max(0, (speed - 0.15) / 2.5));
  if (type === 'cue') return Math.min(0.525, 0.045 + Math.max(0, speed - 0.5) * 0.137);
  return 0;
}

// Keep the two layers phase-aligned. Use the actual impact, never the
// camera pan, random jitter or the order in which voices were allocated.
export function impactTone(type: Sound, speed: number, offset = 0) {
  const energy = Math.min(1, Math.max(0, speed / 4));
  const edge = Math.min(1, Math.max(0, offset));
  if (type === 'cue') return { rate: 0.972 + 0.046 * energy - 0.017 * edge, treble: -3.5 + 6 * energy + 2 * edge };
  if (type === 'ball') return { rate: 0.982 + 0.037 * energy, treble: -1 + 3 * energy };
  if (type === 'cushion') return { rate: 0.956 + 0.066 * energy, treble: 0 };
  return { rate: 1, treble: 0 };
}
