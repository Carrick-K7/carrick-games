import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameHost, GameViewport } from '@carrick/game-sdk/game';
import { parseGameMeta } from '@carrick/game-sdk/catalog';
import { GachaGame } from '../src/gacha';
import { GachaSfx } from '../src/gachaAudio';
import { GachaNavigationHud, type NavAction } from '../src/gachaProgress';
import { FortuneSurface } from '../src/fortuneSurface';
import { FortuneRound } from '../src/fortuneGamesModel';
import { TICKETS, checkIn } from '../src/fortuneLedger';
import { GACHA_STATS_STORAGE_KEY, defaultGachaStats, writeGachaStats } from '../src/gachaStorage';
import metadata from '../game.json';

// Exercise the real BaseGame, input, reel, callbacks and persistence. The browser
// suite handles DOM markup, focus and CSS hit targets.
function context() {
  const gradient = { addColorStop: vi.fn() };
  return new Proxy<Record<string, unknown>>({
    globalAlpha: 1,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    measureText: (text: string) => ({ width: text.length * 7 }),
  }, {
    get(target, key: string) { return target[key] ??= vi.fn(); },
  }) as unknown as CanvasRenderingContext2D;
}

class Canvas extends EventTarget {
  width = 0;
  height = 0;
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  readonly ctx = context();
  getContext() { return this.ctx; }
  getBoundingClientRect() {
    return {
      left: parseFloat(this.style.left), top: parseFloat(this.style.top),
      width: parseFloat(this.style.width), height: parseFloat(this.style.height),
    };
  }
}

class Key extends Event {
  constructor(type: string, options: KeyboardEventInit) {
    super(type, { bubbles: true });
    Object.assign(this, options);
  }
}

class Mouse extends Event {}
class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

const viewport = (width: number, height: number, dpr = 1): GameViewport => ({
  width, height, dpr, safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
});
let clock: number;
let now: number;
const games = new Set<GachaGame>();
beforeEach(() => {
  clock = 1000;
  now = new Date(2026, 11, 31, 23, 59, 59).getTime();
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  vi.stubGlobal('window', Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 }));
  vi.stubGlobal('document', { createElement: () => new Canvas(), documentElement: { getAttribute: () => null } });
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('KeyboardEvent', Key);
  vi.stubGlobal('MouseEvent', Mouse);
  vi.stubGlobal('localStorage', new MemoryStorage());
  vi.stubGlobal('Path2D', class {});
});
afterEach(() => {
  for (const game of games) game.destroy();
  games.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function mockWords(...words: number[]) {
  const read = vi.fn((buffer: Uint32Array) => {
    buffer[0] = words.shift() ?? 0;
    return buffer;
  });
  vi.stubGlobal('crypto', { getRandomValues: read });
  return read;
}

function fixture() {
  const canvas = new Canvas();
  let zh = false;
  const host: GameHost = {
    canvas: canvas as unknown as HTMLCanvasElement, logicalWidth: 640, logicalHeight: 480,
    isDarkTheme: () => true, isZhLang: () => zh, isPixelMode: () => false,
    getRecord: () => null, reportScore: vi.fn(), requestShellRender: vi.fn(),
    assetUrl: vi.fn(path => '/fortune/releases/1.0.0/' + 'a'.repeat(40) + '/' + path),
  };
  let hud: { screen: string; zh: boolean; paused: boolean; navigate(action: NavAction): void; prize?: number };
  let panel: {
    box: Parameters<FortuneSurface['update']>[1];
    route: Parameters<FortuneSurface['update']>[2];
    settle: Parameters<FortuneSurface['update']>[6];
    paused: boolean;
  };
  vi.spyOn(GachaNavigationHud.prototype, 'update').mockImplementation(
    (_canvas, screen, _stats, zh, paused, navigate, prize) => { hud = { screen, zh, paused, navigate, prize }; },
  );
  vi.spyOn(FortuneSurface.prototype, 'update').mockImplementation(
    (_canvas, box, route, _stats, _zh, paused, settle) => { panel = { box, route, paused, settle }; },
  );
  const game = new GachaGame(host);
  games.add(game);
  game.start();
  return {
    game, canvas, host,
    hud: () => hud,
    panel: () => panel,
    locale: (next: boolean) => { zh = next; game.renderFrame(); },
  };
}

const key = (game: GachaGame, key: string, options: KeyboardEventInit = {}) =>
  game.handleInput(new Key('keydown', { key, ...options }) as KeyboardEvent);
const internals = (game: GachaGame) => game as unknown as {
  unlockT: number; roll: unknown; animMode: unknown; isNewItem: boolean;
  surface: FortuneSurface; sfx: GachaSfx; loop(now: number): void;
};
function finish(game: GachaGame, canvas: Canvas) {
  for (let step = 0; step < 160 && canvas.dataset.gachaScreen !== 'result'; step++) game.update(.05);
  expect(canvas.dataset.gachaScreen).toBe('result');
  game.renderFrame();
}

describe('Carrick Fortune controls', () => {
  it('fits the case and unscaled panel inside safe areas without preparing or charging again', () => {
    const f = fixture();
    const prepared = f.canvas.dataset.gamePrepareCount;
    expect(prepared).toBe('1');
    key(f.game, ' ');
    key(f.game, ' ');
    const stats = structuredClone(f.game.stats);
    const roll = internals(f.game).roll;
    for (const v of [
      viewport(320, 568), viewport(390, 844, 3), viewport(844, 390, 2), viewport(1280, 720),
      viewport(667, 240, 2), viewport(390, 240), viewport(320, 240),
      { ...viewport(390, 844, 2), safeArea: { top: 47, right: 0, bottom: 34, left: 20 } },
    ]) {
      f.game.setViewport(v);
      const { left, right, top, bottom } = v.safeArea;
      const header = v.width < 650 || v.height < 450 ? 64 : 80;
      const box = f.panel().box;
      expect(box).toEqual({
        x: left, y: top + header,
        w: v.width - left - right, h: v.height - top - bottom - header,
      });
      const rect = f.canvas.getBoundingClientRect();
      expect(rect.width / rect.height).toBeCloseTo(v.height > v.width ? .8 : 4 / 3, 2);
      // The canvas is centered after rounding its logical dimensions to integers.
      expect(rect.left).toBeGreaterThanOrEqual(box.x - .5);
      expect(rect.top).toBeGreaterThanOrEqual(box.y - .5);
      expect(rect.left + rect.width).toBeLessThanOrEqual(v.width - right + .5);
      expect(rect.top + rect.height).toBeLessThanOrEqual(v.height - bottom + .5);
      expect(f.canvas.width).toBeGreaterThanOrEqual(Math.floor(rect.width));
      expect(f.game.stats).toEqual(stats);
      expect(internals(f.game).roll).toBe(roll);
      expect(f.hud().screen).toBe('unlock');
      expect(f.canvas.dataset.gamePrepareCount).toBe(prepared);
    }
    finish(f.game, f.canvas);
    expect(f.game.stats).toEqual(stats);
  });

  it.each([
    [0, 'milspec', 'quartz', 5], [5500, 'restricted', 'topaz', 50],
    [9000, 'classified', 'tanzanite', 75], [9900, 'covert', 'ruby', 160],
    [9999, 'rarespecial', 'sunburst', 3_000],
  ] as const)('charges a single case ticket at the %s grade boundary', (roll, tier, itemId, amount) => {
    const f = fixture();
    const save = vi.spyOn(localStorage, 'setItem');
    const random = mockWords(roll, 0);
    const { navigate } = f.hud();
    navigate('case');
    expect(f.hud().screen).toBe('vault');
    expect(random).not.toHaveBeenCalled();
    expect(f.game.stats.wealth.total).toBe(1000);
    navigate('open');
    navigate('open');
    expect(f.canvas.dataset.gachaTier).toBe(tier);
    expect(f.hud()).toMatchObject({ screen: 'unlock', prize: amount });
    expect(f.game.stats.tierCounts[tier]).toBe(1);
    expect(f.game.stats.totalPulls).toBe(1);
    expect(f.game.stats.history).toEqual([{ itemId, tierId: tier, at: now }]);
    expect(f.game.stats.wealth).toMatchObject({
      total: 950 + amount, today: amount - 50, earned: { case: amount }, spent: { case: 50 },
      history: [{ mode: 'case', itemId, amount, cost: 50, at: now }],
    });
    const committed = structuredClone(f.game.stats);
    navigate('case');
    navigate('daily');
    navigate('stats');
    expect(f.hud().screen).toBe('unlock');
    f.game.update(1.1);
    f.game.renderFrame();
    const mode = internals(f.game).animMode;
    navigate('stats');
    for (const k of ['1', '2', '3', ' ', 's']) key(f.game, k);
    expect(internals(f.game).animMode).toBe(mode);
    expect(f.hud().screen).toBe('opening');
    finish(f.game, f.canvas);
    expect(f.hud()).toMatchObject({ screen: 'result', prize: amount });
    expect(f.game.stats).toEqual(committed);
    expect(random).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenCalledExactlyOnceWith(GACHA_STATS_STORAGE_KEY, JSON.stringify(committed));
  });

  it('retains an interrupted reveal and records a repeated gem as a second paid opening', () => {
    const f = fixture();
    mockWords(0);
    key(f.game, '1');
    key(f.game, ' ');
    expect(internals(f.game).isNewItem).toBe(true);
    f.hud().navigate('wealth');
    expect(f.panel().route).toBe('wealth');
    f.hud().navigate('back');
    key(f.game, 's');
    expect(f.panel().route).toBe('stats');
    f.hud().navigate('back');
    expect(f.game.stats.wealth.total).toBe(955);
    key(f.game, ' ');
    key(f.game, ' ');
    finish(f.game, f.canvas);
    expect(internals(f.game).isNewItem).toBe(false);
    expect(f.game.stats.wealth.total).toBe(910);
    expect(f.game.stats.wealth.rounds.case).toBe(2);
    expect(f.game.stats.itemCounts.quartz).toBe(2);
    const saved = JSON.parse(localStorage.getItem(GACHA_STATS_STORAGE_KEY)!);
    expect(saved).toEqual(f.game.stats);
    f.game.restart();
    expect(f.game.stats).toEqual(saved);
    expect(f.hud().screen).toBe('menu');
  });

  it('ignores blank canvas clicks, touches, held keys, native controls and modified shortcuts', () => {
    const f = fixture();
    const random = mockWords(0);
    const clickBlank = () => {
      f.canvas.dispatchEvent(Object.assign(new Mouse('mousedown'), { clientX: 320, clientY: 240 }));
      f.canvas.dispatchEvent(Object.assign(new Event('touchstart'), { touches: [{ clientX: 320, clientY: 240 }] }));
    };
    clickBlank();
    key(f.game, ' ', { repeat: true });
    key(f.game, '1', { ctrlKey: true });
    key(f.game, ' ', { metaKey: true });
    key(f.game, '1', { altKey: true });
    vi.spyOn(GachaNavigationHud.prototype, 'ownsTarget').mockReturnValueOnce(true);
    key(f.game, ' ');
    f.game.handleInput(new Key('keyup', { key: ' ' }) as KeyboardEvent);
    expect(random).not.toHaveBeenCalled();
    expect(f.game.stats).toEqual(defaultGachaStats());
    key(f.game, ' ');
    clickBlank();
    key(f.game, ' ', { repeat: true });
    expect(random).not.toHaveBeenCalled();
    expect(f.hud().screen).toBe('vault');
    key(f.game, 'Enter');
    finish(f.game, f.canvas);
    clickBlank();
    expect(f.hud().screen).toBe('result');
    expect(f.game.stats.totalPulls).toBe(1);
  });

  it('requires an affordable ticket on the native and keyboard entry paths', () => {
    localStorage.setItem(GACHA_STATS_STORAGE_KEY, JSON.stringify({ wealth: { total: 19 } }));
    const f = fixture();
    const random = mockWords(0);
    const initial = structuredClone(f.game.stats);
    for (const mode of ['case', 'scratch', 'dice'] as const) f.hud().navigate(mode);
    for (const k of ['1', '2', '3', ' ']) key(f.game, k);
    expect(f.hud().screen).toBe('menu');
    expect(random).not.toHaveBeenCalled();
    expect(f.game.stats).toEqual(initial);
    f.hud().navigate('daily');
    f.hud().navigate('case');
    f.hud().navigate('open');
    expect(f.game.stats.wealth.total).toBe(19 + 2_000 - TICKETS.case + 5);
    expect(f.game.stats.totalPulls).toBe(1);
  });

  it('only grants a manual daily claim on the active home screen and never resets with Shift+R', () => {
    const f = fixture();
    const save = vi.spyOn(localStorage, 'setItem');
    const { navigate } = f.hud();
    f.game.setPresentationPaused(true);
    navigate('daily');
    navigate('case');
    navigate('dice');
    expect(f.hud()).toMatchObject({ screen: 'menu', paused: true });
    f.game.setPresentationPaused(false);
    navigate('daily');
    navigate('daily');
    key(f.game, 'R', { shiftKey: true });
    expect(f.game.stats.wealth.total).toBe(3_000);
    expect(save).toHaveBeenCalledOnce();
    f.game.restart();
    navigate('daily');
    navigate('wealth');
    now += 1_000;
    f.game.renderFrame();
    navigate('daily');
    expect(f.game.stats.wealth.total).toBe(3_000);
    navigate('back');
    navigate('daily');
    expect(f.game.stats.wealth).toMatchObject({ total: 5_000, today: 2_000, checkIns: 2 });
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('refreshes the daily lock and balance after another tab saves, ignoring unrelated games', () => {
    const f = fixture();
    const other = defaultGachaStats();
    checkIn(other, now);
    writeGachaStats(other);
    window.dispatchEvent(Object.assign(new Event('storage'), { key: 'unrelated' }));
    expect(f.game.stats.wealth.total).toBe(1_000);
    window.dispatchEvent(Object.assign(new Event('storage'), { key: GACHA_STATS_STORAGE_KEY }));
    expect(f.game.stats).toEqual(other);
    f.hud().navigate('daily');
    expect(f.game.stats).toEqual(other);
    const destroyHud = vi.spyOn(GachaNavigationHud.prototype, 'destroy');
    const destroySurface = vi.spyOn(FortuneSurface.prototype, 'destroy');
    f.game.destroy();
    games.delete(f.game);
    expect(destroyHud).toHaveBeenCalledOnce();
    expect(destroySurface).toHaveBeenCalledOnce();
    localStorage.removeItem(GACHA_STATS_STORAGE_KEY);
    window.dispatchEvent(Object.assign(new Event('storage'), { key: GACHA_STATS_STORAGE_KEY }));
    expect(f.game.stats).toEqual(other);
  });

  it.each(['scratch', 'dice'] as const)('settles the %s ticket only once, and only on its own active screen', mode => {
    const f = fixture();
    key(f.game, mode === 'scratch' ? '2' : '3');
    expect(f.panel().route).toBe(mode);
    const { settle } = f.panel();
    const other = mode === 'scratch' ? 'dice' : 'scratch';
    expect(settle(other, 100)).toBe(false);
    f.game.setPresentationPaused(true);
    expect(settle(mode, 100)).toBe(false);
    f.game.setPresentationPaused(false);
    key(f.game, 'c');
    expect(f.panel().route).toBe('wealth');
    expect(settle(mode, 100)).toBe(false);
    key(f.game, 'Escape');
    expect(f.panel().route).toBe(mode);
    expect(f.game.stats).toEqual(defaultGachaStats());
    const round = new FortuneRound(mode, () => 0);
    const submit = () => round.settle(gross => settle(mode, gross), mode === 'dice' ? 'high' : undefined);
    expect(submit()).toBe(true);
    expect(submit()).toBe(false);
    expect(f.game.stats.wealth.total).toBe(1_000 - TICKETS[mode]);
    expect(f.game.stats.wealth.rounds[mode]).toBe(1);
    expect(f.game.stats.wealth.history).toHaveLength(1);
    expect(f.game.stats.totalPulls).toBe(0);
    expect(JSON.parse(localStorage.getItem(GACHA_STATS_STORAGE_KEY)!)).toEqual(f.game.stats);
    f.hud().navigate('back');
    expect(settle(mode, 100)).toBe(false);
  });

  it('forwards language, supports keyboard navigation, and clears no data on return', () => {
    const f = fixture();
    expect(f.hud().zh).toBe(false);
    f.locale(true);
    expect(f.hud().zh).toBe(true);
    const browse = vi.spyOn(internals(f.game).surface, 'browse');
    key(f.game, 'C');
    expect(f.hud().screen).toBe('wealth');
    key(f.game, 'ArrowRight');
    expect(browse).toHaveBeenLastCalledWith(1);
    key(f.game, 'ArrowLeft');
    expect(browse).toHaveBeenLastCalledWith(-1);
    key(f.game, 'R');
    expect(f.hud().screen).toBe('menu');
    key(f.game, 'S');
    expect(f.hud().screen).toBe('stats');
    key(f.game, 'Escape');
    expect(f.hud().screen).toBe('menu');
    expect(f.game.stats).toEqual(defaultGachaStats());
  });

  it('mutes the active reel on pause or M and resumes it only when sound is enabled', () => {
    const audioBase = vi.spyOn(GachaSfx.prototype, 'setAssetUrl');
    const f = fixture();
    expect(audioBase).toHaveBeenCalledExactlyOnceWith(f.host.assetUrl);
    key(f.game, ' ');
    key(f.game, ' ');
    f.game.update(1.1);
    f.game.renderFrame();
    const { sfx } = internals(f.game);
    const stop = vi.spyOn(sfx, 'spinStop');
    const start = vi.spyOn(sfx, 'spinStart');
    f.game.setPresentationPaused(true);
    expect(stop).toHaveBeenCalledOnce();
    key(f.game, 'm');
    expect(sfx.enabled).toBe(true);
    f.game.setPresentationPaused(false);
    expect(start).toHaveBeenCalledOnce();
    key(f.game, 'M');
    expect(sfx.enabled).toBe(false);
    expect(stop).toHaveBeenCalledTimes(2);
    f.game.setPresentationPaused(true);
    f.game.setPresentationPaused(false);
    expect(start).toHaveBeenCalledOnce();
    key(f.game, 'm');
    expect(start).toHaveBeenCalledTimes(2);
    f.hud().navigate('wealth');
    expect(stop).toHaveBeenCalledTimes(4);
    expect(f.game.stats.totalPulls).toBe(1);
  });

  it('pauses simulation and callback input without restarting or resuming a stopped game', () => {
    const f = fixture();
    key(f.game, ' ');
    key(f.game, ' ');
    const prepared = f.canvas.dataset.gamePrepareCount;
    f.game.setPresentationPaused(true);
    const unlock = internals(f.game).unlockT;
    clock += 10_000;
    internals(f.game).loop(clock);
    expect(internals(f.game).unlockT).toBe(unlock);
    expect(f.hud().paused).toBe(true);
    expect(f.panel().paused).toBe(true);
    f.hud().navigate('wealth');
    f.hud().navigate('back');
    for (const k of [' ', 'c', 's', 'r', 'Escape']) key(f.game, k);
    expect(f.hud().screen).toBe('unlock');
    expect(f.canvas.dataset.gamePresentation).toBe('paused');
    expect(f.game.stats.totalPulls).toBe(1);
    f.game.setPresentationPaused(false);
    clock += 16;
    internals(f.game).loop(clock);
    expect(internals(f.game).unlockT).toBeCloseTo(unlock + .016);
    expect(f.canvas.dataset.gamePrepareCount).toBe(prepared);
    expect(f.hud().paused).toBe(false);
    f.game.stop();
    const stopped = internals(f.game).unlockT;
    f.game.setPresentationPaused(true);
    f.game.setPresentationPaused(false);
    clock += 1_000;
    internals(f.game).loop(clock);
    expect(internals(f.game).unlockT).toBe(stopped);
    expect(f.canvas.dataset.gamePrepareCount).toBe(prepared);
  });

  it('documents the current shortcuts in both languages without a reset shortcut', () => {
    const meta = parseGameMeta(metadata);
    expect(meta.name).toBe('Carrick Fortune');
    expect(meta.nameZh).toBe('Carrick Fortune');
    const sections = meta.controls.sections ?? [];
    const keys = [...(meta.controls.keyboard ?? []), ...sections.flatMap(section => section.keyboard ?? [])]
      .flatMap(row => row.keys);
    expect(keys).toEqual(expect.arrayContaining(['Space', '1', '2', '3', 'C', 'S', 'M', 'Escape', 'R', '←', '→']));
    expect(keys).not.toContain('Shift');
    const tickets = sections.find(section => section.id === 'tickets')?.notes ?? [];
    for (const cost of Object.values(TICKETS)) {
      expect(tickets.some(note => note.text.includes('$' + cost) && note.textZh.includes('$' + cost))).toBe(true);
    }
    for (const language of ['text', 'textZh'] as const) {
      const rules = tickets.map(note => note[language]).join(' ');
      expect(rules).not.toMatch(/平均|average|模拟美元|simulated USD/i);
      for (const odds of ['0.01%', '49.5%', '15/36']) {
        const value = language === 'text' && odds === '15/36' ? '15 of 36' : odds;
        expect(rules).toContain(value);
      }
    }
    for (const section of sections) {
      expect(section.title).toBeTruthy();
      expect(section.titleZh).toBeTruthy();
      for (const note of section.notes ?? []) {
        expect(['all', 'keyboard', 'touch']).toContain(note.audience);
        if (note.audience !== 'keyboard') expect(note.text + note.textZh).not.toMatch(/Shift\+R|Escape|F11|\b[EQPSM]\b|mouse/i);
      }
    }
  });
});
