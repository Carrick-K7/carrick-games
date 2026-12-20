import { EXACT_SUMS, dicePrize, sumWays, type ExactSum, type Guess } from './fortuneGamesModel.js';
import { TICKETS, usd } from './fortuneLedger.js';

const groups = {
  range: ['low', 'seven', 'high'],
  parity: ['odd', 'pair', 'even'],
} as const;
type Group = keyof typeof groups | 'sum';
const labels = {
  low: ['小', 'Low', '2 – 6'], seven: ['正好 7', 'Seven', '7'], high: ['大', 'High', '8 – 12'],
  odd: ['单', 'Odd', '3 · 5 · … · 11'], pair: ['对子', 'Pair', ''], even: ['双', 'Even', '2 · 4 · … · 12'],
} as const;
export function guessName(guess: Guess, zh: boolean) {
  return typeof guess === 'number' ? (zh ? '单吊 ' : 'Sum ') + guess : labels[guess][zh ? 0 : 1];
}
const marks = {
  low: 'M6 8 20 18 34 8 M6 20 20 30 34 20',
  high: 'M6 20 20 10 34 20 M6 32 20 22 34 32',
  seven: 'M20 2 38 20 20 38 2 20Z M14 13H26L19 27',
  odd: 'M20 7a13 13 0 1 0 .01 0 M20 18v4',
  even: 'M12 12a8 8 0 1 0 .01 0 M28 12a8 8 0 1 0 .01 0',
  pair: 'M3 12h14v16H3Z M23 12h14v16H23Z M10 19v2 M30 19v2',
};
const pips = [[5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];
// The normals of opposite sides are antiparallel. Inverting a face's
// rotation brings it to the front without swapping artwork at touchdown.
const faces = [[0, 0], [0, 90], [90, 0], [-90, 0], [0, -90], [0, 180]];
const cube = `<div class="ftg-cube" aria-hidden="true">${pips.map((spots, i) =>
  `<div class="ftg-side" data-face="${i + 1}">
    ${spots.map(pos => `<i style="grid-area:${Math.ceil(pos / 3)} / ${(pos - 1) % 3 + 1}"></i>`).join('')}
  </div>`).join('')}</div>`;

// Project the cube onto the felt ourselves. On software WebKit a CSS 3D
// stack may flatten, painting the back of the die over the winning face.
// Each face is a square in local coordinates. The two projected unit axes
// form a 2D matrix, and its normal places the center half a side from origin.
const rad = Math.PI / 180;
function project(cube: HTMLElement, pitch: number, yaw: number) {
  const cosY = Math.cos(yaw * rad), sinY = Math.sin(yaw * rad);
  faces.forEach(([x, y], i) => {
    const side = cube.children[i] as HTMLElement;
    const cosX = Math.cos((pitch + x) * rad), sinX = Math.sin((pitch + x) * rad);
    const u = Math.cos(y * rad), v = Math.sin(y * rad);
    const normalZ = u * cosX * cosY - v * sinY;
    side.hidden = normalZ < .00001;
    if (side.hidden) return;
    const dx = v * cosY + u * cosX * sinY;
    const dy = -u * sinX;
    const a = u * cosY - v * cosX * sinY;
    const b = v * sinX;
    const c = sinX * sinY;
    side.style.transform = `translate(${50 * dx}%,${50 * dy}%) matrix(${a},${b},${c},${cosX},0,0)`;
    side.style.setProperty('--shade', String(.24 * (1 - normalZ)));
  });
}

export const dice = `
  <div class="ftg-tray">
    <div class="ftg-die" data-testid="dice-first" role="img"></div>
    <span aria-hidden="true">+</span>
    <div class="ftg-die" data-testid="dice-second" role="img"></div>
  </div>
  <div class="ftg-actions"></div>`;

const duration = 1.38;
export class DiceTable {
  private group: Group = 'range';
  private sum: ExactSum = 2;
  private elapsed = 0;
  private reduced = false;
  private readonly dice: HTMLElement[];
  private readonly actions: HTMLElement;
  private signature = '';
  private factor = 1;

  constructor(root: HTMLElement, choose: (value: Guess, keyboard: boolean) => void) {
    this.dice = Array.from(root.querySelectorAll<HTMLElement>('.ftg-die'));
    this.actions = root.querySelector<HTMLElement>('.ftg-actions')!;
    this.actions.onclick = event => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const { group, sum, guess } = button.dataset;
      if (guess) {
        choose(guess === 'exact' ? this.sum : guess as Guess, !event.detail);
        return;
      }
      if (group) this.group = group as Group;
      if (sum) this.sum = Number(sum) as ExactSum;
      this.options(root.lang === 'zh-CN');
      this.actions.querySelector<HTMLElement>(`[data-testid="${button.dataset.testid}"]`)?.focus({ preventScroll: true });
    };
  }

  private options(zh: boolean) {
    const key = [zh, this.group, this.sum, this.factor].join(':');
    if (this.signature === key) return;
    this.signature = key;
    const ticket = `<small class="ft-cost">${zh ? '票价' : 'Ticket'} ${usd(TICKETS.dice * this.factor)}</small>`;
    const tabs = (['range', 'parity', 'sum'] as const).map((group, i) =>
      `<button type="button" data-testid="dice-group-${group}" data-group="${group}" aria-pressed="${this.group === group}">
        ${(zh ? ['大小', '单双 · 对子', '单吊点数'] : ['High / low', 'Odd / even', 'Exact sum'])[i]}
      </button>`).join('');
    const winnings = (value: Guess) => {
      const prize = dicePrize(value);
      const rate = prize / TICKETS.dice;
      const rounded = Number(rate.toFixed(2));
      return `<b>${usd(prize * this.factor)} <em>${rate === rounded ? '' : '≈'}${rounded}×</em></b>`;
    };
    const options = this.group === 'sum'
      ? `<div class="ftg-sums">${EXACT_SUMS.map(value =>
          `<button type="button" data-testid="dice-sum-${value}" data-sum="${value}" aria-pressed="${value === this.sum}">${value}</button>`).join('')}</div>
        <button type="button" class="ftg-exact" data-guess="exact" data-testid="dice-exact">
          <span>${zh ? '单吊' : 'Roll for'} ${this.sum} <small>${sumWays(this.sum)}/36</small></span>
          ${winnings(this.sum)}${ticket}
        </button>`
      : `<div class="ftg-choices">${groups[this.group].map(value => {
          const [name, en, range] = labels[value];
          const detail = value === 'pair' ? (zh ? '两骰同点' : 'Same faces') :
            value === 'seven' ? (zh ? '点数之和' : 'Exact sum') : range;
          return `<button type="button" data-testid="dice-${value}" data-guess="${value}">
            <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="3" aria-hidden="true"><path d="${marks[value]}"/></svg>
            <strong>${zh ? name : en}</strong><span>${detail}</span>${winnings(value)}${ticket}
          </button>`;
        }).join('')}</div>`;
    this.actions.innerHTML = `<div class="ftg-tabs">${tabs}</div>${options}`;
  }

  render(zh: boolean, rolling: boolean, guess?: Guess, first?: number, second?: number, factor = 1) {
    this.factor = factor;
    this.actions.dataset.large = String(factor >= 100);
    this.options(zh);
    for (const button of this.actions.querySelectorAll<HTMLElement>('[data-guess]')) {
      button.toggleAttribute('data-chosen', rolling && button.dataset.guess === (typeof guess === 'number' ? 'exact' : guess));
    }
    this.dice.forEach((die, i) => {
      const value = i ? second : first;
      const label = (zh ? ['第一颗', '第二颗'] : ['First die', 'Second die'])[i];
      if (!value || rolling) {
        delete die.dataset.value;
        if (!rolling) die.textContent = '?';
        die.setAttribute('aria-label', label + (zh ? '未揭晓' : ' hidden'));
      } else {
        die.dataset.value = String(value);
        die.setAttribute('aria-label', zh ? `${label} ${value} 点` : `${label} shows ${value}`);
      }
    });
  }

  start(first: number, second: number) {
    this.elapsed = 0;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const die of this.dice) die.innerHTML = cube;
    this.advance(0, first, second);
  }

  advance(dt: number, first: number, second: number) {
    this.elapsed += dt;
    this.dice.forEach((die, i) => {
      const [x, y] = faces[(i ? second : first) - 1];
      const t = this.reduced ? 1 : Math.min(1, this.elapsed / (duration - (i ? 0 : .17)));
      const turn = i ? 1 : -1;
      const remaining = (1 - t) ** 1.7;
      // Three parabolic flights, each shorter and lower than the last.
      const arc = (u: number) => 4 * u * (1 - u);
      const lift = t < .54 ? arc(t / .54) : t < .84 ? .31 * arc((t - .54) / .3) : .08 * arc((t - .84) / .16);
      const spin = 720 * remaining;
      const tile = die.firstElementChild as HTMLElement;
      tile.style.transform = `translate(${turn * 50 * remaining}%,${-lift * 44}%)
        rotate(${turn * (8 + spin / 3)}deg) scale(${1.07 + lift * .075})`;
      project(tile, spin * 1.5 - x, turn * spin - y);
      die.style.setProperty('--lift', String(lift));
    });
    return this.reduced || this.elapsed >= duration;
  }
}
