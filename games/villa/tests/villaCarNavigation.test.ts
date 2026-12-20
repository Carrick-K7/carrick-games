import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVillaHome } from '../src/villaHome.js';
import { VillaPetFeeders } from '../src/villaPetFeeders.js';
import { createVillaTerminal, type VillaTerminal, type VillaTerminalSnapshot } from '../src/villaTerminal.js';
import type { VillaCarNavigationDestination, VillaCarNavigationSnapshot } from '../src/villaCarNavigation.js';

// Real terminal, double only its native DOM boundary. No layout engine or game renderer.
class NodeDouble extends EventTarget {
  children: NodeDouble[] = []; parent: NodeDouble | null = null; attrs = new Map<string, string>();
  dataset: Record<string, string> = {}; style = { setProperty() {} }; id = ''; type = ''; lang = '';
  hidden = false; disabled = false; tabIndex = 0; private valueText = '';
  constructor(readonly tag: string, readonly doc: Doc) {
    super(); if (doc.commands && tag === 'button') Object.defineProperty(this, 'commandForElement', { value: null });
  }
  get textContent(): string { return this.valueText + this.children.map(n => n.textContent).join(''); }
  set textContent(s: string) { this.valueText = s; this.children = []; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  hasAttribute(k: string) { return k === 'disabled' ? this.disabled : this.attrs.has(k); }
  removeAttribute(k: string) { this.attrs.delete(k); }
  append(...nodes: NodeDouble[]) { for (const n of nodes) { this.children.push(n); n.parent = this; } }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(n => n !== this); this.parent = null; }
  closest(selector: string) { return selector === '#gameApp' ? this.doc.body : null; }
  all(): NodeDouble[] { return [this, ...this.children.flatMap(n => n.all())]; }
  querySelectorAll(selector: string) { return this.all().filter(n => selector.split(',').includes(n.tag)); }
  getClientRects(): number[] { return this.hidden ? [] : this.parent?.getClientRects() ?? (this === this.doc.body ? [1] : []); }
  focus() { this.doc.activeElement = this; }
  click() {
    if (this.disabled || !this.dispatchEvent(new Event('click', { cancelable: true }))) return;
    const id = this.getAttribute('commandfor');
    if (id) this.doc.body.all().find(n => n.id === id)?.dispatchEvent(Object.assign(new Event('command'), { command: this.getAttribute('command'), source: this }));
  }
}
class Doc {
  body: NodeDouble; activeElement?: NodeDouble;
  constructor(readonly commands: boolean) { this.body = this.createElement('main'); }
  createElement(tag: string) { return new NodeDouble(tag, this); }
}
function fixture(commands = false, legacy = false) {
  const doc = new Doc(commands); vi.stubGlobal('document', doc); vi.stubGlobal('Element', NodeDouble);
  const canvas = doc.createElement('canvas'); doc.body.append(canvas);
  const start = vi.fn<(d: VillaCarNavigationDestination) => boolean | string>(() => true);
  const stop = vi.fn<() => boolean | string>(() => true), park = vi.fn();
  let terminal: VillaTerminal;
  const close = vi.fn(() => { terminal.hide(); canvas.focus(); });
  const noop = () => {};
  terminal = createVillaTerminal(canvas as unknown as HTMLCanvasElement, {
    close, park, light: noop, allLights: noop, time: noop, clockMode: noop, clockMinute: noop, weather: noop,
    automaticFeed: noop, refillFeeders: noop, mealTime: () => true, sensitivity: noop, aimAssist: noop,
    fireplace: noop, aquarium: noop, sound: noop, ...(!legacy ? { startCarNavigation: start, stopCarNavigation: stop } : {}),
  });
  const base: VillaTerminalSnapshot = { home: createVillaHome(), zh: false, dark: false, version: 'fixture', aimAssist: false,
    fireplace: false, aquarium: false, sound: false, petsSheltered: 0, petCount: 0, pets: [], feeders: new VillaPetFeeders(null, null),
    vehicles: ['car', 'pickup', 'suv','roadster','cabriolet'].map(id => ({ id, name: id, zh: id, parked: true, canPark: true, driving: false })),
  };
  const root = terminal.element as unknown as NodeDouble;
  const part = (key: string, value = '') => root.all().find(n => n.dataset[key] === value)!;
  return { base, doc, canvas, root, terminal, part, start, stop, park, close,
    route: (id: string) => part('villaCarRoute', id), tab: (id: string) => part('villaTerminalTab', id),
    nav: part('villaCarNavigation'), status: part('villaCarNavigationStatus'), distance: part('villaCarNavigationDistance'), takeover: part('villaCarTakeover'),
    show: (n?: VillaCarNavigationSnapshot, zh = false) => terminal.show({ ...base, carNavigation: n, zh }, 'vehicles'),
    update: (n?: VillaCarNavigationSnapshot, zh = false) => terminal.update({ ...base, carNavigation: n, zh }),
    key: (key: string, shiftKey = false, repeat = false) => root.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key, shiftKey, repeat })),
  };
}
afterEach(() => vi.unstubAllGlobals());

describe('occupied-car navigation in the real Vehicles page', () => {
  it('keeps five parking rows, labels and actions on foot, without permitting an empty-car trip', () => {
    const f = fixture(); f.base.vehicles[1].parked = false;
    f.terminal.show(f.base); expect(f.doc.activeElement).toBe(f.part('villaTerminalClose'));
    f.tab('vehicles').click(); expect(f.nav.hidden).toBe(true);
    const rows = f.root.all().filter(n => n.dataset.villaVehicle);
    expect(rows.map(n => n.dataset.villaVehicle)).toEqual(['car', 'pickup', 'suv','roadster','cabriolet']);
    expect(rows.map(r => r.children.map(n => n.textContent))).toEqual([
      ['Model S Plaid', 'In its garage bay', 'Park it'], ['F-150 Platinum Plus', 'Out on the estate · can park itself', 'Park it'], ['Cayenne Turbo GT', 'In its garage bay', 'Park it'],
      ['Roadster','In its garage bay','Park it'],['911 Turbo S Cabriolet','In its garage bay','Park it'],
    ]);
    f.part('villaParkAction', 'pickup').click(); expect(f.park.mock.calls).toEqual([['pickup']]);
    for (const vehicle of ['plane', 'scooter', 'racing', 'sofa']) {
      f.update({ vehicle } as VillaCarNavigationSnapshot); f.route('airport').click(); expect(f.nav.hidden).toBe(true);
    }
    expect(f.start).not.toHaveBeenCalled(); expect(f.stop).not.toHaveBeenCalled();
  });

  it('allows snapshots and hosts from before the cabin commands existed', () => {
    const f = fixture(false, true); f.terminal.show(f.base, 'vehicles'); f.show({ vehicle: 'suv' });
    f.route('estate').click(); expect(f.nav.hidden).toBe(true); expect(f.start).not.toHaveBeenCalled();
    expect(f.doc.activeElement).toBe(f.part('villaTerminalClose'));
  });

  for (const vehicle of ['car', 'suv', 'pickup'] as const) it.each([false, true])(`offers exactly three native route actions in the ${vehicle} (Chinese=%s)`, zh => {
    const f = fixture(); f.show({ vehicle }, zh); const choices = f.nav.all().filter(n => n.dataset.villaCarRoute);
    expect(f.nav.hidden).toBe(false); expect(f.tab('vehicles').getAttribute('aria-selected')).toBe('true'); expect(f.terminal.cameraId).toBeNull();
    expect(choices.map(n => n.textContent)).toEqual(zh ? ['庄园兜风', '私人停机坪', '返回车库'] : ['Estate drive', 'Private apron', 'Return to garage']);
    expect(choices.every(n => n.tag === 'button' && n.type === 'button')).toBe(true);
    const h = f.nav.all().find(n => n.id === f.nav.getAttribute('aria-labelledby'))!; expect(h.tag).toBe('h3'); expect(h.textContent).toContain(zh ? '车载导航' : 'Car navigation');
    expect(f.nav.all().find(n => n.id === choices[0].getAttribute('aria-describedby'))?.textContent).toContain(zh ? '自动出发' : 'self-driving');
    expect(f.nav.lang).toBe(zh ? 'zh-CN' : 'en'); expect(f.doc.activeElement).toBe(choices[0]);
    expect(f.takeover.hidden).toBe(true); f.takeover.click(); expect(f.stop).not.toHaveBeenCalled();
    choices[1].click(); expect(f.start.mock.calls).toEqual([['airport']]); expect(f.park).not.toHaveBeenCalled();
    expect(f.close).toHaveBeenCalledTimes(1); expect(f.terminal.visible).toBe(false); expect(f.doc.activeElement).toBe(f.canvas);
  });

  it.each([false, true])('commits once with click fallback or native commands, even during reentry or a slow close (invokers=%s)', commands => {
    const f = fixture(commands); f.terminal.show({ ...f.base, carNavigation: { vehicle: 'car' } });
    f.route('garage').click(); expect(f.start).not.toHaveBeenCalled(); // Cameras, not Vehicles.
    f.tab('vehicles').click(); const route = f.route('garage');
    expect(route.getAttribute('commandfor')).toBe(commands ? f.nav.id : null);
    // Authored command has to come from its own button, not a stale or different invoker.
    f.nav.dispatchEvent(Object.assign(new Event('command'), { command: '--villa-car-garage', source: f.route('estate') }));
    expect(f.start).not.toHaveBeenCalled();
    f.start.mockImplementationOnce(() => { route.click(); return true; }); f.close.mockImplementationOnce(() => {});
    route.click(); route.click(); f.route('airport').click(); expect(f.start.mock.calls).toEqual([['garage']]); expect(f.close).toHaveBeenCalledTimes(1);
    f.terminal.hide(); route.click(); f.show({ vehicle: 'pickup' }); route.click(); expect(f.start.mock.calls).toEqual([['garage'], ['garage']]);
    f.show({ vehicle: 'car' }); f.terminal.destroy(); f.update({ vehicle: 'car' }); route.click();
    expect(f.terminal.visible).toBe(false); expect(f.start).toHaveBeenCalledTimes(2);
  });

  it('shows the actual destination while yielding and keeps the current trip after a rejected replacement', () => {
    const f = fixture(true), active = { vehicle: 'suv', phase: 'driving', destination: 'airport', remainingMetres: 1244 } as const;
    f.show(active); expect(f.doc.activeElement).toBe(f.takeover); expect(f.takeover.hidden).toBe(false);
    expect(f.status.getAttribute('role')).toBe('status'); expect(f.status.textContent).toContain('Self-driving · Private apron');
    expect(f.distance.textContent).toBe('1.2 km left'); expect(f.status.all()).not.toContain(f.distance);
    f.update({ ...active, phase: 'yielding', remainingMetres: 84 }); expect(f.distance.textContent).toBe('84 m left');
    expect(f.status.textContent).toContain('Yielding · Private apron');
    expect(f.route('airport').getAttribute('aria-current')).toBe('true'); expect(f.route('airport').getAttribute('aria-disabled')).toBe('true');
    f.route('airport').click(); expect(f.start).not.toHaveBeenCalled();
    const reason = 'No safe turn here: <crossing>.'; f.start.mockReturnValueOnce(reason); f.route('garage').click();
    f.update({ ...active, phase: 'yielding', remainingMetres: 83 });
    expect(f.status.textContent).toContain(reason); expect(f.status.textContent).toContain('Yielding · Private apron');
    expect(f.close).not.toHaveBeenCalled(); expect(f.takeover.hidden).toBe(false);
    f.route('garage').click(); expect(f.start.mock.calls).toEqual([['garage'], ['garage']]); expect(f.close).toHaveBeenCalledTimes(1);
    f.show(active, true); expect(f.status.textContent).toContain('自动驾驶中 · 私人停机坪'); expect(f.status.textContent).not.toContain(reason);
    expect(f.distance.textContent).toBe('剩余 1.2 公里'); f.stop.mockReturnValueOnce(false); f.takeover.click();
    expect(f.status.textContent).toContain('暂时无法接管'); expect(f.terminal.visible).toBe(true);
    f.takeover.click(); f.takeover.click(); expect(f.stop).toHaveBeenCalledTimes(2); expect(f.terminal.visible).toBe(false);
  });

  it('reports arrival, interruption or a refusal without inventing travel; focus survives a disappearing seat', () => {
    const f = fixture(); f.show({ vehicle: 'pickup', phase: 'yielding', destination: 'garage', remainingMetres: NaN }, true);
    expect(f.status.textContent).toContain('正在让行'); expect(f.distance.textContent).toBe('');
    f.update({ vehicle: 'pickup', phase: 'arrived', destination: 'garage', remainingMetres: 0 }, true);
    expect(f.status.textContent).toBe('已到达车库'); expect(f.distance.textContent).toBe('');
    expect(f.takeover.hidden).toBe(true); expect(f.doc.activeElement).toBe(f.route('estate')); expect(f.route('garage').getAttribute('aria-disabled')).toBeNull();
    f.update({ vehicle: 'pickup', phase: 'arrived', destination: 'estate' }); expect(f.status.textContent).toBe('Estate drive complete');
    f.update({ vehicle: 'pickup', phase: 'arrived', destination: 'airport' }, true); expect(f.status.textContent).toBe('已到站 · 私人停机坪');
    f.update({ vehicle: 'pickup', phase: 'failed', reason: 'lost' }, true); expect(f.status.textContent).toBe('已偏离路线，自动驾驶已停止');
    f.update({ vehicle: 'pickup', phase: 'failed', reason: 'blocked', destination: 'airport' }); expect(f.status.textContent).toContain('route blocked');
    f.start.mockReturnValueOnce(false); f.route('estate').click(); expect(f.status.textContent).toContain('Cannot start this route from here.');
    expect(f.terminal.visible).toBe(true); f.update(undefined); expect(f.nav.hidden).toBe(true); expect(f.doc.activeElement).toBe(f.tab('vehicles'));
    f.route('estate').click(); expect(f.start).toHaveBeenCalledTimes(1); expect(f.close).not.toHaveBeenCalled();
  });

  it('stays inside the terminal Tab ring and uses its Escape/P dismissal without starting a route', () => {
    const f = fixture(); f.show({ vehicle: 'car' });
    const close = f.part('villaTerminalClose'); close.focus(); f.key('Tab', true); expect(f.doc.activeElement).toBe(f.route('garage'));
    f.key('Tab'); expect(f.doc.activeElement).toBe(close);
    f.key('p', false, true); expect(f.terminal.visible).toBe(true); f.key('P'); expect(f.terminal.visible).toBe(false);
    f.show({ vehicle: 'car' }); f.key('Escape'); expect(f.terminal.visible).toBe(false); expect(f.doc.activeElement).toBe(f.canvas);
    expect(f.start).not.toHaveBeenCalled(); expect(f.stop).not.toHaveBeenCalled();
  });
});
