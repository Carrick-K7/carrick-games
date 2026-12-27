import { VILLA_HOME_LIGHTS } from './villaHome.js';
import { VILLA_ENTRY_CIRCUIT, VILLA_LAMP_LIMITS, VILLA_LIGHT_GROUPS, type VillaHouseLightAction } from './villaHouseLights.js';
import type { VillaTerminalActions, VillaTerminalSnapshot } from './villaTerminal.js';

export const VILLA_TERMINAL_LIGHT_STYLES = `
div[data-villa-terminal] .vt-house{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:12px;overflow-wrap:anywhere}
div[data-villa-terminal] .vt-house h3,div[data-villa-terminal] .vt-house-switches h3{margin:0;font-size:16px}
div[data-villa-terminal] .vt-house button,div[data-villa-terminal] .vt-house-switches button{min-width:0;padding:6px 11px;line-height:1.25;text-wrap:balance}
div[data-villa-terminal] .vt-house :is(button,input,select){margin:0}
div[data-villa-terminal] .vt-house-box{border:1px solid var(--vt-line);border-radius:13px;padding:13px;min-width:0}
div[data-villa-terminal] .vt-late{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;background:var(--vt-card)}
div[data-villa-terminal] .vt-late-main{flex:1 1 260px}
div[data-villa-terminal] .vt-house .vt-note{margin:5px 0 0;color:var(--vt-ink);color:color-mix(in srgb,var(--vt-muted) 78%,var(--vt-ink))}
div[data-villa-terminal] .vt-house-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
div[data-villa-terminal] .vt-house-circuits{display:flex;gap:7px}
div[data-villa-terminal] .vt-house-circuits button{flex:1 1 auto;padding:6px}
div[data-villa-terminal] .vt-late .vt-house-pair{flex:0 1 300px}
div[data-villa-terminal] .vt-late [data-villa-late-return=recall]{font-weight:600;background:var(--vt-selected);border-color:var(--vt-accent)}
div[data-villa-terminal] .vt-house-zone{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;margin-bottom:10px}
div[data-villa-terminal] .vt-house-zone select{min-width:0;width:100%;height:44px;border:1px solid var(--vt-line);background:var(--vt-card);color:inherit;border-radius:9px;padding:0 8px;font:inherit;font-size:16px}
div[data-villa-terminal] .vt-house-zone select:focus-visible{outline:3px solid var(--vt-accent);outline-offset:2px}
div[data-villa-terminal] .vt-house-range{display:block}
div[data-villa-terminal] .vt-house-range output{font-variant-numeric:tabular-nums;font-weight:600}
div[data-villa-terminal] .vt-house-range input{display:block;cursor:pointer}
div[data-villa-terminal] [data-villa-light-kelvin]{appearance:none;background:transparent}
div[data-villa-terminal] [data-villa-light-kelvin]::-webkit-slider-runnable-track{height:7px;border-radius:8px;background:linear-gradient(90deg,#da884a,#ffe0ac 36%,#f4ead4 70%,#c6dcee);border:1px solid #8c896a66}
div[data-villa-terminal] [data-villa-light-kelvin]::-webkit-slider-thumb{appearance:none;width:18px;height:18px;margin-top:-6px;background:var(--vt-ink);border:3px solid var(--vt-card);border-radius:50%;box-shadow:0 0 0 1px #849481}
div[data-villa-terminal] [data-villa-light-kelvin]::-moz-range-track{height:7px;border-radius:8px;background:linear-gradient(90deg,#da884a,#ffe0ac 36%,#f4ead4 70%,#c6dcee)}
div[data-villa-terminal] .vt-house-curtains{border-top:1px solid var(--vt-line);padding-top:10px;margin-top:12px}
div[data-villa-terminal] .vt-house-curtains .vt-house-pair{grid-template-columns:repeat(3,minmax(0,1fr));margin-top:8px}
div[data-villa-terminal] .vt-house-switches{display:grid;grid-template-columns:1fr auto auto;align-items:center;gap:8px;margin:16px 0 9px}
div[data-villa-terminal] .vt-house [hidden]{display:none!important}
@media(max-width:680px){div[data-villa-terminal] .vt-house{grid-template-columns:minmax(0,1fr);gap:9px}div[data-villa-terminal] .vt-house-box{padding:10px}div[data-villa-terminal] .vt-late .vt-house-pair{flex-grow:1}div[data-villa-terminal] .vt-house-switches{grid-template-columns:auto auto}div[data-villa-terminal] .vt-house-switches h3{grid-column:1/-1}}
`;

function node<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, style = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = style;
  parent.append(el);
  return el;
}
function caption(el: HTMLElement, value: string) {
  if (el.textContent !== value) el.textContent = value;
}
function button(parent: HTMLElement, run: () => void) {
  const el = node(parent, 'button');
  el.type = 'button';
  el.addEventListener('click', run);
  return el;
}
function pressed(el: HTMLElement, value: boolean) {
  if (el.getAttribute('aria-pressed') !== String(value)) el.setAttribute('aria-pressed', String(value));
}

function practicalLabel(room: string, zh: boolean) {
  if (room === 'kitchen') return zh ? '餐厅吊灯' : 'Dining pendants';
  if (room === 'master' || room === 'guest') return zh ? '床头与落地灯' : 'Bedside & floor lamps';
  if (room === 'reading-hall') return zh ? '阅读灯' : 'Reading lamps';
  if (room === 'massage') return zh ? '台灯与落地灯' : 'Table & floor lamps';
  return zh ? '落地灯' : 'Floor lamp';
}

/** One shared native dimmer pair follows the selected zone. Editing the
 * target of a switched-off lamp does not switch it on. */
export function createVillaLightingPanel(page: HTMLElement, actions: VillaTerminalActions) {
  let room = 'living', current: VillaTerminalSnapshot | undefined;
  let receipt: 'save' | 'recall' | undefined;
  let receiptRevision = -1;
  const send = (action: VillaHouseLightAction) => {
    actions.lighting?.(action);
    if (current && (action.type === 'save' || action.type === 'recall')) {
      receipt = action.type;
      receiptRevision = current.home.revision;
      update(current);
    }
  };
  const panel = node(page, 'div', 'vt-house');
  const scene = node(panel, 'div', 'vt-house-box vt-late');
  const summary = node(scene, 'div', 'vt-late-main'), heading = node(summary, 'h3');
  const feedback = node(summary, 'p', 'vt-note');
  feedback.setAttribute('role', 'status');
  feedback.dataset.villaLightFeedback = '';
  const sceneButtons = node(scene, 'div', 'vt-house-pair');
  const recall = button(sceneButtons, () => send({ type: 'recall' }));
  const save = button(sceneButtons, () => send({ type: 'save' }));
  recall.dataset.villaLateReturn = 'recall';
  save.dataset.villaLateReturn = 'save';
  const controls = node(panel, 'div', 'vt-house-box');
  scene.hidden = controls.hidden = !actions.lighting;
  const selector = node(controls, 'div', 'vt-house-zone');
  const zone = node(selector, 'select');
  zone.dataset.villaLightZone = '';
  const options = VILLA_HOME_LIGHTS.map(light => {
    const option = node(zone, 'option');
    option.value = light.id;
    return { option, light };
  });
  zone.addEventListener('change', () => select(zone.value));
  const power = button(selector, () => actions.light(room, !current?.home.roomLights[room]));
  power.dataset.villaLightPower = '';
  function dimmer(setting: 'brightness' | 'kelvin') {
    const label = node(controls, 'label', 'vt-house-range'), row = node(label, 'span', 'vt-range-label');
    const name = node(row, 'span'), value = node(row, 'output'), input = node(label, 'input');
    const range = VILLA_LAMP_LIMITS[setting];
    input.type = 'range';
    input.min = String(range.min);
    input.max = String(range.max);
    input.step = String(range.step);
    input.addEventListener('input', () => send({ type: 'tune', room, setting, value: Number(input.value) }));
    if (setting === 'brightness') input.dataset.villaLightBrightness = '';
    else input.dataset.villaLightKelvin = '';
    return (title: string, amount: number, roomName: string) => {
      const display = String(amount) + (setting === 'brightness' ? '%' : ' K');
      caption(name, title);
      if (value.value !== display) value.value = display;
      if (input.value !== String(amount)) input.value = String(amount);
      input.setAttribute('aria-label', roomName + ' · ' + title);
      input.setAttribute('aria-valuetext', display);
    };
  }
  const brightness = dimmer('brightness'), kelvin = dimmer('kelvin');
  const circuits = node(controls, 'div', 'vt-house-circuits');
  const toggle = (fixture: 'ceiling' | 'indirect' | 'practical') => send({ type: 'fixture', room, fixture, on: !current?.home.lighting.zones[room][fixture] });
  const ceiling = button(circuits, () => toggle('ceiling'));
  const practical = button(circuits, () => toggle('practical')), indirect = button(circuits, () => toggle('indirect'));
  ceiling.dataset.villaLightCeiling = '';
  practical.dataset.villaLightPractical = '';
  indirect.dataset.villaLightIndirect = '';
  const note = node(controls, 'p', 'vt-note');
  const extras = node(panel, 'div', 'vt-house-box'), devices = node(extras, 'div', 'vt-house-pair');
  const sensor = button(devices, () => send({ type: 'sensor', on: !current?.home.lighting.entrySensor }));
  const fire = button(devices, () => actions.fireplace(!current?.fireplace));
  const aquarium = button(devices, () => actions.aquarium(!current?.aquarium));
  const display = button(devices, () => send({ type: 'display', on: !current?.displayLights }));
  sensor.dataset.villaLightSensor = '';
  fire.dataset.villaFireplace = '';
  aquarium.dataset.villaAquariumLight = '';
  display.dataset.villaDisplayLights = '';
  const sensorStatus = node(extras, 'p', 'vt-note');
  sensorStatus.dataset.villaLightSensorStatus = '';
  sensor.hidden = display.hidden = sensorStatus.hidden = !actions.lighting;
  const curtains = node(extras, 'div', 'vt-house-curtains');
  const curtainsHeading = node(curtains, 'h3');
  const row = node(curtains, 'div', 'vt-house-pair');
  const drapes = (['living', 'master', 'guest'] as const).map(id => {
    const el = button(row, () => actions.curtain?.(id));
    el.dataset.villaCurtain = id;
    return { el, id };
  });
  function select(id: string) {
    if (!VILLA_HOME_LIGHTS.some(light => light.id === id)) return;
    room = id;
    if (current) update(current);
  }
  let last = '', lastHome: VillaTerminalSnapshot['home'] | undefined, lastLang: boolean | undefined;
  function update(snapshot: VillaTerminalSnapshot) {
    current = snapshot;
    const { home, zh, fireplace, displayLights, aquarium: aquariumOn, curtains: curtainsState } = snapshot;
    const { lighting } = home;
    if (receiptRevision !== home.revision || lastHome !== home) receipt = undefined;
    const key = [zh, room, home.revision, lighting.persistent, lighting.entryHold > 0, fireplace, aquariumOn, displayLights,
      curtainsState?.living, curtainsState?.master, curtainsState?.guest, receipt].join('/');
    if (lastHome === home && last === key) return;
    last = key;
    lastHome = home;
    if (lastLang !== zh) {
      lastLang = zh;
      for (const { option, light } of options) caption(option, zh ? light.zh : light.name);
      zone.setAttribute('aria-label', zh ? '选择灯光分区' : 'Lighting zone');
      caption(heading, zh ? '晚归偏好' : 'Late return');
      caption(recall, zh ? '一键晚归' : 'Apply late return');
      caption(save, zh ? '保存当前设置' : 'Save current setup');
      caption(ceiling, zh ? '主灯' : 'Ceiling');
      caption(indirect, zh ? '间接照明' : 'Indirect light');
      caption(sensor, zh ? '玄关感应' : 'Entry sensor');
      caption(fire, zh ? '壁炉' : 'Fireplace');
      caption(aquarium, zh ? '鱼缸灯' : 'Aquarium light');
      caption(display, zh ? '展柜射灯' : 'Display lights');
      caption(curtainsHeading, zh ? '窗帘' : 'Curtains');
    }
    const status = receipt === 'save' ? (zh ? '已保存晚归偏好。' : 'Late return saved.')
      : receipt === 'recall' ? (zh ? '已调用晚归偏好。' : 'Late return applied.')
      : lighting.saved ? (zh ? '已记住分区灯光、感应与壁炉等开关。' : 'Includes saved lights, sensor and fireplace settings.')
      : (zh ? '预设暖光照亮回家动线，点燃壁炉。' : 'Warm lights lead indoors to a lit fireplace.');
    caption(feedback, status + (lighting.persistent ? '' : zh ? ' 当前设置仅在本页有效。' : ' This visit only.'));
    const spec = VILLA_HOME_LIGHTS.find(light => light.id === room)!;
    const name = zh ? spec.zh : spec.name, setting = lighting.zones[room], on = home.roomLights[room];
    if (zone.value !== room) zone.value = room;
    caption(power, zh ? (on ? '已开灯' : '已关灯') : (on ? 'Lights on' : 'Lights off'));
    power.setAttribute('aria-label', name + (zh ? '灯光开关' : ' lights'));
    pressed(power, on);
    brightness(zh ? '亮度' : 'Brightness', setting.brightness, name);
    kelvin(zh ? '色温' : 'Colour temperature', setting.kelvin, name);
    const group = VILLA_LIGHT_GROUPS[room];
    circuits.hidden = !group;
    practical.hidden = !group?.includes('practical');
    indirect.hidden = !group?.includes('indirect');
    caption(practical, practicalLabel(room, zh));
    pressed(ceiling, setting.ceiling);
    pressed(practical, setting.practical);
    pressed(indirect, setting.indirect);
    note.hidden = on;
    caption(note, zh ? '本区已关灯，调整会在开灯后生效。' : 'This zone is off. Changes apply when switched on.');
    pressed(sensor, lighting.entrySensor);
    pressed(fire, fireplace);
    pressed(aquarium, aquariumOn);
    pressed(display, !!displayLights);
    caption(sensorStatus, !lighting.entrySensor ? (zh ? '玄关感应已关闭。' : 'Entry sensor off.')
      : !home.roomLights[VILLA_ENTRY_CIRCUIT] ? (zh ? '一楼走廊已关灯，感应暂停。' : 'Sensor paused while the ground floor hall is off.')
      : lighting.entryHold > 0 ? (zh ? '玄关灯亮起，离开后渐熄。' : 'Entry light on. It fades after you leave.')
      : (zh ? '光线暗时，靠近南门自动亮灯。' : 'Approach the south door after dusk to light the entrance.'));
    curtains.hidden = !actions.curtain || !curtainsState;
    if (curtainsState) for (const { el, id } of drapes) {
      const closed = curtainsState[id];
      const name = id === 'living' ? (zh ? '客厅' : 'Living') : id === 'master' ? (zh ? '主卧' : 'Primary') : (zh ? '次卧' : 'Guest');
      caption(el, name + (zh ? (closed ? ' · 合' : ' · 开') : (closed ? ' · Closed' : ' · Open')));
      el.setAttribute('aria-label', name + (zh ? '窗帘合上' : ' curtains closed'));
      pressed(el, closed);
    }
  }
  return { select, update };
}
