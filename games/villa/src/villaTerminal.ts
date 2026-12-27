import { DATA_FONT, TITLE_FONT, UI_FONT } from './villaTypography.js';
import { VILLA_HOME_LIGHTS, VILLA_SECURITY_CAMERAS, VILLA_LOOK_SENSITIVITY, type VillaHomeState, type VillaTimeOfDay, type VillaWeather } from './villaHome.js';
import { createClockControls, createPetControls } from './villaTerminalRhythm.js';
import { createVillaLightingPanel, VILLA_TERMINAL_LIGHT_STYLES } from './villaTerminalLights.js';
import type { VillaHouseLightAction } from './villaHouseLights.js';
import { createVillaCarNavigationPanel } from './villaCarNavigationPanel.js';
import type { VillaCarNavigationActions, VillaCarNavigationSnapshot } from './villaCarNavigation.js';
import type { VillaClockMode } from './villaHouseClock.js';
import type { VillaPetFeeders } from './villaPetFeeders.js';
import type { VillaPet } from './villaPets.js';

const CLEANING_STATES: Record<string,readonly [string,string]> = {charging:['充电中','Charging'],undocking:['正在离开充电座','Leaving dock'],cleaning:['清扫中','Cleaning'],returning:['正在回充','Returning to dock'],docking:['正在对接充电座','Docking'],yielding:['正在避让','Waiting for a clear path']};
export interface VillaTerminalSnapshot {
  home: VillaHomeState; zh: boolean; dark: boolean; version: string;
  aimAssist: boolean; fireplace: boolean; aquarium: boolean; petsSheltered: number; petCount: number;
  displayLights?: boolean;
  curtains?: Record<'living' | 'master' | 'guest', boolean>;
  canRestoreBays?: boolean;
  sound: boolean;
  feeders: VillaPetFeeders; pets: readonly VillaPet[];
  /** Optional readout on Home only – no HUD or separate clock for the cleaner. */
  vacuum?: { room:string; roomZh:string; phase:string };
  /** One row per road vehicle: where it is and whether it can drive itself home. */
  vehicles: { id: string; name: string; zh: string; parked: boolean; canPark: boolean; driving: boolean }[];
  /** Absent on foot, in other seats and for hosts which only support fleet parking. */
  carNavigation?: VillaCarNavigationSnapshot | null;
}
export interface VillaTerminalActions extends VillaCarNavigationActions {
  close(): void;
  light(id: string, on: boolean): void;
  allLights(on: boolean): void;
  lighting?(action: VillaHouseLightAction): void;
  curtain?(id: 'living' | 'master' | 'guest'): void;
  restoreBays?(): void;
  arrange?():void;
  garage?():void;
  aviation?():void;
  holiday?():void;
  time(value: VillaTimeOfDay): void;
  clockMode(mode: VillaClockMode): void;
  clockMinute(minute: number): void;
  automaticFeed(on: boolean): void;
  refillFeeders(): void;
  mealTime(slot: number, minute: number): boolean;
  weather(value: VillaWeather): void;
  sensitivity(value: number): void;
  aimAssist(on: boolean): void;
  /** Send one vehicle home under its own control. */
  park(id: string): void;
  fireplace(on: boolean): void;
  aquarium(on: boolean): void;
  sound(on: boolean): void;
  /** Only older/isolation hosts without presentation.setActions need these. */
  home?(): void;
  immersive?(): void;
}
export interface VillaTerminal {
  readonly element: HTMLElement;
  readonly visible: boolean;
  readonly cameraId: string | null;
  readonly homeSelected: boolean;
  show(snapshot: VillaTerminalSnapshot, section?: 'pets' | 'vehicles' | 'home' | 'settings'): void;
  hide(): void;
  update(snapshot: VillaTerminalSnapshot): void;
  presentCamera(canvas: HTMLCanvasElement | null): void;
  destroy(): void;
}
/** Game-scoped native controls, not a replacement shell or a second operation guide. */
export function createVillaTerminal(canvas: HTMLCanvasElement, actions: VillaTerminalActions): VillaTerminal {
  const root = document.createElement('div'); root.dataset.villaTerminal = ''; root.hidden = true;
  const style = document.createElement('style');
  style.textContent = `
div[data-villa-terminal][hidden]{display:none!important}
div[data-villa-terminal]{position:absolute;inset:0;z-index:35;display:grid;place-items:center;padding:calc(64px + env(safe-area-inset-top,0px)) max(12px,env(safe-area-inset-right,0px)) calc(64px + env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px));background:#14201c66;color:var(--vt-ink);font:14px/1.5 ${UI_FONT};box-sizing:border-box}
div[data-villa-terminal] *{box-sizing:border-box}
div[data-villa-terminal] .vt-panel{display:flex;flex-direction:column;width:min(960px,100%);max-height:100%;border:1px solid var(--vt-line);border-radius:18px;background:var(--vt-bg);box-shadow:0 18px 70px #0005;overflow:hidden}
div[data-villa-terminal] .vt-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--vt-line)}
div[data-villa-terminal] h2{font:600 clamp(20px,3vw,24px)/1.25 ${TITLE_FONT};letter-spacing:-.015em;margin:0}
div[data-villa-terminal] h3,div[data-villa-terminal] .vt-park-heading{font:600 18px/1.4 ${TITLE_FONT}}
div[data-villa-terminal]:lang(zh) :is(h2,h3,.vt-park-heading){letter-spacing:.06em}
div[data-villa-terminal] .vt-sub{font:500 11px/1.5 ${DATA_FONT};letter-spacing:.085em;text-transform:uppercase;color:var(--vt-muted);margin-top:3px}
div[data-villa-terminal] button{min-width:44px;min-height:44px;padding:9px 14px;border:1px solid var(--vt-line);border-radius:10px;background:var(--vt-card);color:inherit;font:inherit;cursor:pointer;touch-action:manipulation}
div[data-villa-terminal] button:hover{border-color:var(--vt-accent)}
div[data-villa-terminal] button:focus-visible,div[data-villa-terminal] input:focus-visible{outline:3px solid var(--vt-accent);outline-offset:2px}
div[data-villa-terminal] button[aria-pressed=true]{background:var(--vt-selected);border-color:var(--vt-accent)}
div[data-villa-terminal]:lang(zh) .vt-tabs button{letter-spacing:.08em}
div[data-villa-terminal] .vt-close{font-size:24px;line-height:1;width:44px;flex:0 0 44px;padding:4px}
div[data-villa-terminal] .vt-tabs{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px;padding:10px 16px;border-bottom:1px solid var(--vt-line);flex-shrink:0}
div[data-villa-terminal] .vt-tabs button{font-weight:600;min-width:0;line-height:1.25;padding:4px;overflow-wrap:anywhere;text-wrap:balance}
div[data-villa-terminal] .vt-content{overflow:auto;padding:16px;overscroll-behavior:contain}
div[data-villa-terminal] section[hidden]{display:none!important}
div[data-villa-terminal] .vt-camera{display:grid;grid-template-columns:minmax(0,1fr) 155px;gap:12px}
div[data-villa-terminal] .vt-feed{margin:0;min-width:0;background:#17251f;border-radius:12px;overflow:hidden;color:#edf5ed}
div[data-villa-terminal] canvas{display:block;width:100%;height:auto;aspect-ratio:16/9;background:#17251f}
div[data-villa-terminal] figcaption{padding:9px 12px;font-size:12px}
div[data-villa-terminal] .vt-camera-list{display:grid;grid-auto-rows:minmax(44px,auto);gap:7px}
div[data-villa-terminal] .vt-camera-list button{width:100%;min-width:0;padding:5px;line-height:1.3;overflow-wrap:anywhere;text-wrap:balance}
div[data-villa-terminal] .vt-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
div[data-villa-terminal] .vt-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 14px}
div[data-villa-terminal] .vt-note{color:var(--vt-muted);margin:10px 0 0;font-size:12px}
div[data-villa-terminal] .vt-settings{max-width:680px;margin:auto}
div[data-villa-terminal] .vt-pair{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}div[data-villa-terminal] .vt-pair button{flex:1 1 120px}
div[data-villa-terminal] .vt-clock-reading{font:500 18px/1.5 ${DATA_FONT};font-variant-numeric:tabular-nums;margin:6px 0}div[data-villa-terminal] .vt-time-row{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin:12px 0}div[data-villa-terminal] .vt-time-row label{display:grid;gap:4px;min-width:0}div[data-villa-terminal] .vt-time-row input{min-height:44px;max-width:100%;padding:5px 10px;color:inherit;background:var(--vt-card);border:1px solid var(--vt-line);border-radius:8px;font:500 16px/1.4 ${DATA_FONT}}div[data-villa-terminal] .vt-care-fold>summary{min-height:44px;cursor:pointer;padding:12px 0}div[data-villa-terminal] .vt-care-fold>summary:focus-visible{outline:3px solid var(--vt-accent)}div[data-villa-terminal] .vt-meals{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:5px 16px}div[data-villa-terminal] .vt-pet-list{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px}div[data-villa-terminal] .vt-pet-list li{display:grid;gap:3px;padding:10px 12px;border:1px solid var(--vt-line);border-radius:9px;background:var(--vt-card)}div[data-villa-terminal] .vt-pet-list small{color:var(--vt-muted)}
@media(max-width:470px){div[data-villa-terminal] .vt-tabs{grid-auto-flow:row;grid-template-columns:repeat(3,minmax(0,1fr))}div[data-villa-terminal] .vt-panel,div[data-villa-terminal] .vt-content{min-height:0}}
div[data-villa-terminal] input[type=range]{width:100%;height:44px;accent-color:var(--vt-accent)}
div[data-villa-terminal] .vt-range-label{display:flex;justify-content:space-between;gap:12px}
div[data-villa-terminal] .vt-weather{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin-bottom:20px}
${VILLA_TERMINAL_LIGHT_STYLES}
/* Let the content pane, not the dialog, scroll when a seated trip and the garage fleet share the page. */
div[data-villa-terminal]:is([data-villa-terminal-section=vehicles],[data-villa-terminal-section=home]){grid-template:minmax(0,1fr)/minmax(0,1fr)}
div[data-villa-terminal] .vt-car-nav{padding-bottom:14px;margin-bottom:14px;border-bottom:1px solid var(--vt-line);overflow-wrap:anywhere}
div[data-villa-terminal] .vt-car-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 12px}
div[data-villa-terminal] .vt-car-head h3,div[data-villa-terminal] .vt-park-heading{margin:0;font-size:16px}
div[data-villa-terminal] .vt-park-heading{margin-bottom:8px}
div[data-villa-terminal] .vt-car-status{margin:4px 0;font-weight:600}
div[data-villa-terminal] .vt-car-status p{margin:0}
div[data-villa-terminal] .vt-car-refusal{font-weight:normal}
div[data-villa-terminal] .vt-car-distance,div[data-villa-terminal] .vt-car-hint{color:var(--vt-ink);color:color-mix(in srgb,var(--vt-muted) 80%,var(--vt-ink));font-size:13px}
div[data-villa-terminal] .vt-car-hint{margin:4px 0 9px}
div[data-villa-terminal] [data-villa-car-takeover]{margin-bottom:8px;border-color:var(--vt-accent)}
div[data-villa-terminal] .vt-car-routes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr));gap:7px}
div[data-villa-terminal] .vt-car-routes [aria-current=true]{background:var(--vt-selected);border-color:var(--vt-accent);cursor:default}
@media(max-width:740px){div[data-villa-terminal] [data-villa-terminal-page=vehicles]>.vt-weather{grid-template-columns:minmax(0,1fr)}}
@media(max-width:620px){div[data-villa-terminal]{padding:calc(64px + env(safe-area-inset-top,0px)) max(7px,env(safe-area-inset-right,0px)) calc(64px + env(safe-area-inset-bottom,0px)) max(7px,env(safe-area-inset-left,0px));font-size:13px}div[data-villa-terminal] .vt-head{padding:10px 12px}div[data-villa-terminal] .vt-content{padding:12px}div[data-villa-terminal] .vt-tabs{padding:8px;gap:5px}div[data-villa-terminal] .vt-tabs button{padding:4px 3px}div[data-villa-terminal] .vt-camera{grid-template-columns:1fr}div[data-villa-terminal] .vt-camera-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}div[data-villa-terminal] .vt-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(orientation:landscape) and (max-height:440px){
  div[data-villa-terminal]:is([data-villa-terminal-section=vehicles],[data-villa-terminal-section=home]){padding-bottom:max(7px,env(safe-area-inset-bottom,0px))}
  div:is([data-villa-terminal-section=vehicles],[data-villa-terminal-section=home]) .vt-sub{display:none}
  div:is([data-villa-terminal-section=vehicles],[data-villa-terminal-section=home]) :is(.vt-head,.vt-tabs){padding:4px 8px}
}
@media(min-width:621px) and (max-height:560px){
  div[data-villa-terminal] .vt-head{padding:6px 12px}
  div[data-villa-terminal] h2{font-size:17px}
  div[data-villa-terminal] .vt-sub{display:none}
  div[data-villa-terminal] .vt-tabs{padding:6px 12px;gap:6px}
  div[data-villa-terminal] .vt-content{padding:8px 12px;min-height:0}
  div[data-villa-terminal] .vt-camera{align-items:start}
  div[data-villa-terminal] .vt-feed canvas{width:auto;max-width:100%;height:max(60px,calc(100dvh - 230px));max-height:260px;margin:auto}
  div[data-villa-terminal] figcaption{padding:4px 8px;font-size:11px;line-height:1.2}
  div[data-villa-terminal] .vt-camera-list{max-height:max(80px,calc(100dvh - 208px));overflow-y:auto;padding-right:2px}
  div[data-villa-terminal] .vt-camera + .vt-note{display:none}
}
`;
  root.append(style);
  const panel = document.createElement('div'); panel.className = 'vt-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); root.append(panel);
  const localizations: { node: HTMLElement; en: string; zh: string }[] = [];
  const text = (tag: string, en: string, zh: string, parent: HTMLElement, className = '') => {
    const node = document.createElement(tag); node.className = className; parent.append(node);
    localizations.push({ node, en, zh }); return node;
  };
  const button = (en: string, zh: string, parent: HTMLElement, callback: () => void) => {
    const node = text('button', en, zh, parent) as HTMLButtonElement;
    node.type = 'button'; node.addEventListener('click', callback); return node;
  };
  const head = document.createElement('div'); head.className = 'vt-head'; panel.append(head);
  const heading = document.createElement('div'); head.append(heading);
  const title = text('h2', 'Home controls', '住宅控制', heading);
  const titleId = `villa-terminal-title-${Math.random().toString(36).slice(2, 9)}`; title.id = titleId; panel.setAttribute('aria-labelledby', titleId);
  const sub = text('div', '', '', heading, 'vt-sub'); sub.dataset.villaTerminalVersion = '';
  const close = button('×', '×', head, actions.close); close.className = 'vt-close'; close.dataset.villaTerminalClose = '';
  const tabs = document.createElement('div'); tabs.className = 'vt-tabs'; tabs.setAttribute('role', 'tablist'); panel.append(tabs);
  const content = document.createElement('div'); content.className = 'vt-content'; panel.append(content);
  const sections = new Map<string, HTMLElement>(), tabButtons = new Map<string, HTMLButtonElement>();
  let tab = 'cameras', camera = VILLA_SECURITY_CAMERAS[0]!.id, current: VillaTerminalSnapshot | null = null;
  const selectTab = (id: string) => {
    tab = id; root.dataset.villaTerminalSection = id;
    for (const [key, section] of sections) section.hidden = key !== id;
    for (const [key, item] of tabButtons) { item.setAttribute('aria-selected', String(key === id)); item.setAttribute('aria-pressed', String(key === id));item.tabIndex=key===id?0:-1; }
    content.scrollTop=0;
    if (current && id === 'vehicles') carNavigation.update(current.carNavigation, current.zh);
    if(current&&id==='pets')updatePets(current.home.clock,current.feeders,current.pets,current.zh,current.home.weather==='rain'||current.home.rain>.18);
  };
  for (const [id, en, zh] of [['cameras', 'Cameras', '监控'], ['home', 'Home', '家居'], ['vehicles', 'Vehicles', '车辆'], ['weather', 'Time & weather', '时间天气'], ['pets', 'Pets', '宠物'], ['settings', 'Settings', '设置']]) {
    const item = button(en!, zh!, tabs, () => selectTab(id!)); item.dataset.villaTerminalTab = id; item.setAttribute('role', 'tab'); tabButtons.set(id!, item);
    const section = document.createElement('section'); section.dataset.villaTerminalPage = id; section.setAttribute('role', 'tabpanel'); content.append(section); sections.set(id!, section);
    item.id=`${titleId}-tab-${id}`;section.id=`${titleId}-page-${id}`;item.setAttribute('aria-controls',section.id);section.setAttribute('aria-labelledby',item.id);
    item.addEventListener('keydown',event=>{const ids=[...tabButtons.keys()],i=ids.indexOf(id!);let next:string|undefined;
      if(event.key==='ArrowRight'||event.key==='ArrowLeft')next=ids[(i+(event.key==='ArrowRight'?1:-1)+ids.length)%ids.length];
      else if(event.key==='Home')next=ids[0];else if(event.key==='End')next=ids[ids.length-1];
      if(next){event.preventDefault();selectTab(next);tabButtons.get(next)?.focus();}});
  }
  const cameraPage = sections.get('cameras')!, cameraLayout = document.createElement('div'); cameraLayout.className = 'vt-camera'; cameraPage.append(cameraLayout);
  const figure = document.createElement('figure'); figure.className = 'vt-feed'; cameraLayout.append(figure);
  const monitor = document.createElement('canvas'); monitor.width = 512; monitor.height = 288; monitor.dataset.villaSecurityFeed = ''; figure.append(monitor);
  const caption = document.createElement('figcaption'); figure.append(caption);
  const cameraList = document.createElement('div'); cameraList.className = 'vt-camera-list'; cameraLayout.append(cameraList);
  const cameraButtons = new Map<string, HTMLButtonElement>();
  const setAttr = (el: HTMLElement, name: string, value: string) => {
    if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  };
  const setText = (el: HTMLElement, value: string) => {
    if (el.textContent !== value) el.textContent = value;
  };
  const refreshCamera = () => {
    for (const [id, item] of cameraButtons) setAttr(item, 'aria-pressed', String(id === camera));
    const info = VILLA_SECURITY_CAMERAS.find(item => item.id === camera)!;
    const label = current?.zh ? `${info.zh} · 实时画面` : `${info.name} · Live view`;
    setText(caption, label);
    setAttr(monitor, 'aria-label', label);
  };
  for (const info of VILLA_SECURITY_CAMERAS) {
    const item = button(info.name, info.zh, cameraList, () => { camera = info.id; refreshCamera(); });
    item.dataset.villaCamera = info.id; cameraButtons.set(info.id, item);
  }
  text('p', 'Live local cameras. North is behind the house; the entrance faces south.', '别墅关键位置的实时画面。屋后为北，大门朝南。', cameraPage, 'vt-note');
  const homePage = sections.get('home')!;
  if(actions.holiday){
    const holiday=document.createElement('div');holiday.className='vt-row';holiday.style.marginBottom='12px';homePage.append(holiday);
    text('span','Golf, gardening and a picnic','高尔夫、采摘和野餐',holiday);
    button('Estate outings · U','庄园假日 · U',holiday,actions.holiday).dataset.villaHoliday='';
  }
  if(actions.arrange){
    const arrange=document.createElement('div');arrange.className='vt-row';arrange.style.marginBottom='12px';homePage.append(arrange);
    text('span','Flowers, keepsakes and prints','花器、相框与版画',arrange);
    button('Arrange the house','布置房间',arrange,actions.arrange).dataset.villaArrange='';
  }
  const lighting = createVillaLightingPanel(homePage, actions);
  const allRow = document.createElement('div'); allRow.className = 'vt-house-switches'; homePage.append(allRow);
  text('h3', 'Room switches', '分区开关', allRow);
  button('All on', '全部开灯', allRow, () => actions.allLights(true)); button('All off', '全部关灯', allRow, () => actions.allLights(false));
  const lights = document.createElement('div'); lights.className = 'vt-grid'; homePage.append(lights);
  const lightButtons = new Map<string, HTMLButtonElement>();
  for (const light of VILLA_HOME_LIGHTS) {
    const item = button(light.name, light.zh, lights, () => {
      lighting.select(light.id);
      actions.light(light.id, !current?.home.roomLights[light.id]);
    });
    item.dataset.villaRoomLight = light.id; lightButtons.set(light.id, item);
  }
  const cleaner = document.createElement('p'); cleaner.className='vt-note'; cleaner.dataset.villaCleanerStatus=''; homePage.append(cleaner);
  const vehiclesPage = sections.get('vehicles')!;
  if(actions.garage){
    const club=document.createElement('div');club.className='vt-row';club.style.marginBottom='12px';vehiclesPage.append(club);
    text('span','Finishes, doors and timed laps','选配、开合与赛道计时',club);
    button('Collection · Y','收藏车库 · Y',club,actions.garage).dataset.villaGarage='';
  }
  if(actions.aviation){
    const row=document.createElement('div');row.className='vt-row';row.style.marginBottom='12px';vehiclesPage.append(row);
    text('span','G700 · Routes and cabin','湾流 G700 · 观景与客舱',row);
    button('Flight book · N','私人航空 · N',row,actions.aviation).dataset.villaAviation='';
  }
  const carNavigation = createVillaCarNavigationPanel(vehiclesPage, tabButtons.get('vehicles')!, actions, () => !root.hidden && tab === 'vehicles' && !!current);
  const vehicleList = document.createElement('div'); vehicleList.className = 'vt-weather'; vehiclesPage.append(vehicleList);
  const vehicleRows = new Map<string, { state: HTMLElement; action: HTMLButtonElement }>();
  // The road vehicles are fixed, so the rows are authored once and only
  // their state text and enabled action change with each snapshot.
  for (const [id, en, zh] of [['car','Model S Plaid','Model S Plaid'],['pickup','F-150 Platinum Plus','F-150 Platinum Plus'],['suv','Cayenne Turbo GT','Cayenne Turbo GT'],['roadster','Roadster','Roadster'],['cabriolet','911 Turbo S Cabriolet','911 Turbo S 敞篷']] as const) {
    const row = document.createElement('div'); row.className = 'vt-row'; row.dataset.villaVehicle = id; vehicleList.append(row);
    text('span', en, zh, row);
    const state = text('span', '', '', row, 'vt-note');
    const action = button('Park it', '一键泊车', row, () => actions.park(id)); action.dataset.villaParkAction = id;
    vehicleRows.set(id, { state, action });
  }
  text('p', 'One-key parking hands a car to its own autopilot: it follows the estate roads and reverses into its own bay. A car left sideways on the garage floor has to be driven out first.', '一键泊车会把车交给自动泊车：沿庄园道路行驶并倒入自己的车位。若车横在车库地面上，需要先开出来。', vehiclesPage, 'vt-note');
  const restoreBays = document.createElement('div'); restoreBays.hidden = true; restoreBays.style.marginTop = '14px'; vehiclesPage.append(restoreBays);
  button('Return parked vehicles to their bays', '将停放的车辆送回原位', restoreBays, () => {
    if (current?.canRestoreBays) actions.restoreBays?.();
  }).dataset.villaRestoreBays = '';
  text('p', 'Includes the motorcycle. Vehicles being driven stay where they are.', '包含摩托车。正在驾驶的车辆不会移动。', restoreBays, 'vt-note');
  const weatherPage = sections.get('weather')!;
  const updateClock=createClockControls(weatherPage,actions);
  const updatePets=createPetControls(sections.get('pets')!,actions);
  text('h3', 'Weather', '天气', weatherPage);
  const weatherButtons = new Map<VillaWeather, HTMLButtonElement>();
  const weathers = document.createElement('div'); weathers.className = 'vt-weather'; weatherPage.append(weathers);
  for (const [id, en, zh] of [['clear', 'Clear', '晴天'], ['rain', 'Rain', '雨天']] as const) {
    const item = button(en, zh, weathers, () => actions.weather(id)); item.dataset.villaWeather = id; weatherButtons.set(id, item);
  }
  const shelter = document.createElement('p'); shelter.className = 'vt-note'; shelter.dataset.villaShelterStatus = ''; weatherPage.append(shelter);
  text('p', 'Sky, rainfall and lighting fade gradually. Pets seek shelter in the living room and garage when rain arrives.', '天空、雨量与光线会逐渐过渡。下雨时，小动物会前往客厅和车库避雨。', weatherPage, 'vt-note');
  const settings = sections.get('settings')!; settings.className = 'vt-settings';
  const rangeLabel = document.createElement('label'); rangeLabel.style.marginTop = '18px'; settings.append(rangeLabel);
  const rangeTitle = document.createElement('span'); rangeTitle.className = 'vt-range-label'; rangeLabel.append(rangeTitle);
  text('span', 'Look sensitivity', '视角移动灵敏度', rangeTitle);
  const sensitivityValue = document.createElement('output'); rangeTitle.append(sensitivityValue);
  const sensitivity = document.createElement('input'); sensitivity.type = 'range'; sensitivity.min = String(VILLA_LOOK_SENSITIVITY.min); sensitivity.max = String(VILLA_LOOK_SENSITIVITY.max); sensitivity.step = '.05'; sensitivity.dataset.villaSensitivity = ''; rangeLabel.append(sensitivity);
  sensitivity.addEventListener('input', () => { sensitivityValue.value = `${Number(sensitivity.value).toFixed(2)}×`; actions.sensitivity(Number(sensitivity.value)); });
  text('p', 'Applies to mouse and touch camera movement; does not change walking or driving speed.', '同时作用于鼠标和触屏视角，不改变步行或驾驶速度。', settings, 'vt-note');
  const guide = button('Snooker aiming guide', '斯诺克辅助线', settings, () => actions.aimAssist(!current?.aimAssist)); guide.dataset.villaAimGuide = ''; guide.style.marginTop = '18px';
  const sound = button('Ambient sound', '环境音效', settings, () => actions.sound(!current?.sound)); sound.dataset.villaSound = ''; sound.style.marginTop = '9px';
  if (actions.home || actions.immersive) {
    const fallback = document.createElement('div'); fallback.className = 'vt-row'; fallback.style.marginTop = '18px'; settings.append(fallback);
    if (actions.home) button('Return to entrance', '回到门口', fallback, actions.home).dataset.villaFallbackAction = 'villa-home';
    if (actions.immersive) button('Immersive mode', '沉浸模式', fallback, actions.immersive).dataset.villaFallbackAction = 'villa-immersive';
  }
  selectTab(tab);
  let lastDark: boolean | null = null;
  const update = (snapshot: VillaTerminalSnapshot) => {
    current = snapshot;
    if (lastDark !== snapshot.dark) {
      lastDark = snapshot.dark; root.style.colorScheme=snapshot.dark?'dark':'light';
      root.style.setProperty('--vt-bg', snapshot.dark ? '#1e2924' : '#f3f4ed'); root.style.setProperty('--vt-ink', snapshot.dark ? '#e3ebe2' : '#25352b');
      root.style.setProperty('--vt-card', snapshot.dark ? '#28342d' : '#ffffff'); root.style.setProperty('--vt-line', snapshot.dark ? '#48534b' : '#d3dccf');
      root.style.setProperty('--vt-muted', snapshot.dark ? '#a5b5a7' : '#677669'); root.style.setProperty('--vt-accent', '#789468'); root.style.setProperty('--vt-selected', snapshot.dark ? '#425940' : '#dce8d4');
    }
    for (const item of localizations) setText(item.node, snapshot.zh ? item.zh : item.en);
    setText(sub, `Warm Villa ${snapshot.version}`);
    setAttr(close, 'aria-label', snapshot.zh ? '关闭住宅控制' : 'Close home controls');
    for (const [id, item] of lightButtons) setAttr(item, 'aria-pressed', String(snapshot.home.roomLights[id]));
    updateClock(snapshot.home.clock,snapshot.zh);
    if(tab==='pets')updatePets(snapshot.home.clock,snapshot.feeders,snapshot.pets,snapshot.zh,snapshot.home.weather==='rain'||snapshot.home.rain>.18);
    for (const [id, item] of weatherButtons) setAttr(item, 'aria-pressed', String(snapshot.home.weather === id));
    setAttr(guide, 'aria-pressed', String(snapshot.aimAssist));
    const baysHidden = !snapshot.canRestoreBays || !actions.restoreBays;
    if (restoreBays.hidden !== baysHidden) restoreBays.hidden = baysHidden;
    lighting.update(snapshot);
    setAttr(sound, 'aria-pressed', String(snapshot.sound));
    const sensText = String(snapshot.home.lookSensitivity);
    if (document.activeElement !== sensitivity && sensitivity.value !== sensText) sensitivity.value = sensText;
    const sensDisplay = `${snapshot.home.lookSensitivity.toFixed(2)}×`;
    if (sensitivityValue.value !== sensDisplay) sensitivityValue.value = sensDisplay;
    const v=snapshot.vacuum;
    if(tab==='home') {
      if (cleaner.hidden !== !v) cleaner.hidden=!v;
      if (v) {
        const [zh,en]=CLEANING_STATES[v.phase]??CLEANING_STATES.cleaning;
        setText(cleaner, snapshot.zh ? `扫地机器人：${v.roomZh} · ${zh}` : `Robot vacuum: ${v.room} · ${en}`);
      }
    }
    setText(shelter, snapshot.zh ? `已在室内：${snapshot.petsSheltered} / ${snapshot.petCount} 只小动物` : `Indoors: ${snapshot.petsSheltered} / ${snapshot.petCount} pets`);
    if (tab === 'vehicles') carNavigation.update(snapshot.carNavigation, snapshot.zh);
    for (const info of snapshot.vehicles) {
      const row = vehicleRows.get(info.id); if (!row) continue;
      setText(row.state, info.driving ? (snapshot.zh ? '正在自动泊车…' : 'Driving itself home…')
        : info.parked ? (snapshot.zh ? '已在车库车位' : 'In its garage bay')
          : info.canPark ? (snapshot.zh ? '在庄园里 · 可自动泊车' : 'Out on the estate · can park itself')
            : (snapshot.zh ? '在车库内，需要先开出来' : 'Inside the garage; drive it out first'));
      const nextDisabled = !info.canPark || info.driving || info.parked;
      if (row.action.disabled !== nextDisabled) row.action.disabled = nextDisabled;
    }
    refreshCamera();
  };
  root.addEventListener('click', event => { if (event.target === root) actions.close(); });
  root.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape' || (event.key.toLowerCase() === 'p' && !(event.target instanceof Element && event.target.closest('input[type=time],select')) && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey)) { event.preventDefault(); actions.close(); return; }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(panel.querySelectorAll<HTMLElement>('button,input,select,summary')).filter(item => item.tabIndex !== -1 && !item.hasAttribute('disabled') && item.getClientRects().length > 0);
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  });
  // Keyup intentionally bubbles so an already-held gameplay key can never latch.
  const mount = canvas.closest('#gameApp') ?? canvas.parentElement;
  mount?.append(root);
  return {
    element: root, get visible() { return !root.hidden; }, get homeSelected(){return !root.hidden && tab==='home';}, get cameraId() { return !root.hidden && tab === 'cameras' ? camera : null; },
    show(snapshot, section) {
      carNavigation.beginVisit(); if (section) selectTab(section); update(snapshot); root.hidden = false;
      if (section !== 'vehicles' || !carNavigation.focusPrimary()) close.focus({ preventScroll: true });
    },
    hide() { root.hidden = true; }, update,
    presentCamera(source) {
      const ctx = monitor.getContext('2d'); if (!ctx) return;
      if (source) { ctx.drawImage(source, 0, 0, monitor.width, monitor.height); return; }
      ctx.fillStyle = '#17251f'; ctx.fillRect(0, 0, monitor.width, monitor.height); ctx.fillStyle = '#dbe5d8'; ctx.font = `600 17px ${TITLE_FONT}`; ctx.textAlign = 'center';
      ctx.fillText(current?.zh ? '正在连接监控画面…' : 'Connecting live camera…', monitor.width / 2, monitor.height / 2);
    },
    destroy() { root.hidden = true; root.remove(); current = null; },
  };
}
