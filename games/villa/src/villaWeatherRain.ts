import { VILLA_GARAGE_EXTENT as garage } from './villaEstateLayout.js';
import { VILLA_OPENING_SCHEDULE, type VillaPosition } from './villaWorld.js';
import { VILLA_CURTAIN_BAYS, type VillaCurtains } from './villaCurtains.js';

// The east upstairs lights inside the workshop roof are dry on both sides.
const windows = VILLA_OPENING_SCHEDULE.filter(s => !s.door && !(s.axis === 'z' &&
  s.fixed === garage.minX && s.to <= garage.maxZ && s.from >= garage.minZ && s.base < garage.roofY))
  .map(s => ({ ...s, curtain: s.axis === 'x' ? VILLA_CURTAIN_BAYS.find(([,left,right,y,z]) =>
    s.base === y && Math.abs(s.fixed - z) < .3 && left < s.to && right > s.from) : undefined }));

/** Distance to a glazed opening, including its jambs and sill. A visitor beside
 * the middle of a long window bank should hear the same rain as at either end. */
export function villaRainAtWindow(ear?: VillaPosition, shades?: VillaCurtains['shade']) {
  if (!ear || !Number.isFinite(ear.x) || !Number.isFinite(ear.y) || !Number.isFinite(ear.z)) return 0;
  const range = 4.6;
  let strongest = 0;
  for (const s of windows) {
    const across = (s.axis === 'x' ? ear.z : ear.x) - s.fixed;
    if (Math.abs(across) >= range || ear.y < s.base || ear.y > s.base + 3.6) continue;
    const along = s.axis === 'x' ? ear.x : ear.z;
    const end = Math.max(0, s.from - along, along - s.to);
    const height = Math.max(0, s.base + .337 - ear.y, ear.y - s.base - 2.959);
    const t = 1 - Math.sqrt(across * across + end * end + height * height) / range;
    if (t <= 0) continue;
    let transmission = 1;
    if (s.curtain && shades) {
      const [room, left, right] = s.curtain;
      const draw = shades[room];
      const coverage = Math.min(1, Math.max(0, Math.min(along - left, right - along) / .42));
      if (Number.isFinite(draw)) transmission -= .42 * coverage * Math.min(1, Math.max(0,draw));
    }
    strongest = Math.max(strongest, t * t * (3 - 2 * t) * transmission);
  }
  return strongest;
}

/** One mono loop, independent of the lower wind and water noise. Short damped
 * impacts wrap around the join. No timers or per-drop Web Audio sources. */
export function fillVillaRain(samples: Float32Array, rate: number) {
  const n = samples.length;
  if (!n || !Number.isFinite(rate) || rate <= 0) return;
  let seed = 0x29d74fe1;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Broad spray plus a softer, correlated low wash. Keep the overall level
  // similar across native sample rates, including the phone's 48 kHz clock.
  const slow = 1 - Math.exp(-2 * Math.PI * 390 / rate);
  const fast = 1 - Math.exp(-2 * Math.PI * 4200 / rate);
  let low = 0, high = 0;
  for (let i = 0; i < n; i++) {
    const noise = rand() * 2 - 1;
    low += slow * (noise - low);
    high += fast * (noise - high);
    samples[i] = .92 * low + .32 * high;
  }
  for (let i = 0; i < n * 106 / rate; i++) {
    const onset = Math.floor(rand() * n), amplitude = .038 + .42 * rand() ** 4;
    const tone = Math.min(.39 * rate, 460 + 3300 * rand() ** 1.7);
    const decay = Math.exp(-1 / (rate * (.002 + .006 * rand())));
    const step = 2 * Math.PI * tone / rate, coeff = 2 * Math.cos(step);
    let env = amplitude, previous = -Math.sin(step), wave = 0;
    for (let j = 0; env > .001; j++, env *= decay) {
      samples[(onset + j) % n] += env * (.62 * wave + .76 * (rand() - .5));
      const next = coeff * wave - previous;
      previous = wave;
      wave = next;
    }
  }
  for (let i = 0; i < n; i++) samples[i] = Math.max(-.98, Math.min(.98, samples[i]));
}
