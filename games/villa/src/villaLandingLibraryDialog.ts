import { DATA_FONT, TITLE_FONT, UI_FONT } from './villaTypography.js';
import { isLandingShelfId, VILLA_LANDING_SHELVES, type LandingShelfId } from './villaLandingLibraryData.js';

const sheetStyles = `
dialog.villa-landing-library {box-sizing:border-box; margin:auto; padding:0; inline-size:min(34rem,calc(100vw - 1.5rem - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px))); max-block-size:calc(100dvh - 1.5rem - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px)); border:1px solid #a19377; border-radius:12px; background:#faf5e8; color:#2f332c; color-scheme:light; font:400 1rem/1.5 ${UI_FONT}; box-shadow:0 12px 48px #28271e42; }
.villa-landing-library:modal,.villa-landing-library ol {overscroll-behavior:contain}
.villa-landing-library::backdrop {background:#22261fbb; overflow:hidden; overscroll-behavior:contain}
.villa-landing-library * {box-sizing:border-box}
.villa-landing-library form {display:flex; flex-direction:column; max-block-size:inherit; margin:0}
.villa-landing-library header {display:flex; align-items:center; justify-content:space-between; gap:.65rem; padding:.8rem 1.1rem; border-block-end:1px solid #cec3ab}
.villa-landing-library header small {font-size:.8rem; color:#586149}
.villa-landing-library h1 {font:600 1.55rem/1.32 ${TITLE_FONT}; margin:.12rem 0 0}
.villa-landing-library button {flex:none; min-block-size:44px; min-inline-size:44px; padding:.35rem .8rem; border:1px solid #857d67; border-radius:6px; background:#fffbf2; color:inherit; font:inherit; cursor:pointer; touch-action:manipulation}
.villa-landing-library :focus-visible {outline:3px solid #3c6550; outline-offset:2px}
.villa-landing-library ol {overflow:auto; min-block-size:0; margin:0; padding:.15rem 1.1rem .7rem 2.85rem; list-style:decimal-leading-zero; overflow-wrap:anywhere}
.villa-landing-library li {padding:.7rem 0; border-block-end:1px solid #dbd0b9}.villa-landing-library li:last-child{border:0}
.villa-landing-library li::marker {color:#69664f; font:500 .81rem/1.5 ${DATA_FONT}}
.villa-landing-library h2 {margin:0; font:600 1.15rem/1.45 ${TITLE_FONT}}.villa-landing-library h2 cite{font:inherit}
.villa-landing-library .byline {margin:.08rem 0 .28rem; color:#555c4f; font-size:.87rem}
.villa-landing-library p {margin:0; line-height:1.45}
@media(max-height:430px){.villa-landing-library header {padding-block:.24rem}.villa-landing-library header small{display:none}}
`;
let sheetSerial = 0;
/** One near-field visit, no global listener, timer, capture request, automatic opening or
 * page carousel. Game input/capture ownership remains in the caller, just like the tea album. */
export class LandingLibraryDialog {
  private dismiss: (() => void) | null = null;
  private disposed = false;
  constructor(private readonly host: HTMLElement) {}
  get visible(): boolean { return !!this.dismiss; }
  open(id: LandingShelfId, zh: boolean, onClose?: (nativeDismissal: boolean) => void): boolean {
    if (this.disposed || this.dismiss || !isLandingShelfId(id)) return false;
    const d = this.host.ownerDocument, dialog = d.createElement('dialog'), s = VILLA_LANDING_SHELVES[id];
    if (typeof dialog.showModal !== 'function') { onClose?.(false); return false; }
    const add = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text?: string) => {
      const el = d.createElement(tag); if (text !== undefined) el.textContent = text; parent.append(el); return el;
    };
    dialog.className = 'villa-landing-library'; dialog.dataset.villaLandingShelf = id; dialog.lang = zh ? 'zh-CN' : 'en';
    add(dialog,'style',sheetStyles);
    const form = add(dialog,'form'); form.method = 'dialog';
    const head = add(form,'header'), label = add(head,'div');
    add(label,'small',zh ? '二楼楼梯厅 · 家藏书目' : 'Upstairs landing · Family bookshelf');
    const title = add(label,'h1',zh ? s.zh : s.name); title.id = `villa-landing-list-${++sheetSerial}`;
    dialog.setAttribute('aria-labelledby',title.id);
    const close = add(head,'button',zh ? '合上' : 'Close'); close.type = 'submit'; close.autofocus = true;
    const list = add(form,'ol');
    for (const book of s.books) {
      const li = add(list,'li'), h = add(li,'h2');
      add(h,'cite',zh ? book.titleZh : book.title);
      const by = add(li,'p'); by.className = 'byline';
      add(by,'cite',zh ? book.title : book.titleZh).lang = zh ? 'en' : 'zh-CN';
      add(by,'span',` · ${zh ? book.authorZh : book.author}`);
      if (book.parts.length > 1) {
        const parts = book.extent?.[zh ? 0 : 1] ?? (zh ? book.parts.join('、') : `vols. 1–${book.parts.length}`);
        add(by,'span',` · ${parts}`);
      }
      add(li,'p',zh ? book.noteZh : book.note);
    }
    // Let the browser handle Tab, the submit, Back, scrolling and Escape. In particular,
    // do not preventDefault on touch: the book list must scroll on a small screen.
    for (const kind of ['keydown','keyup','pointerdown','pointerup','click','touchstart','touchend'])
      dialog.addEventListener(kind, e => e.stopPropagation());
    const finish = (native: boolean) => {
      if (this.dismiss !== revoke) return;
      this.dismiss = null; if (dialog.open) dialog.close(); dialog.remove(); onClose?.(native);
    };
    const revoke = () => finish(false);
    dialog.addEventListener('close',() => finish(true)); this.host.append(dialog); this.dismiss = revoke;
    try { dialog.showModal(); } catch { revoke(); return false; }
    return true;
  }
  close(): void { this.dismiss?.(); }
  destroy(): void { this.disposed = true; this.close(); }
}
