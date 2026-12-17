import { powerToSpeed, type PhysicsEvent } from './engine';

type Sound = PhysicsEvent['type'] | 'cue';
const soundSamples = {
  cue: ['cue-strike-1', 'cue-strike-2'],
  ball: ['ball-contact-soft', 'ball-contact', 'ball-contact-firm'],
  cushion: ['cushion-contact-soft', 'cushion-contact'],
  pot: ['ball-pocket'],
} as const;
type Sample = (typeof soundSamples)[Sound][number];
const samples: Sample[] = Object.values(soundSamples).flat();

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
  private voices = new Set<AudioBufferSourceNode>();
  private variations = new Map<Sound, number>();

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
    gain.gain.setTargetAtTime(0.044 * Math.min(1, speed / 2.5), ctx.currentTime, 0.05);
  }
  private emit(type: Sound, speed: number, key: string, position: number) {
    const variants = soundSamples[type],
      variation = this.variations.get(type) ?? 0;
    const ctx = this.context;
    // Crossfade velocity layers of the real contact recording. A feathered
    // touch and a forceful collision have different attacks, not just volume.
    const layer =
      type === 'ball'
        ? Math.min(2, Math.max(0, (speed - 0.15) / 1.5))
        : type === 'cushion'
          ? Math.min(1, Math.max(0, (speed - 0.15) / 2.5))
          : variation % variants.length;
    const lower = Math.floor(layer),
      mix = layer - lower;
    const layers = [
      { name: variants[lower], weight: 1 - mix },
      ...(mix > 0.001 ? [{ name: variants[lower + 1], weight: mix }] : []),
    ];
    const buffer = this.buffers.get(layers[0].name);
    if (!this.enabled || !ctx || ctx.state !== 'running' || !buffer || !this.output || (speed < 0.06 && type !== 'pot'))
      return;
    const t = ctx.currentTime;
    // Suppress repeated solver contacts for the same pair, without swallowing other balls.
    if (t - (this.recent.get(key) ?? -1) < (type === 'ball' ? 0.055 : type === 'cushion' ? 0.08 : 0.025)) return;
    this.recent.set(key, t);
    this.variations.set(type, variation + 1);
    if (this.recent.size > 128) for (const [k, time] of this.recent) if (t - time > 1) this.recent.delete(k);
    const level = { cue: 0.48, ball: 0.52, cushion: 0.28, pot: 0.45 }[type];
    const strength = Math.min(1, Math.pow(Math.max(0, speed) / 4, 0.72));
    const volume = level * (type === 'pot' ? 0.42 + 0.58 * strength : strength);
    // Avoid the fizzy tail of many tiny pack contacts obscuring the main hit.
    if ((type === 'ball' || type === 'cushion') && this.voices.size >= 8 && strength < 0.18) return;
    for (const layer of layers) {
      const buffer = this.buffers.get(layer.name);
      if (!buffer || layer.weight < 0.001) continue;
      if (this.voices.size >= 16) {
        const oldest = this.voices.values().next().value;
        oldest?.stop();
        if (oldest) this.voices.delete(oldest);
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = 1;
      const gain = ctx.createGain();
      gain.gain.value = volume * layer.weight;
      const pan = ctx.createStereoPanner();
      pan.pan.value = position * 0.8;
      source.connect(gain).connect(pan).connect(this.output);
      // First wall reflection. A larger, upholstered arena has a later,
      // softer return than the timber room.
      const delay = ctx.createDelay(0.1),
        reflection = ctx.createGain();
      delay.delayTime.value = this.venue === 'club' ? 0.024 : 0.051;
      reflection.gain.value = this.venue === 'club' ? 0.16 : 0.09;
      pan.connect(delay).connect(reflection).connect(this.output);
      this.voices.add(source);
      source.onended = () => {
        this.voices.delete(source);
        source.disconnect();
        gain.disconnect();
        pan.disconnect();
        delay.disconnect();
        reflection.disconnect();
      };
      source.start(t);
      if (type === 'pot') {
        const net = ctx.createBufferSource(),
          env = ctx.createGain(),
          filter = ctx.createBiquadFilter();
        net.buffer = this.bedNoise(ctx);
        filter.type = 'bandpass';
        filter.frequency.value = 1150;
        env.gain.setValueAtTime(0.06, t + 0.08);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.33);
        net.connect(filter).connect(env).connect(pan);
        this.voices.add(net);
        net.onended = () => {
          this.voices.delete(net);
          net.disconnect();
          filter.disconnect();
          env.disconnect();
        };
        net.start(t + 0.08, 0, 0.25);
      }
    }
  }

  play(e: PhysicsEvent, position: number) {
    this.emit(e.type, e.speed, `${e.type}:${Math.min(e.a, e.b ?? e.a)}:${Math.max(e.a, e.b ?? e.a)}`, position);
  }
  strike(power: number, position: number) {
    this.emit('cue', powerToSpeed(power), 'cue', position);
  }
  silence() {
    this.rolling?.source.stop();
    this.rolling = undefined;
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
  }
  dispose() {
    this.controller.abort();
    this.raw.clear();
    this.silence();
    this.buffers.clear();
    this.recent.clear();
    this.variations.clear();
    this.output?.disconnect();
    this.output = null;
    void this.context?.close().catch(() => {});
    this.context = null;
    this.decoding = null;
  }
}
