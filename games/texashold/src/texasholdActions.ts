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
  min: number;
  max: number;
  step: number;
  value: number;
  label: string;
  valueText: string;
  presets: PokerSizingPreset[];
  floating?: boolean;
}

/** Native, game-owned controls + accessible raise sizing bar. Coordinates are CSS pixels in the canvas parent. */
export class PokerActions {
  private readonly root: HTMLDivElement;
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
    onRaiseSize?: (amount: number) => void,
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
      [data-texashold-actions] > button {
        background:var(--poker-surface);color:var(--poker-text);border-color:var(--poker-border);
        border-style:solid;cursor:pointer;
        box-shadow:0 2px 8px rgba(0,0,0,0.16), inset 0 1px 0 rgba(255,255,255,0.08);
        transition:background-color 110ms ease,border-color 110ms ease,box-shadow 110ms ease,filter 110ms ease;
      }
      [data-texashold-actions] > button[data-tone="raise"]:enabled {
        border-color:var(--poker-gold-border);
        background:var(--poker-raise-bg);
      }
      [data-texashold-actions] > button[data-tone="all-in"]:enabled {
        border-color:var(--poker-allin-border);
      }
      [data-texashold-actions] > button[data-primary] {
        background:var(--poker-accent);color:var(--poker-on-accent);border-color:var(--poker-accent);
        box-shadow:0 3px 12px rgba(15,118,110,0.28), inset 0 1px 0 rgba(255,255,255,0.22);
      }
      [data-texashold-actions] > button[data-tone="confirm-allin"] {
        background:var(--poker-confirm-bg);color:#ffffff;border-color:var(--poker-confirm-border);
        box-shadow:0 3px 14px rgba(180,36,52,0.34), inset 0 1px 0 rgba(255,255,255,0.2);
      }
      [data-texashold-actions] > button:enabled:hover {
        box-shadow:0 4px 12px rgba(0,0,0,0.24), inset 0 0 0 1px currentColor;
      }
      [data-texashold-actions] > button:enabled:active {
        filter:brightness(.93);
      }
      [data-texashold-actions] > button:disabled {
        background:var(--poker-disabled);color:var(--poker-muted);border-color:var(--poker-border);
        box-shadow:none;cursor:not-allowed;opacity:1;
      }
      [data-texashold-actions] > button:focus-visible,
      [data-texashold-sizing] button:focus-visible {
        outline:3px solid var(--poker-accent);outline-offset:3px;
      }
      [data-texashold-details]:focus-visible {
        outline:3px solid var(--poker-accent);outline-offset:2px;
      }
      @media (prefers-reduced-motion: no-preference) {
        [data-texashold-actions] > button {
          transition:background-color 110ms ease,border-color 110ms ease,box-shadow 110ms ease,filter 110ms ease,scale 110ms ease-out;
        }
        [data-texashold-actions] > button:enabled:active {
          scale:0.98;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        [data-texashold-actions] > button,
        [data-texashold-sizing] button { transition:none; }
      }

      /* Precision Bet Sizing Bar & Native Range Slider (separate WebKit/Firefox blocks) */
      [data-texashold-sizing] {
        position:absolute;box-sizing:border-box;z-index:3;
        display:none;align-items:center;gap:8px;padding:0 10px;
        border:1px solid var(--poker-border);border-radius:10px;
        background:var(--poker-sizing-bg);color:var(--poker-text);
        box-shadow:0 4px 14px rgba(0,0,0,0.18);
        font:500 12px/1 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
        font-variant-numeric:tabular-nums;
      }
      [data-texashold-sizing] .poker-sr-only {
        position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
        clip-path:inset(50%);white-space:nowrap;border:0;
      }
      [data-texashold-sizing] .poker-presets {
        display:flex;align-items:center;gap:4px;flex-shrink:0;
      }
      [data-texashold-sizing] .poker-presets button {
        appearance:none;box-sizing:border-box;height:28px;min-width:38px;padding:0 8px;margin:0;
        border:1px solid var(--poker-border);border-radius:7px;
        background:var(--poker-surface);color:var(--poker-text);
        font:600 11px/1 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
        cursor:pointer;touch-action:manipulation;white-space:nowrap;
        transition:background-color 100ms ease,border-color 100ms ease,color 100ms ease;
      }
      [data-texashold-sizing] .poker-presets button[aria-pressed="true"] {
        background:var(--poker-gold-pill-bg);border-color:var(--poker-gold-border);color:var(--poker-gold-text);
      }
      [data-texashold-sizing] .poker-presets button:enabled:hover {
        border-color:var(--poker-gold-border);
      }
      [data-texashold-sizing] .poker-presets button:disabled {
        opacity:0.42;cursor:not-allowed;
      }
      [data-texashold-sizing] .poker-readout {
        flex-shrink:0;min-width:34px;text-align:right;font-weight:700;font-size:13px;
        color:var(--poker-gold-text);
      }
      [data-texashold-sizing] input[type="range"] {
        --slider-track-size: 6px;
        --slider-thumb-size: 18px;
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

        appearance:none;flex:1 1 72px;min-width:54px;inline-size:100%;block-size:36px;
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
        outline:3px solid var(--poker-accent);outline-offset:2px;border-radius:6px;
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
    this.details.style.cssText = 'position:absolute;bottom:calc(100% + 28px);left:50%;transform:translateX(-50%);box-sizing:border-box;width:100%;max-width:min(100%,460px);max-height:min(180px, calc(100dvh - 160px));overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--poker-border) transparent;padding:10px 14px;border:1px solid var(--poker-gold-border);border-radius:10px;background:var(--poker-surface);color:var(--poker-text);box-shadow:0 8px 24px rgba(0,0,0,0.28);font:400 14px/1.5 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums;white-space:normal;overflow-wrap:anywhere;';
    this.detailsTitle = document.createElement('div');
    this.detailsTitle.id = `${detailsId}-title`;
    this.detailsTitle.style.cssText = 'font-size:14px;font-weight:700;line-height:1.4;color:var(--poker-gold-text);';
    this.detailsBody = document.createElement('div');
    this.detailsBody.style.cssText = 'margin-top:4px;color:var(--poker-muted);white-space:pre-line;';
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
      if (this.destroyed || this.hidden || !onRaiseSize) return;
      const target = event.target as HTMLElement | null;
      const presetBtn = target?.closest('button[data-preset]') as HTMLButtonElement | null;
      if (presetBtn && !presetBtn.disabled) {
        const value = Number(presetBtn.dataset.value);
        if (Number.isFinite(value)) onRaiseSize(value);
      }
    });
    this.sizingSlider.addEventListener('input', () => {
      if (this.destroyed || this.hidden) return;
      this.syncSliderVars();
      const value = Number(this.sizingSlider.value);
      if (Number.isFinite(value)) onRaiseSize?.(value);
    });

    parent.append(this.root, this.sizingRoot);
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
      left: `${x}px`,
      top: `${y}px`,
      width: `${Math.max(0, width)}px`,
      'grid-template-columns': `repeat(${Number.isFinite(columns) ? Math.max(1, Math.floor(columns)) : 1}, minmax(0, 1fr))`,
    };
    for (const [property, value] of Object.entries(layout)) {
      if (this.root.style.getPropertyValue(property) !== value) this.root.style.setProperty(property, value);
    }

    if (this.dark !== dark) {
      this.dark = dark;
      const palette: Record<string, string> = {
        surface: dark ? '#14201c' : '#ffffff',
        text: dark ? '#edf5f1' : '#14231f',
        border: dark ? '#344940' : '#c3d0c9',
        accent: dark ? '#5eead4' : '#0f766e',
        'on-accent': dark ? '#0e1d19' : '#ffffff',
        disabled: dark ? '#182420' : '#e7edea',
        muted: dark ? '#99b0a5' : '#566b62',
        'gold-accent': dark ? '#e2bd6c' : '#b88224',
        'gold-border': dark ? 'rgba(226, 189, 108, 0.56)' : 'rgba(184, 130, 36, 0.55)',
        'gold-text': dark ? '#f3d48c' : '#85580f',
        'gold-pill-bg': dark ? 'rgba(226, 189, 108, 0.18)' : 'rgba(226, 189, 108, 0.24)',
        'raise-bg': dark ? '#1c2620' : '#fdfbf5',
        'allin-border': dark ? 'rgba(224, 102, 114, 0.5)' : 'rgba(186, 48, 64, 0.4)',
        'confirm-bg': dark ? '#b82538' : '#b82538',
        'confirm-border': dark ? '#f27c88' : '#96192a',
        'sizing-bg': dark ? 'rgba(14, 24, 21, 0.94)' : 'rgba(255, 255, 255, 0.96)',
        'slider-track': dark ? '#344b42' : '#c6d3cc',
      };
      for (const [name, value] of Object.entries(palette)) {
        this.root.style.setProperty(`--poker-${name}`, value);
        this.sizingRoot.style.setProperty(`--poker-${name}`, value);
      }
    }

    // Sync sibling raise sizing bar
    const showSizing = !hidden && !!sizing;
    if (this.sizingRoot.hidden !== !showSizing) this.sizingRoot.hidden = !showSizing;
    if (showSizing && sizing) {
      const sizingLayout: Record<string, string> = {
        display: 'flex',
        left: `${sizing.x}px`,
        top: `${sizing.y}px`,
        width: `${Math.max(0, sizing.width)}px`,
        height: '38px',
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
      if (this.sizingReadout.textContent !== valStr) this.sizingReadout.textContent = valStr;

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
        btn.style.alignItems = 'center';
        btn.style.justifyContent = 'center';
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
        button.style.cssText = 'appearance:none;box-sizing:border-box;min-width:0;width:100%;height:48px;margin:0;padding:0 8px;border-width:1px;border-radius:11px;font:600 14px/1.25 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums;text-align:center;white-space:normal;overflow-wrap:anywhere;touch-action:manipulation;';
        this.buttons.set(action.id, button);
      }
      if (button.textContent !== action.label) button.textContent = action.label;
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
      if (button.style.display !== 'block') button.style.display = 'block';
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
    this.root.remove();
    this.buttons.clear();
    this.presetButtons.clear();
  }
}
