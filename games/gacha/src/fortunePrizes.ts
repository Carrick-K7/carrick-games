import { guessName } from './fortuneDice.js';
import { drawGem } from './fortuneGem.js';
import { localDay, usd, type FortuneMode, type PrizeRecord } from './fortuneLedger.js';
import { lobbyArt } from './fortuneLobbyArt.js';
import { GACHA_POOL, type GachaItem } from './gachaData.js';
import type { GachaStats } from './gachaStorage.js';

const gems = Object.values(GACHA_POOL).flat().sort((a, b) => b.reward - a.reward);
const modes: FortuneMode[] = ['case', 'scratch', 'dice'];
const rankings = ['base', 'payout'] as const;

export function prizeShelf(zh: boolean) {
  const title = zh ? '最高奖品' : 'Best prizes';
  return `<section class="ft-prizes" data-testid="best-prizes">
    <header><h3>${title}</h3><div role="group" aria-label="${title}">
      <button type="button" data-testid="prizes-base">${zh ? '按原值' : 'Base prize'}</button>
      <button type="button" data-testid="prizes-payout">${zh ? '按奖金' : 'Payout'}</button>
    </div></header>
    <div class="ft-prize-cards" aria-live="polite"></div>
  </section>`;
}

function card(mode: FortuneMode, win: PrizeRecord | undefined, byBase: boolean, zh: boolean, gem?: GachaItem, gemDate?: number) {
  const name = (zh ? { case: '宝石秘匣', scratch: '刮刮乐', dice: '猜大小' }
    : { case: 'Gem Vault', scratch: 'Scratch Card', dice: 'High or Low' })[mode];
  const at = win?.at ?? gemDate;
  const detail = win?.detail;
  const label = gem ? (zh ? gem.nameZh : gem.name)
    : detail?.mode === 'scratch' ? detail.ticket.map(usd).join(' + ')
    : detail?.mode === 'dice' ? `${guessName(detail.guess, zh)} · ${detail.first} + ${detail.second}` : '';
  const art = gem ? '<canvas width="192" height="168"></canvas>'
    : lobbyArt(mode, detail?.mode === 'dice' ? [detail.first, detail.second] : undefined);
  const base = zh ? '原值' : 'Base';
  const payout = zh ? '奖金' : 'Payout';
  const face = win ? usd(win.amount / win.factor) : gem ? usd(gem.reward) : '';
  const unknown = zh ? '未记录' : 'Unknown';
  const paid = win ? usd(win.amount) : unknown;
  const primary = byBase ? face : paid;

  return `<article data-testid="best-${mode}" data-mode="${mode}" data-empty="${!win && !gem}">
    <header><h3>${name}</h3>${at !== undefined ? `<time>${localDay(at)}</time>` : ''}</header>
    <div class="ft-prize-body">
      <div class="ft-prize-art" aria-hidden="true">${art}</div>
      ${win || gem ? `<div><strong>${label}</strong>
        <div class="ft-prize-value">${byBase ? base : payout} <b data-long="${primary.length >= 11}">${primary}</b></div>
      </div>` : `<span>${zh ? '还没有记录' : 'No prize recorded'}</span>`}
    </div>
    ${win || gem ? `<footer><span>${zh ? '杠杆' : 'Leverage'} <b>${win ? win.factor + '×' : unknown}</b></span>
      <span>${byBase ? payout : base} <b>${byBase ? paid : face}</b></span></footer>` : ''}
  </article>`;
}

export function bindPrizes(el: HTMLElement, stats: GachaStats, zh: boolean) {
  const { prizes } = stats.wealth;
  // Older saves still count every gem even after the paid ticket has left the ledger.
  // Counts prove the gem was found, but cannot establish a multiplier or a payout.
  const collected = gems.find(item => stats.itemCounts[item.id] > 0);
  const panel = el.querySelector<HTMLElement>('.ft-prizes')!;
  const list = panel.querySelector<HTMLElement>('.ft-prize-cards')!;
  if (!Object.keys(prizes).length) panel.querySelector('[role=group]')!.remove();
  const buttons = panel.querySelectorAll('button');
  function display(ranking: typeof rankings[number]) {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(rankings[i] === ranking)));
    const byBase = ranking === 'base';
    const best = prizes.case?.[ranking];
    const older = byBase && !!collected && (!best || collected.reward > best.amount / best.factor);
    const gem = older ? collected : gems.find(item => item.id === best?.itemId);
    const at = older ? stats.history.find(row => row.itemId === gem?.id)?.at : undefined;
    list.innerHTML = modes.map(mode => mode === 'case' ? card(mode, older ? undefined : best, byBase, zh, gem, at)
      : card(mode, prizes[mode]?.[ranking], byBase, zh)).join('');
    const ctx = list.querySelector('canvas')?.getContext('2d');
    if (gem && ctx) drawGem(ctx, gem, 96, 83, 174, 164);
  }
  buttons.forEach((button, i) => { button.onclick = () => display(rankings[i]); });
  display('base');
}
