import { chipText, TABLE_FONT } from './texasholdTheme.js';

export type PokerActionId = 'fold' | 'call' | 'raise' | 'all-in' | 'next' | 'cancel' | 'details';

export interface PokerAction {
  id: PokerActionId;
  label: string;
  enabled: boolean;
  primary?: boolean;
  tone?: 'fold' | 'call' | 'raise' | 'all-in' | 'confirm-allin' | 'neutral';
}

export interface PokerSizingPreset {
  id: string;
  label: string;
  value: number;
  enabled: boolean;
}

export interface PokerSizingOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  min: number;
  max: number;
  step: number;
  value: number;
  label: string;
  valueText: string;
  presets: PokerSizingPreset[];
  floating?: boolean;
}

const glyphs = {
  fold: 'M5 5l14 14M19 5 5 19',
  cancel: 'M5 5l14 14M19 5 5 19',
  call: 'M4 12.5 9.5 18 20 6',
  raise: 'm5 16 7-7 7 7M5 10l7-7 7 7',
  'all-in': 'M3 7a9 4 0 1 0 18 0 9 4 0 1 0-18 0M3 7v10a9 4 0 0 0 18 0V7M3 12a9 4 0 0 0 18 0M9 7h6',
  details: 'M4 3h16v18H4zM8 8h8m-8 4h8m-8 4h4',
  next: 'M3 12h17m-7-7 7 7-7 7',
  adjust: 'M3 7h4m6 0h8M3 17h9m6 0h3M7 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
};

function icon(doc: Document, action: keyof typeof glyphs) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = doc.createElementNS(ns, 'path');
  path.setAttribute('d', glyphs[action]);
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

/** Native, game-owned controls + accessible raise sizing bar. Coordinates are CSS pixels in the canvas parent. */
export class PokerActions {
  private readonly root: HTMLDivElement;
  private readonly adjust: HTMLButtonElement;
  private readonly sizingRoot: HTMLDivElement;
  private readonly sizingLabel: HTMLLabelElement;
  private readonly sizingPresetsWrap: HTMLDivElement;
  private readonly sizingSlider: HTMLInputElement;
  private readonly sizingReadout: HTMLSpanElement;
  private readonly presetButtons = new Map<string, HTMLButtonElement>();
  private readonly status: HTMLDivElement;
  private readonly details: HTMLDivElement;
  private readonly detailsTitle: HTMLDivElement;
  private readonly detailsBody: HTMLDivElement;
  private readonly buttons = new Map<PokerActionId, HTMLButtonElement>();
  private hidden = true;
  private dark: boolean | undefined;
  private destroyed = false;

  constructor(
    canvas: HTMLCanvasElement,
    onAction: (id: PokerActionId) => void,
    onRaiseSize: (amount: number) => void,
    onToggle: () => void,
  ) {
    const parent = canvas.parentElement;
    if (!parent) throw new Error('PokerActions requires a canvas parent');
    const document = canvas.ownerDocument;

    this.root = document.createElement('div');
    this.root.dataset.texasholdActions = '';
    this.root.hidden = true;
    this.root.style.cssText = 'position:absolute;display:none;gap:8px;box-sizing:border-box;z-index:2;';

    const style = document.createElement('style');
    style.textContent = `
      [data-texashold-actions] > button,
      [data-texashold-sizing] button, [data-texashold-adjust] {
        appearance:none;box-sizing:border-box;min-width:0;cursor:pointer;touch-action:manipulation;
        margin:0;padding:0 5px;border:1px solid transparent;border-radius:8px;
        background:transparent;color:var(--poker-text);font:500 14px/1.2 ${TABLE_FONT};
        font-variant-numeric:tabular-nums;font-synthesis:none;
      }
      [data-texashold-actions] > button {
        width:100%;height:var(--target);align-items:center;justify-content:center;gap:0.48em;
        font-size:var(--label);font-weight:535;border-radius:clamp(9px,1.3vh,15px);
        background:var(--poker-surface);border-color:var(--poker-border);
      }
      [data-texashold-actions] > button span {pointer-events:none;word-break:keep-all}
      [data-texashold-actions] > button[data-tone="confirm-allin"] {font-size:min(var(--label),var(--confirmation))}
      [data-texashold-actions]:not([data-tight]) > button span:lang(zh) {letter-spacing:0.065em}
      [data-texashold-actions] > button strong {font-size:1.06em;font-weight:630;letter-spacing:0}
      [data-texashold-actions] svg, [data-texashold-adjust] svg {
        height:1.06em;width:1.06em;pointer-events:none;flex:none;
      }
      [data-texashold-actions][data-tight] > button svg { display:none; }
      [data-texashold-actions] > button[data-tone="raise"]:enabled {
        border-color:var(--poker-gold-border);color:var(--poker-gold-text);
      }
      [data-texashold-actions] > button[data-tone="all-in"]:enabled {color:var(--poker-risk)}
      [data-texashold-actions] > button[data-primary]:enabled {
        background:var(--poker-accent);border-color:transparent;color:var(--poker-on-accent);
      }
      [data-texashold-actions] > button[data-tone="confirm-allin"]:enabled {
        background:#a83440;border-color:transparent;color:white;
      }
      [data-texashold-actions] > button:enabled:hover, [data-texashold-adjust]:hover,
      [data-texashold-sizing] button:enabled:hover { border-color:var(--poker-gold-accent);filter:brightness(1.06) }
      [data-texashold-actions] > button:enabled:active { filter:brightness(.92) }
      [data-texashold-actions] > button:disabled {
        background:var(--poker-disabled);color:var(--poker-muted);border-color:var(--poker-border);
        box-shadow:none;cursor:not-allowed;opacity:1;
      }
      [data-texashold-actions] > button:focus-visible, [data-texashold-adjust]:focus-visible,
      [data-texashold-sizing] button:focus-visible, [data-texashold-details]:focus-visible {
        outline:2px solid var(--poker-focus);outline-offset:2px;
      }
      @media (prefers-reduced-motion: no-preference) {
        [data-texashold-actions] > button, [data-texashold-sizing] button {
          transition:background-color 110ms,border-color 110ms,box-shadow 110ms,filter 110ms,scale 110ms;
        }
        [data-texashold-actions] > button:enabled:active { scale:0.98; }
      }
      [data-texashold-adjust] {
        position:absolute;z-index:3;height:44px;width:56px;
        border-color:transparent;background:transparent;color:var(--poker-gold-text);
      }
      [data-texashold-adjust] svg { height:23px;width:23px;vertical-align:middle; }
      [data-texashold-sizing] {
        position:absolute;box-sizing:border-box;z-index:3;display:none;align-items:center;gap:12px;
        border-radius:12px;color:var(--poker-text);
        font:500 14px/1 ${TABLE_FONT};font-variant-numeric:tabular-nums;
      }
      [data-texashold-sizing] .poker-sr-only {
        position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
        clip-path:inset(50%);white-space:nowrap;border:0;
      }
      [data-texashold-sizing] .poker-presets { display:flex;align-items:center;gap:2px;flex:none;border-radius:9px;background:var(--poker-surface); }
      [data-texashold-sizing] .poker-presets button {
        align-items:center;justify-content:center;height:44px;min-width:clamp(48px,5vw,90px);
        font-size:clamp(14px,1.12vw,18px);font-weight:455;color:var(--poker-muted);white-space:nowrap;
      }
      [data-texashold-sizing] .poker-presets button[aria-pressed="true"] {
        background:var(--poker-selected);color:var(--poker-gold-text);font-weight:555;
      }
      [data-texashold-sizing] .poker-presets button:disabled { opacity:0.42;cursor:not-allowed; }
      [data-texashold-sizing] .poker-readout {
        flex-shrink:0;min-width:3.6em;margin-right:6px;text-align:right;font-weight:610;font-size:clamp(16px,1.42vw,24px);
        color:var(--poker-gold-text);
      }
      [data-texashold-sizing][data-tight] {gap:5px;}
      [data-texashold-sizing][data-tight] .poker-presets {gap:1px;}
      [data-texashold-sizing][data-tight] .poker-readout {font-size:14px}
      [data-texashold-sizing][data-tight] .poker-presets button {font-size:12px;min-width:44px;padding:0 3px;}
      [data-texashold-sizing] input[type="range"] {
        --slider-track-size: 4px;
        --slider-thumb-size: 21px;
        --slider-track-radius: 999px;
        --slider-thumb-radius: 50%;
        --slider-track-color: var(--poker-slider-track);
        --slider-fill-color: var(--poker-gold-accent);
        --slider-thumb-color: var(--poker-gold-accent);
        --slider-direction: to right;
        --attr-min: 20;
        --attr-max: 200;
        --control-value: 20;
        --slider-progress: calc(progress(var(--control-value), var(--attr-min), var(--attr-max)) * 100%);

        appearance:none;flex:1 1 72px;min-width:44px;inline-size:100%;block-size:44px;
        margin:0;padding:0;border:0;border-radius:0;background:transparent;cursor:pointer;
        touch-action:pan-y;
      }
      @supports not (opacity: progress(1, 0, 100)) {
        [data-texashold-sizing] input[type="range"] {
          --slider-progress: calc(
            (var(--control-value) - var(--attr-min)) / max(1, (var(--attr-max) - var(--attr-min))) * 100%
          );
        }
      }
      [data-texashold-sizing] input[type="range"]::-webkit-slider-runnable-track {
        block-size:var(--slider-track-size);border:0;border-radius:var(--slider-track-radius);
        background:linear-gradient(
          var(--slider-direction),
          var(--slider-fill-color) var(--slider-progress),
          var(--slider-track-color) var(--slider-progress)
        );
      }
      [data-texashold-sizing] input[type="range"]::-webkit-slider-thumb {
        -webkit-appearance:none;appearance:none;
        inline-size:var(--slider-thumb-size);block-size:var(--slider-thumb-size);
        margin-block-start:calc((var(--slider-track-size) - var(--slider-thumb-size)) / 2);
        border:2px solid var(--poker-surface);border-radius:var(--slider-thumb-radius);
        background:var(--slider-thumb-color);
        box-shadow:0 1px 4px rgba(0,0,0,0.35);
      }
      [data-texashold-sizing] input[type="range"]::-moz-range-track {
        block-size:var(--slider-track-size);border:0;border-radius:var(--slider-track-radius);
        background:var(--slider-track-color);
      }
      [data-texashold-sizing] input[type="range"]::-moz-range-progress {
        block-size:var(--slider-track-size);border-radius:var(--slider-track-radius);
        background:var(--slider-fill-color);
      }
      [data-texashold-sizing] input[type="range"]::-moz-range-thumb {
        inline-size:var(--slider-thumb-size);block-size:var(--slider-thumb-size);
        border:2px solid var(--poker-surface);border-radius:var(--slider-thumb-radius);
        background:var(--slider-thumb-color);
        box-shadow:0 1px 4px rgba(0,0,0,0.35);
      }
      [data-texashold-sizing] input[type="range"]:focus-visible {
        outline:2px solid var(--poker-focus);outline-offset:-2px;border-radius:6px;
      }
    `;

    this.status = document.createElement('div');
    this.status.setAttribute('role', 'status');
    this.status.setAttribute('aria-live', 'polite');
    this.status.setAttribute('aria-atomic', 'true');
    this.status.style.cssText = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0;';

    // Readable between-hand context, not a second live announcement or a grid item.
    this.details = document.createElement('div');
    this.details.dataset.texasholdDetails = '';
    let detailsId = 'texashold-details';
    for (let suffix = 1; document.getElementById(detailsId); suffix++) {
      detailsId = `texashold-details-${suffix}`;
    }
    this.details.id = detailsId;
    this.details.setAttribute('role', 'region');
    this.details.setAttribute('aria-labelledby', `${detailsId}-title`);
    this.details.tabIndex = 0;
    this.details.hidden = true;
    this.details.style.cssText = `position:absolute;bottom:calc(100% + 14px);left:50%;transform:translateX(-50%);box-sizing:border-box;width:100%;max-width:min(100%,560px);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--poker-border) transparent;padding:16px 18px;border:1px solid var(--poker-gold-border);border-radius:10px;background:var(--poker-surface);color:var(--poker-text);box-shadow:0 8px 24px rgba(0,0,0,0.28);font:400 14px/1.65 ${TABLE_FONT};font-variant-numeric:tabular-nums;white-space:normal;overflow-wrap:anywhere;`;
    this.detailsTitle = document.createElement('div');
    this.detailsTitle.id = `${detailsId}-title`;
    this.detailsTitle.style.cssText = 'font-size:16px;font-weight:600;line-height:1.45;color:var(--poker-gold-text);';
    this.detailsBody = document.createElement('div');
    this.detailsBody.style.cssText = 'margin-top:8px;color:var(--poker-muted);white-space:pre-line;';
    this.details.append(this.detailsTitle, this.detailsBody);
    this.root.append(style, this.details, this.status);

    // Sibling raise-sizing bar (never alters [data-texashold-actions] button count).
    this.sizingRoot = document.createElement('div');
    this.sizingRoot.dataset.texasholdSizing = '';
    this.sizingRoot.hidden = true;
    let sliderId = 'texashold-raise-slider';
    for (let suffix = 1; document.getElementById(sliderId); suffix++) {
      sliderId = `texashold-raise-slider-${suffix}`;
    }
    this.sizingLabel = document.createElement('label');
    this.sizingLabel.htmlFor = sliderId;
    this.sizingLabel.className = 'poker-sr-only';
    this.sizingPresetsWrap = document.createElement('div');
    this.sizingPresetsWrap.className = 'poker-presets';
    this.sizingSlider = document.createElement('input');
    this.sizingSlider.type = 'range';
    this.sizingSlider.id = sliderId;
    this.sizingReadout = document.createElement('span');
    this.sizingReadout.className = 'poker-readout';
    this.sizingReadout.setAttribute('aria-hidden', 'true');
    this.sizingRoot.append(this.sizingLabel, this.sizingPresetsWrap, this.sizingSlider, this.sizingReadout);

    const stopActivationKey = (event: KeyboardEvent) => {
      if (event.key === ' ' || event.key === 'Enter' || event.code === 'Space') {
        event.stopPropagation();
        if (event.type === 'keydown' && event.repeat) event.preventDefault();
      }
    };
    this.root.addEventListener('keydown', stopActivationKey);
    this.root.addEventListener('keyup', stopActivationKey);
    this.root.addEventListener('mousedown', event => event.stopPropagation());
    this.root.addEventListener('click', event => {
      event.stopPropagation();
      if (this.destroyed || this.hidden) return;
      for (const [id, button] of this.buttons) {
        if (event.target === button && !button.disabled && !button.hidden) {
          if (id === 'all-in' && event.detail > 1) return;
          onAction(id);
          return;
        }
      }
    });

    this.sizingRoot.addEventListener('mousedown', event => event.stopPropagation());
    this.sizingRoot.addEventListener('touchstart', event => event.stopPropagation(), { passive: true });
    this.sizingRoot.addEventListener('keydown', event => {
      if (event.key === ' ' || event.key === 'Enter' || event.key.startsWith('Arrow')) {
        event.stopPropagation();
      }
    });
    this.sizingRoot.addEventListener('keyup', event => {
      if (event.key === ' ' || event.key === 'Enter' || event.key.startsWith('Arrow')) {
        event.stopPropagation();
      }
    });
    this.sizingRoot.addEventListener('click', event => {
      event.stopPropagation();
      if (this.destroyed || this.hidden || this.sizingRoot.hidden) return;
      const target = event.target as HTMLElement | null;
      const presetBtn = target?.closest('button[data-preset]') as HTMLButtonElement | null;
      if (presetBtn && !presetBtn.disabled) {
        const value = Number(presetBtn.dataset.value);
        if (Number.isFinite(value)) onRaiseSize(value);
      }
    });
    this.sizingSlider.addEventListener('input', () => {
      if (this.destroyed || this.hidden || this.sizingRoot.hidden) return;
      this.syncSliderVars();
      const value = Number(this.sizingSlider.value);
      if (Number.isFinite(value)) onRaiseSize(value);
    });

    this.sizingRoot.id = `${sliderId}-group`;
    this.adjust = document.createElement('button');
    this.adjust.type = 'button';
    this.adjust.hidden = true;
    this.adjust.dataset.texasholdAdjust = '';
    this.adjust.setAttribute('aria-controls', this.sizingRoot.id);
    this.adjust.addEventListener('click', event => {
      event.stopPropagation();
      if (!this.destroyed && !this.hidden && !this.adjust.hidden) onToggle();
    });
    this.adjust.addEventListener('keydown', stopActivationKey);
    this.adjust.addEventListener('keyup', stopActivationKey);
    parent.append(this.root, this.adjust, this.sizingRoot);
  }

  private syncSliderVars(): void {
    this.sizingSlider.style.setProperty('--attr-min', this.sizingSlider.min || '0');
    this.sizingSlider.style.setProperty('--attr-max', this.sizingSlider.max || '100');
    this.sizingSlider.style.setProperty('--control-value', this.sizingSlider.value || '0');
  }

  sync(options: {
    actions: PokerAction[];
    x: number;
    y: number;
    width: number;
    columns: number;
    buttonHeight: number;
    top: number;
    adjustLabel?: string;
    dark: boolean;
    hidden: boolean;
    status: string;
    details?: { title: string; body: string };
    sizing?: PokerSizingOptions | null;
  }): void {
    if (this.destroyed) return;
    const { actions, x, y, width, columns, dark, hidden, status, details, sizing } = options;
    this.hidden = hidden;
    if (this.root.hidden !== hidden) this.root.hidden = hidden;
    const layout: Record<string, string> = {
      display: hidden ? 'none' : 'grid',
      '--target': `${options.buttonHeight}px`,
      '--label': `${width / columns < 125 ? 13 : Math.min(23, Math.floor(width / columns / 8.8), Math.max(15, Math.round(options.buttonHeight * 0.306)))}px`,
      '--confirmation': `${Math.max(13, Math.floor(width / columns / 10.8))}px`,
      'column-gap': `${Math.max(8, Math.round(width * 0.012))}px`,
      left: `${x}px`,
      top: `${y}px`,
      width: `${Math.max(0, width)}px`,
      'grid-template-columns': `repeat(${Number.isFinite(columns) ? Math.max(1, Math.floor(columns)) : 1}, minmax(0, 1fr))`,
    };
    for (const [property, value] of Object.entries(layout)) {
      if (this.root.style.getPropertyValue(property) !== value) this.root.style.setProperty(property, value);
    }

    this.root.toggleAttribute('data-tight', width / columns < 156);
    if (this.dark !== dark) {
      this.dark = dark;
      const palette: Record<string, string> = {
        surface: dark ? '#1a2224' : '#fafaf7',
        text: dark ? '#f6f4ee' : '#212b2b',
        border: dark ? '#303839' : '#d5d6d0',
        accent: dark ? '#edd6ad' : '#253e38',
        'on-accent': dark ? '#27231b' : '#fffdf8',
        focus: dark ? '#f5dfad' : '#286554',
        risk: dark ? '#efb9b5' : '#8c3743',
        disabled: dark ? '#151c1d' : '#e6e7e2',
        muted: dark ? '#b2bdbc' : '#535e5b',
        'gold-accent': dark ? '#e2c79b' : '#866330',
        'gold-border': dark ? '#8a795c' : '#ac966c',
        'gold-text': dark ? '#eed7ae' : '#765323',
        selected: dark ? '#3b3831' : '#e9e3d7',
        'slider-track': dark ? '#3e4a49' : '#b9c3bf',
      };
      for (const [name, value] of Object.entries(palette)) {
        this.root.style.setProperty(`--poker-${name}`, value);
        this.adjust.style.setProperty(`--poker-${name}`, value);
        this.sizingRoot.style.setProperty(`--poker-${name}`, value);
      }
    }

    // Sync sibling raise sizing bar
    const showSizing = !hidden && !!sizing;
    if (this.sizingRoot.hidden !== !showSizing) this.sizingRoot.hidden = !showSizing;
    const toggle = !!options.adjustLabel && !hidden;
    if (this.adjust.hidden === toggle) this.adjust.hidden = !toggle;
    if (toggle && options.adjustLabel) {
      this.adjust.style.left = `${x + width - 56}px`;
      this.adjust.style.top = `${y - 44}px`;
      if (this.adjust.getAttribute('aria-expanded') !== String(showSizing)) {
        this.adjust.setAttribute('aria-expanded', String(showSizing));
        this.adjust.replaceChildren(icon(this.root.ownerDocument, showSizing ? 'cancel' : 'adjust'));
      }
      if (this.adjust.title !== options.adjustLabel) {
        this.adjust.title = options.adjustLabel;
        this.adjust.setAttribute('aria-label', options.adjustLabel);
      }
    }
    if (showSizing && sizing) {
      this.sizingRoot.toggleAttribute('data-tight', sizing.width < 400);
      const sizingLayout: Record<string, string> = {
        display: 'flex',
        left: `${sizing.x}px`,
        top: `${sizing.y}px`,
        width: `${Math.max(0, sizing.width)}px`,
        height: `${sizing.height}px`,
      };
      for (const [property, value] of Object.entries(sizingLayout)) {
        if (this.sizingRoot.style.getPropertyValue(property) !== value) {
          this.sizingRoot.style.setProperty(property, value);
        }
      }
      if (this.sizingLabel.textContent !== sizing.label) this.sizingLabel.textContent = sizing.label;
      const minStr = String(sizing.min);
      const maxStr = String(sizing.max);
      const stepStr = String(sizing.step);
      const valStr = String(sizing.value);
      if (this.sizingSlider.min !== minStr) this.sizingSlider.min = minStr;
      if (this.sizingSlider.max !== maxStr) this.sizingSlider.max = maxStr;
      if (this.sizingSlider.step !== stepStr) this.sizingSlider.step = stepStr;
      if (this.sizingSlider.value !== valStr) this.sizingSlider.value = valStr;
      const sliderDisabled = sizing.max <= sizing.min;
      if (this.sizingSlider.disabled !== sliderDisabled) this.sizingSlider.disabled = sliderDisabled;
      if (this.sizingSlider.getAttribute('aria-valuetext') !== sizing.valueText) {
        this.sizingSlider.setAttribute('aria-valuetext', sizing.valueText);
      }
      this.syncSliderVars();
      const displayed = chipText(sizing.value);
      if (this.sizingReadout.textContent !== displayed) this.sizingReadout.textContent = displayed;

      const presetIds = new Set(sizing.presets.map(p => p.id));
      for (const [id, btn] of this.presetButtons) {
        if (!presetIds.has(id)) {
          btn.hidden = true;
          btn.disabled = true;
          btn.style.display = 'none';
        }
      }
      let presetCursor: ChildNode | null = this.sizingPresetsWrap.firstChild;
      for (const preset of sizing.presets) {
        let btn = this.presetButtons.get(preset.id);
        if (!btn) {
          btn = this.root.ownerDocument.createElement('button');
          btn.type = 'button';
          btn.dataset.preset = preset.id;
          this.presetButtons.set(preset.id, btn);
        }
        if (btn.textContent !== preset.label) btn.textContent = preset.label;
        const valAttr = String(preset.value);
        if (btn.dataset.value !== valAttr) btn.dataset.value = valAttr;
        if (btn.hidden) btn.hidden = false;
        if (btn.style.display !== 'inline-flex') btn.style.display = 'inline-flex';
        const disabled = !preset.enabled;
        if (btn.disabled !== disabled) btn.disabled = disabled;
        const active = preset.enabled && preset.value === sizing.value;
        if (btn.getAttribute('aria-pressed') !== String(active)) {
          btn.setAttribute('aria-pressed', String(active));
        }
        if (btn !== presetCursor) this.sizingPresetsWrap.insertBefore(btn, presetCursor);
        presetCursor = btn.nextSibling;
      }
    } else if (this.sizingRoot.style.display !== 'none') {
      this.sizingRoot.style.display = 'none';
      this.sizingSlider.disabled = true;
      for (const button of this.presetButtons.values()) button.disabled = true;
    }

    if (this.status.textContent !== status) this.status.textContent = status;
    const detailsHidden = hidden || !details;
    const returnDetailsFocus = detailsHidden && !hidden && this.details.contains(this.root.ownerDocument.activeElement)
      && actions.some(action => action.id === 'details' && action.enabled);
    if (this.details.hidden !== detailsHidden) this.details.hidden = detailsHidden;
    const detailsButton = this.buttons.get('details');
    if (detailsButton && detailsButton.getAttribute('aria-expanded') !== String(!detailsHidden)) {
      detailsButton.setAttribute('aria-expanded', String(!detailsHidden));
    }
    if (details) {
      this.details.style.maxHeight = `${Math.min(width < 480 ? 180 : 340, y - options.top - 36)}px`;
      if (this.detailsTitle.textContent !== details.title) this.detailsTitle.textContent = details.title;
      if (this.detailsBody.textContent !== details.body) this.detailsBody.textContent = details.body;
    }

    const focused = this.root.ownerDocument.activeElement;
    const present = new Set(actions.map(action => action.id));
    for (const [id, button] of this.buttons) {
      if (!present.has(id)) {
        if (!button.hidden) button.hidden = true;
        if (!button.disabled) button.disabled = true;
        if (button.style.display !== 'none') button.style.display = 'none';
      }
    }
    let cursor = this.status.nextSibling;
    for (const action of actions) {
      let button = this.buttons.get(action.id);
      if (!button) {
        button = this.root.ownerDocument.createElement('button');
        button.type = 'button';
        button.dataset.action = action.id;
        if (action.id === 'details') {
          button.setAttribute('aria-controls', this.details.id);
          button.setAttribute('aria-expanded', String(!detailsHidden));
        }
        button.append(icon(this.root.ownerDocument, action.id), this.root.ownerDocument.createElement('span'));
        this.buttons.set(action.id, button);
      }
      if (button.textContent !== action.label) {
        const label = button.lastElementChild!;
        const amount = action.label.match(/[\d,]+$/)?.[0];
        if (amount) {
          const value = this.root.ownerDocument.createElement('strong');
          value.textContent = amount;
          label.replaceChildren(action.label.slice(0, -amount.length), value);
        } else label.textContent = action.label;
      }
      if (button.hidden) button.hidden = false;
      const disabled = hidden || !action.enabled;
      if (button.disabled !== disabled) button.disabled = disabled;
      if (button.hasAttribute('data-primary') !== !!action.primary) {
        button.toggleAttribute('data-primary', !!action.primary);
      }
      const tone = action.tone ?? '';
      if ((button.dataset.tone ?? '') !== tone) {
        if (tone) button.dataset.tone = tone;
        else delete button.dataset.tone;
      }
      if (button.style.display !== 'flex') button.style.display = 'flex';
      if (button !== cursor) this.root.insertBefore(button, cursor);
      cursor = button.nextSibling;
    }
    if (returnDetailsFocus) this.buttons.get('details')?.focus({ preventScroll: true });
    if (!hidden && focused === this.buttons.get('cancel') && !present.has('cancel')) {
      const allIn = this.buttons.get('all-in');
      if (allIn && !allIn.disabled && !allIn.hidden) allIn.focus({ preventScroll: true });
    }
    if (!hidden && focused !== this.root.ownerDocument.activeElement) {
      for (const button of this.buttons.values()) {
        if (focused === button && !button.disabled && !button.hidden) {
          button.focus({ preventScroll: true });
          break;
        }
      }
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.hidden = true;
    this.sizingRoot.remove();
    this.adjust.remove();
    this.root.remove();
    this.buttons.clear();
    this.presetButtons.clear();
  }
}
