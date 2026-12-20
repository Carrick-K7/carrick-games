import { adjustStake, stakeButton } from './fortuneStake.js';
import { HONORS } from './fortuneHonors.js';
import { balanceChange, canCheckIn, checkInCountdown, DAILY_BONUS, TICKETS, todayEarned, usd, type FortuneMode } from './fortuneLedger.js';
import { lobbyArt } from './fortuneLobbyArt.js';
import type { GachaStats } from './gachaStorage.js';
import './gachaProgress.css';

export type NavAction = 'wealth' | 'stats' | 'back' | 'daily' | 'open' | FortuneMode;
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

function ticketLine(zh: boolean, price: number) {
  return `<small class="ft-cost">${icon('ticket')}${zh ? '票价' : 'Ticket'} ${usd(price)}</small>`;
}

function activity(mode: FortuneMode, zh: boolean, balance: number) {
  const [name, label] = {
    case: ['宝石秘匣', 'Gem Vault'],
    scratch: ['刮刮乐', 'Scratch Card'],
    dice: ['猜大小', 'High or Low'],
  }[mode];
  const ticket = TICKETS[mode];
  const locked = balance < ticket;
  const action = zh ? '进入' : 'Play';
  const cost = usd(ticket);
  const title = zh ? name : label;
  const titleText = locked ? (zh ? '余额不足' : 'Insufficient balance') : action;
  return `<button class="ft-game" type="button" data-testid="gacha-${mode}" data-nav="${mode}" aria-label="${title} · ${titleText} ${cost}" ${locked ? 'disabled' : ''}>
    <span class="ft-frame"></span>
    <span class="ft-illustration" aria-hidden="true">${lobbyArt(mode)}</span>
    <strong class="ft-game-name">${title}</strong>
    <span class="ft-entry"><span>${titleText}</span>${ticketLine(zh, ticket)}</span>
  </button>`;
}

/** All paid interactions are real, labelled buttons. Empty space never buys a ticket. */
export class GachaNavigationHud {
  private element?: HTMLElement;
  private signature = '';
  private target?: number;
  private shown = 0;
  private credit?: { from: number; delta: number; elapsed: number };
  private digits?: HTMLElement;
  private gain?: HTMLElement;
  private honors?: number;
  private notice?: { first: number; elapsed: number };

  get adjusting() { return !!this.element?.querySelector('.ft-stake[open]'); }

  private syncAmount(balance: number) {
    if (balance === this.target) return;
    const previous = this.target ?? balance;
    const motion = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.target = balance;
    this.credit = motion && balance > previous
      ? { from: this.shown, delta: balance - previous, elapsed: 0 } : undefined;
    if (!this.credit) this.shown = balance;
  }

  // Use the game's clock so a help overlay also pauses the wallet. The
  // accessible value changes only once, independently of the visible digits.
  advance(dt: number) {
    if (this.notice && !this.element?.inert && (this.notice.elapsed += dt) >= 4) {
      this.element?.querySelector('.ft-toast')?.remove();
      this.notice = undefined;
    }
    const credit = this.credit;
    if (!credit || this.target === undefined || !this.digits || !this.gain || this.element?.inert) return;
    credit.elapsed += dt;
    const t = Math.min(1, credit.elapsed / .86);
    const next = this.target - Math.ceil((this.target - credit.from) * (1 - t) * (1 - .78 * t));
    if (this.shown !== next) {
      this.shown = next;
      this.digits.textContent = usd(next);
    }
    this.gain.style.opacity = String(Math.min(1, (1 - t) * 3));
    this.gain.style.transform = `translateY(${-12 * t}px)`;
    if (t === 1) {
      this.credit = undefined;
      this.digits.removeAttribute('data-credit');
      this.gain.hidden = true;
    }
  }

  alert(message: string) {
    if (!this.element) return;
    this.notice = undefined;
    this.element.querySelector('.ft-toast')?.remove();
    const warning = document.createElement('div');
    warning.className = 'ft-toast';
    warning.setAttribute('role', 'alert');
    warning.textContent = message;
    this.element.append(warning);
  }

  ownsTarget(target: EventTarget | null) {
    return !!this.element && !!target && target instanceof Node && this.element.contains(target);
  }

  update(canvas: HTMLCanvasElement, screen: string, stats: GachaStats, zh: boolean, paused: boolean,
    navigate: (id: NavAction) => void, prize?: number, pending = 0,
    chest?: { width: number; centerY: number }, factor = 1, paid = false, setFactor?: (factor: number) => void) {
    const parent = canvas.closest('#gameApp');
    if (!parent) return;
    if (!this.element) {
      const nav = this.element = document.createElement('nav');
      nav.className = 'gacha-navigation';
      for (const type of ['keydown', 'keyup']) {
        nav.addEventListener(type, event => {
          const key = (event as KeyboardEvent).key;
          if (this.adjusting) { event.stopPropagation(); return; }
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
    const countdown = home && !daily ? checkInCountdown(wealth.lastCheckIn, now) : '';
    const center = screen === 'wealth' || screen === 'stats';
    const opening = screen === 'unlock' || screen === 'opening';
    if (screen === 'vault' && chest) {
      const width = parseFloat(canvas.style.width) || canvas.width;
      const height = parseFloat(canvas.style.height) || canvas.height;
      nav.style.setProperty('--chest-width', `${chest.width * width}px`);
      nav.style.setProperty('--chest-offset', `${(chest.centerY - .5) * height}px`);
    }
    const balance = wealth.total - pending;
    const mode = screen === 'vault' ? 'case' : screen === 'dice' || screen === 'scratch' ? screen : undefined;
    const ticket = TICKETS.case * (screen === 'result' && balance < TICKETS.case * factor ? 1 : factor);
    const key = [screen, zh, balance, stats.totalPulls, today, daily, !!countdown, wealth.streak, factor, paid, pending, wealth.honors].join(':');
    if (this.signature === key) {
      // Only the digits change on a clock tick. Keep focus and the lobby intact.
      if (countdown) nav.querySelector('[role=timer]')!.textContent = countdown;
      return;
    }
    this.signature = key;
    nav.dataset.gachaScreen = screen;
    nav.setAttribute('aria-label', zh ? 'Carrick Fortune 导航' : 'Carrick Fortune navigation');
    const wallet = zh ? '财富中心' : 'Wealth center';
    const wall = zh ? '成就墙' : 'Achievements';
    if (!pending) {
      if (this.honors !== undefined && this.honors < wealth.honors) this.notice = { first: this.honors, elapsed: 0 };
      this.honors = wealth.honors;
    }
    const earned = this.notice && !pending ? HONORS.slice(this.notice.first, wealth.honors) : [];
    const top = earned[earned.length - 1];
    // The prize is announced first. The extra award has its own live region.
    const toast = top ? `<div class="ft-toast" role="status">${zh ? top.zh : top.en}${earned.length > 1 ? ' · ' + earned.length + (zh ? ' 枚勋章' : ' medals') : ''}
      <b>+${usd(earned.reduce((sum, h) => sum + h.bonus, 0))}</b></div>` : '';
    this.syncAmount(balance);
    const amount = `<strong aria-hidden="true" data-value="balance" style="--digits:${usd(balance).length}"${this.credit ? ' data-credit' : ''}>${usd(this.shown)}</strong>
      <span class="ft-gain" aria-hidden="true" ${this.credit ? '' : 'hidden'}>+${usd(this.credit?.delta ?? 0)}</span>`;
    const sign = daily ? (zh ? '签到' : 'Claim') + ' +' + usd(DAILY_BONUS)
      : countdown ? `<span class="ft-next-claim">${zh ? '下次签到' : 'Next claim in'}<span role="timer">${countdown}</span></span>`
      : (zh ? '不可领取' : 'Unavailable');
    const again = wealth.total < TICKETS.case ? (zh ? '余额不足' : 'Insufficient funds') : (zh ? '再开一次' : 'Open again');
    const back = zh ? '返回' : 'Back';
    const focus = nav.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.nav : '';
    nav.innerHTML = `<header class="ft-bar">
      ${home ? brand(zh) : `<button type="button" data-testid="gacha-back" data-nav="back" aria-label="${back}">${icon('back')}<span>${back}</span></button>`}
      ${mode ? stakeButton(zh, factor, paid || balance < TICKETS[mode]) : ''}
      <span data-value="pulls" hidden>${stats.totalPulls}</span>
      ${home ? '' : `<span class="ft-small-balance" aria-live="polite"><span class="ft-sr">${usd(balance)}</span>${amount}</span>`}
      <span class="ft-spacer"></span>
      ${center ? '' : `<button type="button" data-testid="gacha-wealth" data-nav="wealth" aria-label="${wallet}" aria-keyshortcuts="C">${icon('wealth')}<span>${wallet}</span></button>`}
      ${opening || center ? '' : `<button type="button" data-testid="gacha-stats" data-nav="stats" aria-label="${wall}" aria-keyshortcuts="S">${icon('stats')}<span>${wall}</span></button>`}
      ${home ? `<button type="button" data-nav="daily" data-testid="gacha-daily" ${daily ? '' : 'disabled'}>${icon(daily ? 'daily' : 'done')}${sign}</button>` : ''}
    </header>
    ${home ? `<div class="ft-lobby" data-testid="gacha-progress"><div class="ft-lobby-inner">
      <div class="ft-hero">
        <div class="ft-kicker">${zh ? '我的身家' : 'NET WORTH'}</div>
        <button type="button" class="ft-amount" data-nav="wealth" aria-label="${wallet} ${usd(balance)}" aria-live="polite">${amount}</button>
        <div class="ft-quick">
          <span>${zh ? '今日' : 'Today'} <b data-value="today" data-down="${today < 0}">${balanceChange(today, zh)}</b></span>
          <span>${zh ? '历史最高' : 'Peak'} <b>${usd(wealth.peak)}</b></span>
        </div>
      </div>
      <div class="ft-row">${(['case','scratch','dice'] as const).map(mode => activity(mode, zh, balance)).join('')}</div>
    </div></div>` : ''}
    ${screen === 'vault' ? `<button class="ft-chest" type="button" data-testid="gacha-open" data-nav="open"
      ${balance < ticket ? 'disabled' : ''}><span class="ft-prompt">${balance < ticket ? (zh ? '余额不足' : 'Insufficient funds') : (zh ? '开箱' : 'Open chest')}
        ${ticketLine(zh, ticket)}</span></button>` : ''}
    ${screen === 'result' ? `<div class="ft-again"><span role="status" class="ft-sr">${usd(prize ?? 0)}</span><button data-testid="gacha-case" type="button" data-nav="case" ${wealth.total < TICKETS.case ? 'disabled' : ''}><span>${again}</span>${ticketLine(zh, ticket)}</button></div>` : ''}
    ${toast}`;
    if (mode && setFactor) adjustStake(nav, mode, zh, balance, factor, setFactor);
    this.digits = nav.querySelector<HTMLElement>('[data-value=balance]')!;
    this.gain = nav.querySelector<HTMLElement>('.ft-gain')!;
    this.advance(0);
    if (focus && !paused) nav.querySelector<HTMLButtonElement>(`[data-nav="${focus}"]:enabled`)?.focus({ preventScroll: true });
  }

  destroy() {
    this.element?.remove();
    this.element = undefined;
    this.credit = undefined;
    this.digits = undefined;
    this.gain = undefined;
    this.target = undefined;
    this.honors = undefined;
    this.notice = undefined;
    this.signature = '';
  }
}
