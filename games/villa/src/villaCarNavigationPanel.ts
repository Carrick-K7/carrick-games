import { isVillaRoadVehicle, VILLA_ROAD_SPECS } from './villaFleet.js';
import {
  VILLA_CAR_NAVIGATION_DESTINATIONS, villaCarNavigationActive, villaCarNavigationLabel, villaCarNavigationStatus,
  type VillaCarNavigationActions, type VillaCarNavigationDestination, type VillaCarNavigationSnapshot,
} from './villaCarNavigation.js';

type Action = VillaCarNavigationDestination | 'takeover';
function append<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, className = '') {
  const node = document.createElement(tag); node.className = className; parent.append(node); return node;
}
function text(node: HTMLElement, value: string) { if (node.textContent !== value) node.textContent = value; }
function visible(node: HTMLElement, show: boolean) { if (node.hidden === show) node.hidden = !show; }
function remaining(nav: VillaCarNavigationSnapshot, zh: boolean) {
  const m = nav.remainingMetres;
  if (!villaCarNavigationActive(nav) || m === undefined || !Number.isFinite(m) || m < 0) return '';
  if (m >= 1000) return zh ? `剩余 ${(m / 1000).toFixed(1)} 公里` : `${(m / 1000).toFixed(1)} km left`;
  return zh ? `剩余 ${Math.round(m)} 米` : `${Math.round(m)} m left`;
}

/** Contextual section in Vehicles, in the existing terminal focus/scroll scope. */
export function createVillaCarNavigationPanel(page: HTMLElement, tab: HTMLButtonElement, actions: VillaCarNavigationActions & { close(): void }, isOpen: () => boolean) {
  const section = append(page, 'section', 'vt-car-nav'); section.hidden = true;
  section.id = `${page.id}-navigation`; section.dataset.villaCarNavigation = '';
  const head = append(section, 'div', 'vt-car-head');
  const heading = append(head, 'h3'); heading.id = `${section.id}-heading`; section.setAttribute('aria-labelledby', heading.id);
  const status = append(section, 'div', 'vt-car-status'); status.id = `${section.id}-status`; status.dataset.villaCarNavigationStatus = ''; status.setAttribute('role', 'status');
  const summary = append(status, 'p'), refusal = append(status, 'p', 'vt-car-refusal');
  // Do not announce every metre as a change to the trip status.
  const distance = append(head, 'span', 'vt-car-distance'); distance.dataset.villaCarNavigationDistance = '';
  const hint = append(section, 'p', 'vt-car-hint'); hint.id = `${section.id}-hint`; section.setAttribute('aria-describedby', hint.id);
  let nav: VillaCarNavigationSnapshot | undefined, zh = false, busy = false, committed = false;

  function activate(action: Action) {
    // Native keyboard, touch and AT activation share this path. A stale click on a hidden
    // page/seat, a repeat on the current route or a second click during close is a no-op.
    if (!isOpen() || section.hidden || !nav || busy || committed) return;
    const active = villaCarNavigationActive(nav);
    if (action === 'takeover' ? !active : active && nav.destination === action) return;
    busy = true;
    try {
      const result = action === 'takeover' ? actions.stopCarNavigation?.() : actions.startCarNavigation?.(action);
      if (!isOpen()) return;
      if (result === true) { committed = true; actions.close(); }
      else text(refusal, typeof result === 'string' && result.trim() ? result : action === 'takeover'
        ? (zh ? '暂时无法接管驾驶。' : 'Cannot take over right now.')
        : (zh ? '当前位置无法启动这条路线。' : 'Cannot start this route from here.'));
    } finally { busy = false; }
  }

  // Native invokers send one non-bubbling command to this particular section. Older
  // WebViews use the same action via native click instead, never both (no polyfill).
  const commands = new Map<string, { source: HTMLButtonElement; action: Action }>();
  section.addEventListener('command', event => {
    const e = event as Event & { command: string; source: EventTarget | null };
    const entry = commands.get(e.command);
    if (entry && entry.source === e.source && !e.defaultPrevented) activate(entry.action);
  });
  function button(parent: HTMLElement, action: Action) {
    const b = append(parent, 'button'); b.type = 'button';
    if ('commandForElement' in b) {
      const command = `--villa-car-${action}`; commands.set(command, { source: b, action });
      b.setAttribute('commandfor', section.id); b.setAttribute('command', command);
    } else b.addEventListener('click', e => { if (!e.defaultPrevented) activate(action); });
    return b;
  }
  const takeover = button(section, 'takeover'); takeover.dataset.villaCarTakeover = ''; takeover.setAttribute('aria-describedby', status.id);
  const routes = append(section, 'div', 'vt-car-routes');
  const choices = VILLA_CAR_NAVIGATION_DESTINATIONS.map(id => {
    const b = button(routes, id); b.dataset.villaCarRoute = id; b.setAttribute('aria-describedby', hint.id); return { id, b };
  });
  // Keep the original three parking rows and their explanation independent of passenger trips.
  const parkingHeading = append(page, 'h3', 'vt-park-heading'); parkingHeading.hidden = true;

  return {
    beginVisit() { committed = false; text(refusal, ''); },
    focusPrimary() {
      if (!nav) return false;
      (villaCarNavigationActive(nav) ? takeover : choices[0]!.b).focus(); return true;
    },
    update(snapshot: VillaCarNavigationSnapshot | null | undefined, language: boolean) {
      const next = snapshot && isVillaRoadVehicle(snapshot.vehicle) && actions.startCarNavigation && actions.stopCarNavigation ? snapshot : undefined;
      if (nav?.vehicle !== next?.vehicle || nav?.phase !== next?.phase || nav?.destination !== next?.destination || zh !== language) text(refusal, '');
      if (!next && nav && isOpen()) {
        const focused = document.activeElement;
        if (focused === takeover || choices.some(({ b }) => focused === b)) tab.focus({ preventScroll: true });
      }
      nav = next; zh = language; visible(section, !!nav); visible(parkingHeading, !!nav);
      if (!nav) return;
      const active = villaCarNavigationActive(nav), vehicle = VILLA_ROAD_SPECS[nav.vehicle];
      if (!active && document.activeElement === takeover && isOpen()) choices[0]!.b.focus();
      const lang = zh ? 'zh-CN' : 'en'; if (section.lang !== lang) section.lang = parkingHeading.lang = lang;
      text(heading, zh ? `车载导航 · ${vehicle.zh}` : `Car navigation · ${vehicle.name}`);
      text(summary, villaCarNavigationStatus(nav, zh)); text(distance, remaining(nav, zh));
      text(hint, active ? (zh ? '可接管驾驶，也可选择其他路线。' : 'Take over driving or choose another route.')
        : (zh ? '选择一条路线，车辆即会自动出发。' : 'Choose a route to start self-driving.'));
      text(takeover, zh ? '结束自动驾驶' : 'Take over driving'); visible(takeover, active);
      text(parkingHeading, zh ? '车库泊车' : 'Garage parking');
      for (const { id, b } of choices) {
        text(b, villaCarNavigationLabel(id, zh));
        const current = active && id === nav.destination;
        if (current && b.getAttribute('aria-current') !== 'true') {
          b.setAttribute('aria-current', 'true'); b.setAttribute('aria-disabled', 'true');
        } else if (!current && b.getAttribute('aria-current') === 'true') {
          b.removeAttribute('aria-current'); b.removeAttribute('aria-disabled');
        }
      }
    },
  };
}
