import type { ActionHint } from './firearm.js';
import { GUNS, SCENES, type GunId, type SceneId } from './manifest.js';
import type { StageSnapshot } from './stage.js';

/**
 * The bench HUD: a technical readout, not a button wall. Gun and scene tabs share one
 * hairline strip, the measured data hangs under it, and the handling keys are a row of
 * keycaps along the bottom. Everything is game-owned DOM inside the shared `#gameApp`;
 * the container never takes pointer events, so dragging outside a control still orbits.
 */

export interface HudState {
  loading: boolean;
  error: string | null;
  gunId: GunId;
  sceneId: SceneId;
  snapshot: StageSnapshot | null;
}

export interface ArmoryUiHandlers {
  selectGun(id: GunId): void;
  selectScene(id: SceneId): void;
  triggerDown(): void;
  triggerUp(): void;
  cycle(): void;
  reload(): void;
  cycleSelector(): void;
  toggleSight(): void;
  resetCamera(): void;
  toggleSection(): void;
  setSectionCut(cut: number): void;
}

const ACTIONS = ['trigger', 'bolt', 'reload', 'selector', 'sight', 'reset'] as const;
type ActionKey = (typeof ACTIONS)[number];

/** The keyboard shortcut each control answers to, shown as a keycap on pointer devices. */
const KEYCAPS: Record<ActionKey | 'section', string> = {
  trigger: 'SPACE', bolt: 'B', reload: 'R', selector: 'X', sight: 'G', reset: '0', section: 'C',
};

interface Text {
  guns: string;
  scenes: string;
  actions: string;
  section: string;
  sectionDepth: string;
  principle: string;
  trigger: string;
  bolt: string;
  reload: string;
  selector: string;
  sight: string;
  reset: string;
  loading: string;
  errorPrefix: string;
  magazine: string;
  shots: string;
  range: string;
  lastRing: string;
  length: string;
  height: string;
  width: string;
  triangles: string;
  parts: string;
  materials: string;
  movingParts: string;
  merged: string;
  note: string;
  hints: Record<ActionHint, string>;
  selectorModes: Record<'safe' | 'semi' | 'auto', string>;
}

const TEXT: Record<'zh' | 'en', Text> = {
  zh: {
    guns: '枪支', scenes: '场景', actions: '动作', section: '剖面', sectionDepth: '剖切深度', principle: '击发原理',
    trigger: '扳机', bolt: '拉栓', reload: '装弹', selector: '快慢机', sight: '机瞄', reset: '复位',
    loading: '正在加载模型…', errorPrefix: '加载失败：',
    magazine: '弹匣', shots: '已击发', range: '靶场命中', lastRing: '最近环数',
    length: '全长', height: '高', width: '宽', triangles: '三角面', parts: '部件', materials: '材质',
    movingParts: '可动件', merged: '合并后网格',
    note: '以上均为从模型量出的数据，不含真实世界规格；靶场为游戏尺度。',
    hints: { fire: '可以击发', cycle: '需要拉栓', reload: '需要装弹', safe: '保险位', busy: '动作中' },
    selectorModes: { safe: '保险', semi: '单发', auto: '连发' },
  },
  en: {
    guns: 'Guns', scenes: 'Scenes', actions: 'Actions', section: 'Section', sectionDepth: 'Cut depth', principle: 'Firing cycle',
    trigger: 'Fire', bolt: 'Bolt', reload: 'Load', selector: 'Selector', sight: 'Sights', reset: 'Reset',
    loading: 'Loading the model…', errorPrefix: 'Load failed: ',
    magazine: 'Magazine', shots: 'Shots', range: 'Range hits', lastRing: 'Last ring',
    length: 'Length', height: 'Height', width: 'Width', triangles: 'Triangles', parts: 'Parts', materials: 'Materials',
    movingParts: 'Moving parts', merged: 'Merged meshes',
    note: 'Everything above is measured from the model; no real-world specification is shown. The range is game scale.',
    hints: { fire: 'Ready to fire', cycle: 'Work the bolt', reload: 'Reload', safe: 'On safe', busy: 'Working' },
    selectorModes: { safe: 'Safe', semi: 'Semi', auto: 'Auto' },
  },
};

/**
 * The firing cycle each section view shows. The AKM's model has no hammer or firing pin,
 * so its first step says so instead of describing a part that is not in the picture.
 */
const PRINCIPLE: Record<GunId, { zh: string[]; en: string[] }> = {
  'ak47': {
    zh: [
      '扣扳机击发底火（模型未建击锤与击针，剖面里看不到这一段）',
      '燃气经导气管推动枪机框后坐',
      '枪机抽壳，从抛壳窗抛出',
      '复进簧推枪机回位，把弹匣最上一发推入弹膛',
    ],
    en: [
      'The trigger fires the primer (the model has no hammer or firing pin, so this step is not in the picture)',
      'Gas through the gas tube drives the carrier back',
      'The bolt extracts the case and ejects it',
      'The recoil spring returns the bolt and feeds the top round into the chamber',
    ],
  },
  'mosin-nagant': {
    zh: [
      '扣扳机：击针簧推动击针，戳响底火',
      '抬起枪栓后拉：抽出弹壳并抛出',
      '枪栓前推：把弹仓最上一发推入弹膛',
      '桥夹压弹：5 发压入弹仓，托弹板与弹仓簧托住',
    ],
    en: [
      'Trigger: the firing-pin spring drives the pin into the primer',
      'Lift and draw the bolt: the case is extracted and ejected',
      'Push the bolt forward: the top round of the magazine enters the chamber',
      'Stripper clip: five rounds are pressed into the magazine, held by the follower and its spring',
    ],
  },
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function setLabel(button: HTMLElement, text: string): void {
  const label = button.querySelector('span');
  if (label) setText(label, text);
}

export class ArmoryUi {
  private readonly root: HTMLElement;
  private zh: boolean | null = null;
  private readonly gunButtons = new Map<GunId, HTMLButtonElement>();
  private readonly sceneButtons = new Map<SceneId, HTMLButtonElement>();
  private readonly actions = {} as Record<ActionKey, HTMLButtonElement>;
  private readonly sectionButton: HTMLButtonElement;
  private readonly sectionSlider: HTMLInputElement;
  private readonly labelLayer: HTMLElement;
  private readonly legend: HTMLElement;
  private readonly steps: HTMLElement;
  private readonly title: HTMLElement;
  private readonly blurb: HTMLElement;
  private readonly facts: HTMLElement;
  private readonly note: HTMLElement;
  private readonly ammo: HTMLElement;
  private readonly ammoCount: HTMLElement;
  private readonly ammoCapacity: HTMLElement;
  private readonly rounds: HTMLElement;
  private readonly roundsLeft: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly meta: HTMLElement;
  private readonly error: HTMLElement;
  private readonly pins: HTMLElement[] = [];
  private sectionRange = { min: -0.05, max: 0.05 };
  private lastFacts = '';
  private lastLegend = '';
  private lastSteps = '';
  private lastCapacity = -1;

  constructor(mount: HTMLElement, private readonly handlers: ArmoryUiHandlers) {
    this.root = element('div', 'armory-ui');

    const top = element('div', 'armory-top');
    const bar = element('div', 'armory-bar');
    const gunGroup = element('div', 'armory-group');
    const sceneGroup = element('div', 'armory-group');
    const viewGroup = element('div', 'armory-group');
    for (const group of [gunGroup, sceneGroup, viewGroup]) group.setAttribute('role', 'group');
    GUNS.forEach((gun, index) => {
      const button = this.tab(String(index + 1), () => handlers.selectGun(gun.id));
      this.gunButtons.set(gun.id, button);
      gunGroup.append(button);
    });
    for (const scene of SCENES) {
      const button = this.tab('', () => handlers.selectScene(scene.id));
      this.sceneButtons.set(scene.id, button);
      sceneGroup.append(button);
    }
    // The section switch and its cut depth sit with the view tabs, not with the actions.
    this.sectionButton = this.tab(KEYCAPS.section, () => handlers.toggleSection());
    this.sectionSlider = element('input', 'armory-slider');
    this.sectionSlider.type = 'range';
    this.sectionSlider.min = '0';
    this.sectionSlider.max = '1000';
    this.sectionSlider.step = '1';
    this.sectionSlider.hidden = true;
    this.sectionSlider.addEventListener('input', () => {
      const range = this.sectionRange;
      handlers.setSectionCut(range.min + (range.max - range.min) * (Number(this.sectionSlider.value) / 1000));
    });
    viewGroup.append(this.sectionButton, this.sectionSlider);
    bar.append(gunGroup, sceneGroup, viewGroup);

    const panel = element('section', 'armory-panel');
    this.title = element('h2', 'armory-title');
    this.blurb = element('p', 'armory-blurb');
    this.facts = element('div', 'armory-facts');
    this.legend = element('ol', 'armory-legend');
    this.legend.hidden = true;
    this.steps = element('div', 'armory-principle');
    this.steps.hidden = true;
    this.note = element('p', 'armory-note');
    panel.append(this.title, this.blurb, this.facts, this.legend, this.steps, this.note);
    top.append(bar, panel);

    // Numbered balloons over the cut face; the legend in the card carries the names.
    this.labelLayer = element('div', 'armory-labels');
    this.labelLayer.setAttribute('aria-hidden', 'true');

    const bottom = element('div', 'armory-bottom');
    const deck = element('div', 'armory-console');
    const status = element('p', 'armory-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    this.ammo = element('span', 'armory-ammo');
    this.ammoCount = element('b', '', '0');
    this.ammoCapacity = element('small', '', '/0');
    this.rounds = element('span', 'armory-rounds');
    this.roundsLeft = element('i', '');
    this.rounds.append(this.roundsLeft);
    this.ammo.append(element('span', 'armory-ammo-label'), this.ammoCount, this.ammoCapacity, this.rounds);
    this.hint = element('span', 'armory-hint');
    this.meta = element('span', 'armory-meta');
    status.append(this.ammo, this.hint, this.meta);
    this.error = element('p', 'armory-error');
    this.error.setAttribute('role', 'alert');
    this.error.hidden = true;

    const actionGroup = element('div', 'armory-group');
    actionGroup.setAttribute('role', 'group');
    const onClick: Partial<Record<ActionKey, () => void>> = {
      bolt: () => handlers.cycle(),
      reload: () => handlers.reload(),
      selector: () => handlers.cycleSelector(),
      sight: () => handlers.toggleSight(),
      reset: () => handlers.resetCamera(),
    };
    for (const key of ACTIONS) {
      const button = this.tab(KEYCAPS[key], onClick[key]);
      button.classList.add('armory-action', `armory-action-${key}`);
      this.actions[key] = button;
      actionGroup.append(button);
    }
    deck.append(status, actionGroup);
    bottom.append(this.error, deck);
    this.root.append(this.labelLayer, top, bottom);
    this.bindTrigger();
    mount.append(this.root);
  }

  update(state: HudState, zh: boolean): void {
    if (zh !== this.zh) this.setLanguage(zh);
    const text = TEXT[zh ? 'zh' : 'en'];
    for (const [id, button] of this.gunButtons) button.setAttribute('aria-pressed', String(id === state.gunId));
    for (const [id, button] of this.sceneButtons) button.setAttribute('aria-pressed', String(id === state.sceneId));

    const snapshot = state.snapshot;
    const action = snapshot?.action ?? null;
    const ready = Boolean(snapshot?.ready) && !state.loading;
    const idle = !ready || !action || action.busy;
    this.actions.trigger.disabled = idle || !action || action.hint === 'safe' || action.hint === 'reload'
      || (action.kind === 'bolt-action' && !action.chambered);
    this.actions.bolt.disabled = idle || !action || action.kind !== 'bolt-action';
    this.actions.reload.disabled = idle || !action || action.magazine >= action.capacity;
    this.actions.selector.hidden = !snapshot?.hasSelector;
    this.actions.selector.disabled = idle;
    this.actions.sight.disabled = !ready || !snapshot?.hasSight;
    this.actions.sight.setAttribute('aria-pressed', String(Boolean(snapshot?.sight)));
    this.actions.reset.disabled = !ready;

    const entry = GUNS.find(gun => gun.id === state.gunId) ?? GUNS[0];
    setText(this.title, zh ? entry.nameZh : entry.nameEn);
    setText(this.blurb, zh ? entry.blurbZh : entry.blurbEn);

    const stats = snapshot?.stats;
    const measure = snapshot?.measure;
    const cells: [string, string, string][] = stats && measure && snapshot
      ? [
        [text.length, stats.lengthM.toFixed(3), 'm'],
        [text.height, stats.heightM.toFixed(3), 'm'],
        [text.width, stats.widthM.toFixed(3), 'm'],
        [text.triangles, stats.triangles.toLocaleString('en-US'), ''],
        [text.parts, String(stats.parts), ''],
        [text.materials, String(stats.materials), ''],
        [text.movingParts, String(measure.movingParts), ''],
        [text.merged, String(snapshot.mergedMeshes), ''],
      ]
      : [];
    const facts = cells.map(cell => cell.join('|')).join(';');
    if (facts !== this.lastFacts) {
      this.facts.replaceChildren(...cells.map(([label, value, unit]) => {
        const cell = element('div', 'armory-cell');
        const valueNode = element('span', 'armory-cell-value', value);
        // The unit keeps a leading space so the card's text still reads "0.881 m".
        if (unit) valueNode.append(element('small', '', ` ${unit}`));
        cell.append(valueNode, element('span', 'armory-cell-label', label));
        return cell;
      }));
      this.lastFacts = facts;
    }

    const section = snapshot?.section ?? null;
    this.root.classList.toggle('is-section', Boolean(section?.enabled));
    this.sectionButton.disabled = !ready || !section;
    this.sectionButton.setAttribute('aria-pressed', String(Boolean(section?.enabled)));
    this.sectionSlider.hidden = !section?.enabled;
    if (section) {
      this.sectionRange = { min: section.min, max: section.max };
      if (document.activeElement !== this.sectionSlider) {
        const span = section.max - section.min || 1;
        this.sectionSlider.value = String(Math.round(((section.cut - section.min) / span) * 1000));
      }
    }

    const callouts = section?.enabled ? snapshot?.labels ?? [] : [];
    const legendKey = `${state.gunId}|${zh ? 'zh' : 'en'}|${callouts.map(item => item.zh).join(',')}`;
    if (legendKey !== this.lastLegend) {
      this.legend.replaceChildren(...callouts.map((item, index) => {
        const row = element('li', '');
        row.append(element('b', '', String(index + 1)), element('span', '', zh ? item.zh : item.en));
        return row;
      }));
      this.lastLegend = legendKey;
    }
    this.legend.hidden = callouts.length === 0;

    // The section is there to show how the gun fires, so the card spells the cycle out.
    const principle = section?.enabled ? PRINCIPLE[state.gunId] : null;
    const stepsKey = principle ? `${state.gunId}|${zh ? 'zh' : 'en'}` : '';
    if (stepsKey !== this.lastSteps) {
      this.steps.replaceChildren(
        ...(principle
          ? [
            element('h3', 'armory-principle-title', text.principle),
            ...(zh ? principle.zh : principle.en).map((step, index) => {
              const row = element('p', 'armory-principle-step');
              row.append(element('b', '', String(index + 1)), element('span', '', step));
              return row;
            }),
          ]
          : []),
      );
      this.lastSteps = stepsKey;
    }
    this.steps.hidden = !principle;
    while (this.pins.length < callouts.length) {
      const pin = element('span', 'armory-pin');
      this.labelLayer.append(pin);
      this.pins.push(pin);
    }
    for (let index = 0; index < this.pins.length; index++) {
      const pin = this.pins[index];
      const item = callouts[index];
      if (!item || !item.visible) {
        if (!pin.hidden) pin.hidden = true;
        continue;
      }
      if (pin.hidden) pin.hidden = false;
      setText(pin, String(index + 1));
      pin.style.left = `${(item.x * 100).toFixed(2)}%`;
      pin.style.top = `${(item.y * 100).toFixed(2)}%`;
    }

    // Ammunition is the one number worth a gauge: rounds left as ticks, state as words.
    const loaded = !state.loading && snapshot !== null && action !== null;
    this.ammo.hidden = !loaded;
    if (snapshot && action) {
      if (action.capacity !== this.lastCapacity) {
        this.lastCapacity = action.capacity;
        this.rounds.style.setProperty('--n', String(action.capacity));
        this.rounds.classList.toggle('is-few', action.capacity <= 10);
      }
      setText(this.ammoCount, String(action.magazine));
      setText(this.ammoCapacity, `/${action.capacity}`);
      this.roundsLeft.style.width = `${(action.magazine / action.capacity) * 100}%`;
      const meta: string[] = [];
      if (snapshot.hasSelector) meta.push(`${text.selector} ${text.selectorModes[action.selector]}`);
      if (action.shots > 0) meta.push(`${text.shots} ${action.shots}`);
      if (snapshot.sceneId === 'range') {
        meta.push(`${text.range} ${snapshot.range.hits}/${snapshot.range.shots} · ${text.lastRing} ${snapshot.range.lastRing}`);
      }
      setText(this.meta, meta.join(' · '));
      this.hint.dataset.hint = action.hint;
      setText(this.hint, text.hints[action.hint]);
    } else {
      this.hint.dataset.hint = 'busy';
      setText(this.hint, text.loading);
      setText(this.meta, '');
    }

    this.error.hidden = !state.error;
    setText(this.error, state.error ? `${text.errorPrefix}${state.error}` : '');
  }

  dispose(): void {
    this.root.remove();
  }

  /** A tab: an optional keycap and a label. The same shape serves tabs and actions. */
  private tab(keycap: string, onClick?: () => void): HTMLButtonElement {
    const button = element('button', 'armory-button');
    button.type = 'button';
    if (keycap) button.append(element('kbd', 'armory-key', keycap));
    button.append(element('span', ''));
    if (onClick) button.addEventListener('click', onClick);
    return button;
  }

  private setLanguage(zh: boolean): void {
    this.zh = zh;
    const text = TEXT[zh ? 'zh' : 'en'];
    const groups = this.root.querySelectorAll('.armory-bar .armory-group');
    groups[0]?.setAttribute('aria-label', text.guns);
    groups[1]?.setAttribute('aria-label', text.scenes);
    groups[2]?.setAttribute('aria-label', text.section);
    for (const gun of GUNS) {
      const button = this.gunButtons.get(gun.id);
      if (button) setLabel(button, zh ? gun.nameZh : gun.nameEn);
    }
    for (const scene of SCENES) {
      const button = this.sceneButtons.get(scene.id);
      if (button) setLabel(button, zh ? scene.nameZh : scene.nameEn);
    }
    for (const key of ACTIONS) setLabel(this.actions[key], text[key]);
    setLabel(this.sectionButton, text.section);
    this.sectionSlider.setAttribute('aria-label', text.sectionDepth);
    this.root.querySelector('.armory-console .armory-group')?.setAttribute('aria-label', text.actions);
    const ammoLabel = this.ammo.querySelector<HTMLElement>('.armory-ammo-label');
    if (ammoLabel) setText(ammoLabel, text.magazine);
    setText(this.note, text.note);
    this.lastFacts = '';
    this.lastLegend = '';
    this.lastSteps = '';
  }

  /** The trigger is a hold control: pointer and keyboard both drive the same action. */
  private bindTrigger(): void {
    const button = this.actions.trigger;
    const down = (event: Event) => {
      event.preventDefault();
      this.handlers.triggerDown();
    };
    const up = (event: Event) => {
      event.preventDefault();
      this.handlers.triggerUp();
    };
    button.addEventListener('pointerdown', down);
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) button.addEventListener(type, up);
    button.addEventListener('keydown', event => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      if (!event.repeat) this.handlers.triggerDown();
    });
    button.addEventListener('keyup', event => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      this.handlers.triggerUp();
    });
  }
}
