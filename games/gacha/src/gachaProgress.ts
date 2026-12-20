import { CASE_EXPECTED } from './gachaData.js';
import { DICE_EXPECTED, SCRATCH_EXPECTED } from './fortuneGamesModel.js';
import { balanceChange, canCheckIn, DAILY_BONUS, TICKETS, todayEarned, usd, type FortuneMode } from './fortuneLedger.js';
import { lobbyArt } from './fortuneLobbyArt.js';
import type { GachaStats } from './gachaStorage.js';
import './gachaProgress.css';

export type NavAction = 'wealth' | 'stats' | 'back' | 'daily' | FortuneMode;
const expected = { case: CASE_EXPECTED, scratch: SCRATCH_EXPECTED, dice: DICE_EXPECTED };
const symbols = {
  wealth: 'M4 6.5V5a2 2 0 012-2h12v4M4 7h16v14H5a2 2 0 01-2-2V6q0 1 1 1Zm16 5h-5v4h5',
  stats: 'M6 3h12v5a6 6 0 01-12 0ZM6 5H2q0 7 6 7m10-7h4q0 7-6 7m-4 2v5m-5 2h10',
  back: 'M20 12H4m7-7-7 7 7 7',
  daily: 'M4 11v10h16V11M2 7h20v4H2ZM12 7v14M12 7C1 7 7-4 12 7Zm0 0c11 0 5-11 0 0Z',
  done: 'm4 12 5 5L20 6',
  ticket: 'M2 5h20v4a3 3 0 0 0 0 6v4H2v-4a3 3 0 0 0 0-6Zm13 0v2m0 4v2m0 4v2',
};
function icon(id: keyof typeof symbols) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[id]}"/></svg>`;
}
const brand = (zh: boolean) => `<a class="ft-brand" href="/" aria-label="${zh ? '返回 Carrick Games' : 'Back to Carrick Games'}"><svg viewBox="0 0 48 48" aria-hidden="true">
  <path fill="none" stroke="currentColor" stroke-width="1.6" d="M24 2 46 24 24 46 2 24ZM8 24 24 8 40 24 24 40Z"/>
  <path fill="currentColor" d="M24 9c2 10 5 13 14 15-9 2-12 5-14 15-2-10-5-13-14-15 9-2 12-5 14-15Z"/></svg>
  <span>Carrick <em>Fortune</em></span></a>`;

function activity(mode: FortuneMode, zh: boolean, balance: number) {
  const [name, label] = {
    case: ['宝石秘匣', 'Gem Vault'],
    scratch: ['刮刮乐', 'Scratch Card'],
    dice: ['猜大小', 'High or Low'],
  }[mode];
  const ticket = TICKETS[mode];
  const locked = balance < ticket;
  const action = mode === 'case' ? (zh ? '开箱' : 'Open') : (zh ? '进入' : 'Play');
  const cost = usd(ticket);
  const title = zh ? name : label;
  const titleText = locked ? (zh ? '余额不足' : 'Insufficient balance') : action;
  return `<button class="ft-game" type="button" data-testid="gacha-${mode}" data-nav="${mode}" aria-label="${title} · ${titleText} ${cost}" ${locked ? 'disabled' : ''}>
    <span class="ft-frame"></span>
    <span class="ft-illustration" aria-hidden="true">${lobbyArt(mode)}</span>
    <span class="ft-game-copy"><strong>${title}</strong>
      <small>${zh ? '平均返还' : 'Avg. payout'} $${expected[mode].toFixed(2)}</small>
    </span>
    <span class="ft-entry">${icon('ticket')}<span>${titleText}</span> ${cost}</span>
  </button>`;
}

/** All paid interactions are real, labelled buttons. Empty space never buys a ticket. */
export class GachaNavigationHud {
  private element?: HTMLElement;
  private signature = '';

  ownsTarget(target: EventTarget | null) {
    return !!this.element && !!target && target instanceof Node && this.element.contains(target);
  }

  update(canvas: HTMLCanvasElement, screen: string, stats: GachaStats, zh: boolean, paused: boolean,
    navigate: (id: NavAction) => void, prize?: number) {
    const parent = canvas.closest('#gameApp');
    if (!parent) return;
    if (!this.element) {
      const nav = this.element = document.createElement('nav');
      nav.className = 'gacha-navigation';
      for (const type of ['keydown', 'keyup']) {
        nav.addEventListener(type, event => {
          const key = (event as KeyboardEvent).key;
          if (key === ' ' || key === 'Enter') {
            event.stopPropagation();
            if ((event as KeyboardEvent).repeat) event.preventDefault();
          }
        });
      }
      nav.onclick = event => {
        if (nav.inert || !(event.target instanceof Element)) return;
        const button = event.target.closest<HTMLButtonElement>('button[data-nav]');
        if (button && !button.disabled) navigate(button.dataset.nav as NavAction);
      };
      parent.append(nav);
    }
    const nav = this.element;
    if (nav.inert !== paused) nav.inert = paused;
    const { wealth } = stats;
    const now = Date.now();
    const daily = canCheckIn(wealth, now);
    const today = todayEarned(wealth, now);
    const home = screen === 'menu';
    const center = screen === 'wealth' || screen === 'stats';
    const opening = screen === 'unlock' || screen === 'opening';
    // A storage event can replace the balance during the reel.
    const balance = opening && prize !== undefined && wealth.total >= prize ? wealth.total - prize : wealth.total;
    const key = [screen, zh, balance, stats.totalPulls, today, daily, wealth.streak].join(':');
    if (this.signature === key) return;
    this.signature = key;
    nav.dataset.gachaScreen = screen;
    nav.setAttribute('aria-label', zh ? 'Carrick Fortune 导航' : 'Carrick Fortune navigation');
    const wallet = zh ? '财富中心' : 'Wealth center';
    const wall = zh ? '成就墙' : 'Achievements';
    const amount = `<strong data-value="balance" style="--digits:${usd(balance).length}">${usd(balance)}</strong>`;
    const sign = daily ? (zh ? '签到' : 'Claim') + ' +' + usd(DAILY_BONUS) : (zh ? '今日已签到' : 'Claimed');
    const again = wealth.total < TICKETS.case ? (zh ? '余额不足' : 'Insufficient funds') : (zh ? '再开一次' : 'Open again');
    const back = zh ? '返回' : 'Back';
    const focus = nav.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.nav : '';
    nav.innerHTML = `<header class="ft-bar">
      ${home ? brand(zh) : `<button type="button" data-testid="gacha-back" data-nav="back">${icon('back')}${back}</button>`}
      <span data-value="pulls" hidden>${stats.totalPulls}</span>
      ${home ? '' : `<span class="ft-small-balance" aria-live="polite">${amount}</span>`}
      <span class="ft-spacer"></span>
      ${center ? '' : `<button type="button" data-testid="gacha-wealth" data-nav="wealth" aria-label="${wallet}" aria-keyshortcuts="C">${icon('wealth')}<span>${wallet}</span></button>`}
      ${opening || center ? '' : `<button type="button" data-testid="gacha-stats" data-nav="stats" aria-label="${wall}" aria-keyshortcuts="S">${icon('stats')}<span>${wall}</span></button>`}
      ${home ? `<button type="button" data-nav="daily" data-testid="gacha-daily" ${daily ? '' : 'disabled'}>${icon(daily ? 'daily' : 'done')}${sign}</button>` : ''}
    </header>
    ${home ? `<div class="ft-lobby" data-testid="gacha-progress"><div class="ft-lobby-inner">
      <div class="ft-hero">
        <div class="ft-kicker">${zh ? '我的身家' : 'NET WORTH'} · USD</div>
        <button type="button" class="ft-amount" data-nav="wealth" aria-label="${wallet} ${usd(balance)}" aria-live="polite">${amount}</button>
        <div class="ft-quick">
          <span>${zh ? '今日净值变化' : 'Today'} <b data-value="today" data-down="${today < 0}">${balanceChange(today, zh)}</b></span>
          <span>${zh ? '历史最高' : 'Peak'} <b>${usd(wealth.peak)}</b></span>
        </div>
      </div>
      <div class="ft-row">${(['case','scratch','dice'] as const).map(mode => activity(mode, zh, balance)).join('')}</div>
      <div class="ft-caption">${balance < Math.min(...Object.values(TICKETS))
        ? (daily ? (zh ? '余额不足，可领取今日签到金' : 'Low balance. Your daily gift is available.') : (zh ? '余额不足，明天可再签到' : 'Low balance. A new gift is available tomorrow.'))
        : zh ? '仅使用模拟美元 · 入场券按局扣除 · 不可充值或提现' : 'Simulated USD only · One ticket per round · No deposits or withdrawals'}</div>
    </div></div>` : ''}
    ${screen === 'result' ? `<div class="ft-again"><span role="status" class="ft-sr">${zh ? '本次奖金' : 'Prize'} ${usd(prize ?? 0)}</span><button data-testid="gacha-case" type="button" data-nav="case" ${wealth.total < TICKETS.case ? 'disabled' : ''}>${icon('ticket')} ${again} · ${usd(TICKETS.case)}</button></div>` : ''}`;
    if (focus && !paused) nav.querySelector<HTMLButtonElement>(`[data-nav="${focus}"]:enabled`)?.focus({ preventScroll: true });
  }

  destroy() {
    this.element?.remove();
    this.element = undefined;
    this.signature = '';
  }
}
