import { FortuneCenter } from './fortuneCenter.js';
import { FortuneGames } from './fortuneGames.js';
import type { FortunePlay, RoundDetail } from './fortuneGamesModel.js';
import { todayEarned } from './fortuneLedger.js';
import type { GachaStats } from './gachaStorage.js';

export type Panel = FortunePlay | 'stats' | 'wealth';
type Box = { x: number; y: number; w: number; h: number };

/** An open balance panel covers the current ticket/guess without redealing it. */
export class FortuneSurface {
  private area?: HTMLElement;
  private game?: FortuneGames;
  private activeMode?: FortunePlay;
  private center?: FortuneCenter;
  private centerEl?: HTMLElement;
  private modeEl?: HTMLElement;
  private route?: Panel;

  advance(dt: number) { this.game?.advance(dt); }
  browse(direction: number) { this.center?.move(direction); }
  select(page: 'stats' | 'wealth') { this.center?.select(page); }

  update(canvas: HTMLCanvasElement, box: Box, route: Panel | undefined, stats: GachaStats,
    zh: boolean, paused: boolean, settle: (mode: FortunePlay, amount: number, detail: RoundDetail) => boolean, sound: () => void,
    onReveal: () => void, factor: number, next: () => void) {
    if (!route) {
      if (this.area) this.destroy();
      return;
    }
    const parent = canvas.closest('#gameApp');
    if (!parent) return;
    if (!this.area) {
      const area = this.area = document.createElement('div');
      area.className = 'ft-surface';
      for (const type of ['keydown', 'keyup']) {
        area.addEventListener(type, event => {
          const { key } = event as KeyboardEvent;
          if (key === ' ' || key === 'Enter' || key === 'ArrowUp' || key === 'ArrowDown') event.stopPropagation();
        });
      }
      for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click']) {
        area.addEventListener(type, event => event.stopPropagation());
      }
      parent.append(area);
    }
    const area = this.area;
    const inCenter = route === 'wealth' || route === 'stats';
    if (this.route !== route) {
      if (inCenter) {
        if (!this.center) {
          this.centerEl = document.createElement('section');
          area.append(this.centerEl);
          this.center = new FortuneCenter(this.centerEl);
        }
        this.center.select(route);
      } else {
        this.centerEl?.remove();
        this.center = undefined;
        this.centerEl = undefined;
      }
      if (!inCenter && route !== this.activeMode) {
        this.game?.destroy();
        this.modeEl?.remove();
        this.modeEl = document.createElement('div');
        this.modeEl.className = 'ft-play';
        area.append(this.modeEl);
        this.activeMode = route;
        this.game = new FortuneGames(this.modeEl, route, (value, detail) => settle(route, value, detail), sound, zh, onReveal, next);
      }
      if (this.modeEl) this.modeEl.hidden = inCenter;
      this.route = route;
    }
    area.style.left = box.x + 'px';
    area.style.top = box.y + 'px';
    area.style.width = box.w + 'px';
    area.style.height = Math.max(1, box.h) + 'px';
    this.game?.update(zh, paused || inCenter, stats.wealth.total, factor);
    this.center?.update(stats, todayEarned(stats.wealth, Date.now()), zh, paused);
    if (area.inert !== paused) area.inert = paused;
  }

  destroy() {
    this.game?.destroy();
    this.area?.remove();
    this.area = undefined;
    this.route = undefined;
    this.activeMode = undefined;
    this.game = undefined;
    this.modeEl = undefined;
    this.centerEl = undefined;
    this.center = undefined;
  }
}
