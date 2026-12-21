/* Carrick Fortune. Tickets and their rewards settle together before any outcome is shown. */
import { BaseGame, createDefaultGameHost, type GameHost, type GameViewport } from '@carrick/game-sdk/game';
import { GachaSfx } from './gachaAudio.js';
import { GachaNavigationHud, type NavAction } from './gachaProgress.js';
import { rollGachaItem, type GachaRoll } from './gachaData.js';
import { TICKETS, canPlay, checkIn, grantHonors, settle, usd } from './fortuneLedger.js';
import { DrawUnavailable } from './fortuneRandom.js';
import { FortuneSurface, type Panel } from './fortuneSurface.js';
import type { FortunePlay, RoundDetail } from './fortuneGamesModel.js';
import {
  Particles,
  ScreenShake,
  fx as fxPresets,
  drawGlow,
  fillSphere,
  makeSprite,
  withAlpha,
  clamp,
  lerp,
  ease,
  TAU,
} from '@carrick/game-sdk/fx';
import {
  GACHA_STATS_STORAGE_KEY,
  loadGachaStats,
  writeGachaStats,
  type GachaStats,
} from './gachaStorage.js';
import {
  createOpeningMode,
  type GachaOpenContext,
  type GachaOpenMode,
} from './gachaModes.js';
import { drawTierFrame, framePath } from './fortuneFrame.js';
import { drawTierLight } from './fortuneLight.js';
import { drawGem } from './fortuneGem.js';
import { currencyFont, displayFont, goldInk, textFont } from './fortuneType.js';

type Screen = 'menu' | 'vault' | 'unlock' | 'opening' | 'result' | Panel;

interface DustMote {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  drift: number;
}

const RESULT_PARTICLES_TIERS = new Set(['classified', 'covert', 'rarespecial']);
const UNLOCK_DURATION = 1.05; // seconds of case-unlock prelude before the reel

/* ───────── Modern design tokens ───────── */

const palette = { text: '#fff5dd', textDim: '#c5d1c7' };
type GachaPalette = typeof palette;

export class GachaGame extends BaseGame {
  private readonly navigationHud = new GachaNavigationHud();
  /** Stat snapshot (public read for tests and debugging). */
  stats: GachaStats;

  private screen: Screen = 'menu';
  private sfx = new GachaSfx();
  private roll: GachaRoll | null = null;
  private animMode: GachaOpenMode | null = null;
  private revealT = 0;
  private isNewItem = false;
  private readonly surface = new FortuneSurface();
  private returnMode?: FortunePlay | 'vault';
  // The ledger is atomic. Only the visible wallet waits for the reveal.
  private pendingPrize = 0;
  private factor = 1;
  private ticketPaid = false;
  private navKey = '';
  private lastTick = -1;
  private unlockT = 0;
  private crackSparked = false; // one-shot spark burst when the lid cracks
  private startedOnce = false;
  private displayAspect = 4 / 3;

  /* ─── Visual-craft state (cosmetic only — never touches odds/state) ─── */
  private readonly burst = new Particles();
  private readonly shakeFx = new ScreenShake();
  private revealFlash = 0;   // fullscreen rarity flash on top-tier reveals
  private beamT = 0;         // result light-pillar timer
  private ambientT = 0;      // clock for dust drift and idle pulses
  private sparkleAcc = 0;    // cadence for ambient result-screen sparkles
  private dustMotes: DustMote[] = [];
  private caseBodyCache: { key: string; sprite: HTMLCanvasElement } | null = null;

  constructor(host?: GameHost) {
    super(host ?? createDefaultGameHost('gameCanvas', 640, 480));
    this.stats = loadGachaStats();
  }

  /** Resolve the responsive aspect locally before the base class fits it. */
  override setViewport(viewport: GameViewport) {
    if (![viewport.width, viewport.height].every(n => Number.isFinite(n) && n > 0)) return;
    const portrait = viewport.width < 700 && viewport.height > viewport.width * 1.05;
    const aspect = portrait ? 4 / 5 : 4 / 3;
    if (aspect !== this.displayAspect) {
      this.displayAspect = aspect;
      this.dustMotes = [];
    }
    this.height = this.width / aspect;
    // Keep the gameplay area clear of the native title bar.
    const headerHeight = viewport.width < 650 || viewport.height < 450 ? 64 : 80;
    super.setViewport({ ...viewport, safeArea: { ...viewport.safeArea, top: viewport.safeArea.top + headerHeight } });
    this.syncNavigation();
  }

  override setDisplayScale(cssWidth: number) {
    if (Number.isFinite(cssWidth) && cssWidth > 0) {
      // Isolated legacy hosts may still use only setDisplayScale().
      if (!this.viewport) {
        const portrait = typeof window !== 'undefined'
          && window.innerWidth < 700 && window.innerHeight > window.innerWidth * 1.05;
        this.displayAspect = portrait ? 4 / 5 : 4 / 3;
      }
      const logicalW = Math.round(clamp(cssWidth, 300, 1560));
      const logicalH = Math.round(logicalW / this.displayAspect);
      if (logicalW !== this.width || logicalH !== this.height) {
        this.width = logicalW;
        this.height = logicalH;
        this.dustMotes = []; // reseed ambient dust for the new extent
      }
    }
    this.animMode?.resize(this.width, this.height);
    super.setDisplayScale(cssWidth);
    this.canvas.dataset.logicalWidth = String(this.width);
    this.canvas.dataset.logicalHeight = String(this.height);
    // Logical dimensions can change while DPR stays identical. Resizing
    // clears the backing canvas, including before the animation starts.
    this.renderFrame();
  }

  /* ─── Lifecycle ─── */

  init() {
    this.stats = loadGachaStats();
    this.screen = 'menu';
    this.factor = 1;
    this.ticketPaid = false;
    this.pendingPrize = 0;
    this.returnMode = undefined;
    this.navKey = '';
    this.animMode = null;
    this.roll = null;
    this.revealT = 0;
    this.burst.clear();
    this.shakeFx.reset();
    this.revealFlash = 0;
    this.beamT = 0;
    this.unlockT = 0;
    this.isNewItem = false;
    this.syncNavigation();
    if (grantHonors(this.stats.wealth, Date.now())) {
      writeGachaStats(this.stats);
      this.syncNavigation();
    }
  }

  override onStart() {
    if (!this.startedOnce) {
      this.startedOnce = true;
      // Release-owned recordings, resolved through the per-instance asset base.
      if (this.host.assetUrl) this.sfx.setAssetUrl(this.host.assetUrl);
      // Holds the audio context open so the first pull already has sound.
      this.sfx.prime();
      window.addEventListener('storage', this.refreshBalance);
    }
  }

  override setPresentationPaused(paused: boolean) {
    const changed = paused !== this.presentationPaused;
    super.setPresentationPaused(paused);
    if (changed && paused) this.sfx.spinStop();
    else if (changed && this.running && this.screen === 'opening' && this.sfx.enabled) this.sfx.spinStart();
    this.syncNavigation();
  }

  destroy() {
    this.surface.destroy();
    this.navigationHud.destroy();
    window.removeEventListener('storage', this.refreshBalance);
    this.sfx.close();
    this.stop();
  }

  /* ─── Opening flow ─── */

  /** Only activation of the chest may roll, record, and play the unlock prelude. */
  private startUnlock() {
    if (this.presentationPaused || this.screen !== 'vault' || !canPlay(this.stats.wealth.total, 'case', this.factor)) return;
    let roll: GachaRoll;
    try {
      roll = rollGachaItem();
    } catch (error) {
      if (!(error instanceof DrawUnavailable)) throw error;
      this.navigationHud.alert(error.messageFor(this.isZhLang()));
      return;
    }

    // Record the pull before the first frame so leaving cannot undo the award.
    const at = Date.now();
    const paidBalance = this.stats.wealth.total - TICKETS.case * this.factor;
    if (!settle(this.stats, 'case', roll.item.reward, at, roll.item.id, this.factor)) return;
    this.roll = roll;
    this.pendingPrize = this.stats.wealth.total - paidBalance;
    const hadItem = (this.stats.itemCounts[roll.item.id] ?? 0) > 0;
    this.stats.totalPulls++;
    this.stats.tierCounts[roll.tier.id]++;
    this.stats.itemCounts[roll.item.id] = (this.stats.itemCounts[roll.item.id] ?? 0) + 1;
    this.stats.history.unshift({ itemId: roll.item.id, tierId: roll.tier.id, at });
    if (this.stats.history.length > 50) this.stats.history.length = 50;
    writeGachaStats(this.stats);
    this.isNewItem = !hadItem;

    this.unlockT = 0;
    this.crackSparked = false;
    this.screen = 'unlock';
    this.canvas.dataset.gachaScreen = 'unlock';
    this.canvas.dataset.gachaTier = roll.tier.id;
    this.syncNavigation();
    this.sfx.caseOpen();
  }

  /** Unlock prelude complete: build the reel mode and spin. */
  private beginReel() {
    if (!this.roll) return;
    this.animMode = createOpeningMode(0, this.buildModeContext(this.roll));
    this.screen = 'opening';
    this.canvas.dataset.gachaScreen = 'opening';
  }

  private buildModeContext(roll: GachaRoll): GachaOpenContext {
    return {
      width: this.width,
      height: this.height,
      dark: true,
      zh: this.isZhLang(),
      sfx: this.sfx,
      assetUrl: this.host.assetUrl,
      roll, factor: this.factor,
    };
  }

  private finishOpening() {
    if (!this.roll) return;
    this.revealT = 0;
    this.animMode = null;
    this.burst.clear();
    this.pendingPrize = 0;
    this.screen = 'result';
    this.canvas.dataset.gachaScreen = 'result';
    this.syncNavigation();

    const tier = this.roll.tier;
    const cx = this.width / 2;
    const cy = 50 + (this.height - 50 - 72) / 2;

    // Rarity-graded ceremony: common gets a small pop; classified adds a
    // shock ring; covert/gold get flash, confetti, light pillar, shake.
    if (!RESULT_PARTICLES_TIERS.has(tier.id)) {
      for (const cfg of fxPresets.pop(cx, cy, [tier.color, '#ffffff'])) this.burst.emit(cfg);
      return;
    }

    this.burst.emit({
      x: cx, y: cy, count: 1, speed: 0, life: 0.55, size: [12, 16],
      colors: ['#ffffff'], shape: 'ring', endScale: 10,
    });
    this.burst.emit({
      x: cx, y: cy, count: 20, speed: [70, 260], life: [0.3, 0.75], size: [1.5, 3],
      colors: [tier.color, '#ffffff'], shape: 'spark', drag: 2.4,
    });

    if (tier.id !== 'classified') {
      this.revealFlash = tier.id === 'rarespecial' ? 1 : 0.6;
      this.beamT = 2.6;
      this.shakeFx.add(tier.id === 'rarespecial' ? 0.75 : 0.45);
      this.burst.emit(fxPresets.confetti(cx, cy - 40, [tier.color, '#ffd700', '#ffffff']));
      if (tier.id === 'rarespecial') {
        this.burst.emit(fxPresets.confetti(cx - 150, cy - 90, [tier.color, '#ffe9a8', '#ffffff']));
        this.burst.emit(fxPresets.confetti(cx + 150, cy - 90, [tier.color, '#ffe9a8', '#ffffff']));
      }
    }
  }

  private gotoMenu() {
    this.sfx.spinStop();
    this.screen = 'menu';
    this.factor = 1;
    this.ticketPaid = false;
    this.pendingPrize = 0;
    this.returnMode = undefined;
    this.animMode = null;
    this.roll = null;
    this.canvas.dataset.gachaScreen = 'menu';
    delete this.canvas.dataset.gachaTier;
    this.renderFrame();
  }

  /* ─── Update ─── */

  update(dt: number) {
    this.navigationHud.advance(dt);
    this.surface.advance(dt);
    this.ambientT += dt;
    this.burst.update(dt);
    this.shakeFx.update(dt);
    if (this.revealFlash > 0) this.revealFlash = Math.max(0, this.revealFlash - dt * 1.6);
    if (this.beamT > 0) this.beamT = Math.max(0, this.beamT - dt);

    if (this.screen === 'result') {
      this.revealT += dt;
      if (this.roll && RESULT_PARTICLES_TIERS.has(this.roll.tier.id)) this.emitResultSparkle(dt);
      return;
    }

    if (this.screen === 'unlock') {
      this.unlockT += dt;
      this.emitChargeParticles();
      if (this.unlockT >= UNLOCK_DURATION) {
        this.beginReel();
      }
      return;
    }

    if (this.screen === 'opening' && this.animMode) {
      if (this.animMode.update(dt)) {
        this.finishOpening();
      }
    }
  }

  /** Energy motes converge on the case mouth as the unlock charge builds. */
  private emitChargeParticles() {
    if (this.burst.count > 150) return;
    const t = clamp(this.unlockT / UNLOCK_DURATION, 0, 1);
    if (Math.random() > 0.3 + t * 0.65) return;
    const caseH = this.unlockCaseH();
    const mouthX = this.width / 2;
    const mouthY = this.unlockCaseY() - caseH * 0.43;
    const a = Math.random() * TAU;
    const r = 80 + Math.random() * 80;
    const sx = mouthX + Math.cos(a) * r * 1.5;
    const sy = mouthY + Math.sin(a) * r * 0.85;
    const speed = 130 + 240 * t;
    this.burst.emit({
      x: sx,
      y: sy,
      count: 2,
      angle: Math.atan2(mouthY - sy, mouthX - sx),
      spread: 0.22,
      speed,
      life: (r / speed) * (0.85 + Math.random() * 0.3),
      size: [1, 2.6],
      colors: ['#ffe9a8', '#ffd076', '#7dd3fc'],
      shape: 'glow',
    });
  }

  /** Golden sparks sprayed from the crack the moment the lid bursts. */
  private emitCrackSparks(mouthX: number, mouthY: number) {
    this.burst.emit({
      x: mouthX, y: mouthY, count: 26,
      angle: -Math.PI / 2, spread: 0.9,
      speed: [220, 560], life: [0.35, 0.9], size: [1, 2.6],
      colors: ['#fff3cf', '#ffd876', '#ffb84d'], shape: 'spark', gravity: 620, drag: 1.6,
    });
    this.burst.emit({
      x: mouthX, y: mouthY, count: 1, speed: 0, life: 0.5, size: [10, 13],
      colors: ['#fff6dd'], shape: 'ring', endScale: 16,
    });
  }

  /** Slow twinkling motes drifting around the result card on high tiers. */
  private emitResultSparkle(dt: number) {
    this.sparkleAcc += dt;
    if (this.sparkleAcc < 0.24 || this.burst.count > 220) return;
    this.sparkleAcc = 0;
    const tier = this.roll!.tier;
    const cx = this.width / 2;
    const cy = 50 + (this.height - 50 - 72) / 2;
    const x = cx + (Math.random() * 2 - 1) * Math.min(this.width * 0.4, 300);
    const y = cy + (Math.random() * 2 - 1) * Math.min(this.height * 0.38, 200);
    this.burst.emit({
      x,
      y,
      count: 1,
      angle: -Math.PI / 2 + (Math.random() - 0.5) * 0.9,
      spread: 0.2,
      speed: [5, 16],
      life: [0.5, 1.05],
      size: [1, 2.4],
      colors: [tier.color, '#ffffff'],
      shape: 'glow',
    });
  }

  /* ─── Draw ─── */

  draw(ctx: CanvasRenderingContext2D) {
    this.syncNavigation();
    if (this.panel || this.screen === 'menu') return;
    ctx.clearRect(0, 0, this.width, this.height);
    this.shakeFx.apply(ctx, () => {

      if (this.screen !== 'opening') this.drawDust(ctx);

      switch (this.screen) {
        case 'vault':
          this.drawCase(ctx, this.width / 2, this.unlockCaseY(), this.unlockCaseW(), this.unlockCaseH());
          break;
        case 'unlock': this.drawUnlock(ctx, palette); break;
        case 'opening': this.animMode?.draw(ctx); break;
        case 'result': this.drawResult(ctx, palette); break;

      }

    });

    // Burst overlay (charge motes, shock rings, confetti)
    this.burst.draw(ctx);

    // Rarity flash — brief fullscreen bloom on top-tier reveals
    if (this.revealFlash > 0) {
      ctx.fillStyle = `rgba(255,248,230,${(this.revealFlash * 0.8).toFixed(3)})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

  }

  /** Slow ambient dust drifting behind the panels. */
  private drawDust(ctx: CanvasRenderingContext2D) {
    if (this.dustMotes.length === 0) {
      for (let i = 0; i < 24; i++) {
        const h1 = hash01(i * 3 + 1);
        const h2 = hash01(i * 3 + 7);
        const h3 = hash01(i * 3 + 13);
        this.dustMotes.push({
          x: h1 * this.width,
          y: h2 * this.height,
          r: 0.6 + h3 * 1.5,
          phase: h1 * TAU,
          speed: 0.35 + h2 * 0.5,
          drift: 5 + h3 * 12,
        });
      }
    }
    const t = this.ambientT;
    const span = this.height + 48;
    ctx.save();
    ctx.fillStyle = '#dbe7f3';
    for (const mote of this.dustMotes) {
      const x = mote.x + Math.sin(t * mote.speed + mote.phase) * mote.drift;
      const y = (((mote.y - t * 7 * mote.speed) % span) + span) % span - 24;
      const tw = 0.5 + 0.5 * Math.sin(t * 0.9 + mote.phase * 2);
      ctx.globalAlpha = 0.05 + 0.09 * tw;
      ctx.beginPath();
      ctx.arc(x, y, mote.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Storage events keep a second tab from using an obsolete daily claim or balance.
  private readonly refreshBalance = (event: StorageEvent) => {
    if (event.key !== GACHA_STATS_STORAGE_KEY) return;
    this.stats = loadGachaStats();
    this.pendingPrize = 0;
    this.navKey = '';
    this.syncNavigation();
  };

  private get opening(): boolean {
    return this.screen === 'unlock' || this.screen === 'opening';
  }

  private toggleSound() {
    this.sfx.enabled = !this.sfx.enabled;
    if (this.sfx.enabled) {
      this.sfx.prime();
      if (this.screen === 'opening' && !this.presentationPaused) this.sfx.spinStart();
    } else this.sfx.spinStop();
  }

  private get panel(): Panel | undefined {
    switch (this.screen) {
      case 'wealth': case 'stats': case 'dice': case 'scratch': return this.screen;
      default: return undefined;
    }
  }

  private openCenter(page: 'stats' | 'wealth') {
    if (page === 'stats' && this.opening) return;
    if (this.screen === page) {
      this.surface.select(page);
      this.navKey = '';
    }
    if (this.screen === 'scratch' || this.screen === 'dice' || this.screen === 'vault') this.returnMode = this.screen;
    if (this.opening) {
      this.sfx.spinStop();
      this.animMode = null;
    }
    this.sfx.click();
    // The full ledger is visible in the center, including this round.
    this.pendingPrize = 0;
    this.screen = page;
    this.renderFrame();
  }

  private back() {
    if (this.returnMode) {
      this.screen = this.returnMode;
      this.returnMode = undefined;
      this.renderFrame();
    } else {
      this.gotoMenu();
    }
  }

  private play(mode: 'case' | FortunePlay) {
    if (this.presentationPaused || this.stats.wealth.total < TICKETS[mode] || (this.screen !== 'menu' && this.screen !== 'result')) return;
    this.sfx.prime();
    this.sfx.click();
    this.roll = null;
    this.animMode = null;
    if (this.screen === 'menu' || mode !== 'case' || !canPlay(this.stats.wealth.total, mode, this.factor)) this.factor = 1;
    this.ticketPaid = false;
    this.screen = mode === 'case' ? 'vault' : mode;
    delete this.canvas.dataset.gachaTier;
    this.renderFrame();
  }

  private readonly award = (mode: FortunePlay, amount: number, detail: RoundDetail) => {
    if (this.presentationPaused || mode !== this.screen || this.ticketPaid) return false;
    const paidBalance = this.stats.wealth.total - TICKETS[mode] * this.factor;
    if (!settle(this.stats, mode, amount, Date.now(), detail, this.factor)) return false;
    this.pendingPrize = this.stats.wealth.total - paidBalance;
    this.ticketPaid = true;
    writeGachaStats(this.stats);
    this.syncNavigation();
    return true;
  };

  private readonly setFactor = (factor: number) => {
    const mode = this.screen === 'vault' ? 'case' : this.screen;
    if (this.presentationPaused || this.ticketPaid || (mode !== 'case' && mode !== 'scratch' && mode !== 'dice')
      || !canPlay(this.stats.wealth.total, mode, factor)) return;
    this.factor = factor;
    this.syncNavigation();
  };

  private readonly nextTicket = () => {
    if (this.screen !== 'scratch' && this.screen !== 'dice') return;
    this.ticketPaid = false;
    if (!canPlay(this.stats.wealth.total, this.screen, this.factor)) this.factor = 1;
    this.syncNavigation();
  };

  private readonly revealPrize = () => {
    if (!this.pendingPrize) return;
    this.pendingPrize = 0;
    this.syncNavigation();
  };

  /** CSS geometry below the existing top band, independent of canvas fit/DPR. */
  private navigationBox() {
    if (this.viewport) {
      const { top, right, bottom, left } = this.viewport.safeArea;
      return { x: left, y: top, w: this.viewport.width - left - right, h: this.viewport.height - top - bottom };
    }
    // Legacy setDisplayScale hosts have no viewport; these are SDK-written sizes.
    return {
      x: parseFloat(this.canvas.style.left) || 0, y: parseFloat(this.canvas.style.top) || 0,
      w: parseFloat(this.canvas.style.width) || this.width, h: parseFloat(this.canvas.style.height) || this.height,
    };
  }

  private readonly navigate = (action: NavAction) => {
    if (this.presentationPaused) return;
    switch (action) {
      case 'wealth': case 'stats': this.openCenter(action); return;
      case 'back': this.sfx.click(); this.back(); return;
      case 'open': this.startUnlock(); return;
      case 'daily':
        if (this.screen === 'menu' && checkIn(this.stats, Date.now())) {
          writeGachaStats(this.stats);
          this.sfx.click();
          this.syncNavigation();
        }
        return;
      default: this.play(action);
    }
  };

  private syncNavigation() {
    const box = this.navigationBox();
    const zh = this.isZhLang();
    const { wealth } = this.stats;
    const key = [box.x, box.y, box.w, box.h, this.screen, this.returnMode, zh, this.presentationPaused,
      this.pendingPrize, this.factor, this.ticketPaid, wealth.total, wealth.history[0]?.at, this.stats.totalPulls].join(':');
    // Avoid reflow and markup work in the case animation. The clock keeps
    // the local 'today' figure correct even if the game is open at midnight.
    const tick = Math.floor(Date.now() / 1000);
    if (this.navKey === key && tick === this.lastTick) return;
    this.navKey = key;
    this.lastTick = tick;
    if (this.panel || this.screen === 'menu') this.ctx.clearRect(0, 0, this.width, this.height);
    this.canvas.dataset.gachaScreen = this.screen;
    this.navigationHud.update(this.canvas, this.screen, this.stats, zh, this.presentationPaused, this.navigate,
      this.roll ? this.roll.item.reward * this.factor : undefined, this.pendingPrize, {
        width: this.unlockCaseW() / this.width, centerY: this.unlockCaseY() / this.height,
      }, this.factor, this.ticketPaid, this.setFactor);
    this.surface.update(this.canvas, box, this.panel, this.stats, zh, this.presentationPaused,
      this.award, () => this.sfx.click(), this.revealPrize, this.factor, this.nextTicket);
  }

  private drawCase(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, lidOpen = 0, shake = 0) {
    const hw = w / 2;
    const hh = h / 2;
    const accentColor = '#ffc468';
    const t = this.ambientT;
    const bob = Math.sin(t * 1.55) * 3.5 + shake;
    const u = w / 330; // detail scale: art was tuned at 330px wide

    // Ambient halo behind the case
    drawGlow(ctx, cx + bob, cy - 6, w * 0.72, accentColor, 0.16 + 0.05 * Math.sin(t * 1.1));

    ctx.save();
    ctx.translate(cx + bob, cy);

    // Layered ground shadow: broad soft pool + tight contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(0, hh - 2, hw * 0.78, 13 * u + 4, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, hh - 3, hw * 0.56, 8 * u + 3, 0, 0, TAU);
    ctx.fill();

    // Pre-rendered brushed-metal body (rebuilt on theme/size change)
    const body = this.caseBody(w, h);
    ctx.drawImage(body, -hw - 32 * u, -hh - 32 * u, w + 64 * u, h + 64 * u);

    // Slow sheen sweep across the brushed shell — a light band gliding
    // over the metal every few seconds, clipped to the body silhouette.
    const sweepT = t % 4.8;
    if (sweepT < 1.05) {
      const k = ease('inOutQuad', sweepT / 1.05);
      const bx = lerp(-hw - 70 * u, hw + 70 * u, k);
      ctx.save();
      roundRectPath(ctx, -hw, -hh + 16 * u, w, h - 16 * u, 18 * u);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(bx, 0);
      ctx.rotate(0.42);
      const band = ctx.createLinearGradient(-40 * u, 0, 40 * u, 0);
      band.addColorStop(0, 'rgba(255,255,255,0)');
      band.addColorStop(0.5, 'rgba(226,238,249,0.12)');
      band.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = band;
      ctx.fillRect(-40 * u, -hh, 80 * u, h * 2);
      ctx.restore();
    }

    // Glowing seam along the lid line — breathes, brightens while opening
    const seamPulse = clamp(0.45 + 0.3 * Math.sin(t * 2.2) + lidOpen * 0.6, 0, 1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = seamPulse * 0.55;
    const seam = ctx.createLinearGradient(-hw, 0, hw, 0);
    seam.addColorStop(0, 'rgba(255,204,116,0)');
    seam.addColorStop(0.5, 'rgba(255,204,116,0.9)');
    seam.addColorStop(1, 'rgba(255,204,116,0)');
    ctx.fillStyle = seam;
    roundRectPath(ctx, -hw + 10 * u, -hh + 14 * u, w - 20 * u, 3.5 * u, 1.75 * u);
    ctx.fill();
    ctx.restore();

    // Inner glow when the lid opens
    if (lidOpen > 0) {
      const glow = ctx.createRadialGradient(0, -hh + 30 * u, 4, 0, -hh + 30 * u, w * 0.9);
      glow.addColorStop(0, `rgba(255,244,205,${0.6 * lidOpen})`);
      glow.addColorStop(1, 'rgba(255,244,205,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-w, -hh - w, w * 2, w * 2);
      ctx.save();
      ctx.translate(0, -hh + 52 * u);
      ctx.fillStyle = withAlpha('#fff8db', lidOpen);
      ctx.beginPath();
      ctx.moveTo(0, -24 * u);
      for (let i = 0; i < 4; i++) {
        ctx.quadraticCurveTo(2 * u, -2 * u, 24 * u, 0);
        ctx.rotate(TAU / 4);
      }
      ctx.fill();
      ctx.restore();
    }

    // Lid — live because it tilts back around its top-left corner
    const lidH = 34 * u;
    ctx.save();
    ctx.translate(-hw - 4 * u, -hh + 8 * u);
    if (lidOpen > 0) {
      // Limit the swing on short landscape screens so the leading edge stays visible.
      const swing = Math.max(0, (cy - hh - 12 * u) / w);
      ctx.rotate(-lidOpen * Math.min(.46, swing));
      ctx.translate(0, -lidOpen * 13 * u);
    }
    const lidGrad = ctx.createLinearGradient(0, 0, 0, lidH);
    lidGrad.addColorStop(0, '#3c7862');
    lidGrad.addColorStop(0.5, '#194b3d');
    lidGrad.addColorStop(1, '#0d2e24');
    ctx.fillStyle = lidGrad;
    roundRectPath(ctx, 0, 0, w + 8 * u, lidH, 12 * u);
    ctx.fill();
    // Sheen on the lid's top edge
    ctx.save();
    roundRectPath(ctx, 0, 0, w + 8 * u, lidH, 12 * u);
    ctx.clip();
    const lidSheen = ctx.createLinearGradient(0, 0, 0, lidH * 0.55);
    lidSheen.addColorStop(0, 'rgba(255,255,255,0.34)');
    lidSheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lidSheen;
    ctx.fillRect(0, 0, w + 8 * u, lidH * 0.55);
    // Contact shade where the lid meets the body
    const lidShade = ctx.createLinearGradient(0, lidH * 0.62, 0, lidH);
    lidShade.addColorStop(0, 'rgba(0,0,0,0)');
    lidShade.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = lidShade;
    ctx.fillRect(0, lidH * 0.62, w + 8 * u, lidH * 0.38);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, 0.5, 0.5, w + 8 * u - 1, lidH - 1, 12 * u);
    ctx.stroke();
    // Recessed grip ribs on the lid
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (const ry of [0.34, 0.52, 0.7]) {
      roundRectPath(ctx, 16 * u, lidH * ry, w - 24 * u, 3.2 * u, 1.6 * u);
      ctx.fill();
    }
    // The two brass catches travel with the lid.
    for (const fraction of [.155, .845]) {
      const x = (w + 8 * u) * fraction;
      const catchFill = ctx.createLinearGradient(x - 11 * u, 0, x + 11 * u, 0);
      ['#7a4b25', '#fff3ca', '#e0a956', '#9f652c', '#ffde98'].forEach((color, i) =>
        catchFill.addColorStop(i / 4, color));
      ctx.fillStyle = catchFill;
      roundRectPath(ctx, x - 11 * u, 6 * u, 22 * u, 39 * u, 4 * u);
      ctx.fill();
      ctx.fillStyle = '#1b1b1da0';
      roundRectPath(ctx, x - 8 * u, 10 * u, 16 * u, 22 * u, 3 * u);
      ctx.fill();
      ctx.fillStyle = catchFill;
      roundRectPath(ctx, x - 6.5 * u, 13 * u, 13 * u, 16 * u, 2 * u);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  /** Static case body art, pre-rendered once per theme and size. */
  private caseBody(w = 330, h = 220): HTMLCanvasElement {
    const key = `${w}|${h}`;
    if (this.caseBodyCache && this.caseBodyCache.key === key) return this.caseBodyCache.sprite;
    const u = w / 330;
    const pad = 32 * u;
    const sprite = makeSprite(w + pad * 2, h + pad * 2, (c) => {
      c.translate((w + pad * 2) / 2, (h + pad * 2) / 2);
      const hw = w / 2;
      const hh = h / 2;
      const bodyTop = -hh + 16 * u;
      const bodyH = h - 16 * u;

      // Brushed-metal shell: bright crown, dark waist, near-black foot
      const grad = c.createLinearGradient(0, bodyTop, 0, hh);
      grad.addColorStop(0, '#316555');
      grad.addColorStop(0.38, '#163c31');
      grad.addColorStop(0.72, '#0e2823');
      grad.addColorStop(1, '#081815');
      c.fillStyle = grad;
      roundRectPath(c, -hw, bodyTop, w, bodyH, 18 * u);
      c.fill();

      c.save();
      roundRectPath(c, -hw, bodyTop, w, bodyH, 18 * u);
      c.clip();

      // Edge vignette: darken the flanks so the shell reads cylindrical
      const flank = c.createLinearGradient(-hw, 0, hw, 0);
      flank.addColorStop(0, 'rgba(0,0,0,0.34)');
      flank.addColorStop(0.14, 'rgba(0,0,0,0)');
      flank.addColorStop(0.86, 'rgba(0,0,0,0)');
      flank.addColorStop(1, 'rgba(0,0,0,0.34)');
      c.fillStyle = flank;
      c.fillRect(-hw, bodyTop, w, bodyH);

      // Top bevel light / bottom shade
      const top = c.createLinearGradient(0, bodyTop, 0, bodyTop + 30 * u);
      top.addColorStop(0, 'rgba(255,255,255,0.26)');
      top.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = top;
      c.fillRect(-hw, bodyTop, w, 30 * u);
      const bottom = c.createLinearGradient(0, hh - 26 * u, 0, hh);
      bottom.addColorStop(0, 'rgba(0,0,0,0)');
      bottom.addColorStop(1, 'rgba(0,0,0,0.4)');
      c.fillStyle = bottom;
      c.fillRect(-hw, hh - 26 * u, w, 26 * u);

      // Brushed vertical striations with gentle alpha variation
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let x = -hw + 6 * u; x < hw - 4 * u; x += 2.2 * u) {
        c.globalAlpha = 0.028 + rnd() * 0.03;
        c.fillStyle = rnd() > 0.5 ? '#ffffff' : '#0b0f16';
        c.fillRect(x, bodyTop + 2 * u, 1, bodyH - 4 * u);
      }
      c.globalAlpha = 1;
      c.restore();

      // Hairline outer edge
      c.strokeStyle = 'rgba(255,255,255,0.18)';
      c.lineWidth = 1;
      roundRectPath(c, -hw + 0.5, bodyTop + 0.5, w - 1, bodyH - 1, 18 * u);
      c.stroke();

      // Recessed emblem plate with inner shadow and a double frame
      const plateX = -hw + 26 * u;
      const plateY = bodyTop + 26 * u;
      const plateW = w - 52 * u;
      const plateH = bodyH - 44 * u;
      const plate = c.createLinearGradient(0, plateY, 0, plateY + plateH);
      plate.addColorStop(0, 'rgba(0,0,0,0.3)');
      plate.addColorStop(0.18, 'rgba(255,255,255,0.05)');
      plate.addColorStop(1, 'rgba(255,255,255,0.02)');
      c.fillStyle = plate;
      roundRectPath(c, plateX, plateY, plateW, plateH, 12 * u);
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.5)';
      c.lineWidth = 1;
      roundRectPath(c, plateX + 0.5, plateY + 0.5, plateW - 1, plateH - 1, 12 * u);
      c.stroke();
      c.strokeStyle = 'rgba(255,204,116,0.32)';
      roundRectPath(c, plateX + 3.5 * u, plateY + 3.5 * u, plateW - 7 * u, plateH - 7 * u, 9 * u);
      c.stroke();

      // Machined brass combination dial, baked into the reusable body sprite.
      c.save();
      c.scale(u, u);
      c.translate(0, 12);
      const brass = c.createLinearGradient(-40, -38, 38, 40);
      ['#88572c', '#ffdf95', '#fff1bb', '#bf7736', '#fed889', '#805226'].forEach((color, i) =>
        brass.addColorStop(i / 5, color));
      const disc = (radius: number, fill: string | CanvasGradient) => {
        c.beginPath();
        c.arc(0, 0, radius, 0, TAU);
        c.fillStyle = fill;
        c.fill();
      };
      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        c.strokeStyle = '#e6c08688';
        c.lineWidth = .9;
        c.beginPath();
        for (let row = -1; row <= 1; row++) {
          c.moveTo(58, row * 6);
          c.lineTo(row ? 99 : 114, row * 6);
        }
        c.stroke();
        c.translate(119, 0);
        c.rotate(Math.PI / 4);
        c.fillStyle = brass;
        c.fillRect(-3, -3, 6, 6);
        c.restore();
      }
      c.shadowColor = '#000b';
      c.shadowOffsetY = 4 * u;
      c.shadowBlur = 10 * u;
      disc(51, '#0b111b');
      c.shadowColor = 'transparent';
      disc(49.5, brass);
      disc(45, '#102334');
      for (let i = 0; i < 60; i++) {
        c.rotate(TAU / 60);
        c.fillStyle = i % 5 ? '#c3a26b' : '#ffeaac';
        c.fillRect(i % 5 ? -.45 : -.9, -42, i % 5 ? .9 : 1.8, i % 5 ? 3.3 : 6.6);
      }
      disc(32, brass);
      disc(29, '#8d5628');
      disc(28, brass);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = currencyFont(39);
      c.fillStyle = '#fff0bc';
      c.fillText('$', 0, 3);
      c.fillStyle = '#59351e';
      c.fillText('$', 0, 2);
      c.restore();

      // Corner bolts
      const boltBase = '#cfa05c';
      const boltIn = 13 * u;
      const boltTop = bodyTop + 11 * u;
      const boltBot = hh - 11 * u;
      for (const [rx, ry] of [[-hw + boltIn, boltTop], [hw - boltIn, boltTop], [-hw + boltIn, boltBot], [hw - boltIn, boltBot]] as const) {
        fillSphere(c, rx, ry, 3 * u, boltBase, { rim: 0.25 });
      }

    }, 2);
    this.caseBodyCache = { key, sprite };
    return sprite;
  }

  /* ─── Unlock prelude ─── */

  /** Case geometry for the unlock stage, sized to the live viewport. */
  private unlockCaseW() { return Math.min(this.width * .72, (this.height - 90) * 1.04, 410); }
  private unlockCaseH() { return this.unlockCaseW() * (206 / 310); }
  private unlockCaseY() { return this.height * .46; }

  private drawUnlock(ctx: CanvasRenderingContext2D, p: GachaPalette) {
    const zh = this.isZhLang();
    const t = this.unlockT / UNLOCK_DURATION;

    ctx.font = textFont(13);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = p.textDim;
    if (t < .32) ctx.fillText(zh ? '解锁中…' : 'UNLOCKING…', this.width / 2, 24);

    const cx = this.width / 2;
    const cy = this.unlockCaseY();
    const caseW = this.unlockCaseW();
    const caseH = this.unlockCaseH();
    // Charge-up tremble: amplitude grows as energy builds toward the pop,
    // then settles while the lid swings open.
    const charge = clamp(t / 0.45, 0, 1);
    const shake = t < 0.5
      ? Math.sin(t * 90) * (1.2 + 7 * charge * charge)
      : Math.sin(t * 40) * 1.5 * (1 - t);
    const lidOpen = ease('inOutQuad', clamp((t - .32) / .46, 0, 1));

    // Cinematic focus: the room falls away as the charge builds.
    if (t > 0.08) {
      const focus = Math.min(1, t / 0.4) * (1 - lidOpen * 0.55);
      const dim = ctx.createRadialGradient(cx, cy, caseW * 0.5, cx, cy, Math.max(this.width, this.height) * 0.78);
      dim.addColorStop(0, 'rgba(6,8,12,0)');
      dim.addColorStop(1, `rgba(6,8,12,${0.42 * focus})`);
      ctx.fillStyle = dim;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Overhead key light: a soft cone gathering over the case.
    if (t > 0.05) {
      const coneA = 0.16 * clamp(t / 0.5, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const cone = ctx.createLinearGradient(0, 0, 0, cy);
      cone.addColorStop(0, `rgba(255,236,190,${coneA})`);
      cone.addColorStop(1, 'rgba(255,236,190,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(cx - caseW * 0.22, 0);
      ctx.lineTo(cx + caseW * 0.22, 0);
      ctx.lineTo(cx + caseW * 0.62, cy);
      ctx.lineTo(cx - caseW * 0.62, cy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const press = 1 - .055 * Math.sin(Math.PI * Math.min(t / .2, 1));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(press, press);
    this.drawCase(ctx, 0, 0, caseW, caseH, lidOpen, shake);
    ctx.restore();

    // ── Photoreal crack lighting: hot core, volumetric shafts, anamorphic
    // flare and ground spill — all additive, all breathing with the lid. ──
    if (lidOpen > 0) {
      const mouthX = cx;
      const mouthY = cy - caseH * 0.43;

      if (!this.crackSparked) {
        this.crackSparked = true;
        this.emitCrackSparks(mouthX, mouthY);
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Hot core: white-hot heart wrapped in amber falloff.
      drawGlow(ctx, mouthX, mouthY, 46 + 90 * lidOpen, '#fff4d2', 0.85 * lidOpen);
      drawGlow(ctx, mouthX, mouthY, 120 + 170 * lidOpen, '#ffcf7a', 0.5 * lidOpen);
      drawGlow(ctx, mouthX, mouthY, 240 + 220 * lidOpen, '#ff9d3c', 0.22 * lidOpen);

      // Volumetric shafts: gradient wedges fanning up from the mouth,
      // slowly sweeping and flickering like real light through a crack.
      const shaftCount = 7;
      for (let i = 0; i < shaftCount; i++) {
        const frac = i / (shaftCount - 1);
        const baseA = lerp(-Math.PI + 0.32, -0.32, frac);
        const sweep = Math.sin(this.ambientT * 0.9 + i * 1.7) * 0.06;
        const a = baseA + sweep;
        const flicker = 0.72 + 0.28 * Math.sin(this.ambientT * 7.3 + i * 2.4);
        const len = (caseH * 0.9 + this.height * 0.52 * lidOpen) * flicker;
        const halfWidth = (7 + 13 * Math.abs(Math.sin(i * 2.1))) * (0.6 + 0.6 * lidOpen);
        const alpha = (0.34 - Math.abs(frac - 0.5) * 0.22) * lidOpen * flicker;
        const beam = ctx.createLinearGradient(mouthX, mouthY, mouthX + Math.cos(a) * len, mouthY + Math.sin(a) * len);
        beam.addColorStop(0, `rgba(255,226,158,${alpha})`);
        beam.addColorStop(0.55, `rgba(255,200,110,${alpha * 0.45})`);
        beam.addColorStop(1, 'rgba(255,190,100,0)');
        ctx.fillStyle = beam;
        const nx = Math.cos(a + Math.PI / 2);
        const ny = Math.sin(a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(mouthX - nx * halfWidth, mouthY - ny * halfWidth);
        ctx.lineTo(mouthX + nx * halfWidth, mouthY + ny * halfWidth);
        ctx.lineTo(mouthX + Math.cos(a) * len, mouthY + Math.sin(a) * len);
        ctx.closePath();
        ctx.fill();
      }

      // Anamorphic lens flare: an ultra-wide horizontal streak through the
      // crack plus a tight hot line at its heart.
      ctx.translate(mouthX, mouthY);
      ctx.scale(1, 0.016);
      const flare = ctx.createRadialGradient(0, 0, 0, 0, 0, this.width * 0.62);
      flare.addColorStop(0, `rgba(255,240,200,${0.5 * lidOpen})`);
      flare.addColorStop(0.4, `rgba(255,206,120,${0.22 * lidOpen})`);
      flare.addColorStop(1, 'rgba(255,190,100,0)');
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.arc(0, 0, this.width * 0.62, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const streak = ctx.createLinearGradient(mouthX - this.width * 0.3, 0, mouthX + this.width * 0.3, 0);
      streak.addColorStop(0, 'rgba(255,236,190,0)');
      streak.addColorStop(0.5, `rgba(255,246,220,${0.65 * lidOpen})`);
      streak.addColorStop(1, 'rgba(255,236,190,0)');
      ctx.fillStyle = streak;
      ctx.fillRect(mouthX - this.width * 0.3, mouthY - 1.2, this.width * 0.6, 2.4);

      // Ground spill: warm light pooling under the case as it opens.
      const spill = ctx.createRadialGradient(cx, cy + caseH * 0.5, 6, cx, cy + caseH * 0.5, caseW * (0.5 + 0.5 * lidOpen));
      spill.addColorStop(0, `rgba(255,205,120,${0.28 * lidOpen})`);
      spill.addColorStop(1, 'rgba(255,190,100,0)');
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.ellipse(cx, cy + caseH * 0.5, caseW * (0.5 + 0.5 * lidOpen), 14 + 22 * lidOpen, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // White-out handoff into the reel, warmed at the edges.
    if (t > 0.86) {
      const k = (t - 0.86) / 0.14;
      ctx.fillStyle = `rgba(255,246,214,${k * 0.34})`;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, cx, cy - caseH * 0.43, 300 + 500 * k, '#ffedbe', 0.55 * k);
      ctx.restore();
    }
  }

  /* ─── Result ─── */

  private drawResult(ctx: CanvasRenderingContext2D, p: GachaPalette) {
    if (!this.roll) return;
    const zh = this.isZhLang();
    const tier = this.roll.tier;
    const item = this.roll.item;
    const cx = this.width / 2;
    const topTier = tier.id === 'covert' || tier.id === 'rarespecial';

    // Keep the whole frame clear of the repeat button.
    const cw = Math.min(this.width - 36, 580);
    const chh = Math.min(this.height - 88, cw * .84);
    const cardCy = (this.height - 64) / 2;

    // Rarity wash
    const grad = ctx.createRadialGradient(cx, cardCy, 20, cx, cardCy, Math.max(this.width, this.height) * 0.6);
    grad.addColorStop(0, tier.glow);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();

    // Light pillar behind the card for top tiers (while the beam timer runs)
    if (this.beamT > 0 && topTier) {
      const beamA = clamp(this.beamT / 2.6, 0, 1) * (0.55 + 0.2 * Math.sin(this.ambientT * 6));
      const beam = ctx.createLinearGradient(0, 0, 0, this.height);
      beam.addColorStop(0, withAlpha(tier.color, 0));
      beam.addColorStop(0.5, withAlpha(tier.color, 0.26 * beamA));
      beam.addColorStop(1, withAlpha(tier.color, 0));
      ctx.fillStyle = beam;
      ctx.fillRect(cx - cw * 0.18, 0, cw * 0.36, this.height);
      drawGlow(ctx, cx, cardCy, cw * 0.72, tier.color, 0.3 * beamA);
    }

    // Middle baseline keeps badge and caption text vertically centered.
    ctx.textBaseline = 'middle';
    // Rotating segmented rarity ring behind the card, with cardinal ticks
    const ringR = Math.max(cw, chh) * 0.62;
    ctx.save();
    ctx.translate(cx, cardCy);
    ctx.rotate(this.ambientT * 0.18);
    ctx.strokeStyle = tier.color;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.5;
    const segs = 28;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * TAU;
      const a1 = a0 + (TAU / segs) * 0.58;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, a0, a1);
      ctx.stroke();
    }
    ctx.rotate(-this.ambientT * 0.36);
    ctx.globalAlpha = 0.14;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * TAU;
      const a1 = a0 + (TAU / segs) * 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, ringR - 16, a0, a1);
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = tier.color;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (ringR + 4), cardCy + Math.sin(a) * (ringR + 4));
      ctx.lineTo(cx + Math.cos(a) * (ringR + 12), cardCy + Math.sin(a) * (ringR + 12));
      ctx.stroke();
    }
    ctx.restore();

    // Card pop-in
    const pop = Math.min(1, this.revealT * 3);
    const scale = 0.86 + 0.14 * ease('outBack', pop);

    // Breathing rarity halo behind the card
    drawGlow(ctx, cx, cardCy, cw * 0.72, tier.color, 0.28 * (0.7 + 0.3 * Math.sin(this.ambientT * 2.4)));

    ctx.save();
    ctx.translate(cx, cardCy);
    ctx.scale(scale, scale);

    ctx.save();
    ctx.translate(-cw / 2, -chh / 2);
    const gemTop = Math.max(chh * .13, 29);
    const gemH = chh * .55 - gemTop;
    const cut = drawTierFrame(ctx, tier, cw, chh, 'result');
    drawTierLight(ctx, tier, cw, chh, gemTop, gemH, this.revealT);
    ctx.restore();

    const badgeX = cw / 2 - clamp(cw * .17, 46, 62);
    const badgeY = -chh / 2 + clamp(chh * .105, 19, 34);
    ctx.textAlign = 'center';
    ctx.fillStyle = tier.color;
    ctx.font = textFont(12);
    ctx.fillText(zh ? tier.nameZh : tier.name, -badgeX, badgeY, 52);
    if (this.isNewItem) {
      ctx.strokeStyle = withAlpha(tier.color, .6);
      ctx.lineWidth = 1;
      roundRectPath(ctx, badgeX - 24, badgeY - 10, 48, 20, 10);
      ctx.stroke();
      ctx.fillText(zh ? '首次' : 'NEW', badgeX, badgeY);
    }

    drawGem(ctx, item, 0, chh * .05 - gemH / 2, cw - 32, gemH);
    ctx.font = displayFont(clamp(chh * .069, 12, 22));
    ctx.fillStyle = p.text;
    ctx.fillText(zh ? item.nameZh : item.name, 0, chh * .14, cw - 24);
    const prizeSize = clamp(chh * .155, 20, 57);
    const prizeY = chh * .307;
    ctx.font = currencyFont(prizeSize);
    ctx.fillStyle = goldInk(ctx, prizeY, prizeSize);
    ctx.fillText(usd(item.reward * this.factor), 0, prizeY, cw - 32);

    // Diagonal shine sweep across the card, looping with a rest period
    const sweepT = (this.revealT - 0.4) % 3.6;
    if (this.revealT > 0.4 && sweepT < 1.2) {
      const k = ease('inOutQuad', sweepT / 1.2);
      const bx = lerp(-cw * 0.75, cw * 0.75, k);
      ctx.save();
      ctx.translate(-cw / 2, -chh / 2);
      framePath(ctx, cw, chh, cut);
      ctx.clip();
      ctx.translate(bx + cw / 2, chh / 2);
      ctx.rotate(0.42);
      const band = ctx.createLinearGradient(-34, 0, 34, 0);
      band.addColorStop(0, 'rgba(255,255,255,0)');
      band.addColorStop(0.5, 'rgba(255,255,255,0.13)');
      band.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = band;
      ctx.fillRect(-34, -chh, 68, chh * 2);
      ctx.restore();
    }

    ctx.restore();

  }

  /* ─── Input ─── */

  handleInput(e: KeyboardEvent | TouchEvent | MouseEvent) {
    if (this.presentationPaused) return;
    if (e instanceof KeyboardEvent) {
      if (this.navigationHud.adjusting) return;
      if (this.navigationHud.ownsTarget(e.target) && (e.key === ' ' || e.key === 'Enter')) return;
      if (e.type !== 'keydown' || e.repeat) return;
      if (e.key === 'Shift' || e.ctrlKey || e.altKey || e.metaKey) return;

      if (e.key === 'm' || e.key === 'M') {
        this.toggleSound();
        return;
      }
      // Jump straight to achievements or the wealth center.
      if (e.key === 's' || e.key === 'S') {
        this.openCenter('stats');
        return;
      }
      if (e.key === 'c' || e.key === 'C') {
        this.openCenter('wealth');
        return;
      }
      // While a prelude or reel is running, only browsing shortcuts work:
      // Escape/R exits to the menu; the spin never skips ahead.
      if (this.screen === 'unlock' || this.screen === 'opening') {
        if (e.key === 'Escape' || e.key === 'r' || e.key === 'R') {
          this.gotoMenu();
        }
        return;
      }
      if (e.key === 'Escape' || e.key === 'r' || e.key === 'R') {
        if (this.screen !== 'menu') this.back();
        return;
      }
      if (this.screen === 'wealth' || this.screen === 'stats') {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          this.surface.browse(e.key === 'ArrowLeft' ? -1 : 1);
          this.sfx.click();
          this.navKey = '';
          this.syncNavigation();
        }
        return;
      }
      if (this.screen === 'vault') {
        if (e.key === ' ' || e.key === 'Enter') this.startUnlock();
        return;
      }
      if (e.key === ' ' || e.key === '1') this.play('case');
      if (e.key === '2') this.play('scratch');
      if (e.key === '3') this.play('dice');
      return;
    }

    // Paid actions require a labelled button or a deliberate keyboard shortcut.
  }
}

/* ── drawing helpers ── */

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Deterministic 0..1 hash for seeded ambient dust. */
function hash01(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}
