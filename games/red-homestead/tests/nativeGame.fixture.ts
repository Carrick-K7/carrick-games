import { NativeGame } from '../src/nativeGame.js';
import { LOCAL_INPUT_PREPARATION_PROTOCOL, readLocalInputPreparation, type LocalInputPreparationGameHost } from '@carrick/lifecycle';
import * as release from '../src/index.js';
import type { GameMenuAction } from '@carrick/game-sdk/game';
import { sessions, setHoldClose, failNextStart } from './nativeGameSession.fixture.js';
import { controls, finishPreparation } from './nativeGamePreparation.fixture.js';
export { controls, finishPreparation, setHoldClose, failNextStart };
export { finishRuntime } from './nativeGamePreparation.fixture.js';
const waitingReports: { inputId: string; sameControl: boolean; hidden: boolean; runtimeChecks: number }[] = [];
let bindings = 0;
let game: NativeGame | null = null;
const reports: string[] = [];
const terminalEvents: Array<{ type: string; target: string; trusted: boolean }> = [];
const observers = new AbortController();
let windowBlurs = 0;
let actions: readonly GameMenuAction[] = [];
let safe = { top: 0, right: 0, bottom: 0, left: 0 };
function fit() { game?.setViewport({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio, safeArea: safe }); }
export function mount(options: { capability?: boolean; preparation?: boolean; holdRuntime?: boolean; runtimeFailure?: boolean; safe?: typeof safe } = {}) {
  controls.runtimeFailure = !!options.runtimeFailure; controls.holdRuntime = !!options.holdRuntime; safe = options.safe ?? safe;
  const host: LocalInputPreparationGameHost = {
    preparation: options.preparation === false ? undefined : {
      protocol: LOCAL_INPUT_PREPARATION_PROTOCOL, version: 1, kind: 'files',
      begin(inputId) {
        bindings++; const input = document.getElementById(inputId);
        return { report() {
          const sameControl = !!input && input === document.querySelector('[data-native-field=installation]');
          const hidden = !input?.isConnected || !!input.closest('[hidden],[inert]');
          waitingReports.push({ inputId, sameControl, hidden, runtimeChecks: controls.runtimes });
          return sameControl && !hidden;
        } };
      },
    },
    canvas: document.querySelector('#gameCanvas')!, logicalWidth: 960, logicalHeight: 640,
    isDarkTheme: () => document.documentElement.dataset.theme === 'dark', isZhLang: () => document.documentElement.dataset.lang === 'zh', isPixelMode: () => false,
    getRecord: () => null, reportScore: () => {}, requestShellRender: () => {}, assetUrl: path => new URL(`/${path}`, location.origin).href,
    lifecycle: options.capability === false ? undefined : { protocol: 'carrick-game-lifecycle', version: 1, awaitsDestroy: true, report: state => { reports.push(state); } },
    presentation: { setActions: value => { actions = value; } },
  };
  game = new NativeGame(host); game.prepare(); fit(); game.start(); window.addEventListener('resize', fit);
  for (const type of ['mouseup', 'keyup']) window.addEventListener(type, event => {
    terminalEvents.push({ type, target: event.target instanceof HTMLElement ? event.target.id : '', trusted: event.isTrusted });
  }, { capture: true, signal: observers.signal });
  window.addEventListener('blur', event => { if (event.target === window) windowBlurs++; }, { signal: observers.signal });
}
export function chooseFiles(name: string) {
  const input = document.querySelector<HTMLInputElement>('[data-native-field=installation]')!, transfer = new DataTransfer();
  transfer.items.add(new File(['SYNTHETIC FILE — NOT GAME DATA'], name)); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }));
}
export function snapshot() {
  return { game: game?.getDiagnostics(), declaration: readLocalInputPreparation(release), bindings, waitingReports: [...waitingReports], reports: [...reports], terminalEvents: [...terminalEvents], windowBlurs, preparations: controls.preparations, runtimes: controls.runtimes,
    sessions: sessions.map(session => ({ starts: session.starts, closes: session.closes, draws: session.draws, unlocks: session.unlocks,
      startHadUserActivation: session.startHadUserActivation, paused: session.paused, area: session.area, cursor: session.cursor,
      messages: session.messages.map(row => [...row]), keyChanges: session.keyChanges.map(value => ({ ...value })), leftDown: session.keys[1] === true, aDown: session.keys[65] === true, file: session.options.files[0]?.path })) };
}
export function releaseTarget(tag: 'input' | 'select') {
  const node = document.createElement(tag); node.id = `fixture-${tag}`;
  node.style.cssText = 'position:absolute;left:80px;top:12px;width:160px;height:44px;z-index:25';
  if (node instanceof HTMLSelectElement) node.add(new Option('Synthetic UI target', 'one'));
  document.querySelector('#gameApp')!.append(node); return node.id;
}
export function shellOverlay(open: boolean) { game!.setPresentationPaused(open); game!.onShellOverlayChange(open); }
export function restart() { game!.restart(); }
export function startAgain() { game!.start(); }
export function action(id: string) { const action = actions.find(value => value.id === id); if (!action) throw new Error('Missing public menu action'); action.run(); }
export function hidden(value: boolean) { Object.defineProperty(document, 'hidden', { value, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }
export function simulateUpdate(dt: number) { game!.update(dt); }
export function destroy() { return game!.destroy(); }
export function finishClose() { sessions.forEach(session => session.finishClose()); }
export function lateStatus() { sessions[0]?.options.onStatus?.({ phase: 'running', detail: 'late synthetic callback' }); }
export async function dispose() { window.removeEventListener('resize', fit); observers.abort(); setHoldClose(false); finishClose(); await game?.destroy(); game = null; }
