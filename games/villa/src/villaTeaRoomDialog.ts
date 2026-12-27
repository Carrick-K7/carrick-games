import { TITLE_FONT, UI_FONT } from './villaTypography.js';
import { TEA_COLLECTION, TEA_FAMILIES, teaLeaf, teaSteepSeconds, type TeaFamily } from './villaTeaCollection.js';
import { HOUSE_DANCONG, type TeaRoomState } from './villaTeaRoom.js';

// Only mounted by a visitor at the cabinet. No persistent UI, global key
// listener, pointer recapture, remote fonts, or second game simulation clock.
const styleText = `
dialog.villa-tea-album {box-sizing:border-box; inline-size:min(29rem,calc(100vw - 2rem - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))); max-block-size:calc(100dvh - 1.5rem - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px)); padding:0; margin:auto; border:1px solid #a59576; border-radius:12px; color:#302e25; background:#f7f1e2; font:400 1rem/1.45 ${UI_FONT}; color-scheme:light; box-shadow:0 16px 60px #251e174d; }
dialog.villa-tea-album:modal {overscroll-behavior:contain}
dialog.villa-tea-album::backdrop {background:#26231ac2;overflow:hidden;overscroll-behavior:contain}
.villa-tea-album * {box-sizing:border-box}
.villa-tea-album form {margin:0;display:flex;flex-direction:column;max-block-size:inherit}
.villa-tea-album header {padding:.85rem 1rem .65rem;border-block-end:1px solid #d0c4ad;display:flex;align-items:center;justify-content:space-between;gap:.6rem}
.villa-tea-album h1 {margin:.06rem 0 0;font:600 1.55rem/1.32 ${TITLE_FONT}}
.villa-tea-album .vt-edition {font-size:.75rem;letter-spacing:.08em;color:#645840}
.villa-tea-album .vt-page {overflow:auto;overscroll-behavior:contain;min-block-size:0;padding:.85rem 1rem 1rem}
.villa-tea-album .vt-page label {display:block;font-weight:600;margin-block-end:.32rem}
.villa-tea-album .vt-method {margin-top:.86rem;border-top:1px solid #d0c4ad;padding-top:.6rem;color:#374e40}
.villa-tea-album .vt-method label {display:flex;align-items:center;gap:.6rem;min-height:44px;cursor:pointer;margin:0}
.villa-tea-album .vt-method input {width:1.2rem;height:1.2rem;accent-color:#3d5544;margin:0;flex:none}
.villa-tea-album .vt-method p {font-size:.9rem;line-height:1.6;margin:0}
.villa-tea-album .vt-pots:not([hidden]) {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem;margin:.15rem 0 .65rem}
.villa-tea-album .vt-pots button {text-align:start;padding:.52rem .6rem;min-height:54px;line-height:1.27}
.villa-tea-album .vt-pots button[aria-pressed=true] {color:#fff9e7;background:#384d40;border-color:#384d40}
.villa-tea-album .vt-pots small {display:block;font-size:.8rem;margin-top:.22rem;opacity:.9}
.villa-tea-album select,.villa-tea-album button {font:inherit;min-block-size:44px;color:inherit;border:1px solid #928775;background:#fffbf1;border-radius:6px}
.villa-tea-album select {inline-size:100%;max-inline-size:100%;padding:.38rem}
.villa-tea-album button {cursor:pointer;padding:.4rem .85rem;touch-action:manipulation}
.villa-tea-album :is(button,select):focus-visible {outline:3px solid #3e6355;outline-offset:2px}
.villa-tea-album .vt-leaf {margin:1rem 0 .12rem;font:600 1.25rem/1.3 ${TITLE_FONT};overflow-wrap:anywhere}
.villa-tea-album .vt-origin {color:#645840;margin:0 0 .8rem;font-size:.9rem}
.villa-tea-album dl {display:grid;grid-template-columns:fit-content(30%) minmax(0,1fr);gap:.48rem 1rem;margin:.75rem 0 0}
.villa-tea-album dt {color:#645840}.villa-tea-album dd {margin:0;overflow-wrap:anywhere}
.villa-tea-album .vt-sample {display:inline-block;vertical-align:middle;inline-size:1.45rem;block-size:.88rem;margin-inline-end:.45rem;background:var(--tea-liquor);border:1px solid #6d644a;border-radius:50%}
.villa-tea-album footer {display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.68rem 1rem;border-block-start:1px solid #d0c4ad}
.villa-tea-album footer span {font-size:.82rem;color:#645840}.villa-tea-album button[value=take] {background:#3d5544;border-color:#3d5544;color:#fffaf0;flex:none}
@media(max-height:710px) {
  .villa-tea-album header,.villa-tea-album footer,.villa-tea-album .vt-page {padding-block:.5rem}
  .villa-tea-album .vt-leaf {font-size:1.05rem;margin-block-start:.6rem}
  .villa-tea-album .vt-origin {margin-block-end:.5rem}
  .villa-tea-album dl {row-gap:.23rem;margin-block-start:.5rem}
  .villa-tea-album .vt-method {margin-top:.5rem;padding-top:.15rem}
}
@media(max-height:450px){.villa-tea-album header,.villa-tea-album footer {padding-block:.27rem}.villa-tea-album .vt-edition{display:none}}
`;
let albumSerial = 0;
export class TeaRoomDialog {
  private active: { cancel(): void } | null = null;
  private disposed = false;
  constructor(private readonly host: HTMLElement) {}
  get visible(): boolean { return this.active !== null; }
  open(state: TeaRoomState, zh: boolean, onChoose: (id: string, gongfu?: boolean, largePot?: boolean) => void, onClose?: () => void, source: 'cabinet' | 'caddy' = 'cabinet'): boolean {
    if (this.disposed || this.active || state.phase !== 'idle') return false;
    const d = this.host.ownerDocument, dialog = d.createElement('dialog');
    if (typeof dialog.showModal !== 'function') return false;
    const serial = ++albumSerial, id = `villa-tea-album-${serial}`, locale = zh ? 'zh-CN' : 'en';
    dialog.className = 'villa-tea-album'; dialog.dataset.villaTeaCabinet = ''; dialog.lang = locale;
    const add = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, text?: string) => {
      const el = d.createElement(tag); if (text) el.textContent = text; parent.append(el); return el;
    };
    const l = (en: string, cn: string) => zh ? cn : en;
    add('style', dialog, styleText);
    const form = add('form', dialog); form.method = 'dialog';
    const header = add('header', form), top = add('div', header);
    add('span', top, source === 'caddy' ? l('TEA ROOM  /  CADDY', '茶室  /  茶罐') : l('TEA ROOM  /  COLLECTION', '茶室  /  藏茶录')).className = 'vt-edition';
    const heading = add('h1', top, source === 'caddy' ? l('Tea caddy', '茶罐') : l('Tea cabinet', '藏茶柜')); heading.id = `${id}-title`;
    dialog.setAttribute('aria-labelledby', heading.id);
    const close = add('button', header, l('Close', '合上')); close.type = 'submit'; close.value = 'cancel';
    const page = add('div', form); page.className = 'vt-page';
    const label = add('label', page, l('Choose a caddy', '挑一罐茶')); label.htmlFor = `${id}-leaf`;
    const select = add('select', page); select.id = label.htmlFor; select.autofocus = true; select.dataset.villaTeaLeaf = '';
    for (const f of Object.keys(TEA_FAMILIES) as TeaFamily[]) {
      const group = add('optgroup', select); group.label = l(TEA_FAMILIES[f].name, TEA_FAMILIES[f].zh);
      for (const leaf of TEA_COLLECTION.filter(t => t.family === f)) {
        const option = add('option', group, l(leaf.name, leaf.zh)); option.value = leaf.id;
      }
    }
    select.value = teaLeaf(state.leaf)?.id ?? HOUSE_DANCONG;
    const sheet = add('div', page); sheet.setAttribute('aria-live', 'polite'); sheet.setAttribute('aria-atomic', 'true');
    const otherName = add('h2', sheet); otherName.className = 'vt-leaf'; otherName.lang = zh ? 'en' : 'zh-CN';
    const origin = add('p', sheet); origin.className = 'vt-origin';
    const details = add('dl', sheet), detail = (en: string, cn: string) => { add('dt', details, l(en, cn)); return add('dd', details); };
    const dry = detail('Dry leaf','干茶'), liquor = detail('Infusion','汤色');
    const chip = add('span', liquor); chip.className = 'vt-sample'; chip.setAttribute('aria-hidden', 'true');
    const liquorName = add('span', liquor), temperature = detail('Water','水温'), timing = detail('First steep','首泡');
    const method = add('div', page); method.className = 'vt-method';
    const toggle = add('label', method), gongfu = add('input', toggle);
    gongfu.type = 'checkbox'; gongfu.dataset.villaGongfu = '';
    add('span', toggle, l('Chaozhou gongfu tea', '潮州工夫茶'));
    const pots=add('div',method);pots.className='vt-pots';
    pots.setAttribute('role','group');pots.setAttribute('aria-label',l('Choose a pot','选择茶壶'));
    let largePot=!!state.largePot;
    const potButtons=(['small','large'] as const).map((size,i)=>{
      const b=add('button',pots,i?l('Large pot','大壶 · 宽腹'):l('Small pot','小壶 · 圆珠'));
      b.type='button';b.dataset.villaPot=size;
      add('small',b,i?l('156 mL · 6 cups','156 mL · 六杯'):l('107 mL · 3 cups','107 mL · 三杯'));
      b.addEventListener('click',()=>{largePot=size==='large';describe();});
      return b;
    });
    const guide = add('p', method);
    const describe = () => {
      pots.hidden=!gongfu.checked;
      potButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(largePot))));
      if(gongfu.checked&&largePot) {
        guide.textContent=l('Pour three cups. After tasting, refill them from the same pot and share the last drops.',
          '高冲低斟，先分三杯。品完可用同一壶续茶，第二轮再点尽余汤。');
        return;
      }
      guide.textContent = gongfu.checked
        ? l('Warm the red clay pot and three porcelain cups. Pour from high, then circle low and share the last drops.',
          '砂铫温壶烫杯，朱泥壶纳茶。高冲低斟，三杯轮流分茶，最后几滴也分匀。')
        : l('Steep in the lidded bowl and pour into a single cup.', '改用盖碗冲泡，出汤入一只品茗杯。');
    };
    gongfu.addEventListener('change', describe);
    const footer = add('footer', form); add('span', footer, l('Six families · 18 caddies', '六大茶类 · 十八罐藏茶'));
    const take = add('button', footer, l('Take the leaves', '取茶')); take.type = 'submit'; take.value = 'take'; take.dataset.villaTeaTake = '';
    const update = () => {
      const t = teaLeaf(select.value); if (!t) { take.disabled = true; return; }
      take.disabled = false; otherName.textContent = zh ? t.name : t.zh;
      origin.textContent = `${l(TEA_FAMILIES[t.family].name, TEA_FAMILIES[t.family].zh)} · ${l(t.origin,t.originZh)}`;
      dry.textContent = l(t.dry, t.dryZh); liquorName.textContent = l(t.liquor, t.liquorZh);
      chip.style.setProperty('--tea-liquor', `#${t.colour.toString(16).padStart(6, '0')}`);
      temperature.textContent = `${t.celsius} °C`;
      method.hidden = t.family !== 'oolong';
      gongfu.checked = t.id === state.leaf ? state.gongfu !== undefined : t.id === HOUSE_DANCONG;
      describe();
      timing.textContent = l(`${t.seconds} s · ${teaSteepSeconds(t)} s in game`, `${t.seconds} 秒 · 游戏内 ${teaSteepSeconds(t)} 秒`);
    };
    update(); select.addEventListener('change', update);
    // No Esc handler or manual focus trap: let the platform operate the select,
    // Back, Tab and dismissal. Do not propagate the same input into the 3D game.
    for (const event of ['keydown','keyup','pointerdown','pointerup','click','touchstart','touchend']) {
      dialog.addEventListener(event, e => e.stopPropagation());
    }
    const finish = (commit: boolean) => {
      if (this.active !== visit) return; // stale native close after reset/reopen
      this.active = null;
      const selected = commit && state.phase === 'idle' ? teaLeaf(select.value) : undefined;
      dialog.returnValue = ''; if (dialog.open) dialog.close(); dialog.remove();
      try {
        if (selected?.family === 'oolong' && gongfu.checked) onChoose(selected.id, true, largePot);
        else if (selected) onChoose(selected.id);
      } finally { onClose?.(); }
    };
    const visit = { cancel: () => finish(false) };
    dialog.addEventListener('close', () => finish(dialog.returnValue === 'take'));
    this.host.append(dialog); this.active = visit;
    try { dialog.showModal(); } catch { visit.cancel(); return false; }
    return true;
  }
  /** Synchronous revocation, even if a platform 'close' task is already queued. */
  close(): void { this.active?.cancel(); }
  destroy(): void { this.disposed = true; this.close(); }
}
