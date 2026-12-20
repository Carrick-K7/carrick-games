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
    peakEQ(samples, rate, 580, 0.8, -2.5);
    peakEQ(samples, rate, 3400, 0.8, 2.5);
  }
  if (tip) peakEQ(samples, rate, 1990, 2, -5);
  if (ball) peakEQ(samples, rate, 2220, 3.6, -4.5);
  if (name === 'ball-pocket') peakEQ(samples, rate, 275, 1.15, -4.5);

  // Retain the pocket's own secondary knocks and the cloth-covered rail.
  // The second cue take supplies only the short tip accent on hard strokes.
  const decayMs = body ? 55 : tip ? 10 : ball ? 65 : Infinity;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const ms = (i * 1000) / rate;
    const decay = Math.exp(-Math.max(0, ms - (tip ? 4 : 14)) / decayMs);
    samples[i] *= Math.min(1, ms / 0.35) * decay;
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
  if (type === 'cue') return Math.min(0.16, Math.max(0, (speed - 1.5) * 0.05));
  return 0;
}
