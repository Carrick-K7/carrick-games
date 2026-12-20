import { TICKETS, usd } from './fortuneLedger.js';
import {
  BRUSH_RADIUS, DICE_REWARDS, FOIL_HEIGHT, FOIL_WIDTH, FortuneRound, ScratchMask,
  type FortunePlay, type Guess, type Point,
} from './fortuneGamesModel.js';
import './fortuneGames.css';

const choices: Guess[] = ['low', 'seven', 'high'];
const ticket = `
  <div class="ftg-ticket">
    <div class="ftg-ticket-face" aria-hidden="true">
      <span>CARRICK</span><b>$</b><span>FORTUNE</span>
    </div>
    <div class="ftg-strip">
      <div class="ftg-amounts" aria-hidden="true"><b></b><b></b><b></b></div>
      <canvas data-testid="scratch-foil" aria-hidden="true"></canvas>
    </div>
    <div class="ftg-perforation" aria-hidden="true">✦</div>
  </div>
  <div class="ftg-actions">
    <button class="ftg-primary" type="button" data-testid="scratch-reveal"></button>
  </div>`;

const dice = `
  <div class="ftg-tray">
    <div class="ftg-die" data-testid="dice-first" role="img"></div>
    <span aria-hidden="true">+</span>
    <div class="ftg-die" data-testid="dice-second" role="img"></div>
  </div>
  <div class="ftg-actions ftg-choices">
    ${choices.map(guess => `<button type="button" data-testid="dice-${guess}">
      <strong></strong><span>${usd(DICE_REWARDS[guess])}</span></button>`).join('')}
  </div>`;

// Draw the coating once per new ticket. A fixed supersampled surface preserves
// the exact scratch marks through CSS resizes, language changes and DPR changes.
function coat(canvas: HTMLCanvasElement) {
  const dpr = 3;
  canvas.width = FOIL_WIDTH * dpr;
  canvas.height = FOIL_HEIGHT * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  const silver = ctx.createLinearGradient(0, 0, FOIL_WIDTH, FOIL_HEIGHT);
  const stops = ['#8d9ba9', '#e6ebee', '#aabac7', '#f6f8fa', '#b3c3d1', '#dfe8eb', '#92a4b4'];
  stops.forEach((color, index) => silver.addColorStop(index / (stops.length - 1), color));
  ctx.fillStyle = silver;
  ctx.fillRect(0, 0, FOIL_WIDTH, FOIL_HEIGHT);

  // Fine engraved wave lines, alternating in phase like a printed security pattern.
  for (const direction of [1, -1]) {
    ctx.strokeStyle = direction > 0 ? '#48698038' : '#ffffff9c';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    for (let y = -16; y <= FOIL_HEIGHT + 16; y += 6) {
      ctx.moveTo(0, y);
      for (let x = 0; x < FOIL_WIDTH; x += 80) {
        ctx.bezierCurveTo(x + 24, y - direction * 23, x + 56, y + direction * 23, x + 80, y);
      }
    }
    ctx.stroke();
  }

  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(FOIL_WIDTH * (i + .5) / 3, FOIL_HEIGHT / 2);
    ctx.fillStyle = '#e1ebf45e';
    ctx.strokeStyle = '#34485c70';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 47, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.setLineDash([1.6, 3.7]);
    ctx.beginPath();
    ctx.arc(0, 0, 53, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let j = 0; j < 16; j++) {
      const length = j % 2 ? 11 : j % 4 ? 20 : 35;
      const angle = j * Math.PI / 8;
      ctx.lineTo(length * Math.cos(angle), length * Math.sin(angle));
    }
    ctx.shadowColor = '#fffc';
    ctx.shadowOffsetY = 2 * dpr;
    ctx.fillStyle = '#52687fd9';
    ctx.fill();
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'destination-out';
  ctx.strokeStyle = '#000';
  ctx.lineWidth = BRUSH_RADIUS * 2;
  ctx.lineCap = 'round';
}

type Stroke = { id: number; point: Point };

/** Native controls live in the game's safe area, independent of the case canvas. */
export class FortuneGames {
  private readonly root = document.createElement('section');
  private readonly next: HTMLButtonElement;
  private readonly foil?: HTMLCanvasElement;
  private mask?: ScratchMask;
  private stroke?: Stroke;
  private round: FortuneRound;
  private balance = 0;
  private rejected = false;
  private revealed = false;
  private paused = false;
  private destroyed = false;

  constructor(
    container: HTMLElement,
    private readonly mode: FortunePlay,
    private readonly rng: () => number,
    private readonly award: (dollars: number) => boolean,
    private readonly sound: () => void,
    private zh: boolean,
  ) {
    this.root.className = 'ftg';
    this.root.dataset.mode = mode;
    this.root.innerHTML = `<div class="ftg-table">
      <header>
        <div class="ftg-heading"><h2></h2><span class="ftg-price"></span></div>
        <div role="status" aria-live="polite" aria-atomic="true" data-testid="${mode}-result">
          <span class="ftg-message"></span> <strong class="ftg-prize"></strong>
        </div>
        <p role="alert" class="ftg-warning" data-testid="${mode}-insufficient" hidden></p>
      </header>
      ${mode === 'scratch' ? ticket : dice}
      <button type="button" class="ftg-primary ftg-next" data-testid="${mode}-next"></button>
    </div>`;
    this.root.addEventListener('keydown', event => {
      if (event.repeat && (event.key === ' ' || event.key === 'Enter')) event.preventDefault();
    });
    this.next = this.get<HTMLButtonElement>('.ftg-next');
    this.next.onclick = event => {
      if (this.blocked || !this.revealed || !this.funded) return;
      this.round = this.deal();
      this.revealed = false;
      this.render();
      this.sound();
      if (!event.detail) this.get('.ftg-actions button').focus({ preventScroll: true });
    };
    if (mode === 'scratch') {
      this.foil = this.get<HTMLCanvasElement>('canvas');
      // Keep a fast swipe on the foil from starting a browser fling. Otherwise
      // the tap after a reveal can be consumed to stop that fling.
      this.foil.addEventListener('touchstart', event => {
        if (!this.blocked && event.cancelable) event.preventDefault();
      }, { passive: false });
      this.foil.onpointerdown = event => this.startStroke(event);
      this.foil.onpointermove = event => this.extendStroke(event);
      this.foil.onpointerup = event => {
        this.extendStroke(event);
        if (event.pointerId === this.stroke?.id) this.endStroke();
      };
      this.foil.onpointercancel = this.foil.onlostpointercapture = (event: PointerEvent) => {
        if (event.pointerId === this.stroke?.id) this.endStroke();
      };
      this.get('.ftg-actions button').onclick = event => this.reveal(undefined, !event.detail);
    } else {
      choices.forEach(guess => {
        this.get(`[data-testid="dice-${guess}"]`).onclick = event => this.reveal(guess, !event.detail);
      });
    }
    this.round = this.deal();
    this.render();
    container.append(this.root);
  }

  private get<T extends HTMLElement = HTMLElement>(selector: string) {
    return this.root.querySelector<T>(selector)!;
  }

  private get blocked() {
    return this.paused || this.destroyed;
  }

  private get funded() {
    return !this.rejected && this.balance >= TICKETS[this.mode];
  }

  // A paid ticket stays playable even when it used the last dollars available.
  private get scratching() {
    return this.mode === 'scratch' && this.round.dollars !== undefined && !this.revealed;
  }

  private deal() {
    if (this.foil) {
      this.mask = new ScratchMask();
      coat(this.foil);
    }
    return new FortuneRound(this.mode, this.rng);
  }

  private startStroke(event: PointerEvent) {
    if (!this.foil || this.blocked || this.stroke || this.revealed ||
        event.button !== 0 || !event.isPrimary) return;
    // The OS may have cancelled a touch before the event reached this layer.
    try {
      this.foil.setPointerCapture(event.pointerId);
    } catch {
      return;
    }
    this.stroke = { id: event.pointerId, point: this.point(event) };
    if (!this.scratching) {
      if (!this.commit()) {
        this.endStroke();
        return;
      }
      this.render();
    }
    this.extendStroke(event);
  }

  private point(event: PointerEvent): Point {
    const box = this.foil!.getBoundingClientRect();
    return {
      x: (event.clientX - box.left) * FOIL_WIDTH / box.width,
      y: (event.clientY - box.top) * FOIL_HEIGHT / box.height,
    };
  }

  private extendStroke(event: PointerEvent) {
    if (this.blocked || !this.stroke || this.stroke.id !== event.pointerId) return;
    const from = this.stroke.point;
    const to = this.point(event);
    const ctx = this.foil!.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      if (from.x === to.x && from.y === to.y) {
        ctx.arc(to.x, to.y, BRUSH_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }
    }
    this.stroke.point = to;
    if (this.mask!.stroke(from, to)) this.reveal();
  }

  private endStroke() {
    if (!this.stroke) return;
    const { id } = this.stroke;
    this.stroke = undefined;
    if (this.foil?.hasPointerCapture(id)) this.foil.releasePointerCapture(id);
  }

  private commit(guess?: Guess) {
    if (!this.funded) return false;
    if (this.round.settle(this.award, guess)) return true;
    this.rejected = true;
    this.render();
    return false;
  }

  private reveal(guess?: Guess, keyboard = false) {
    if (this.blocked || this.revealed || (!this.scratching && !this.commit(guess))) return;
    this.revealed = true;
    this.endStroke();
    this.render();
    this.sound();
    if (keyboard) this.next.focus({ preventScroll: true });
  }

  private renderDie(target: 'first' | 'second', value?: number) {
    const die = this.get(`[data-testid="dice-${target}"]`);
    const label = target === 'first' ? (this.zh ? '第一颗' : 'First die') : (this.zh ? '第二颗' : 'Second die');
    if (!value) {
      delete die.dataset.value;
      die.textContent = '?';
      die.setAttribute('aria-label', label + (this.zh ? '未揭晓' : ' hidden'));
      return;
    }
    die.setAttribute('aria-label', this.zh ? `${label} ${value} 点` : `${label} shows ${value}`);
    if (die.dataset.value === String(value)) return;
    die.dataset.value = String(value);
    const pips = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];
    die.innerHTML = pips[value].map(pos => `<i style="grid-area:${Math.ceil(pos / 3)} / ${(pos - 1) % 3 + 1}"></i>`).join('');
  }

  private render() {
    const { zh, round } = this;
    const { first, second } = round;
    const dollars = this.revealed ? round.dollars : undefined;
    const cost = TICKETS[this.mode];
    const locked = !this.scratching && !this.funded;
    this.root.lang = zh ? 'zh-CN' : 'en';
    this.root.dataset.settled = String(this.revealed);
    this.root.dataset.scratching = String(this.scratching);
    this.root.dataset.locked = String(locked);
    this.get('.ftg-actions').hidden = this.revealed;
    this.root.querySelectorAll('button').forEach(button => { button.disabled = locked; });
    this.next.hidden = !this.revealed;
    const warning = this.get('.ftg-warning');
    warning.hidden = !locked;
    warning.textContent = locked ? (zh ? '余额不足，可前往签到。' : 'Insufficient funds. Visit daily check-in.') : '';
    this.get('.ftg-price').textContent = (round.dollars === undefined
      ? (zh ? '票价 ' : 'Ticket ') : (zh ? '已付 ' : 'Paid ')) + usd(cost);
    const heading = this.get('h2');
    const result = this.get('[role="status"]');
    const message = this.get('.ftg-message');
    const prize = this.get('.ftg-prize');
    if (dollars === undefined) {
      delete result.dataset.dollars;
      prize.textContent = '';
    } else {
      result.dataset.dollars = String(dollars);
      prize.textContent = (zh ? '奖金 ' : 'Prize ') + usd(dollars);
    }
    if (this.foil) {
      heading.textContent = zh ? '刮刮乐' : 'Scratch card';
      this.foil.hidden = this.revealed;
      const amounts = this.get('.ftg-amounts');
      amounts.setAttribute('aria-hidden', String(!this.revealed));
      amounts.querySelectorAll('b').forEach((cell, i) => {
        cell.textContent = round.ticket[i] === undefined ? '' : usd(round.ticket[i]);
      });
      message.textContent = !this.revealed
        ? (zh ? '首次刮开即付票价，三格金额相加。' : 'First scratch pays for the ticket. All three amounts add up.')
        : '';
      this.get('.ftg-actions button').textContent = zh ? '一键揭晓' : 'Reveal all';
      this.next.textContent = zh ? '下一张' : 'New ticket';
    } else {
      heading.textContent = zh ? '猜大小' : 'High or low';
      this.renderDie('first', first);
      this.renderDie('second', second);
      const names = zh ? ['小 · 2–6', '正好 7', '大 · 8–12'] : ['Low · 2–6', 'Exactly 7', 'High · 8–12'];
      this.root.querySelectorAll('.ftg-choices strong').forEach((item, i) => { item.textContent = names[i]; });
      message.textContent = !first || !second
        ? (zh ? '猜两颗骰子的点数之和，选择后即付票价。' : 'Guess the sum of both dice. Your choice pays for the roll.')
        : `${first} + ${second} = ${first + second}  ·  ` + (dollars ? (zh ? '猜中' : 'Hit') : (zh ? '未中' : 'Miss'));
      this.next.textContent = zh ? '下一局' : 'Next round';
    }
  }

  update(zh: boolean, paused: boolean, balance: number) {
    if (this.destroyed) return;
    if (this.paused !== paused) {
      this.paused = paused;
      this.root.inert = paused;
      if (paused) this.endStroke();
    }
    if (zh !== this.zh || this.balance !== balance) {
      if (this.balance !== balance) this.rejected = false;
      this.balance = balance;
      this.zh = zh;
      this.render();
    }
  }

  destroy() {
    this.destroyed = true;
    this.endStroke();
    this.root.remove();
  }
}
