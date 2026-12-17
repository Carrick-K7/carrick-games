import type { GameViewport } from '@carrick/game-sdk/game';
import { TABLE_OPTIONS, tableSettings, type TableSettings } from './texasholdTable.js';

const fields = {
  seats: ['Players', '同桌人数'],
  hands: ['Hand limit', '局数上限'],
  stack: ['Starting chips', '起始筹码'],
  difficulty: ['AI difficulty', 'AI 难度'],
};
const levels = {
  casual: ['Casual', '休闲'],
  standard: ['Standard', '标准'],
  expert: ['Expert', '高手'],
};
const strategy = {
  casual: ['More calls and fewer raises.', '跟注较多，较少主动加注。'],
  standard: ['Each opponent weighs position, draws and pot odds.', '结合位置、听牌和底池赔率，各有打法。'],
  expert: ['Estimates equity by simulating possible unknown cards.', '模拟未知牌的多种组合，估算胜率再决定下注。'],
};
const sliders = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 7h5m6 0h7M3 17h10m6 0h2"/><circle cx="11" cy="7" r="3"/><circle cx="16" cy="17" r="3"/></svg>';

const styles = `
  [data-texashold-settings], [data-texashold-picker] {
    --paper:#fffaf0; --ink:#192728; --muted:#53635f; --line:#c8c6b8; --box:#f6f1e7;
    --accent:#076458; --on-accent:#fff; --gold:#855409; --tint:#e6f3ed;
    font: 550 15px/1.4 system-ui,sans-serif; font-variant-numeric:tabular-nums; box-sizing:border-box;
    color:var(--ink); background:var(--paper); border:1px solid var(--line);
  }
  [data-texashold-settings][data-dark], [data-texashold-picker][data-dark] {
    --paper:#102225; --ink:#fff8e9; --muted:#b5c6c5; --line:#3a5253; --box:#1a3033;
    --accent:#79e6c9; --on-accent:#0a2929; --gold:#f1cf8e; --tint:#113f3d;
  }
  [data-texashold-settings] {
    position:absolute; z-index:2; height:44px; display:flex; align-items:center; gap:9px;
    padding:0 14px; white-space:nowrap; cursor:pointer; touch-action:manipulation;
    border-radius:13px; font-size:14px; font-weight:650;
  }
  [data-texashold-settings][hidden] {display:none}
  [data-texashold-settings] svg {color:var(--gold)}
  [data-texashold-settings] small {font:inherit;color:var(--muted);padding-left:11px;border-left:1px solid var(--line)}
  @media(max-width:690px) {
    [data-texashold-settings] small {display:none}
    [data-texashold-settings] {padding:0 9px;font-size:13px;gap:6px}
  }
  @media(max-width:348px) {
    [data-texashold-settings] svg {display:none}
  }
  [data-texashold-settings]:hover {border-color:var(--gold)}
  [data-texashold-picker] {
    position:fixed; margin:auto; padding:0; width:min(592px,100vw - 24px - env(safe-area-inset-left) - env(safe-area-inset-right));
    max-width:none; max-height:calc(100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
    overflow:hidden; border-radius:22px; box-shadow:0 20px 85px #0006;
    text-align:left; overscroll-behavior:contain;
  }
  [data-texashold-picker][open] {display:flex;flex-direction:column}
  [data-texashold-picker]::backdrop {background:#020c11ad;backdrop-filter:blur(5px)}
  [data-texashold-picker] * {box-sizing:border-box}
  [data-texashold-picker] header, [data-texashold-picker] footer {
    display:flex;align-items:center;gap:12px;padding:16px 26px;flex-shrink:0;
  }
  [data-texashold-picker] header {border-bottom:1px solid var(--line);background:linear-gradient(115deg,var(--tint),transparent)}
  [data-texashold-picker] h2 {font:750 24px/1.3 system-ui;letter-spacing:0;margin:0}
  [data-texashold-picker] header span {margin-left:auto;font-size:14px;color:var(--gold)}
  [data-texashold-picker] .table-fields {padding:18px 26px;overflow:auto;overscroll-behavior:contain;touch-action:pan-y}
  [data-texashold-picker] fieldset {min-width:0;border:0;padding:0;margin:0 0 18px}
  [data-texashold-picker] legend {font-weight:700;font-size:15px;width:100%;margin:0 0 8px;padding:0}
  [data-texashold-picker] output {float:right;color:var(--muted);font-size:13px;font-weight:500}
  [data-texashold-picker] .choices {display:grid;grid-template-columns:repeat(6,1fr);gap:6px}
  [data-texashold-picker] [data-field=seats] .choices {grid-template-columns:repeat(9,1fr)}
  [data-texashold-picker] [data-field=difficulty] .choices {grid-template-columns:repeat(3,1fr)}
  [data-texashold-picker] label {position:relative;cursor:pointer;min-width:0}
  [data-texashold-picker] input {position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
  [data-texashold-picker] label span, [data-texashold-picker] button {
    display:flex;align-items:center;justify-content:center;min-height:44px;touch-action:manipulation;
    background:var(--box);border:1px solid var(--line);border-radius:10px;
    font:650 15px/1.15 system-ui,sans-serif;cursor:pointer;color:var(--ink);padding:0 3px;margin:0;
  }
  [data-texashold-picker] input:checked + span {background:var(--accent);color:var(--on-accent);border-color:var(--accent);font-weight:750}
  [data-texashold-picker] label:hover span, [data-texashold-picker] button:hover {border-color:var(--accent)}
  [data-texashold-picker] input:focus-visible + span, [data-texashold-picker] button:focus-visible,
  [data-texashold-settings]:focus-visible {outline:3px solid var(--gold);outline-offset:1px}
  [data-texashold-picker] p {margin:8px 0 0;color:var(--muted);font-size:13px;line-height:1.5}
  [data-texashold-picker] .fair {border-top:1px solid var(--line);padding-top:12px;color:var(--ink)}
  [data-texashold-picker] .fair strong {color:var(--accent);margin-right:8px}
  [data-texashold-picker] footer {border-top:1px solid var(--line);display:grid;grid-template-columns:1fr 1.65fr}
  [data-texashold-picker] button {min-height:48px}
  [data-texashold-picker] button[data-new-table] {background:linear-gradient(110deg,#ffedb8,#e6ba68);color:#3d2909;border-color:#ddb463}
  @media(max-width:534px) {
    [data-texashold-picker] .choices {grid-template-columns:repeat(3,1fr)}
    [data-texashold-picker] [data-field=seats] .choices {grid-template-columns:repeat(5,1fr)}
    [data-texashold-picker] [data-field=seats] label:last-child {grid-column:span 2}
  }
  @media(max-width:534px), (max-height:680px) {
    [data-texashold-picker] header,[data-texashold-picker] footer {padding:10px 14px;gap:8px}
    [data-texashold-picker] h2 {font-size:20px}
    [data-texashold-picker] .table-fields {padding:12px 14px}
    [data-texashold-picker] fieldset {margin-bottom:12px}
    [data-texashold-picker] legend {margin-bottom:5px;font-size:14px}
    [data-texashold-picker] label span,[data-texashold-picker] button {font-size:14px}
  }
  @media(max-height:420px) {
    [data-texashold-picker] header,[data-texashold-picker] footer {padding-block:6px}
    [data-texashold-picker] button {min-height:44px}
  }
`;

/** Changes are a draft until the user explicitly starts a new tournament. */
export class PokerTablePicker {
  private readonly trigger = document.createElement('button');
  private readonly dialog = document.createElement('dialog');
  private readonly style = document.createElement('style');
  private lastLabel = '';

  constructor(canvas: HTMLCanvasElement, onOpen: () => void, onExit: (settings?: TableSettings) => void) {
    const trigger = this.trigger;
    trigger.type = 'button';
    trigger.dataset.texasholdSettings = '';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', onOpen);
    const dialog = this.dialog;
    dialog.dataset.texasholdPicker = '';
    dialog.setAttribute('aria-labelledby', 'texashold-picker-title');
    dialog.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    });
    dialog.addEventListener('cancel', event => { event.preventDefault(); onExit(); });
    dialog.addEventListener('click', event => {
      const target = event.target as HTMLElement;
      if (target.closest('[data-cancel-table]')) onExit();
      if (target.closest('[data-new-table]')) {
        const draft: Record<string, unknown> = {};
        for (const input of dialog.querySelectorAll<HTMLInputElement>('input:checked')) {
          draft[input.name] = input.name === 'difficulty' ? input.value : Number(input.value);
        }
        onExit(tableSettings(draft));
      }
    });
    this.style.textContent = styles;
    canvas.parentElement!.append(this.style, trigger, dialog);
  }

  get open() { return this.dialog.open; }

  sync(settings: TableSettings, zh: boolean, dark: boolean, hidden: boolean, safe?: GameViewport['safeArea']) {
    const button = this.trigger;
    if (button.hidden !== hidden) button.hidden = hidden;
    const label = zh ? '牌局设置' : 'Table settings';
    const level = levels[settings.difficulty][zh ? 1 : 0];
    const summary = zh ? `${settings.seats} 人 · ${settings.hands} 局 · ${settings.stack} 筹码 · ${level}`
      : `${settings.seats} players · ${settings.hands} hands · ${settings.stack} chips · ${level}`;
    if (this.lastLabel !== summary) {
      this.lastLabel = summary;
      button.innerHTML = `${sliders}${label}<small>${summary}</small>`;
      button.setAttribute('aria-label', label);
      button.title = summary;
    }
    const x = 12 + (safe?.left ?? 0);
    const y = 12 + (safe?.top ?? 0);
    if (button.style.left !== x + 'px') button.style.left = x + 'px';
    if (button.style.top !== y + 'px') button.style.top = y + 'px';
    button.toggleAttribute('data-dark', dark);
  }

  show(settings: TableSettings, zh: boolean, dark: boolean, finished: boolean) {
    const dialog = this.dialog;
    const lang = zh ? 1 : 0;
    const rows = (Object.keys(fields) as (keyof TableSettings)[]).map(key => {
      const options = TABLE_OPTIONS[key].map(value => {
        const label = typeof value === 'string' ? levels[value][lang] : value.toLocaleString('en-US');
        return `<label><input type="radio" name="${key}" value="${value}" ${settings[key] === value ? 'checked' : ''}><span>${label}</span></label>`;
      }).join('');
      return `<fieldset data-field="${key}"><legend>${fields[key][lang]}<output></output></legend><div class="choices">${options}</div>
        ${key === 'difficulty' ? '<p data-strategy></p>' : ''}</fieldset>`;
    });
    dialog.toggleAttribute('data-dark', dark);
    dialog.innerHTML = `
      <header><h2 id="texashold-picker-title">${zh ? '牌局设置' : 'Table settings'}</h2><span>${zh ? '盲注' : 'Blinds'} 10 / 20</span></header>
      <div class="table-fields">${rows.join('')}
        <p class="fair"><strong>${zh ? '公平对局' : 'Fair play'}</strong>${zh
          ? '每位 AI 只知道自己的底牌和桌面公开信息。每局只洗一次牌，难度不影响发牌。'
          : 'Each AI sees only its own cards and public information. One shuffle per hand, independent of difficulty.'}</p>
      </div>
      <footer><button type="button" data-cancel-table>${zh ? '取消' : 'Cancel'}</button>
      <button type="button" data-new-table>${finished ? (zh ? '开始新牌局' : 'Start new game')
        : (zh ? '结束当前牌局并重开' : 'End game & start new')}</button></footer>`;
    const selected = (key: string) => dialog.querySelector<HTMLInputElement>(`input[name="${key}"]:checked`)!.value;
    const describe = () => {
      const count = Number(selected('seats')) - 1;
      dialog.querySelector('fieldset[data-field=seats] output')!.textContent = zh ? `你和 ${count} 位 AI` : `You + ${count} AI`;
      dialog.querySelector('fieldset[data-field=stack] output')!.textContent = `${Number(selected('stack')) / 20} BB`;
      dialog.querySelector('[data-strategy]')!.textContent = strategy[selected('difficulty') as TableSettings['difficulty']][lang];
    };
    dialog.onchange = describe;
    describe();
    dialog.showModal();
  }

  close() { if (this.open) this.dialog.close(); }
  destroy() {
    this.close();
    this.trigger.remove();
    this.dialog.remove();
    this.style.remove();
  }
}
