import type { Scoreboard } from './scoreboard';
import type { Playback } from './frame-replay';
import { frameLabels, type FrameInfo } from './archive';
import { star, starLabel } from './library';
import type { PlaybackCommand } from './classic-break';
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

// Both diagrams show the playable offset as seen along the cue, independent of the camera.
function showContact(ball: HTMLElement, { x, y }: Vec) {
  ball.style.setProperty('--x', 50 + x * 40 + '%');
  ball.style.setProperty('--y', 50 - y * 40 + '%');
}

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
  history(): void;
  favorite(): void;
  playback(command: PlaybackCommand): void;
  view(view: View): void;
  place(): void;
  power(value: number): void;
  adjust(delta: number): void;
  lift(): void;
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
      <div class="snk-top">
        <div class="snk-views" role="group">
          <button data-view="2d">2D</button>
          <button data-view="table">3D<span></span></button>
          <button data-view="smart">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V5a2 2 0 0 1 2-2h4m6 0h4a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2h-4m-6 0H5a2 2 0 0 1-2-2v-4"/><circle cx="12" cy="12" r="4.4"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/></svg>
            <span></span>
          </button>
        </div>
        <div class="snk-setup">
          <button class="snk-place">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="m9 5 3-3 3 3m-6 14 3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3"/></svg>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 13 5 5L20 6"/></svg>
            <span></span>
          </button>
          <button class="snk-history">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5v6h6M3 11a9 9 0 1 1 2 7M12 8v5l3 2"/></svg>
            <span></span>
          </button>
          <button class="snk-undo">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 4-5 5 5 5M4 9h10a6 6 0 0 1 0 12h-3"/></svg>
            <span></span>
          </button>
        </div>
        <div class="snk-board" role="group">
          <div class="snk-side"><span></span><b></b></div>
          <div class="snk-centre">
            <span class="snk-frame"></span>
            <div class="snk-status"><i></i><span></span>
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2 4 4 4 4-4"/></svg>
            </div>
            <select class="snk-free" hidden></select>
          </div>
          <div class="snk-side"><span></span><b></b></div>
        </div>
      </div>
      <div class="snk-message" role="status"></div>
      <div class="snk-bottom">
        <div class="snk-power">
          <div class="snk-slider"><div><span></span><output></output></div>
            <input type="range" min="1" max="100" step="1"/>
          </div>
          <button class="snk-strike">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 19 10-9m-7 12 8-10M3 19l3 3"/><circle cx="18" cy="6" r="3.5" fill="currentColor" stroke="none"/></svg>
            <span></span>
          </button>
        </div>
        <div class="snk-tip">
          <div class="snk-adjust">
            <button class="snk-less"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 4l-6 6 6 6"/></svg></button>
            <span></span>
            <button class="snk-more"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4l6 6-6 6"/></svg></button>
          </div>
          <button class="snk-lift">
            <svg viewBox="0 0 28 16" aria-hidden="true"><path d="M2 14h24M2 14 22 2M13 8a12 12 0 0 1 1.5 6"/></svg>
            <span></span>
          </button>
          <button class="snk-spin snk-ball-face"><i></i></button>
        </div>
      </div>
      <section class="snk-choice" role="group" hidden><h2></h2><p></p><div></div></section>
      <section class="snk-match">
        <div><span></span><time></time></div>
        <strong></strong>
        <button class="snk-star">${star}</button>
      </section>
      <div class="snk-replay-tip" role="img">
        <div><span></span><b></b></div>
        <span class="snk-ball-face" aria-hidden="true"><i></i></span>
      </div>
      <div class="snk-playback" role="group">
        <button data-step="prev"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v14m14-14L9 12l10 7Z"/></svg></button>
        <button data-step="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg></button>
        <button data-step="next"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 5v14M5 5l10 7-10 7Z"/></svg></button>
        <div class="snk-progress"><b></b><time></time></div>
        <input type="range" min="1" max="36" step="1"/>
        <button data-step="trace">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="18" r="2"/><path d="m6 16 6-12 6 11m-9-11h6"/><circle cx="19" cy="17" r="2"/></svg>
          <span></span>
        </button>
        <button data-step="exit">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
          <span></span>
        </button>
      </div>`;
    canvas.parentElement!.append(root);
    root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((button) => {
      button.onclick = () => actions.view(button.dataset.view as View);
    });
    root.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((button) => {
      button.onclick = () => actions.playback(button.dataset.step as PlaybackCommand);
    });
    const seek = this.el<HTMLInputElement>('.snk-playback input');
    seek.onchange = () => actions.playback(seek.valueAsNumber);
    this.el('.snk-place').onclick = actions.place;
    this.el('.snk-history').onclick = actions.history;
    this.el('.snk-star').onclick = actions.favorite;
    this.el('.snk-undo').onclick = actions.undo;
    this.el('.snk-less').onclick = () => actions.adjust(-1);
    this.el('.snk-more').onclick = () => actions.adjust(1);
    this.el('.snk-strike').onclick = actions.strike;
    this.el('.snk-lift').onclick = actions.lift;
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
    root.addEventListener('pointerup', (e) => {
      if (e.target !== select) canvas.focus({ preventScroll: true });
    });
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
      replay?: Playback;
      watching?: FrameInfo;
      archiveError: boolean;
      score: Scoreboard;
      zh: boolean;
      view: View;
      loading: boolean;
      history: number;
      placing: boolean;
      pending?: Pending;
      notice?: TextPair;
      pull?: number;
      striking: boolean;
      equipment?: TextPair;
      elevation: string;
      manualLift: boolean;
      blocked: boolean;
    },
  ) {
    const { zh, placing, pending, notice, pull } = opts;
    const t = (en: string, cn: string) => (zh ? cn : en);
    const practice = game.mode === 'practice',
      over = game.status === 'over';
    const ready = game.status === 'ready' && game.humanTurn && !game.blackChoice && !game.stalemate;
    const { score, replay } = opts;
    const canShoot = ready && !placing && !pending && !replay;
    const text = (selector: string, value: string) => {
      const el = this.el(selector);
      if (el.textContent !== value) el.textContent = value;
    };
    this.root.hidden = over && !opts.history && !pending && !opts.replay;
    this.root.classList.toggle('is-over', over && !opts.replay && !pending);
    this.root.classList.toggle('is-replay', !!opts.replay);
    if (this.root.hidden) return;
    const labelButton = (selector: string, label: string) => {
      const button = this.el<HTMLButtonElement>(selector);
      button.title = label;
      button.setAttribute('aria-label', label);
      text(selector + ' span', label);
    };
    this.el('.snk-views').setAttribute('aria-label', t('Camera', '机位'));
    labelButton('[data-view="table"]', t('Table', '全桌'));
    this.el('[data-view="table"]').setAttribute('aria-label', t('3D full table', '3D 全桌'));
    labelButton('[data-view="smart"]', t('3D Smart', '3D 智能'));
    for (const btn of this.root.querySelectorAll<HTMLButtonElement>('[data-view]')) {
      btn.disabled = !!pending;
      btn.setAttribute('aria-pressed', String(btn.dataset.view === opts.view));
    }
    if (replay) {
      const r = replay;
      const seconds = r.complete ? Math.round(r.seconds) : Math.floor(r.seconds);
      const button = (step: string, title: string) => {
        const control = this.el<HTMLButtonElement>('[data-step="' + step + '"]');
        control.title = title;
        control.setAttribute('aria-label', title);
        return control;
      };
      const title = r.kind === 'classic' ? t('Classic match', '经典对局') : t('Match replay', '对局回放');
      const frame = opts.watching;
      const labels = frame && frameLabels(frame, zh);
      this.el('.snk-match').setAttribute('aria-label', title);
      text('.snk-match span', labels ? labels.mode + ' · ' + labels.frame : score.event);
      text('.snk-match time', labels ? labels.date : t('21 Apr 1997', '1997 年 4 月 21 日') + ' · 147 / 5:08');
      text('.snk-match strong', labels ? labels.result : score.result);
      const contact = r.kind === 'classic' ? t('Spin (est.)', '推算击点') : t('Cue spin', '白球击点');
      const spin = spinName(r.shot.spin, zh);
      this.el('.snk-replay-tip').setAttribute('aria-label', contact + ' · ' + spin);
      text('.snk-replay-tip div span', contact);
      text('.snk-replay-tip b', spin);
      showContact(this.el('.snk-replay-tip .snk-ball-face'), r.shot.spin);
      const save = this.el<HTMLButtonElement>('.snk-star');
      save.hidden = !frame;
      if (frame) {
        save.setAttribute('aria-pressed', String(frame.favorite));
        save.setAttribute('aria-label', (save.title = starLabel(frame.favorite, zh)));
      }
      text('.snk-progress b', r.number + ' / ' + r.count);
      text('.snk-progress time', Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'));
      this.el('.snk-playback').setAttribute('aria-label', title);
      const seek = this.el<HTMLInputElement>('.snk-playback input');
      seek.max = String(r.count);
      if (!seek.matches(':active')) seek.valueAsNumber = r.number;
      seek.setAttribute('aria-label', t('Go to shot', '跳至第几杆'));
      button('prev', t('Previous shot', '上一杆')).disabled = r.number <= 1;
      button('next', t('Next shot', '下一杆')).disabled = r.number >= r.count;
      const play = button(
        'play',
        r.complete || r.failedAt ? t('Replay', '重播') : r.paused ? t('Play', '播放') : t('Pause', '暂停'),
      );
      play.querySelector('path')!.setAttribute('d', r.paused ? 'M7 4 20 12 7 20Z' : 'M8 5v14m8-14v14');
      button('trace', t('Cue ball path', '白球轨迹')).setAttribute('aria-pressed', String(r.trace));
      text('[data-step="trace"] span', t('Path', '轨迹'));
      button('exit', t('Exit replay', '退出回放'));
      text('[data-step="exit"] span', t('Exit', '退出'));
    }
    const canUndo = canShoot && practice && game.undoStack.length > 0;
    const canPlace = ready && !pending && (practice || game.hand);
    const canWatch = !!opts.history && !pending;
    this.el('.snk-setup').hidden = !!replay || (!canPlace && !canWatch);
    this.el('.snk-place').hidden = !canPlace;
    this.el('.snk-history').hidden = !canWatch;
    labelButton('.snk-history', t('Replay', '回放'));
    labelButton(
      '.snk-place',
      placing ? t('Done', '完成') : practice ? t('Set balls', '摆球') : t('Place white', '摆白球'),
    );
    this.el('.snk-place').setAttribute('aria-pressed', String(placing));
    this.el('.snk-undo').hidden = !canUndo;
    labelButton('.snk-undo', t('Undo', '撤销'));
    const select = this.el<HTMLSelectElement>('.snk-free');
    const colour = !practice && game.phase === 'colour';
    select.hidden = !canShoot || (!game.freeAvailable && !colour);
    select.disabled = pull !== undefined || opts.striking;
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

    let message = '';
    if (replay?.failedAt) message = t('Playback stopped', '回放中断');
    else if (opts.watching && opts.archiveError) message = t('Could not save on this device', '无法保存到本机');
    else if (!pending) {
      if (notice) message = t(...notice);
      else if (opts.loading) message = t('Loading 3D…', '正在加载 3D…');
      else if (!replay) {
        if (placing)
          message = practice
            ? t('Drag a ball into position', '拖动球调整球位')
            : t('Place the white in the D', '在 D 区内摆放白球');
        else if (game.warning && ready) message = t('Another miss could lose the frame', '再次未解到目标球可能判负');
        else if (ready && opts.equipment) message = t(...opts.equipment);
      }
    }
    this.el('.snk-message').hidden = !message;
    text('.snk-message', message);
    // Preview exactly the colour the rules would infer if the cue were
    // delivered now. Looking at a ball never changes a manual nomination.
    const inferred =
      ready && colour && !game.colour ? game.indicatedColour(replay?.shot.angle ?? this.shot.angle) : null;
    const value = game.balls.find((b) => b.id === game.freeBall)?.value ?? inferred ?? game.onValue;
    const target = practice
      ? t('Any ball', '任意球')
      : colour && !value
        ? t('Colour', '报彩')
        : t(names[value], NAMES[value]);
    const ball = this.el('.snk-status i');
    ball.hidden = !!score.frames || !ready || practice || !value;
    ball.style.backgroundColor = COLOURS[value];
    let status = target;
    if (score.frames) status = score.run || score.label;
    else if (over) status = t('Frame over', '本局结束');
    else if (game.status === 'moving') status = t('In play', '走球中');
    else if (!ready) {
      if (game.humanTurn) status = t('Your call', '请选择');
      else if (game.foul) status = t('Foul +', '犯规 +') + game.foul.points;
      else status = t('Thinking', '电脑思考中');
    }
    const heading = score.frames || score.run || score.event;
    const board = this.el('.snk-board');
    board.dataset.turn = practice ? 'practice' : String(game.turn);
    board.classList.toggle('is-classic', !!score.frames);
    const [left, right] = score.names;
    const [first, second] = score.points;
    text('.snk-side:first-child span', left);
    text('.snk-side:last-child span', right);
    text('.snk-side:first-child b', String(first));
    text('.snk-side:last-child b', String(second));
    text('.snk-status span', status);
    board.title = [score.event, score.result].filter(Boolean).join(' · ');
    text('.snk-frame', !select.hidden && game.freeAvailable ? t('Free ball', '自由球') : heading);
    board.setAttribute(
      'aria-label',
      [
        left,
        first,
        right,
        second,
        heading,
        status,
        score.frames ? board.title : '',
        practice || over ? '' : score.names[game.turn] + t(' to play', '击球'),
      ].join(' '),
    );
    this.el('.snk-power').hidden = this.el('.snk-tip').hidden = !canShoot;
    if (replay) return;
    if (canShoot) {
      const power = Math.round(pull ?? this.shot.power),
        label = t('Power', '力度');
      text('.snk-slider span', label);
      text('output', power + '%');
      const slider = this.el<HTMLInputElement>('input');
      slider.setAttribute('aria-label', label);
      slider.value = String(Math.max(1, power));
      slider.setAttribute('aria-valuetext', power + '%');
      slider.style.setProperty('--power', power + '%');
      text('.snk-strike span', pull ? t('Release', '松开') : t('Strike', '出杆'));
      this.el<HTMLButtonElement>('.snk-strike').disabled = opts.blocked;
      text('.snk-adjust span', t('Aim', '微调'));
      const lift = this.el('.snk-lift');
      lift.title =
        t('Cue elevation', '抬杆角度') + ' ' + opts.elevation + (opts.manualLift ? '' : t(' · Auto', ' · 自动'));
      lift.setAttribute('aria-label', lift.title);
      lift.dataset.manual = String(opts.manualLift);
      text('.snk-lift span', opts.elevation);
      this.el('.snk-less').setAttribute('aria-label', t('Aim left', '向左微调'));
      this.el('.snk-more').setAttribute('aria-label', t('Aim right', '向右微调'));
      const { x, y } = this.shot.spin;
      showContact(this.spinButton, this.shot.spin);
      this.spinButton.title = t('Spin (' + x.toFixed(2) + ', ' + y.toFixed(2) + ')', spinName(this.shot.spin));
      this.spinButton.setAttribute('aria-label', t('Cue spin', '击球点') + ' · ' + this.spinButton.title);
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
