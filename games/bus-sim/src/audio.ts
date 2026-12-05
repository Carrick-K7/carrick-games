/**
 * 0.8.x B: 基础声音，全部 Web Audio 合成，零外部资产。
 * - 引擎：锯齿波 + 低通，频率/音量随车速（怠速低频、加速升调、滑行降调）
 * - 车门：噪声带通包络（气动声）
 * - 到站：两声短提示音（不报站）
 * - UI 点击：极短噪声/方波点
 * 不在加载时自动播放：AudioContext 只在第一次用户交互（点击/按键）时创建/恢复。
 * 总音量、静音、四类分类音量为系数；静音时 master gain 精确为 0。
 */
export interface SoundPrefs {
  master: number;
  muted: boolean;
  engine: number;
  doors: number;
  chime: number;
  ui: number;
}

export const DEFAULT_SOUND_PREFS: SoundPrefs = { master: 0.7, muted: false, engine: 0.8, doors: 0.8, chime: 0.8, ui: 0.6 };

export interface AudioAudit {
  created: boolean;
  state: string;
  nodes: number;
  masterGain: number;
  engineGain: number;
  muted: boolean;
}

type Ctx = AudioContext & { webkitAudioContext?: typeof AudioContext };

function clamp01(value: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
}

export class BusAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private doorGain: GainNode | null = null;
  private chimeGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private prefs: SoundPrefs;
  private lastDoorState = 'closed';
  private lastStationId = '';
  private lastDwelling = false;
  private nodes = 0;

  constructor(prefs: Partial<SoundPrefs> = {}) {
    this.prefs = this.sanitize(prefs);
  }

  private sanitize(prefs: Partial<SoundPrefs>): SoundPrefs {
    const d = DEFAULT_SOUND_PREFS;
    return {
      master: clamp01(prefs.master as number, d.master),
      muted: prefs.muted === true,
      engine: clamp01(prefs.engine as number, d.engine),
      doors: clamp01(prefs.doors as number, d.doors),
      chime: clamp01(prefs.chime as number, d.chime),
      ui: clamp01(prefs.ui as number, d.ui),
    };
  }

  /** Must be called from a user gesture (click/keydown); never on load. */
  unlock(): boolean {
    return this.ensure();
  }

  setPrefs(prefs: Partial<SoundPrefs>) {
    this.prefs = this.sanitize({ ...this.prefs, ...prefs });
    this.applyGains();
  }

  getPrefs(): SoundPrefs { return { ...this.prefs }; }

  private ensure(): boolean {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return true;
    }
    if (typeof window === 'undefined') return false;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    // Engine: one sawtooth through a low-pass, gain by speed.
    this.engineFilter = ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 320;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 38;
    this.engineOsc.connect(this.engineFilter); this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.doorGain = ctx.createGain(); this.doorGain.gain.value = 0; this.doorGain.connect(this.master);
    this.chimeGain = ctx.createGain(); this.chimeGain.gain.value = 0; this.chimeGain.connect(this.master);
    this.uiGain = ctx.createGain(); this.uiGain.gain.value = 0; this.uiGain.connect(this.master);
    this.noise = this.makeNoise(ctx);
    this.nodes = 6;
    this.applyGains();
    return true;
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.2), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x2f6e2b1;
    for (let i = 0; i < data.length; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; data[i] = seed / 2147483648 - 1; }
    return buffer;
  }

  private applyGains() {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const silent = this.prefs.muted;
    this.master.gain.setTargetAtTime(silent ? 0 : this.prefs.master, now, 0.02);
    if (this.doorGain) this.doorGain.gain.setTargetAtTime(this.prefs.doors, now, 0.02);
    if (this.chimeGain) this.chimeGain.gain.setTargetAtTime(this.prefs.chime, now, 0.02);
    if (this.uiGain) this.uiGain.gain.setTargetAtTime(this.prefs.ui, now, 0.02);
  }

  /** Per-frame engine + event sounds from the simulation snapshot. */
  update(speedMps: number, doorState: string, stationId: string, dwelling: boolean) {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    const speed = Math.max(0, Number.isFinite(speedMps) ? speedMps : 0);
    const freq = 36 + Math.min(90, speed * 2.4);
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(260 + speed * 24, now, 0.1);
    const level = this.prefs.muted ? 0 : (0.02 + Math.min(0.05, speed * 0.006)) * this.prefs.engine;
    this.engineGain.gain.setTargetAtTime(level, now, 0.12);

    const doorChanged = doorState !== this.lastDoorState;
    if (doorChanged && (doorState === 'opening' || doorState === 'closing')) this.doorWhoosh(doorState === 'opening');
    this.lastDoorState = doorState;

    const arrived = dwelling && !this.lastDwelling;
    if (arrived) this.chime();
    this.lastDwelling = dwelling;
    if (stationId && stationId !== this.lastStationId) this.lastStationId = stationId;
  }

  private doorWhoosh(opening: boolean) {
    if (!this.ctx || !this.noise || !this.doorGain) return;
    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource(); source.buffer = this.noise;
    const band = this.ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = opening ? 950 : 620; band.Q.value = 0.9;
    const env = this.ctx.createGain();
    const duration = opening ? 0.34 : 0.3;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(opening ? 0.22 : 0.18, now + 0.05);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(band); band.connect(env); env.connect(this.doorGain);
    source.start(now, opening ? 0.05 : 0.3, duration); source.stop(now + duration + 0.02);
  }

  private chime() {
    if (!this.ctx || !this.chimeGain) return;
    const now = this.ctx.currentTime;
    [659.25, 783.99].forEach((freq, index) => {
      const osc = this.ctx!.createOscillator(); const env = this.ctx!.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      const start = now + index * 0.13;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
      osc.connect(env); env.connect(this.chimeGain!);
      osc.start(start); osc.stop(start + 0.36);
    });
  }

  /** Short click for buttons/menus; no-op until unlocked. */
  click() {
    if (!this.ctx || !this.uiGain || this.prefs.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(); const env = this.ctx.createGain();
    osc.type = 'triangle'; osc.frequency.setValueAtTime(1180, now); osc.frequency.exponentialRampToValueAtTime(720, now + 0.03);
    env.gain.setValueAtTime(0.07, now); env.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(env); env.connect(this.uiGain); osc.start(now); osc.stop(now + 0.06);
  }

  audit(): AudioAudit {
    return {
      created: !!this.ctx,
      state: this.ctx?.state ?? 'none',
      nodes: this.nodes,
      masterGain: this.master ? (this.prefs.muted ? 0 : this.prefs.master) : 0,
      engineGain: this.engineGain?.gain.value ?? 0,
      muted: this.prefs.muted,
    };
  }
}
