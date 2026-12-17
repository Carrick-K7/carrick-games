import { COLOURS, NAMES, type SnookerGame, type Vec } from './engine';
import type { Stroke } from './controls';
import { limitSpin, spinFromKey, spinName } from './shot-spin';
import type { View } from './preferences';

export type Decision =
  | 'rerack'
  | 'continue'
  | 'accept'
  | 'again'
  | 'replace'
  | 'first'
  | 'second'
  | 'confirm'
  | 'cancel';
export type Pending = 'practice' | 'ai' | 'concede' | 'layout';
export type TextPair = [string, string];
const names = ['White', 'Red', 'Yellow', 'Green', 'Brown', 'Blue', 'Pink', 'Black'];

function foulText(reason: string) {
  const messages: Record<string, string> = {
    未碰到目标球: 'Missed the ball on',
    贴球推杆: 'Pushed a touching ball',
    出杆前扰球: 'Ball touched before striking',
    推杆: 'Push shot',
    连击: 'Double hit',
    跳球: 'Jump shot',
    未指定彩球: 'No nominated colour',
    白球落袋: 'White potted',
    非目标球落袋: 'Wrong ball potted',
    球离开台面: 'Ball off the table',
    利用自由球形成斯诺克: 'Snookered behind the free ball',
  };
  return reason
    .split(' · ')
    .map((error) => {
      if (!error.startsWith('先碰到')) return messages[error] ?? 'Foul';
      return (
        'First contact with ' +
        error
          .slice(3)
          .split('、')
          .map((ball) => names[Number(Object.keys(NAMES).find((key) => NAMES[Number(key)] === ball))]?.toLowerCase())
          .join(' and ')
      );
    })
    .join(' · ');
}

interface Actions {
  view(view: View): void;
  place(): void;
  power(value: number): void;
  adjust(delta: number): void;
  spin(value: Vec): void;
  strike(): void;
  decide(action: Decision): void;
  nominate(id: number | null): void;
  undo(): void;
}

export class Hud {
  private root = document.createElement('div');
  private spinButton: HTMLButtonElement;
  private spinId: number | null = null;
  private shot: Stroke;
  private popup = '';
  private selectedOptions = '';

  constructor(canvas: HTMLCanvasElement, shot: Stroke, actions: Actions) {
    this.shot = shot;
    const root = this.root;
    root.className = 'snk-hud';
    root.innerHTML = `
      <div class="snk-tools">
        <div class="snk-views" role="group">
          <button data-view="2d">2D</button><button data-view="table"></button><button data-view="smart"></button>
        </div>
        <div class="snk-setup">
          <button class="snk-place"></button><button class="snk-undo"></button>
          <select class="snk-free"></select>
        </div>
      </div>
      <div class="snk-message" role="status"></div>
      <div class="snk-bottom">
        <div class="snk-score" role="status">
          <div class="snk-status"><i></i><span></span></div>
          <div class="snk-board"><span></span><b></b><div></div><b></b><span></span></div>
        </div>
        <div class="snk-power">
          <div class="snk-slider"><div><span></span><output></output></div>
            <input type="range" min="1" max="100" step="1"/>
          </div>
          <button class="snk-strike"></button>
        </div>
        <div class="snk-tip">
          <button class="snk-less"><svg viewBox="0 0 20 20"><path d="M12 4l-6 6 6 6"/></svg></button>
          <button class="snk-more"><svg viewBox="0 0 20 20"><path d="M8 4l6 6-6 6"/></svg></button>
          <button class="snk-spin"><i></i></button>
        </div>
      </div>
      <section class="snk-choice" role="group" hidden><h2></h2><p></p><div></div></section>`;
    canvas.parentElement!.append(root);
    root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((button) => {
      button.onclick = () => actions.view(button.dataset.view as View);
    });
    this.el('.snk-place').onclick = actions.place;
    this.el('.snk-undo').onclick = actions.undo;
    this.el('.snk-less').onclick = () => actions.adjust(-1);
    this.el('.snk-more').onclick = () => actions.adjust(1);
    this.el('.snk-strike').onclick = actions.strike;
    const select = this.el<HTMLSelectElement>('.snk-free');
    select.onchange = () => actions.nominate(select.value === '' ? null : Number(select.value));
    const slider = this.el<HTMLInputElement>('input');
    slider.oninput = () => actions.power(slider.valueAsNumber);
    this.el('.snk-choice').onclick = (e) => {
      if (e.target instanceof HTMLButtonElement) actions.decide(e.target.dataset.choice as Decision);
    };
    const spin = (this.spinButton = this.el<HTMLButtonElement>('.snk-spin'));
    function fromPointer(e: PointerEvent) {
      const r = spin.getBoundingClientRect();
      const v = limitSpin({
        x: (e.clientX - r.left - r.width / 2) / (r.width * 0.42),
        y: (r.top + r.height / 2 - e.clientY) / (r.height * 0.42),
      });
      actions.spin(Math.hypot(v.x, v.y) < 0.08 ? { x: 0, y: 0 } : v);
    }
    spin.onpointerdown = (e) => {
      if (e.button !== 0 || this.spinId !== null) return;
      this.spinId = e.pointerId;
      spin.setPointerCapture(e.pointerId);
      fromPointer(e);
    };
    spin.onpointermove = (e) => {
      if (this.spinId === e.pointerId) fromPointer(e);
    };
    spin.onlostpointercapture = () => {
      this.spinId = null;
    };
    // Pointer controls return keyboard ownership to the table. Tab-driven
    // activation keeps the user's chosen button or range focused.
    root.addEventListener('pointerup', () => canvas.focus({ preventScroll: true }));
    spin.ondblclick = () => actions.spin({ x: 0, y: 0 });
    spin.onclick = (e) => {
      if (!e.detail) actions.spin({ x: 0, y: 0 });
    };
    spin.onkeydown = (e) => {
      if (!e.key.startsWith('Arrow')) return;
      const v = spinFromKey(shot.spin, e.key, e.shiftKey ? 0.025 : 0.1);
      if (v) {
        e.preventDefault();
        e.stopPropagation();
        actions.spin(v);
      }
    };
  }

  private el<T extends HTMLElement = HTMLElement>(selector: string) {
    return this.root.querySelector<T>(selector)!;
  }

  show(
    game: SnookerGame,
    opts: {
      zh: boolean;
      view: View;
      loading: boolean;
      failed: boolean;
      placing: boolean;
      pending?: Pending;
      notice?: TextPair;
      pull?: number;
      striking: boolean;
      equipment?: TextPair;
    },
  ) {
    const { zh, placing, pending, notice, pull } = opts;
    const t = (en: string, cn: string) => (zh ? cn : en);
    const practice = game.mode === 'practice',
      over = game.status === 'over';
    const ready = game.status === 'ready' && game.humanTurn && !game.blackChoice && !game.stalemate;
    const canShoot = ready && !placing && !pending;
    const text = (selector: string, value: string) => {
      const el = this.el(selector);
      if (el.textContent !== value) el.textContent = value;
    };
    this.root.hidden = over && !pending;
    if (this.root.hidden) return;
    this.el('.snk-views').setAttribute('aria-label', t('Camera', '机位'));
    text('[data-view="table"]', t('Table', '全桌'));
    text('[data-view="smart"]', t('Smart', '智能'));
    for (const btn of this.root.querySelectorAll<HTMLButtonElement>('[data-view]')) {
      btn.disabled = opts.failed && btn.dataset.view !== '2d';
      btn.setAttribute('aria-pressed', String(btn.dataset.view === opts.view));
    }
    this.el('.snk-setup').hidden = !ready || !!pending;
    this.el('.snk-place').hidden = !practice && !game.hand;
    text('.snk-place', placing ? t('Done', '完成') : practice ? t('Set balls', '摆球') : t('Place white', '摆白球'));
    this.el('.snk-place').setAttribute('aria-pressed', String(placing));
    this.el('.snk-undo').hidden = !practice || placing || !game.undoStack.length;
    text('.snk-undo', t('Undo', '撤销'));
    const select = this.el<HTMLSelectElement>('.snk-free');
    const colour = !practice && game.phase === 'colour';
    select.hidden = (!game.freeAvailable && !colour) || placing;
    if (!select.hidden) {
      const eligible = colour
        ? game.selectable()
        : game.balls.filter((b) => b.active && b.value && b.value !== game.onValue);
      const key = [zh, colour, ...eligible.map((b) => b.id)].join('/');
      if (this.selectedOptions !== key) {
        this.selectedOptions = key;
        select.setAttribute(
          'aria-label',
          colour ? t('Nominate colour', '指定彩球') : t('Nominate free ball', '指定自由球'),
        );
        select.replaceChildren(new Option(colour ? t('By aim', '按瞄准报彩') : t('No free ball', '不用自由球'), ''));
        for (const b of eligible)
          select.add(
            new Option(
              colour ? t(names[b.value], NAMES[b.value]) : t('Free · ' + names[b.value], '自由球 · ' + NAMES[b.value]),
              String(b.id),
            ),
          );
      }
      select.value = String((colour ? game.colour : game.freeBall) ?? '');
    }

    const message = notice
      ? t(...notice)
      : opts.loading
        ? t('Loading 3D…', '正在加载 3D…')
        : placing
          ? practice
            ? t('Drag a ball into position', '拖动球调整球位')
            : t('Place the white in the D', '在 D 区内摆放白球')
          : game.warning && ready
            ? t('Another miss could lose the frame', '再次未解到目标球可能判负')
            : ready && opts.equipment
              ? t(...opts.equipment)
              : '';
    this.el('.snk-message').hidden = !message;
    text('.snk-message', message);
    const value = game.balls.find((b) => b.id === game.freeBall)?.value ?? game.onValue;
    const target = practice
      ? t('Any ball', '任意球')
      : game.phase === 'colour' && !game.colour
        ? t('Any colour', '任意彩球')
        : t(names[value], NAMES[value]);
    this.el('.snk-status i').style.backgroundColor = ready && !practice ? COLOURS[value] : '#ead7aa';
    text(
      '.snk-status span',
      ready
        ? target
        : game.status === 'moving'
          ? t('In play', '走球中')
          : game.humanTurn
            ? t('Your call', '请选择')
            : game.foul
              ? t('Foul +', '犯规 +') + game.foul.points
              : t('Thinking…', '电脑思考中'),
    );
    this.el('.snk-board').dataset.turn = String(game.turn);
    text('.snk-board span:first-child', practice ? t('Score', '得分') : t('You', '你'));
    text('.snk-board span:last-child', practice ? t('Best', '最高') : t('CPU', '电脑'));
    text('.snk-board b:first-of-type', String(game.scores[0]));
    text('.snk-board b:last-of-type', String(practice ? game.highest[0] : game.scores[1]));
    text(
      '.snk-board div',
      game.break
        ? t('Break ', '单杆 ') + game.break
        : practice
          ? t('Practice', '练习')
          : t('Frame ' + game.frame, '第 ' + game.frame + ' 局'),
    );

    this.el('.snk-power').hidden = this.el('.snk-tip').hidden = !canShoot;
    if (canShoot) {
      const power = Math.round(pull ?? this.shot.power),
        label = t('Power', '力度');
      text('.snk-slider span', label);
      text('output', power + '%');
      const slider = this.el<HTMLInputElement>('input');
      slider.setAttribute('aria-label', label);
      slider.value = String(Math.max(1, power));
      slider.style.setProperty('--power', power + '%');
      text('.snk-strike', pull ? t('Release', '松开') : t('Strike', '出杆'));
      this.el('.snk-less').setAttribute('aria-label', t('Aim left', '向左微调'));
      this.el('.snk-more').setAttribute('aria-label', t('Aim right', '向右微调'));
      const { x, y } = this.shot.spin;
      this.spinButton.style.setProperty('--x', 50 + x * 40 + '%');
      this.spinButton.style.setProperty('--y', 50 - y * 40 + '%');
      this.spinButton.setAttribute('aria-label', t('Cue spin', '击球点'));
      this.spinButton.title = t('Spin (' + x.toFixed(2) + ', ' + y.toFixed(2) + ')', spinName(this.shot.spin));
      this.el('.snk-power').inert = this.el('.snk-tip').inert = pull !== undefined || opts.striking;
    }

    const panel = this.el('.snk-choice');
    const decision = game.status === 'decision' && game.humanTurn && game.foul;
    const key = [pending, game.stalemate, game.blackChoice, decision && game.shotCount, zh].join('/');
    if (key === this.popup) return;
    this.popup = key;
    panel.hidden = !pending && !decision && !game.blackChoice && !game.stalemate;
    if (panel.hidden) return;
    const buttons = this.el('.snk-choice div');
    buttons.replaceChildren();
    const button = (choice: Decision, label: string) => {
      const btn = document.createElement('button');
      btn.dataset.choice = choice;
      btn.textContent = label;
      buttons.append(btn);
    };
    if (pending) {
      const concede = pending === 'concede';
      text('h2', concede ? t('Concede this frame?', '认输结束本局？') : t('Start a new frame?', '开始新球局？'));
      text(
        'p',
        concede
          ? t('The computer will win this frame.', '本局将判电脑获胜。')
          : t('The current position and score will be cleared.', '当前球位和本局分数将被清空。'),
      );
      button('cancel', t('Continue', '继续当前局'));
      button('confirm', concede ? t('Concede', '确认认输') : t('New frame', '开始新局'));
    } else if (game.stalemate) {
      text('h2', t('Stalemate', '僵局'));
      text(
        'p',
        t(
          'Re-rack now or play six more strokes to change the position.',
          '可立即重摆。继续比赛后，双方各打三杆仍无变化将重摆。',
        ),
      );
      button('rerack', t('Re-rack', '重摆'));
      button('continue', t('Play on', '继续比赛'));
    } else if (decision) {
      text('h2', t('Opponent foul  +', '对手犯规  +') + decision.points);
      text(
        'p',
        (decision.miss ? t('Foul and a miss · ', '未尽力解球 · ') : '') + t(foulText(decision.reason), decision.reason),
      );
      button('accept', t('Take shot', '接手击球'));
      button('again', t('Ask CPU to play', '对手继续'));
      if (decision.miss || decision.beforeStroke) button('replace', t('Replace and replay', '复位重打'));
    } else {
      text('h2', t('Re-spotted black', '同分，重置黑球'));
      text('p', t('You won the toss. Choose who goes first.', '你赢得掷币，请选择先后手。'));
      button('first', t('I go first', '我先击球'));
      button('second', t('CPU goes first', '电脑先击球'));
    }
    panel.setAttribute('aria-label', this.el('h2').textContent!);
    if (!this.root.closest('[inert]')) buttons.querySelector('button')?.focus({ preventScroll: true });
  }

  cancel() {
    if (this.spinId !== null && this.spinButton.hasPointerCapture(this.spinId))
      this.spinButton.releasePointerCapture(this.spinId);
    this.spinId = null;
  }

  dispose() {
    this.cancel();
    this.root.remove();
  }
}
