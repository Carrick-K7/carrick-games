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

  private emit(type: Sound, speed: number, key: string) {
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
      source.connect(gain).connect(this.output);
      this.voices.add(source);
      source.onended = () => {
        this.voices.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      source.start(t);
    }
  }

  play(e: PhysicsEvent) {
    this.emit(e.type, e.speed, `${e.type}:${Math.min(e.a, e.b ?? e.a)}:${Math.max(e.a, e.b ?? e.a)}`);
  }
  strike(power: number) {
    this.emit('cue', powerToSpeed(power), 'cue');
  }
  silence() {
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
