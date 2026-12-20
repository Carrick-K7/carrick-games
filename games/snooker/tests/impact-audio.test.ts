import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'vitest';
import { impactLayer, impactTone, prepareImpact, soundSamples, type Sample } from '../src/impact-audio';

function recording(name: Sample) {
  const raw = readFileSync(new URL(`../public/audio/${name}.wav`, import.meta.url));
  assert.equal(raw.readUint16LE(22), 1);
  assert.equal(raw.readUInt32LE(24), 48000);
  assert.equal(raw.readUInt16LE(34), 16);
  const data = raw.indexOf('data') + 8;
  const pcm = new Float32Array(raw.readUInt32LE(data - 4) / 2);
  for (let i = 0; i < pcm.length; i++) pcm[i] = raw.readInt16LE(data + i * 2) / 32768;
  return pcm;
}

function energy(samples: Float32Array) {
  return samples.reduce((total, value) => total + value * value, 0);
}

it('aligns all real impact attacks within two ms and retains headroom', () => {
  for (const name of Object.values(soundSamples).flat()) {
    const samples = recording(name);
    prepareImpact(name, samples, 48000);
    const peak = samples.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
    assert.ok(peak > 0.6 && peak <= 0.71, name);
    assert.equal(Math.abs(samples[0]), 0);
    const onset = samples.findIndex((x) => Math.abs(x) >= peak * 0.12);
    assert.ok(onset > 0 && onset < 96, name + ' onset ' + onset);
  }
});

it('cleans the cue tail and retains the body across repeated shots', () => {
  for (const name of soundSamples.cue) {
    const pcm = recording(name);
    const oldTail = energy(pcm.subarray(4800));
    prepareImpact(name, pcm, 48000);
    assert.ok(energy(pcm.subarray(4800)) < oldTail * 0.08);
  }
  assert.equal(impactLayer('cue', 1), 0);
  assert.ok(impactLayer('cue', 3) > 0);
  assert.ok(impactLayer('cue', 5) < 0.2);
  assert.equal(impactLayer('ball', 0.15), 0);
  assert.equal(impactLayer('ball', 3.15), 2);
  assert.equal(impactLayer('cushion', 3), 1);
  assert.equal(impactLayer('pot', 4), 0);
});

it('keeps a repeatable attack with a brighter hard stroke and distinct off-centre hits', () => {
  for (const sound of ['cue', 'ball'] as const) {
    const soft = impactTone(sound, 0.4);
    const hard = impactTone(sound, 4);
    assert.ok(hard.treble > soft.treble && hard.rate > soft.rate);
    assert.deepEqual(impactTone(sound, 4), hard);
    assert.ok(soft.rate > 0.95 && hard.rate < 1.05);
  }
  assert.notDeepEqual(impactTone('cue', 2, 0.85), impactTone('cue', 2, 0));
  for (const name of ['cue-strike-1', 'ball-contact-firm'] as const) {
    const pcm = recording(name);
    prepareImpact(name, pcm, 48000);
    assert.ok(energy(pcm.subarray(0, 480)) > 4 * energy(pcm.subarray(1440, 4800)), name);
  }
});
