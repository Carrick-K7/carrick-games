import { bark } from './companion.ts'
import type { Dog } from './pets.ts'
import type { Simulation } from './simulation.ts'
import type { Vector3 } from 'three'
import { dist, clamp } from './math.ts'
// Original pentatonic miniature for warm sine piano, wind and surf.
export class Soundscape {
  ctx?: AudioContext
  playing = false
  music = true
  mix!: GainNode
  sea!: GainNode
  rain!: GainNode
  traffic!: GainNode
  train!: GainNode
  bar = 0
  next = 0
  bird = 0
  foot = 0
  init() {
    const a = (this.ctx = new AudioContext())
    this.mix = a.createGain()
    this.mix.gain.value = 0
    this.mix.connect(a.destination)
    const b = a.createBuffer(1, a.sampleRate * 4, a.sampleRate)
    const data = b.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const noise = (hz: number, q: number) => {
      const n = a.createBufferSource(),
        g = a.createGain(),
        f = a.createBiquadFilter()
      n.buffer = b
      n.loop = true
      f.type = 'lowpass'
      f.frequency.value = hz
      f.Q.value = q
      g.gain.value = 0
      n.connect(f).connect(g).connect(this.mix)
      n.start(0, Math.random() * 2)
      return g
    }
    this.sea = noise(820, 0.28)
    this.rain = noise(4800, -1)
    this.traffic = noise(290, 3.5)
    this.train = noise(540, 6)
  }
  toggle() {
    if (!this.ctx) this.init()
    this.playing = !this.playing
    const a = this.ctx!
    a.resume()
    this.mix.gain.setTargetAtTime(this.playing ? 0.72 : 0, a.currentTime, 0.11)
    if (!this.playing)
      setTimeout(() => {
        if (!this.playing) a.suspend()
      }, 900)
  }
  tone(f: number, v: number, d: number, t: number, end = f) {
    let a = this.ctx!,
      g = a.createGain(),
      o = a.createOscillator()
    g.gain.setValueAtTime(0.00001, t)
    g.gain.exponentialRampToValueAtTime(v, t + 0.036)
    g.gain.exponentialRampToValueAtTime(0.00001, t + d)
    o.frequency.setValueAtTime(f, t)
    o.frequency.exponentialRampToValueAtTime(end, t + d * 0.66)
    o.connect(g).connect(this.mix)
    o.start(t)
    o.stop(t + d + 0.1)
  }
  private lastService = ''
  private nextMix = 0
  private barking?: Dog
  update(w: Simulation, eye: Vector3, room?: { kind: string }, pet?: Dog) {
    if (!this.ctx || !this.playing) return
    const t = this.ctx.currentTime
    if (t < this.nextMix) return
    this.nextMix = t + 0.058
    const voice = w.speed && pet?.phase === 'bark' ? pet : undefined
    if (voice && this.barking !== voice) bark(this.ctx, this.mix, 0.1)
    this.barking = voice
    const outside = room ? 0.34 : 1
    if (room && w.rooms.message !== this.lastService) {
      this.lastService = w.rooms.message
      if (this.lastService) {
        const key = room.kind === 'library' ? 440 : room.kind === 'clinic' ? 880 : 660
        this.tone(key, 0.046, 0.18, t, key)
        this.tone(key * 1.5, 0.024, 0.51, t + 0.14, key * 1.5)
      }
    }
    const nearby = clamp(1 - eye.y / 41),
      shore = clamp(1 - Math.min(Math.abs(eye.z - 56), Math.abs(eye.x - 28)) / 60)
    const adjust = (g: GainNode, n: number) => g.gain.setTargetAtTime(n * outside, t, 0.43)
    const train = Math.min(...w.trains.map((x) => dist(eye, x))),
      car = Math.min(...w.cars.map((x) => dist(eye, x)))
    adjust(this.sea, (0.15 + 0.075 * Math.sin(t * 1.13)) * (0.29 + shore))
    adjust(this.traffic, nearby * 0.112 * clamp(1 - car / 17))
    adjust(this.rain, w.weather === 2 ? 0.086 : w.weather === 3 ? 0.19 : 0)
    adjust(this.train, nearby * clamp(1 - train / 35) * 0.19)
    if (t > this.bird && w.minutes > 335 && w.minutes < 1090 && w.weather !== 3) {
      this.tone(1880, 0.022, 0.23, t, 3180)
      this.tone(2150, 0.014, 0.16, t + 0.24, 2910)
      this.bird = t + 7 + Math.random() * 14
    }
    if (eye.y < 5.7 && t > this.foot && w.people.some((p) => dist(p, eye) < 5 && p.speed > 0.1)) {
      this.tone(141, 0.044, 0.12, t, 44)
      this.foot = t + 0.42
    }
    if (t > this.next && this.music) {
      const seq = [
        [45, 52, 59, 64, 68, 71, 76, 73],
        [49, 56, 61, 64, 68, 71, 73, 68],
        [42, 49, 57, 61, 64, 68, 71, 64],
        [40, 47, 56, 59, 62, 64, 71, 68],
        [38, 45, 54, 57, 61, 69, 73, 76],
        [45, 52, 56, 61, 64, 71, 68, 64],
        [47, 54, 57, 62, 66, 69, 66, 62],
        [40, 47, 56, 62, 64, 68, 66, 59],
      ][this.bar++ % 8]
      const note = (m: number, v: number, delay: number, d = 3.6) => {
        const f = 440 * Math.pow(2, (m - 69) / 12)
        this.tone(f, v, d, t + delay)
        this.tone(f * 2.003, v * 0.19, d * 0.59, t + delay)
      }
      seq.slice(0, 4).forEach((m, i) => note(m, 0.048, i * 0.11, 5.4))
      ;[4, 5, 6, 7].forEach((j, i) => {
        if (Math.random() > 0.18) note(seq[j], 0.056, 0.57 + 0.73 * i)
      })
      this.next = t + 3.64
    }
  }
}
