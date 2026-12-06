import type { GameMeta } from '@carrick/game-sdk/catalog';
import { FALLBACK_GAME_ICON_SVG, renderGameIcon, resolveGameIconUrl } from './game-icons.js';
import { escapeHtml, sameOriginImageUrl } from './html.js';

/** Presentation consumes metadata, never the catalog loader or game implementation. */
export interface LibraryGame extends Pick<GameMeta, 'id' | 'name' | 'nameZh' | 'desc' | 'descZh' | 'icon' | 'controls'> {
  cover?: string | GameMeta['cover'];
}

/** Pre-validated presentation model computed once per catalog refresh. */
export interface PreparedCardItem {
  readonly id: string;
  readonly name: string;
  readonly nameZh: string;
  readonly desc: string;
  readonly descZh: string;
  readonly coverSrc: string | null;
  readonly focalPos: string;
  readonly iconSrc: string | null;
  readonly inputEn: string;
  readonly inputZh: string;
}

const arrow = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 10h11m-4-4 4 4-4 4"/></svg>';
const check = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m3 8 3 3 7-7"/></svg>';

function focalCoord(value?: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value!)) * 100 : 50;
}

export function prepareCardItem(game: LibraryGame): PreparedCardItem {
  const rawCover = typeof game.cover === 'string' ? game.cover : game.cover?.src;
  const coverSrc = rawCover ? sameOriginImageUrl(rawCover) : null;
  const focal = typeof game.cover === 'object' ? game.cover.focalPoint : undefined;
  const focalPos = `${focalCoord(focal?.x)}% ${focalCoord(focal?.y)}%`;
  const iconSrc = resolveGameIconUrl(game.icon);
  const keyboard = !!(game.controls.keyboard?.length || game.controls.sections?.some(section => section.keyboard?.length));
  const touch = !!(game.controls.touch?.length || game.controls.sections?.some(section => section.touch?.length));
  const inputEn = keyboard && touch ? 'Keys / touch' : touch ? 'Touch controls' : 'Keyboard & mouse';
  const inputZh = keyboard && touch ? '键鼠 / 触屏' : touch ? '触屏操作' : '键鼠操作';
  return {
    id: game.id,
    name: game.name,
    nameZh: game.nameZh,
    desc: game.desc,
    descZh: game.descZh,
    coverSrc,
    focalPos,
    iconSrc,
    inputEn,
    inputZh,
  };
}

function actionLabel(current: boolean, zh: boolean, currentRunning: boolean): string {
  // A retained loading/stopped scene can be returned to without starting or
  // replacing it; only a real running receipt warrants Playing/Continue.
  return current
    ? currentRunning ? (zh ? '继续游戏' : 'Continue') : (zh ? '返回游戏' : 'Return')
    : (zh ? '开始玩' : 'Play');
}

function statusLabel(zh: boolean, currentRunning: boolean): string {
  return currentRunning ? (zh ? '正在玩' : 'Playing') : (zh ? '当前游戏' : 'Current');
}

export function renderGameCard(game: LibraryGame, currentId: string | null, zh: boolean, currentRunning = true): string {
  const current = game.id === currentId;
  const name = zh ? game.nameZh : game.name;
  const description = zh ? game.descZh : game.desc;
  const rawCover = typeof game.cover === 'string' ? game.cover : game.cover?.src;
  const cover = rawCover ? sameOriginImageUrl(rawCover) : null;
  const focal = typeof game.cover === 'object' ? game.cover.focalPoint : undefined;
  const image = cover ? `<img class="game-cover-image" src="${escapeHtml(cover)}" alt="" width="640" height="400" loading="lazy" decoding="async" style="object-position:${focalCoord(focal?.x)}% ${focalCoord(focal?.y)}%">` : '';
  const keyboard = !!(game.controls.keyboard?.length || game.controls.sections?.some(section => section.keyboard?.length));
  const touch = !!(game.controls.touch?.length || game.controls.sections?.some(section => section.touch?.length));
  const input = keyboard && touch ? (zh ? '键鼠 / 触屏' : 'Keys / touch') : touch ? (zh ? '触屏操作' : 'Touch controls') : (zh ? '键鼠操作' : 'Keyboard & mouse');
  const action = actionLabel(current, zh, currentRunning);
  const status = statusLabel(zh, currentRunning);
  return `<button class="game-list-item${current ? ' active' : ''}" type="button" data-id="${escapeHtml(game.id)}" aria-current="${current}" aria-label="${escapeHtml(`${name} — ${action}`)}" aria-describedby="game-description-${escapeHtml(game.id)}" title="${escapeHtml(description)}">
    <span class="game-list-cover" aria-hidden="true">
      <span class="game-list-icon">${renderGameIcon(game.icon)}</span>${image}
      ${current ? `<span class="game-list-status">${check}${status}</span>` : ''}
    </span>
    <span class="game-list-copy"><span class="game-list-name">${escapeHtml(name)}</span><span class="game-list-desc" id="game-description-${escapeHtml(game.id)}">${escapeHtml(description)}</span></span>
    <span class="game-list-bottom"><span class="game-list-input">${current ? action : input}</span><span class="game-list-arrow">${arrow}</span></span>
  </button>`;
}

interface CardHandle {
  readonly id: string;
  readonly button: HTMLButtonElement;
  readonly cover: HTMLSpanElement;
  readonly iconWrap: HTMLSpanElement;
  coverImg: HTMLImageElement | null;
  statusEl: HTMLSpanElement | null;
  statusText: Text | null;
  readonly nameEl: HTMLSpanElement;
  readonly descEl: HTMLSpanElement;
  readonly inputEl: HTMLSpanElement;
  name: string;
  desc: string;
  coverSrc: string | null;
  focalPos: string;
  iconSrc: string | null;
  inputLabel: string;
  bottomText: string;
  ariaLabel: string;
  current: boolean;
  running: boolean;
  zh: boolean;
}

let cardSkeleton: HTMLButtonElement | null = null;
let fallbackIconTemplate: Element | null = null;
let assetIconTemplate: HTMLSpanElement | null = null;
let statusTemplate: HTMLSpanElement | null = null;

function ensureCardSkeletons(): void {
  if (cardSkeleton) return;
  const tpl = document.createElement('template');
  tpl.innerHTML = `<button class="game-list-item" type="button"><span class="game-list-cover" aria-hidden="true"><span class="game-list-icon"></span></span><span class="game-list-copy"><span class="game-list-name"></span><span class="game-list-desc"></span></span><span class="game-list-bottom"><span class="game-list-input"></span><span class="game-list-arrow">${arrow}</span></span></button>`;
  cardSkeleton = tpl.content.firstElementChild as HTMLButtonElement;

  const fb = document.createElement('template');
  fb.innerHTML = FALLBACK_GAME_ICON_SVG;
  fallbackIconTemplate = fb.content.firstElementChild!;

  const asset = document.createElement('template');
  asset.innerHTML = `<span class="asset-game-icon" aria-hidden="true">${FALLBACK_GAME_ICON_SVG}<span class="game-icon-mask"></span><img class="game-icon-image" alt="" width="52" height="52" loading="lazy" decoding="async"></span>`;
  assetIconTemplate = asset.content.firstElementChild as HTMLSpanElement;

  const st = document.createElement('template');
  st.innerHTML = `<span class="game-list-status">${check}</span>`;
  statusTemplate = st.content.firstElementChild as HTMLSpanElement;
}

function setCardIcon(iconWrap: HTMLSpanElement, iconSrc: string | null): void {
  if (!iconSrc) {
    iconWrap.replaceChildren(fallbackIconTemplate!.cloneNode(true));
    return;
  }
  const span = assetIconTemplate!.cloneNode(true) as HTMLSpanElement;
  const img = span.lastElementChild as HTMLImageElement;
  img.src = iconSrc;
  iconWrap.replaceChildren(span);
}

function createCoverImg(src: string, focalPos: string): HTMLImageElement {
  const img = document.createElement('img');
  img.className = 'game-cover-image';
  img.alt = '';
  img.width = 640;
  img.height = 400;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.style.objectPosition = focalPos;
  img.src = src;
  return img;
}

function syncCardCurrentState(handle: CardHandle, current: boolean, zh: boolean, running: boolean): void {
  if (handle.current === current && handle.running === running && handle.zh === zh) return;
  const action = actionLabel(current, zh, running);
  const nextAria = `${handle.name} — ${action}`;
  const nextBottom = current ? action : handle.inputLabel;
  if (handle.current !== current) {
    handle.button.classList.toggle('active', current);
    handle.button.setAttribute('aria-current', current ? 'true' : 'false');
  }
  if (handle.ariaLabel !== nextAria) {
    handle.button.setAttribute('aria-label', nextAria);
    handle.ariaLabel = nextAria;
  }
  if (handle.bottomText !== nextBottom) {
    handle.inputEl.textContent = nextBottom;
    handle.bottomText = nextBottom;
  }
  if (current) {
    const status = statusLabel(zh, running);
    if (!handle.statusEl) {
      const el = statusTemplate!.cloneNode(true) as HTMLSpanElement;
      const text = document.createTextNode(status);
      el.appendChild(text);
      handle.cover.appendChild(el);
      handle.statusEl = el;
      handle.statusText = text;
    } else if (handle.statusText!.nodeValue !== status) {
      handle.statusText!.nodeValue = status;
    }
  } else if (handle.statusEl) {
    handle.statusEl.remove();
    handle.statusEl = null;
    handle.statusText = null;
  }
  handle.current = current;
  handle.running = running;
  handle.zh = zh;
}

function createCardHandle(item: PreparedCardItem, current: boolean, zh: boolean, running: boolean): CardHandle {
  ensureCardSkeletons();
  const button = cardSkeleton!.cloneNode(true) as HTMLButtonElement;
  const cover = button.firstElementChild as HTMLSpanElement;
  const iconWrap = cover.firstElementChild as HTMLSpanElement;
  const copy = cover.nextElementSibling as HTMLSpanElement;
  const nameEl = copy.firstElementChild as HTMLSpanElement;
  const descEl = nameEl.nextElementSibling as HTMLSpanElement;
  const bottom = copy.nextElementSibling as HTMLSpanElement;
  const inputEl = bottom.firstElementChild as HTMLSpanElement;

  const name = zh ? item.nameZh : item.name;
  const desc = zh ? item.descZh : item.desc;
  const inputLabel = zh ? item.inputZh : item.inputEn;
  const action = actionLabel(current, zh, running);
  const ariaLabel = `${name} — ${action}`;
  const bottomText = current ? action : inputLabel;

  button.dataset.id = item.id;
  button.setAttribute('aria-current', current ? 'true' : 'false');
  button.setAttribute('aria-label', ariaLabel);
  button.setAttribute('aria-describedby', `game-description-${item.id}`);
  button.title = desc;
  if (current) button.classList.add('active');

  setCardIcon(iconWrap, item.iconSrc);
  let coverImg: HTMLImageElement | null = null;
  if (item.coverSrc) {
    coverImg = createCoverImg(item.coverSrc, item.focalPos);
    cover.appendChild(coverImg);
  }
  let statusEl: HTMLSpanElement | null = null;
  let statusText: Text | null = null;
  if (current) {
    statusEl = statusTemplate!.cloneNode(true) as HTMLSpanElement;
    statusText = document.createTextNode(statusLabel(zh, running));
    statusEl.appendChild(statusText);
    cover.appendChild(statusEl);
  }

  nameEl.textContent = name;
  descEl.id = `game-description-${item.id}`;
  descEl.textContent = desc;
  inputEl.textContent = bottomText;

  return {
    id: item.id,
    button,
    cover,
    iconWrap,
    coverImg,
    statusEl,
    statusText,
    nameEl,
    descEl,
    inputEl,
    name,
    desc,
    coverSrc: item.coverSrc,
    focalPos: item.focalPos,
    iconSrc: item.iconSrc,
    inputLabel,
    bottomText,
    ariaLabel,
    current,
    running,
    zh,
  };
}

function patchCardHandle(handle: CardHandle, item: PreparedCardItem, current: boolean, zh: boolean, running: boolean): void {
  const name = zh ? item.nameZh : item.name;
  const desc = zh ? item.descZh : item.desc;
  const inputLabel = zh ? item.inputZh : item.inputEn;

  if (handle.iconSrc !== item.iconSrc) {
    setCardIcon(handle.iconWrap, item.iconSrc);
    handle.iconSrc = item.iconSrc;
  }
  if (handle.coverSrc !== item.coverSrc) {
    handle.cover.removeAttribute('data-image-ready');
    if (handle.coverImg) {
      handle.coverImg.remove();
      handle.coverImg = null;
    }
    if (item.coverSrc) {
      const img = createCoverImg(item.coverSrc, item.focalPos);
      handle.iconWrap.after(img);
      handle.coverImg = img;
    }
    handle.coverSrc = item.coverSrc;
    handle.focalPos = item.focalPos;
  } else if (handle.coverImg && handle.focalPos !== item.focalPos) {
    handle.coverImg.style.objectPosition = item.focalPos;
    handle.focalPos = item.focalPos;
  }
  let labelStale = false;
  if (handle.name !== name) {
    handle.nameEl.textContent = name;
    handle.name = name;
    labelStale = true;
  }
  if (handle.desc !== desc) {
    handle.descEl.textContent = desc;
    handle.button.title = desc;
    handle.desc = desc;
  }
  if (handle.inputLabel !== inputLabel) {
    handle.inputLabel = inputLabel;
    if (!current) {
      handle.inputEl.textContent = inputLabel;
      handle.bottomText = inputLabel;
    }
  }
  if (labelStale) {
    const action = actionLabel(current, zh, running);
    const nextAria = `${name} — ${action}`;
    handle.button.setAttribute('aria-label', nextAria);
    handle.ariaLabel = nextAria;
  }
  syncCardCurrentState(handle, current, zh, running);
}

/** Keep each surviving game's native button connected across discovery and
 * lifecycle updates. Removing a game/filter result is the only removal path;
 * changes elsewhere must not invalidate a pointer, focus or scroll action.
 */
export class GameListRenderer {
  private readonly mounted = new Map<string, CardHandle>();
  private readonly pool = new Map<string, CardHandle>();
  private emptyNode: HTMLDivElement | null = null;
  private emptyTitle: HTMLElement | null = null;
  private emptyBody: HTMLSpanElement | null = null;
  private emptyBtn: HTMLButtonElement | null = null;
  private emptyZh: boolean | null = null;
  private initialized = false;
  private currentId: string | null = null;
  private currentRunning = false;
  private currentZh = false;

  /** O(1) lifecycle fast path: patches at most the previous and next current cards directly. */
  patchCurrent(currentId: string | null, zh: boolean, running: boolean): boolean {
    if (!this.initialized || this.currentZh !== zh) return false;
    if (this.currentId === currentId && this.currentRunning === running) return true;
    const prev = this.currentId ? this.mounted.get(this.currentId) : undefined;
    const next = currentId ? this.mounted.get(currentId) : undefined;
    if (prev && prev !== next) syncCardCurrentState(prev, false, zh, running);
    if (next) syncCardCurrentState(next, true, zh, running);
    this.currentId = currentId;
    this.currentRunning = running;
    return true;
  }

  /** Drop cached cards for games that left the catalog so detached memory stays bounded. */
  prunePool(validIds: ReadonlySet<string>): void {
    for (const id of this.pool.keys()) {
      if (!validIds.has(id)) this.pool.delete(id);
    }
  }

  /** Direct DOM reconciliation without HTML re-parsing or subtree cloning. */
  renderItems(
    list: HTMLElement,
    items: readonly PreparedCardItem[],
    currentId: string | null,
    zh: boolean,
    running: boolean,
  ): void {
    if (items.length === 0) {
      if (this.mounted.size > 0) {
        for (const [id, handle] of this.mounted) {
          handle.button.remove();
          this.pool.set(id, handle);
        }
        this.mounted.clear();
      }
      if (!this.emptyNode) {
        const box = document.createElement('div');
        box.className = 'search-empty';
        const title = document.createElement('strong');
        const body = document.createElement('span');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiet-button';
        btn.dataset.clearSearch = '';
        box.append(title, body, btn);
        this.emptyNode = box;
        this.emptyTitle = title;
        this.emptyBody = body;
        this.emptyBtn = btn;
      }
      if (this.emptyZh !== zh) {
        this.emptyTitle!.textContent = zh ? '暂时没有找到' : 'No games found';
        this.emptyBody!.textContent = zh ? '换个关键词，或者看看全部游戏。' : 'Try another name, or make room for something different.';
        this.emptyBtn!.textContent = zh ? '查看全部游戏' : 'Show all games';
        this.emptyZh = zh;
      }
      if (this.emptyNode.parentNode !== list) {
        list.replaceChildren(this.emptyNode);
      }
      this.currentId = currentId;
      this.currentRunning = running;
      this.currentZh = zh;
      this.initialized = true;
      return;
    }

    if (this.emptyNode && this.emptyNode.parentNode === list) {
      this.emptyNode.remove();
    }

    const desiredIds = new Set<string>();
    for (let i = 0; i < items.length; i++) desiredIds.add(items[i]!.id);

    // Remove obsolete cards first so surviving siblings stay connected.
    for (const [id, handle] of this.mounted) {
      if (!desiredIds.has(id)) {
        handle.button.remove();
        this.mounted.delete(id);
        this.pool.set(id, handle);
      }
    }

    const children = list.children;
    let tailFragment: DocumentFragment | null = null;
    for (let index = 0; index < items.length; index++) {
      const item = items[index]!;
      const isCurrent = item.id === currentId;
      let handle = this.mounted.get(item.id);
      if (handle) {
        patchCardHandle(handle, item, isCurrent, zh, running);
      } else {
        const pooled = this.pool.get(item.id);
        if (pooled) {
          this.pool.delete(item.id);
          patchCardHandle(pooled, item, isCurrent, zh, running);
          handle = pooled;
        } else {
          handle = createCardHandle(item, isCurrent, zh, running);
        }
        this.mounted.set(item.id, handle);
      }
      // Do not move already-correct nodes: even a needless remove/reinsert can
      // disturb native focus. Real catalog reordering remains visible.
      if (tailFragment) {
        tailFragment.appendChild(handle.button);
      } else if (index >= children.length) {
        if (index === items.length - 1) {
          list.appendChild(handle.button);
        } else {
          tailFragment = document.createDocumentFragment();
          tailFragment.appendChild(handle.button);
        }
      } else if (children[index] !== handle.button) {
        list.insertBefore(handle.button, children[index]!);
      }
    }
    if (tailFragment) list.appendChild(tailFragment);

    this.currentId = currentId;
    this.currentRunning = running;
    this.currentZh = zh;
    this.initialized = true;
  }
}

/** Loading and failures preserve the same card geometry and usable fallback. */
export function settleArtworkImage(image: HTMLImageElement, loaded: boolean): void {
  if (!image.matches('.game-cover-image, .game-icon-image')) return;
  image.hidden = !loaded;
  if (image.matches('.game-icon-image')) {
    const mask = image.parentElement?.querySelector<HTMLElement>('.game-icon-mask');
    const source = loaded ? sameOriginImageUrl(image.currentSrc || image.src) : null;
    if (mask) mask.style.maskImage = source ? `url(${JSON.stringify(source)})` : 'none';
  }
  image.parentElement?.setAttribute('data-image-ready', String(loaded));
}

export function nextGridIndex(index: number, count: number, columns: number, key: string): number {
  if (!count) return -1;
  if (index < 0) return key === 'ArrowUp' || key === 'End' ? count - 1 : 0;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  const delta = key === 'ArrowDown' ? columns : key === 'ArrowUp' ? -columns : key === 'ArrowRight' ? 1 : -1;
  return Math.max(0, Math.min(count - 1, index + delta));
}
