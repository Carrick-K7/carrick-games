import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enterVilla } from '../src/villaArrival.js';

const base = '/villa/releases/1.73.3/' + 'a'.repeat(40) + '/';
const own = (path: string) => base + path;
const stone = 'assets/atelier/quarry-grain.webp';
const light = 'assets/atelier/night.webp';
const courtyard = () => undefined;
const opened: Stage[] = [];
let ready: Promise<void>, unveil: () => void, software: boolean, failed: boolean;
let page: EventTarget;

class Stage {
  lowSpec = software;
  dispose = vi.fn();
  openingField = vi.fn();
  openingSurfaces = vi.fn(() => ready);
  constructor(readonly url: typeof own, readonly changed: () => void) {
    if (failed) throw Error('context unavailable');
    opened.push(this);
    expect(url(stone)).toBe(own(stone));
  }
}
vi.mock('../src/villaScene.js', () => ({
  get VillaScene() { return Stage; },
}));

beforeEach(() => {
  software = false;
  failed = false;
  page = new EventTarget();
  vi.useFakeTimers();
  vi.stubGlobal('location', { origin: 'https://villa.test' });
  vi.stubGlobal('window', Object.assign(page, { setTimeout, clearTimeout }));
  ready = new Promise<void>(resolve => { unveil = resolve; });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  opened.length = 0;
});

describe('Villa opening and ownership of the first view', () => {
  it('waits for the actual finishes, hands off once and uses the live asset resolver afterwards', async () => {
    const asset = vi.fn(own), changed = vi.fn(), mount = vi.fn();
    const launch = enterVilla(base, courtyard, take => {
      mount();
      expect(take(asset, changed)).toBe(opened[0]);
      expect(take(asset, changed)).toBeNull();
    });
    expect(opened).toHaveLength(1);
    expect(opened[0].url(light)).toBe(own(light));
    opened[0].changed();
    expect(changed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(mount).not.toHaveBeenCalled();
    unveil();
    await launch;
    expect(asset.mock.calls).toEqual([[stone], [light]]);
    expect(opened[0].url('assets/next.webp')).toBe(own('assets/next.webp'));
    expect(asset).toHaveBeenLastCalledWith('assets/next.webp');
    opened[0].changed();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(opened[0].dispose).not.toHaveBeenCalled();
    expect(mount).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('decodes the local sample only for hardware and never extends the deadline',async () => {
    const start=vi.fn();
    vi.stubGlobal('Image', class {
      set src(value:string){start(value);}
      decode(){return new Promise<void>(()=>{});}
    });
    const mount=vi.fn(take => take(own,vi.fn()));
    const launch=enterVilla(base,courtyard,mount);
    expect(start).toHaveBeenCalledOnce();
    unveil();
    await vi.advanceTimersByTimeAsync(2400);
    await launch;
    expect(mount).toHaveBeenCalledOnce();
    expect(opened[0].openingField).toHaveBeenCalledOnce();
    software = true;
    await enterVilla(base,courtyard,mount);
    expect(opened[1].openingField).not.toHaveBeenCalled();
    expect(start).toHaveBeenCalledOnce();
  });

  it('does not delay software GL or retry a missing context', async () => {
    software = true;
    const launch = enterVilla(base, courtyard, take => expect(take(own, vi.fn())).toBe(opened[0]));
    expect(opened[0].openingSurfaces).not.toHaveBeenCalled();
    await launch;
    failed = true;
    const absent = vi.fn();
    await enterVilla(base, courtyard, take => absent(take(own, vi.fn())));
    expect(absent).toHaveBeenCalledWith(null);
    expect(opened).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not block a slow channel or take away a live scene when its texture arrives late', async () => {
    const mount = vi.fn();
    const launch = enterVilla(base, courtyard, take => mount(take(own, vi.fn())));
    await vi.advanceTimersByTimeAsync(2399);
    expect(mount).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await launch;
    expect(mount).toHaveBeenCalledWith(opened[0]);
    unveil();
    await vi.advanceTimersByTimeAsync(500);
    expect(mount).toHaveBeenCalledTimes(1);
    expect(opened[0].dispose).not.toHaveBeenCalled();
  });

  it('does not share a single outstanding URL across release versions', async () => {
    const resolver = (path: string) => path === light ? '/villa/another/' + path : own(path);
    const launch = enterVilla(base, courtyard, take => {
      const view = take(resolver, vi.fn());
      expect(opened).toHaveLength(2);
      expect(view).toBe(opened[1]);
    });
    expect(opened[0].url(light)).toBe(own(light));
    unveil();
    await launch;
    expect(opened[0].dispose).toHaveBeenCalledOnce();
    expect(opened[1].dispose).not.toHaveBeenCalled();
  });

  it('releases an unclaimed view on real navigation but not a page-cache transition', async () => {
    const mount = vi.fn();
    const launch = enterVilla(base, courtyard, mount);
    page.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }));
    await vi.advanceTimersByTimeAsync(80);
    expect(opened[0].dispose).not.toHaveBeenCalled();
    page.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: false }));
    await launch;
    expect(mount).not.toHaveBeenCalled();
    expect(opened[0].dispose).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up if the host cannot finish mounting after an asset failure', async () => {
    ready = Promise.reject(Error('quarry'));
    await expect(enterVilla(base, courtyard, () => { throw Error('host'); })).rejects.toThrow('host');
    expect(opened[0].dispose).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
