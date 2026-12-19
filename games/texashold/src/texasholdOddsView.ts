import { calculateOdds, type OddsInput, type OddsResult } from './texasholdOdds.js';
import { HAND_LABELS } from './texasholdHands.js';
import { rankLabel, suitSymbol } from './texasholdRender.js';
import { describeLiveHand, type PokerCard } from './texasholdRules.js';
import { chipText, DISPLAY_FONT, TABLE_FONT, type PokerPalette } from './texasholdTheme.js';
import css from './texasholdOdds.css?inline';

const sum = (values: number[]) => values.reduce((total, n) => total + n, 0);

function percent(ratio: number) {
  if (ratio <= 0) return '0%';
  if (ratio >= 1) return '100%';
  if (ratio < 0.001) return '<0.1%';
  if (ratio > 0.999) return '>99.9%';
  return (ratio * 100).toFixed(1) + '%';
}

function miniCards(cards: readonly PokerCard[], palette: PokerPalette) {
  return cards.map(c => `<span style="color:${palette.suits[c.suit]}">${rankLabel(c.rank)}<i>${suitSymbol(c.suit)}</i></span>`).join('');
}

function distribution(result: OddsResult, board: number, zh: boolean) {
  const river = board === 5;
  const values = river ? result.beatingHands : result.finalHands;
  const total = river ? result.unseen * (result.unseen - 1) / 2 : sum(values);
  const title = river ? (zh ? '能击败你的对手牌型' : 'Hands that beat you') : (zh ? '你的最终牌型' : 'Your best five by the river');
  const source = river ? (zh ? `单个对手 · ${total} 种底牌` : `One opponent · ${total} hands`)
    : board === 0 ? (zh ? '模拟估算' : 'Simulated') : (zh ? '精确概率' : 'Exact');
  const rows = values.map((count, i) => ({ count, i })).filter(row => row.count).sort((a, b) => b.count - a.count);
  return `<section data-odds-distribution>
    <h3>${title}<small>${source}</small></h3>
    ${rows.map(({ count, i }) => `<div class="hand-row">
      <span>${HAND_LABELS[i][zh ? 1 : 0]}</span>
      <div class="track"><span style="width:${count / total * 100}%"></span></div>
      ${river ? `<small>${count} / ${total}</small>` : ''}
      <b>${percent(count / total)}</b></div>`).join('')}
    ${river && !rows.length ? `<p>${zh ? '没有更强的底牌组合。' : 'No possible holding beats you.'}</p>` : ''}
    </section>`;
}

function nextCard(result: OddsResult, zh: boolean, palette: PokerPalette) {
  const count = sum(result.improvements.map(group => group.length));
  if (!count) return `<p>${zh ? '下一张牌无法提升牌型类别。' : 'No next card can raise your hand category.'}</p>`;
  const rows = result.improvements.map((cards, i) => cards.length ? `<div class="draw-row">
    <div>${HAND_LABELS[i][zh ? 1 : 0]} <small>${cards.length} / ${result.unseen}</small>
    <b>${percent(cards.length / result.unseen)}</b></div>
    <div class="mini-cards">${miniCards(cards, palette)}</div></div>` : '').reverse();
  return `<details data-odds-draws>
    <summary>${zh ? '下一张提升牌型' : 'Improve on next card'}
      <small>${count} / ${result.unseen}</small><b>${percent(count / result.unseen)}</b></summary>
    <p>${zh ? '只计牌型升级，每张牌按最强牌型计一次。公共牌也可能帮助对手。'
      : 'Only higher categories count. Each card appears once and may also help opponents.'}</p>
    ${rows.join('')}</details>`;
}

type StreetRecord = { opponents: number; win: string };

function historyRow(history: Map<number, StreetRecord>, zh: boolean) {
  if (history.size < 2) return '';
  const names = zh ? ['翻牌前', '', '', '翻牌', '转牌', '河牌'] : ['Preflop', '', '', 'Flop', 'Turn', 'River'];
  const columns = Array.from(history, ([n, entry]) => `<div>
    <small>${names[n]}</small><b>${entry.win}</b>
    <small>${zh ? `${entry.opponents} 位对手` : `vs ${entry.opponents}`}</small></div>`);
  return `<section data-odds-history><h3>${zh ? '本手独赢率' : 'Win chance by street'}</h3>
    <div class="streets">${columns.join('')}</div></section>`;
}

function winLabel(result: OddsResult) {
  return (result.exact ? '' : '≈') + percent(result.wins / result.deals);
}

function renderReport(input: OddsInput, r: OddsResult, zh: boolean, street: string, palette: PokerPalette,
  history: Map<number, StreetRecord>) {
  const { hole, board, opponents } = input;
  const hand = describeLiveHand(hole, board, zh);
  const people = zh ? `${opponents} 位对手` : `${opponents} opponent${opponents === 1 ? '' : 's'}`;
  const method = r.exact ? (zh ? `精确计算 ${chipText(r.deals)} 种组合` : `Exact · ${chipText(r.deals)} deals`)
    : (zh ? `模拟估算 ${chipText(r.deals)} 次` : `${chipText(r.deals)} simulations`);
  const outcomes = [
    { name: zh ? '独赢' : 'Win', value: r.wins, color: 'win' },
    { name: zh ? '平局' : 'Tie', value: r.ties, color: 'tie' },
    { name: zh ? '落败' : 'Loss', value: r.losses, color: 'loss' },
  ];
  return `<header><h2>${zh ? '胜率分析' : 'Win odds'}</h2><small>${street} · ${people}<br>${method}</small>
    <button type="button" aria-label="${zh ? '关闭' : 'Close'}" autofocus>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
    </button></header>
    <div class="odds-content" tabindex="0">
      <div class="holding">
        <div class="mini-cards" role="group" aria-label="${zh ? '你的底牌' : 'Hole cards'}">${miniCards(hole, palette)}</div>
        ${board.length ? `<div class="mini-cards" role="group" aria-label="${zh ? '公共牌' : 'Board'}">${miniCards(board, palette)}</div>` : ''}
        <span>${hand}</span>
      </div>
      <div class="outcomes">${outcomes.map(o => `<div style="--key:var(--${o.color})">
        <span>${o.name}</span><strong>${percent(o.value / r.deals)}</strong></div>`).join('')}</div>
      <div class="split" aria-hidden="true">${outcomes.map(o => `<span style="flex:${o.value};background:var(--${o.color})"></span>`).join('')}</div>
      <div class="equity">${zh ? '摊牌权益' : 'Equity'} <b>${percent(r.equity)}</b>
        <small>${zh ? '平局按并列人数平分，计入你的平均份额。' : 'Includes your share of ties, split among the winners.'}</small>
      </div>
      ${board.length === 3 || board.length === 4 ? nextCard(r, zh, palette) : ''}
      ${distribution(r, board.length, zh)}
      ${historyRow(history, zh)}
      <footer><p>${zh
        ? '只用你的底牌和已亮出的公共牌。假设剩余对手随机持牌，全部打到摊牌，不考虑下注倾向和边池。'
        : 'Based on your cards and the visible board. Remaining opponents play random hands to showdown. Betting patterns and side pots are excluded.'}</p></footer>
    </div>`;
}

function sameCards(a: readonly PokerCard[], b: readonly PokerCard[]) {
  return a.length === b.length && a.every((c, i) => c.rank === b[i].rank && c.suit === b[i].suit);
}

export class PokerOddsView {
  private readonly trigger = document.createElement('button');
  private readonly dialog = document.createElement('dialog');
  private readonly style = document.createElement('style');
  private frame = 0;
  private input?: OddsInput;
  private result?: OddsResult;
  private readonly history = new Map<number, StreetRecord>();
  private zh = false;
  private label = '';

  constructor(canvas: HTMLCanvasElement, onOpen: () => void, onExit: () => void) {
    this.style.textContent = css;
    const trigger = this.trigger;
    trigger.type = 'button';
    trigger.dataset.texasholdOdds = '';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', onOpen);
    const dialog = this.dialog;
    dialog.dataset.texasholdAnalysis = '';
    dialog.addEventListener('click', event => {
      if ((event.target as Element).closest('button')) onExit();
    });
    dialog.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    });
    dialog.addEventListener('cancel', event => { event.preventDefault(); onExit(); });
    for (const el of [trigger, dialog]) {
      el.style.setProperty('--table-type', TABLE_FONT);
      el.style.setProperty('--display-type', DISPLAY_FONT);
    }
    canvas.parentElement!.append(this.style, trigger, dialog);
  }

  get open() { return this.dialog.open; }

  sync(input: OddsInput | null, zh: boolean, dark: boolean, x: number, y: number, width: number) {
    const button = this.trigger;
    if (button.hidden !== !width) button.hidden = !width;
    if (!input) {
      if (this.input) this.clearPosition();
    } else if (!this.input || input.opponents !== this.input.opponents ||
      !sameCards(input.hole, this.input.hole) || !sameCards(input.board, this.input.board)) {
      this.clearPosition();
      const copy = (c: PokerCard) => ({ rank: c.rank, suit: c.suit });
      const snapshot = { hole: input.hole.map(copy), board: input.board.map(copy), opponents: input.opponents };
      this.input = snapshot;
      const job = calculateOdds(snapshot);
      const step = () => {
        const until = performance.now() + 3;
        do {
          const batch = job.next();
          if (batch.done) {
            this.result = batch.value;
            this.history.set(snapshot.board.length, { opponents: snapshot.opponents, win: winLabel(batch.value) });
            this.updateLabel();
            return;
          }
        } while (performance.now() < until);
        this.frame = requestAnimationFrame(step);
      };
      this.frame = requestAnimationFrame(step);
    }
    if (!width) return;
    this.zh = zh;
    button.toggleAttribute('data-dark', dark);
    button.toggleAttribute('data-tight', width < 138);
    if (button.style.left !== x + 'px') button.style.left = x + 'px';
    if (button.style.top !== y + 'px') button.style.top = y + 'px';
    if (button.style.width !== width + 'px') button.style.width = width + 'px';
    this.updateLabel();
  }

  private updateLabel() {
    const button = this.trigger;
    const r = this.result;
    const title = this.zh ? '胜率' : 'Win';
    const value = r ? winLabel(r) : '…';
    if (this.label === title + value) return;
    this.label = title + value;
    button.disabled = !r;
    button.setAttribute('aria-label', (this.zh ? '独赢率 ' : 'Win chance ') + value + (this.zh ? '，查看胜率分析' : ', show breakdown'));
    button.innerHTML = `<i aria-hidden="true" style="--angle:${r ? r.wins / r.deals : 0}turn"></i>${title}<b>${value}</b>
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>`;
  }

  show(street: string, palette: PokerPalette) {
    if (!this.input || !this.result || this.open || this.trigger.hidden) return;
    const dialog = this.dialog;
    dialog.toggleAttribute('data-dark', palette.dark);
    dialog.setAttribute('aria-label', this.zh ? '胜率分析' : 'Win odds');
    dialog.innerHTML = renderReport(this.input, this.result, this.zh, street, palette, this.history);
    dialog.showModal();
  }

  close() {
    if (!this.dialog.open) return;
    this.dialog.close();
    this.dialog.replaceChildren();
  }

  private clearPosition() {
    this.close();
    cancelAnimationFrame(this.frame);
    this.input = undefined;
    this.result = undefined;
  }

  reset() {
    this.clearPosition();
    this.history.clear();
  }

  destroy() {
    this.reset();
    this.trigger.remove();
    this.dialog.remove();
    this.style.remove();
  }
}
