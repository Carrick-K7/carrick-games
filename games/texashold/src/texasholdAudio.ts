/**
 * Zero-dependency Web Audio physical foley engine for Texas Hold'em.
 * Synthesizes realistic linen card slides, crisp card flips, multi-partial
 * ceramic/clay chip clinks, woody check knocks, and restrained win chimes.
 * Safe in headless/Node environments and under autoplay/pause restrictions.
 */
export class PokerAudio {
  enabled = true;
  private paused = false;
  private context: AudioContext | null = null;
  private output: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private destroyed = false;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.suspend();
    else if (!this.paused) this.resumeIfOpen();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.suspend();
    else if (this.enabled) this.resumeIfOpen();
  }

  unlock(): void {
    if (this.destroyed || !this.enabled) return;
    const AudioCtor = this.getAudioCtor();
    if (!AudioCtor) return;
    try {
      if (!this.context) {
        const ctx = new AudioCtor();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -8;
        compressor.knee.value = 6;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.002;
        compressor.release.value = 0.09;
        compressor.connect(ctx.destination);
        this.context = ctx;
        this.output = compressor;
        this.noiseBuffer = this.createNoiseBuffer(ctx);
      }
      if (!this.paused && this.context.state === 'suspended') {
        void this.context.resume().catch(() => {});
      }
    } catch {
      /* Audio is strictly optional. */
    }
  }

  cardDeal(delaySeconds = 0): void {
    const ctx = this.readyContext();
    if (!ctx || !this.output || !this.noiseBuffer) return;
    const t = ctx.currentTime + Math.max(0, delaySeconds);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600 + Math.random() * 450, t);
    bp.frequency.exponentialRampToValueAtTime(920, t + 0.058);
    bp.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.11, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.062);
    src.connect(bp).connect(gain).connect(this.output);
    src.start(t, Math.random() * 0.4, 0.07);
  }

  cardFlip(delaySeconds = 0): void {
    const ctx = this.readyContext();
    if (!ctx || !this.output || !this.noiseBuffer) return;
    const t = ctx.currentTime + Math.max(0, delaySeconds);
    // Crisp linen snap transient.
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2900 + Math.random() * 500, t);
    hp.Q.value = 2.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);
    src.connect(hp).connect(g).connect(this.output);
    src.start(t, Math.random() * 0.4, 0.045);

    // Subtle soft table contact thump right after the snap.
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, t + 0.008);
    osc.frequency.exponentialRampToValueAtTime(88, t + 0.042);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t + 0.008);
    og.gain.linearRampToValueAtTime(0.06, t + 0.012);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(og).connect(this.output);
    osc.start(t + 0.008);
    osc.stop(t + 0.05);
  }

  chipBet(amount: number, delaySeconds = 0): void {
    const ctx = this.readyContext();
    if (!ctx || !this.output) return;
    const hits = amount >= 120 ? 4 : amount >= 50 ? 3 : 2;
    const base = ctx.currentTime + Math.max(0, delaySeconds);
    for (let i = 0; i < hits; i += 1) {
      this.emitChipClink(ctx, this.output, base + i * (0.024 + Math.random() * 0.014), 0.85 - i * 0.12);
    }
  }

  allInSplash(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.output) return;
    const base = ctx.currentTime;
    for (let i = 0; i < 6; i += 1) {
      this.emitChipClink(ctx, this.output, base + i * 0.022 + Math.random() * 0.008, 0.95 - i * 0.08);
    }
    // Restrained warm low resonant pulse for table weight.
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, base);
    osc.frequency.exponentialRampToValueAtTime(92, base + 0.24);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, base);
    g.gain.linearRampToValueAtTime(0.11, base + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, base + 0.26);
    osc.connect(g).connect(this.output);
    osc.start(base);
    osc.stop(base + 0.28);
  }

  checkKnock(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.output) return;
    const base = ctx.currentTime;
    for (const [offset, freq, level] of [[0, 175, 0.13], [0.095, 205, 0.105]] as const) {
      const t = base + offset;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(68, t + 0.045);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 540;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(level, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      osc.connect(lp).connect(g).connect(this.output);
      osc.start(t);
      osc.stop(t + 0.06);
    }
  }

  foldMuck(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.output || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(1050, t);
    lp.frequency.exponentialRampToValueAtTime(420, t + 0.095);
    lp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.105);
    src.connect(lp).connect(g).connect(this.output);
    src.start(t, Math.random() * 0.4, 0.12);
  }

  potWin(humanWon: boolean): void {
    const ctx = this.readyContext();
    if (!ctx || !this.output) return;
    const base = ctx.currentTime;
    // Chip rake sweep.
    for (let i = 0; i < (humanWon ? 5 : 3); i += 1) {
      this.emitChipClink(ctx, this.output, base + 0.04 + i * 0.032, humanWon ? 0.78 : 0.48);
    }
    if (!humanWon) return;
    // Warm understated velvet triad shimmer.
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const t = base + 0.06 + i * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
      osc.connect(g).connect(this.output!);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  tournamentFinish(won: boolean): void {
    const ctx = this.readyContext();
    if (!ctx || !this.output) return;
    const base = ctx.currentTime;
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 293.66];
    notes.forEach((freq, i) => {
      const t = base + i * 0.085;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.065, t + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(g).connect(this.output!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  sliderTick(): void {
    const ctx = this.readyContext();
    if (!ctx || !this.output) return;
    this.emitChipClink(ctx, this.output, ctx.currentTime, 0.32);
  }

  dispose(): void {
    this.destroyed = true;
    this.noiseBuffer = null;
    this.output?.disconnect();
    this.output = null;
    const ctx = this.context;
    this.context = null;
    if (ctx) void ctx.close().catch(() => {});
  }

  private emitChipClink(ctx: AudioContext, dest: AudioNode, t: number, intensity: number): void {
    // Clay-composite poker chip: clustered high inharmonic partials with short ping.
    const jitter = 0.96 + Math.random() * 0.08;
    const partials: readonly [number, number, number][] = [
      [2580 * jitter, 0.065 * intensity, 0.028],
      [4120 * jitter, 0.048 * intensity, 0.022],
      [6240 * jitter, 0.028 * intensity, 0.015],
    ];
    for (const [freq, amp, decay] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.985, t + decay);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.0015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(g).connect(dest);
      osc.start(t);
      osc.stop(t + decay + 0.006);
    }
  }

  private readyContext(): AudioContext | null {
    if (this.destroyed || !this.enabled || this.paused) return null;
    const ctx = this.context;
    if (!ctx || ctx.state !== 'running') return null;
    return ctx;
  }

  private suspend(): void {
    if (this.context && this.context.state === 'running') {
      void this.context.suspend().catch(() => {});
    }
  }

  private resumeIfOpen(): void {
    if (this.context && this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }
  }

  private getAudioCtor(): typeof AudioContext | null {
    if (typeof window === 'undefined') return null;
    const ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return typeof ctor === 'function' ? ctor : null;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.6));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      // Gently warm filtered white/pink blend.
      last = last * 0.45 + white * 0.55;
      data[i] = last;
    }
    return buffer;
  }
}
