import { powerToSpeed, type PhysicsEvent } from './engine';
import { impactLayer, impactTone, prepareImpact, soundSamples, type Sample, type Sound } from './impact-audio';

const samples: Sample[] = Object.values(soundSamples).flat();
const maxLayers = 16;
// Each ball recording has the same underlying transient. Keep the leading
// hit intact and leave headroom when the reds transmit it through the pack.
const packGains = [1, 0.35, 0.18];
type Impact = { type: Sound; start: number; sources: Set<AudioBufferSourceNode> };

// CC0 table recordings, decoded once. See public/audio/CREDITS.md.
export class TableAudio {
  enabled = true;
  venue: 'masters' | 'club' = 'masters';
  private noise?: AudioBuffer;
  private rolling?: { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode; filter: BiquadFilterNode };
  private context: AudioContext | null = null;
  private output: DynamicsCompressorNode | null = null;
  private loading: Promise<void> | null = null;
  private decoding: AudioContext | null = null;
  private raw = new Map<Sample, ArrayBuffer>();
  private buffers = new Map<Sample, AudioBuffer>();
  private recent = new Map<string, number>();
  private impacts = new Set<Impact>();

  private readonly controller = new AbortController();

  constructor(private readonly assetUrl?: (path: string) => string) {}

  preload() {
    return (this.loading ??= Promise.all(
      samples.map(async (name) => {
        try {
          if (!this.assetUrl) return;
          const response = await fetch(this.assetUrl(`audio/${name}.wav`), { signal: this.controller.signal });
          if (response.ok) this.raw.set(name, await response.arrayBuffer());
        } catch {
          /* A missing sound never interrupts play. */
        }
      }),
    ).then(() => {}));
  }

  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.output = this.context.createDynamicsCompressor();
        // Only catch crowded, loud impacts; ordinary shots retain their transient.
        this.output.threshold.value = -6;
        this.output.knee.value = 3;
        this.output.ratio.value = 8;
        this.output.attack.value = 0.001;
        this.output.release.value = 0.08;
        this.output.connect(this.context.destination);
      }
      const ctx = this.context;
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      if (this.decoding !== ctx) {
        this.decoding = ctx;
        void this.preload().then(async () => {
          await Promise.all(
            samples.map(async (name) => {
              const raw = this.raw.get(name);
              if (!raw || this.context !== ctx) return;
              try {
                const buffer = await ctx.decodeAudioData(raw);
                prepareImpact(name, buffer.getChannelData(0), buffer.sampleRate);
                if (this.context === ctx) this.buffers.set(name, buffer);
                this.raw.delete(name);
              } catch {
                /* Unsupported audio is optional. */
              }
            }),
          );
        });
      }
    } catch {
      /* Audio is optional. */
    }
  }

  private bedNoise(ctx: AudioContext) {
    if (!this.noise) {
      const sound = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = sound.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noise = sound;
    }
    return this.noise;
  }
  roll(speed: number, position: number) {
    const ctx = this.context;
    if (!ctx || !this.enabled || !this.output || ctx.state !== 'running' || speed < 0.04) {
      this.rolling?.source.stop();
      this.rolling = undefined;
      return;
    }
    if (!this.rolling) {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain(),
        pan = ctx.createStereoPanner();
      source.buffer = this.bedNoise(ctx);
      source.loop = true;
      gain.gain.value = 0;
      filter.type = 'lowpass';
      source.connect(filter).connect(gain).connect(pan).connect(this.output);
      source.start();
      this.rolling = { source, gain, pan, filter };
    }
    const { gain, pan, filter } = this.rolling;
    filter.frequency.setTargetAtTime(95 + Math.min(4, speed) * 125, ctx.currentTime, 0.04);
    pan.pan.setTargetAtTime(position * 0.75, ctx.currentTime, 0.04);
    gain.gain.setTargetAtTime(0.017 * Math.min(1, speed / 2.5), ctx.currentTime, 0.05);
  }
  private reserveImpact(type: Sound, time: number, strength: number, layers: number) {
    let used = 0,
      overlapping = 0;
    for (const hit of this.impacts) {
      used += hit.sources.size;
      if (hit.type === 'ball' && time - hit.start < 0.01) overlapping++;
    }
    if ((type === 'ball' || type === 'cushion') && used >= 8 && strength < 0.18) return 0;
    const gain = type === 'ball' ? (packGains[overlapping] ?? 0) : 1;
    if (!gain || used + layers <= maxLayers) return gain;

    // Retire complete tails in playback order. A new contact must never
    // cut an attack short or leave just one half of a velocity blend.
    const tails: Impact[] = [];
    for (const hit of this.impacts) {
      if (time - hit.start < 0.04) return 0;
      tails.push(hit);
      used -= hit.sources.size;
      if (used + layers <= maxLayers) break;
    }
    for (const hit of tails) {
      for (const source of hit.sources) source.stop();
      this.impacts.delete(hit);
    }
    return gain;
  }
  private emit(type: Sound, speed: number, key: string, position: number, offset = 0) {
    const variants = soundSamples[type];
    const ctx = this.context;
    if (!this.enabled || !ctx || ctx.state !== 'running' || !this.output || (speed < 0.06 && type !== 'pot')) return;
    const layer = impactLayer(type, speed);
    const tone = impactTone(type, speed, offset);
    const lower = Math.floor(layer),
      mix = layer - lower;
    const layers = [
      { name: variants[lower], weight: type === 'cue' ? Math.sqrt(1 - mix * mix) : 1 - mix },
      ...(mix > 0.001 ? [{ name: variants[lower + 1], weight: mix }] : []),
    ].flatMap(({ name, weight }) => {
      const buffer = this.buffers.get(name);
      return buffer && weight >= 0.001 ? [{ buffer, weight }] : [];
    });
    if (!layers.length) return;
    const t = ctx.currentTime;
    // Suppress repeated solver contacts for the same pair, without swallowing other balls.
    if (t - (this.recent.get(key) ?? -1) < (type === 'ball' ? 0.055 : type === 'cushion' ? 0.08 : 0.025)) return;
    this.recent.set(key, t);
    if (this.recent.size > 128) for (const [k, time] of this.recent) if (t - time > 1) this.recent.delete(k);
    const level = { cue: 0.61, ball: 0.57, cushion: 0.25, pot: 0.29 }[type];
    const strength = Math.min(1, Math.pow(Math.max(0, speed) / 4, 0.72));
    const scale = this.reserveImpact(type, t, strength, layers.length);
    if (!scale) return;
    const volume = scale * level * (type === 'pot' ? 0.42 + 0.58 * strength : strength);
    // One spatial image for all layers of one hit. The two first
    // reflections arrive from opposite walls, before the room fades.
    const pan = ctx.createStereoPanner();
    pan.pan.value = position * 0.72;
    pan.connect(this.output);
    const colour = ctx.createBiquadFilter();
    colour.type = 'highshelf';
    colour.frequency.value = 3200;
    colour.gain.value = tone.treble;
    colour.connect(pan);
    const club = this.venue === 'club';
    const wall = ctx.createBiquadFilter();
    wall.type = 'lowpass';
    wall.frequency.value = club ? 4400 : 3100;
    colour.connect(wall);
    const nodes: AudioNode[] = [pan, colour, wall];
    for (const side of [-1, 1]) {
      const delay = ctx.createDelay(0.08),
        returnPan = ctx.createStereoPanner(),
        send = ctx.createGain();
      delay.delayTime.value = (club ? 0.012 : 0.027) + side * (club ? 0.003 : 0.006) - position * side * 0.004;
      returnPan.pan.value = side * 0.69;
      send.gain.value = (club ? 0.08 : 0.047) * (1 + 0.24 * side * position);
      wall.connect(delay).connect(send).connect(returnPan).connect(this.output);
      nodes.push(delay, returnPan, send);
    }
    const hit: Impact = { type, start: t, sources: new Set() };
    this.impacts.add(hit);
    for (const layer of layers) {
      const source = ctx.createBufferSource();
      source.buffer = layer.buffer;
      source.playbackRate.value = tone.rate;
      const gain = ctx.createGain();
      gain.gain.value = volume * layer.weight;
      source.connect(gain).connect(colour);
      hit.sources.add(source);
      source.onended = () => {
        hit.sources.delete(source);
        source.disconnect();
        gain.disconnect();
        if (!hit.sources.size) {
          this.impacts.delete(hit);
          for (const node of nodes) node.disconnect();
        }
      };
      source.start(t);
    }
  }

  play(e: PhysicsEvent, position: number) {
    this.emit(e.type, e.speed, `${e.type}:${Math.min(e.a, e.b ?? e.a)}:${Math.max(e.a, e.b ?? e.a)}`, position);
  }
  strike(power: number, position: number, spin: { x: number; y: number }) {
    this.emit('cue', powerToSpeed(power), 'cue', position, Math.hypot(spin.x, spin.y));
  }
  silence() {
    this.rolling?.source.stop();
    this.rolling = undefined;
    for (const hit of this.impacts) for (const source of hit.sources) source.stop();
    this.impacts.clear();
    this.recent.clear();
  }
  dispose() {
    this.controller.abort();
    this.raw.clear();
    this.silence();
    this.buffers.clear();
    this.output?.disconnect();
    this.output = null;
    void this.context?.close().catch(() => {});
    this.context = null;
    this.decoding = null;
  }
}
