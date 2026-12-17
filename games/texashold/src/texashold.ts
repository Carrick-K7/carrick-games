import { BaseGame, createDefaultGameHost, type GameHost, type GameMenuAction, type GameShellSnapshot, type GameViewport } from '@carrick/game-sdk/game';
import { getRetroPalette } from '@carrick/game-sdk/render';
import {
  Particles,
  fx,
  ease,
  withAlpha,
} from '@carrick/game-sdk/fx';
import {
  describeLiveHand,
  type PokerCard,
} from './texasholdRules.js';
import { pokerLayout, type PokerLayout } from './texasholdLayout.js';
import { PokerActions, type PokerAction, type PokerActionId, type PokerSizingOptions, type PokerSizingPreset } from './texasholdActions.js';
import { evaluateBestHand, compareHands, explainComparison, type PokerHandValue } from './texasholdHands.js';
import { PokerMotion } from './texasholdMotion.js';
import { AI_PERSONAS, chooseAiDecision, type AiPersona } from './texasholdAi.js';
import { PokerAudio } from './texasholdAudio.js';
import {
  createPokerPalette,
  feltStyleLabel,
  loadPokerPreferences,
  nextFeltStyle,
  savePokerPreferences,
  type PokerPalette,
  type PokerPreferences,
} from './texasholdTheme.js';
import { PokerRenderer, rankLabel, roundRectPath, suitSymbol, type BadgeTone, type Suit } from './texasholdRender.js';

const W = 440;
const H = 520;
const STARTING_CHIPS = 200;
const SMALL_BLIND = 10;
const BIG_BLIND = 20;
const TOTAL_HANDS = 10;

type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
type TableState = 'playing' | 'betweenHands' | 'gameOver';
type PlayerAction = 'fold' | 'call' | 'raise' | 'all-in';
type ActionKind = 'none' | 'check' | 'call' | 'raise' | 'all-in' | 'fold' | 'win';

interface Card extends PokerCard {
  rank: number;
  suit: Suit;
}

interface LocalizedText {
  en: string;
  zh: string;
}

type HandValue = PokerHandValue;

interface HandPot {
  amount: number;
  winners: number[];
  eligible: number[];
  payouts: Record<number, number>;
  explanation: LocalizedText;
  refund: boolean;
}

interface Player {
  seat: number;
  name: string;
  nameZh: string;
  isHuman: boolean;
  persona?: AiPersona;
  chips: number;
  hole: Card[];
  folded: boolean;
  allIn: boolean;
  out: boolean;
  bet: number;
  committed: number;
  acted: boolean;
  reopenBlocked: boolean;
  lastAction: LocalizedText | null;
  lastActionKind: ActionKind;
  wonThisHand: number;
}

interface SeatLayout {
  x: number;
  y: number;
}

export class TexasHoldGame extends BaseGame {
  score = STARTING_CHIPS;

  override getShellSnapshot(): GameShellSnapshot {
    return { score: this.score };
  }

  private readonly players: Player[] = [
    {
      seat: 0, name: 'You', nameZh: '你', isHuman: true,
      chips: STARTING_CHIPS, hole: [], folded: false, allIn: false, out: false,
      bet: 0, committed: 0, acted: false, reopenBlocked: false,
      lastAction: null, lastActionKind: 'none', wonThisHand: 0,
    },
    ...AI_PERSONAS.map((persona) => ({
      seat: persona.seat,
      name: persona.name,
      nameZh: persona.nameZh,
      isHuman: false,
      persona,
      chips: STARTING_CHIPS,
      hole: [] as Card[],
      folded: false,
      allIn: false,
      out: false,
      bet: 0,
      committed: 0,
      acted: false,
      reopenBlocked: false,
      lastAction: null as LocalizedText | null,
      lastActionKind: 'none' as ActionKind,
      wonThisHand: 0,
    })),
  ];

  private readonly seatLayout: SeatLayout[] = [
    { x: W / 2, y: 344 },
    { x: 78, y: 96 },
    { x: W / 2, y: 52 },
    { x: W - 78, y: 96 },
  ];

  private deck: Card[] = [];
  private community: Card[] = [];
  private logs: LocalizedText[] = [];
  private stage: Street = 'preflop';
  private state: TableState = 'playing';
  private dealerIndex = -1;
  private smallBlindIndex = 0;
  private bigBlindIndex = 0;
  private currentPlayerIndex: number | null = null;
  private currentBet = 0;
  private lastRaiseSize = BIG_BLIND;
  private lastAggressorIndex: number | null = null;
  private completedHands = 0;
  private pendingSystemDelay = 0;
  private pendingSystemAction: (() => void) | null = null;
  private showdownHands = new Map<number, HandValue>();
  private readonly particles = new Particles();
  private actions: PokerActions | null = null;
  private readonly motion = new PokerMotion();
  private readonly renderer = new PokerRenderer();
  private readonly audio = new PokerAudio();
  private readonly prefs: PokerPreferences;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private pendingAllIn: string | null = null;
  private detailsOpen = false;
  private sizingPopoverOpen = false;
  private selectedRaiseTo: number | null = null;
  private selectedRaiseContext = '';
  private handPots: HandPot[] = [];
  private highlightedSeat: number | null = null;
  private readonly cancelPendingInput = () => {
    this.pendingAllIn = null;
    this.detailsOpen = false;
    this.sizingPopoverOpen = false;
    if (this.actions) this.renderFrame();
  };

  constructor(host?: GameHost) {
    super(host ?? createDefaultGameHost('gameCanvas', W, H));
    this.prefs = loadPokerPreferences();
    this.audio.setEnabled(this.prefs.sound);
    window.addEventListener('blur', this.cancelPendingInput);
    document.addEventListener('visibilitychange', this.cancelPendingInput);
  }

  protected override onStart() {
    this.syncMenuActions();
  }

  override prepare() {
    super.prepare();
    this.syncMenuActions();
  }

  private syncMenuActions() {
    const actions: GameMenuAction[] = [
      {
        id: 'sound',
        label: 'Table sounds',
        labelZh: '牌桌音效',
        checked: this.prefs.sound,
        run: () => {
          this.prefs.sound = !this.prefs.sound;
          this.audio.setEnabled(this.prefs.sound);
          if (this.prefs.sound) this.audio.unlock();
          savePokerPreferences(this.prefs);
          this.syncMenuActions();
        },
      },
      {
        id: 'four-color',
        label: '4-color deck',
        labelZh: '四色花色牌',
        checked: this.prefs.fourColorDeck,
        run: () => {
          this.prefs.fourColorDeck = !this.prefs.fourColorDeck;
          savePokerPreferences(this.prefs);
          this.syncMenuActions();
          this.renderFrame();
        },
      },
      {
        id: 'hand-hint',
        label: 'Live hand hint',
        labelZh: '牌力提示',
        checked: this.prefs.handHint,
        run: () => {
          this.prefs.handHint = !this.prefs.handHint;
          savePokerPreferences(this.prefs);
          this.syncMenuActions();
          this.renderFrame();
        },
      },
      {
        id: 'felt',
        label: `Table felt · ${feltStyleLabel(this.prefs.feltStyle, false)}`,
        labelZh: `桌布风格 · ${feltStyleLabel(this.prefs.feltStyle, true)}`,
        run: () => {
          this.prefs.feltStyle = nextFeltStyle(this.prefs.feltStyle);
          savePokerPreferences(this.prefs);
          this.syncMenuActions();
          this.renderFrame();
        },
      },
      {
        id: 'fast-pace',
        label: 'Fast pace',
        labelZh: '快速节奏',
        checked: this.prefs.fastPace,
        run: () => {
          this.prefs.fastPace = !this.prefs.fastPace;
          savePokerPreferences(this.prefs);
          this.syncMenuActions();
        },
      },
    ];
    this.host.presentation?.setActions?.(actions);
  }

  init() {
    this.score = STARTING_CHIPS;
    this.state = 'playing';
    this.stage = 'preflop';
    this.dealerIndex = -1;
    this.smallBlindIndex = 0;
    this.bigBlindIndex = 0;
    this.currentPlayerIndex = null;
    this.currentBet = 0;
    this.lastRaiseSize = BIG_BLIND;
    this.lastAggressorIndex = null;
    this.selectedRaiseTo = null;
    this.selectedRaiseContext = '';
    this.sizingPopoverOpen = false;
    this.completedHands = 0;
    this.logs = [];
    this.pendingSystemDelay = 0;
    this.pendingSystemAction = null;
    this.showdownHands.clear();
    this.particles.clear();
    this.resetScoreReport();

    for (const player of this.players) {
      player.chips = STARTING_CHIPS;
      this.resetPlayerForHand(player);
    }

    this.syncMenuActions();
    this.startNewHand();
  }

  update(dt: number) {
    if (this.presentationPaused) return;
    this.motion.update(dt);
    if (this.reducedMotion.matches) this.motion.settle();
    this.validateConfirmation();
    this.particles.update(dt);
    if (this.state !== 'playing') return;

    if (this.pendingSystemAction) {
      this.pendingSystemDelay -= dt;
      if (this.pendingSystemDelay <= 0) {
        const action = this.pendingSystemAction;
        this.pendingSystemAction = null;
        this.pendingSystemDelay = 0;
        action();
      }
      return;
    }

    if (this.currentPlayerIndex === null) return;
    if (this.players[this.currentPlayerIndex]?.isHuman) return;

    const decision = this.planAiDecision(this.currentPlayerIndex);
    const delay = this.prefs.fastPace ? Math.max(0.22, decision.thinkSeconds * 0.48) : decision.thinkSeconds;
    const actor = this.currentPlayerIndex;
    this.scheduleSystemAction(delay, () => this.executePlannedAiTurn(actor, decision));
  }

  override setViewport(viewport: GameViewport) {
    this.resizeLogicalViewport(viewport);
  }

  override setPresentationPaused(paused: boolean) {
    if (paused) {
      this.pendingAllIn = null;
      this.detailsOpen = false;
      this.sizingPopoverOpen = false;
    }
    this.audio.setPaused(paused);
    super.setPresentationPaused(paused);
    this.renderFrame();
  }

  getDiagnostics() {
    const raiseBounds = this.getRaiseBounds(this.players[0]);
    return {
      state: this.state,
      stage: this.stage,
      completedHands: this.completedHands,
      pot: this.getPotSize(),
      currentPlayer: this.currentPlayerIndex,
      chips: this.players.map(player => player.chips),
      communityCount: this.community.length,
      actions: this.getActions().map(({ id, enabled }) => ({ id, enabled })),
      layout: this.layout(),
      allInConfirmation: this.pendingAllIn !== null,
      visibleHoleSeats: this.players.filter(player => this.revealHole(player)).map(player => player.seat),
      highlightedSeat: this.highlightedSeat,
      highlightedCards: this.highlightedSeat === null ? [] : (this.showdownHands.get(this.highlightedSeat)?.bestFive ?? []),
      netReturns: this.state === 'playing' ? [] : this.players.map(player => player.wonThisHand - player.committed),
      resultDetails: this.state === 'playing' ? null : this.resultDetails(this.isZh()),
      raiseTarget: raiseBounds.canRaise ? this.getRaiseTarget(this.players[0]) : null,
      raiseBounds: raiseBounds.canRaise ? { min: raiseBounds.min, max: raiseBounds.max } : null,
      feltStyle: this.prefs.feltStyle,
      fourColorDeck: this.prefs.fourColorDeck,
      soundEnabled: this.prefs.sound,
      motion: this.motion.diagnostics(),
    };
  }

  private layout(): PokerLayout {
    return pokerLayout(this.width, this.height, this.viewport?.safeArea);
  }

  draw(ctx: CanvasRenderingContext2D) {
    const theme = this.getTheme();
    const zh = this.isZh();
    const layout = this.layout();
    if (this.reducedMotion.matches) this.motion.settle();
    this.motion.turn(this.state === 'playing' ? this.currentPlayerIndex : null);

    this.renderer.drawBackdropAndTable(ctx, this.width, this.height, this.pixelRatio, theme, layout);
    this.drawHeader(ctx, theme, zh, layout);
    this.drawCommunity(ctx, theme, zh, layout);
    this.drawStreetBets(ctx, theme, layout);
    this.drawPlayers(ctx, theme, zh, layout);
    this.drawStatusBar(ctx, theme, zh, layout);
    this.drawChipFlights(ctx, theme, layout);
    if (!this.reducedMotion.matches) this.particles.draw(ctx);
    if (this.state === 'gameOver') this.drawOverlay(ctx, theme, zh);
    this.syncActions(layout, zh);
  }

  handleInput(e: KeyboardEvent | TouchEvent | MouseEvent) {
    if (this.presentationPaused) return;
    if (e.type === 'mousedown' || e.type === 'touchstart' || e.type === 'keydown') {
      this.audio.unlock();
    }
    if (e instanceof KeyboardEvent && e.type === 'keydown' && e.key === 'Escape') {
      if (this.pendingAllIn || this.detailsOpen || this.sizingPopoverOpen) {
        e.preventDefault();
        this.cancelPendingInput();
      }
      return;
    }
    if (e.target instanceof HTMLElement && e.target.closest('[data-texashold-actions], [data-texashold-sizing], button')) return;
    if ((this.detailsOpen || this.sizingPopoverOpen) && (e.type === 'mousedown' || e.type === 'touchstart')) {
      this.cancelPendingInput();
      return;
    }
    if (this.state === 'gameOver' && this.isRestartInput(e)) {
      if (e instanceof TouchEvent) e.preventDefault();
      this.init();
      return;
    }

    if (e instanceof KeyboardEvent) {
      if (e.type !== 'keydown' || e.repeat) return;
      this.handleKeyInput(e);
      return;
    }

    if (e instanceof TouchEvent) {
      if (e.type !== 'touchstart') return;
      e.preventDefault();
      const touch = e.touches[0] ?? e.changedTouches[0];
      if (!touch) return;
      this.handlePointerInput(touch.clientX, touch.clientY);
      return;
    }

    if (e.type === 'mousedown') {
      this.handlePointerInput(e.clientX, e.clientY);
    }
  }

  override destroy() {
    this.pendingSystemAction = null;
    this.pendingSystemDelay = 0;
    window.removeEventListener('blur', this.cancelPendingInput);
    document.removeEventListener('visibilitychange', this.cancelPendingInput);
    this.pendingAllIn = null;
    this.detailsOpen = false;
    this.sizingPopoverOpen = false;
    this.motion.reset();
    this.audio.dispose();
    this.renderer.dispose();
    this.actions?.destroy();
    this.actions = null;
    this.host.presentation?.setActions?.([]);
    super.destroy();
  }

  private handleKeyInput(e: KeyboardEvent) {
    const key = e.key.toLowerCase();
    this.validateConfirmation();
    if (this.pendingAllIn) {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.confirmAllIn();
        this.renderFrame();
      }
      return;
    }

    if (this.state === 'betweenHands' || this.state === 'gameOver') {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (this.state === 'betweenHands') {
          this.startNewHand();
        } else {
          this.init();
        }
      }
      return;
    }

    if (!this.isHumanTurn()) return;

    if (key === 'f') {
      this.handleHumanAction('fold');
    } else if (key === 'c') {
      this.handleHumanAction('call');
    } else if (key === 'r') {
      this.handleHumanAction('raise');
    } else if (key === 'a') {
      this.handleHumanAction('all-in');
    } else if (e.key === 'ArrowUp' || e.key === ']') {
      e.preventDefault();
      this.nudgeRaiseSize(Math.max(5, Math.floor(BIG_BLIND / 2)));
    } else if (e.key === 'ArrowDown' || e.key === '[') {
      e.preventDefault();
      this.nudgeRaiseSize(-Math.max(5, Math.floor(BIG_BLIND / 2)));
    }
  }

  private handlePointerInput(_clientX: number, _clientY: number) {
    // Inspecting a settled hand must never advance it. Only Next hand / keys do.
    if (this.pendingAllIn || this.detailsOpen || this.sizingPopoverOpen) this.cancelPendingInput();
  }

  private nudgeRaiseSize(delta: number) {
    const bounds = this.getRaiseBounds(this.players[0]);
    if (!bounds.canRaise) return;
    const current = this.getRaiseTarget(this.players[0]);
    this.setCustomRaiseSize(current + delta, true);
  }

  private setCustomRaiseSize(amount: number, openCompactPopover = false) {
    if (this.presentationPaused || !this.isHumanTurn() || this.pendingAllIn) return;
    const bounds = this.getRaiseBounds(this.players[0]);
    if (!bounds.canRaise) return;
    const clamped = Math.max(bounds.min, Math.min(bounds.max, Math.round(amount)));
    const key = this.confirmationKey();
    if (this.selectedRaiseTo !== clamped || this.selectedRaiseContext !== key) {
      this.selectedRaiseTo = clamped;
      this.selectedRaiseContext = key;
      this.audio.sliderTick();
    }
    if (openCompactPopover && !this.layout().sizing) {
      this.sizingPopoverOpen = true;
    }
    this.renderFrame();
  }

  private confirmationKey() {
    const player = this.players[0];
    return `${this.completedHands}:${this.stage}:${this.currentPlayerIndex}:${this.currentBet}:${player.bet}:${player.chips}`;
  }

  private validateConfirmation() {
    const key = this.confirmationKey();
    if (this.pendingAllIn && (!this.isHumanTurn() || this.pendingAllIn !== key)) {
      this.pendingAllIn = null;
    }
    if (this.selectedRaiseTo !== null && (!this.isHumanTurn() || this.selectedRaiseContext !== key)) {
      this.selectedRaiseTo = null;
      this.selectedRaiseContext = '';
      this.sizingPopoverOpen = false;
    }
  }

  private confirmAllIn() {
    this.validateConfirmation();
    if (!this.pendingAllIn || this.presentationPaused) return;
    this.pendingAllIn = null;
    this.sizingPopoverOpen = false;
    this.performPlayerAction(0, 'all-in');
  }

  private handleHumanAction(action: PlayerAction) {
    if (this.presentationPaused || !this.isHumanTurn()) return;
    this.validateConfirmation();
    if (!this.getActions().some(button => button.id === action && button.enabled)) return;
    if (action === 'all-in') {
      if (this.pendingAllIn) this.confirmAllIn();
      else {
        this.pendingAllIn = this.confirmationKey();
        this.sizingPopoverOpen = false;
      }
    } else if (!this.pendingAllIn) {
      const target = action === 'raise' ? this.getRaiseTarget(this.players[0]) : undefined;
      this.sizingPopoverOpen = false;
      this.selectedRaiseTo = null;
      this.selectedRaiseContext = '';
      this.performPlayerAction(0, action, target);
    }
    this.renderFrame();
  }

  private isHumanTurn(): boolean {
    return this.state === 'playing' &&
      this.pendingSystemAction === null &&
      this.currentPlayerIndex === 0 &&
      !this.players[0].folded &&
      !this.players[0].allIn &&
      !this.players[0].out;
  }

  private startNewHand() {
    this.pendingAllIn = null;
    this.detailsOpen = false;
    this.sizingPopoverOpen = false;
    this.selectedRaiseTo = null;
    this.selectedRaiseContext = '';
    this.handPots = [];
    this.highlightedSeat = null;
    this.motion.reset();
    this.particles.clear();
    this.pendingSystemAction = null;
    this.pendingSystemDelay = 0;
    this.showdownHands.clear();
    this.community = [];
    this.logs = [];
    this.lastRaiseSize = BIG_BLIND;
    this.lastAggressorIndex = null;

    if (this.shouldEndTournament()) {
      this.finishTournament();
      return;
    }

    for (const player of this.players) {
      this.resetPlayerForHand(player);
      player.out = player.chips <= 0;
    }

    const live = this.getLivePlayerIndices();
    if (live.length < 2) {
      this.finishTournament();
      return;
    }

    this.dealerIndex = this.nextLivePlayerIndex(this.dealerIndex);
    const headsUp = live.length === 2;
    this.smallBlindIndex = headsUp ? this.dealerIndex : this.nextLivePlayerIndex(this.dealerIndex);
    this.bigBlindIndex = this.nextLivePlayerIndex(this.smallBlindIndex);
    this.stage = 'preflop';
    this.state = 'playing';
    this.currentBet = 0;

    this.deck = this.createDeck();
    this.shuffleDeck(this.deck);

    for (let round = 0; round < 2; round += 1) {
      for (const index of live) {
        const card = this.deck.pop();
        if (card) {
          const order = round * live.length + live.indexOf(index);
          this.players[index].hole.push(card);
          this.motion.deal(`hole:${index}:${round}`, order * 0.032);
          if (order < 4) this.audio.cardDeal(order * 0.04);
        }
      }
    }

    this.postBlind(this.smallBlindIndex, SMALL_BLIND, 'SB', '小盲');
    this.postBlind(this.bigBlindIndex, BIG_BLIND, 'BB', '大盲');
    this.currentBet = this.players[this.bigBlindIndex].bet;

    const firstToAct = headsUp ? this.smallBlindIndex : this.nextActingPlayerIndex(this.bigBlindIndex);
    this.beginBettingRound(firstToAct, this.currentBet);

    this.pushLog(
      `Hand ${this.completedHands + 1}: blinds ${SMALL_BLIND}/${BIG_BLIND}`,
      `第 ${this.completedHands + 1} 局：盲注 ${SMALL_BLIND}/${BIG_BLIND}`,
    );
  }

  private beginBettingRound(firstPlayerIndex: number | null, currentBet: number) {
    this.currentBet = currentBet;
    for (const player of this.players) {
      player.acted = player.folded || player.allIn || player.out;
      player.reopenBlocked = false;
    }

    if (firstPlayerIndex === null) {
      this.currentPlayerIndex = null;
      this.scheduleSystemAction(this.prefs.fastPace ? 0.42 : 0.72, () => this.advanceStreet());
      return;
    }

    const next = this.findNextEligibleFrom(firstPlayerIndex);
    this.currentPlayerIndex = next;

    if (this.currentPlayerIndex === null || this.isBettingRoundComplete()) {
      this.currentPlayerIndex = null;
      this.scheduleSystemAction(this.prefs.fastPace ? 0.42 : 0.72, () => this.advanceStreet());
    }
  }

  private planAiDecision(playerIndex: number) {
    const player = this.players[playerIndex];
    const persona = player.persona ?? AI_PERSONAS[0];
    const bounds = this.getRaiseBounds(player);
    const contenders = this.getContendingPlayers();
    const dist = this.distanceFromDealer(playerIndex);
    const positionRatio = contenders.length <= 1 ? 1 : (dist === 0 ? 1 : Math.min(1, dist / Math.max(1, this.players.length - 1)));
    const street = this.stage === 'showdown' ? 'river' : this.stage;
    return chooseAiDecision({
      seat: playerIndex,
      persona,
      stage: street,
      hole: player.hole,
      community: this.community,
      chips: player.chips,
      bet: player.bet,
      currentBet: this.currentBet,
      minRaiseTo: bounds.min,
      canRaise: bounds.canRaise,
      pot: this.getPotSize(),
      bigBlind: BIG_BLIND,
      activeContenders: contenders.length,
      positionRatio,
      hasInitiative: this.lastAggressorIndex === playerIndex,
    });
  }

  private executePlannedAiTurn(playerIndex: number, decision: { action: PlayerAction; raiseTo?: number }) {
    if (this.currentPlayerIndex !== playerIndex) return;
    const player = this.players[playerIndex];
    if (!player || player.isHuman || player.folded || player.allIn || player.out) {
      this.advanceToNextActor(playerIndex);
      return;
    }
    this.performPlayerAction(playerIndex, decision.action, decision.raiseTo);
  }

  private performPlayerAction(playerIndex: number, requestedAction: PlayerAction, requestedRaiseTo?: number) {
    const player = this.players[playerIndex];
    if (!player || player.folded || player.out || player.allIn) return;

    const toCall = Math.max(0, this.currentBet - player.bet);
    const bounds = this.getRaiseBounds(player);
    let action = requestedAction;
    let fullRaiseReopen = false;
    let shortAllInRaise = false;

    if (action === 'raise' && !bounds.canRaise) {
      action = player.chips > toCall && !player.reopenBlocked ? 'all-in' : 'call';
    }

    if (action === 'fold') {
      player.folded = true;
      this.motion.fold(playerIndex);
      this.motion.badge(playerIndex);
      player.acted = true;
      player.lastAction = { en: 'Fold', zh: '弃牌' };
      player.lastActionKind = 'fold';
      this.audio.foldMuck();
    } else if (action === 'call') {
      const amount = Math.min(player.chips, toCall);
      this.commitChips(player, amount);
      player.acted = true;
      this.motion.badge(playerIndex);
      if (toCall === 0) {
        player.lastAction = { en: 'Check', zh: '过牌' };
        player.lastActionKind = 'check';
        this.audio.checkKnock();
      } else if (amount < toCall) {
        player.lastAction = { en: `Call all-in ${player.bet}`, zh: `跟注全下 ${player.bet}` };
        player.lastActionKind = 'all-in';
        this.audio.allInSplash();
      } else {
        player.lastAction = { en: `Call ${toCall}`, zh: `跟注 ${toCall}` };
        player.lastActionKind = 'call';
        this.audio.chipBet(amount);
      }
    } else if (action === 'raise') {
      const rawTarget = requestedRaiseTo ?? this.getRaiseTarget(player);
      const target = Math.max(bounds.min, Math.min(bounds.max, Math.round(rawTarget)));
      const amount = target - player.bet;
      const raiseDelta = target - this.currentBet;
      this.commitChips(player, amount);
      if (player.bet > this.currentBet) {
        this.currentBet = player.bet;
        this.lastRaiseSize = Math.max(BIG_BLIND, raiseDelta);
        this.lastAggressorIndex = playerIndex;
        fullRaiseReopen = true;
      }
      player.acted = true;
      this.motion.badge(playerIndex);
      if (player.allIn) {
        player.lastAction = { en: `All-in ${player.bet}`, zh: `全下 ${player.bet}` };
        player.lastActionKind = 'all-in';
        this.audio.allInSplash();
      } else {
        player.lastAction = { en: `Raise to ${player.bet}`, zh: `加注到 ${player.bet}` };
        player.lastActionKind = 'raise';
        this.audio.chipBet(amount);
      }
    } else if (action === 'all-in') {
      const target = player.bet + player.chips;
      const amount = player.chips;
      this.commitChips(player, amount);
      if (target > this.currentBet) {
        const raiseDelta = target - this.currentBet;
        const isFullRaise = raiseDelta >= Math.max(BIG_BLIND, this.lastRaiseSize);
        this.currentBet = target;
        if (isFullRaise) {
          this.lastRaiseSize = raiseDelta;
          this.lastAggressorIndex = playerIndex;
          fullRaiseReopen = true;
        } else {
          shortAllInRaise = true;
        }
      }
      player.acted = true;
      this.motion.badge(playerIndex);
      player.lastAction = { en: `All-in ${target}`, zh: `全下 ${target}` };
      player.lastActionKind = 'all-in';
      this.audio.allInSplash();
    }

    if (fullRaiseReopen) {
      for (const other of this.players) {
        other.acted = other.folded || other.allIn || other.out;
        other.reopenBlocked = false;
      }
      player.acted = true;
    } else if (shortAllInRaise) {
      for (const other of this.players) {
        if (other === player || other.folded || other.allIn || other.out) continue;
        if (other.acted) other.reopenBlocked = true;
        other.acted = false;
      }
      player.acted = true;
    }

    if (player.folded) {
      this.pushLog(`${player.name} folds`, `${player.nameZh} 弃牌`);
    } else if (player.lastAction) {
      this.pushLog(`${player.name}: ${player.lastAction.en}`, `${player.nameZh}：${player.lastAction.zh}`);
    }

    if (this.getContendingPlayers().length === 1) {
      const winner = this.getContendingPlayers()[0];
      if (winner !== undefined) {
        this.awardFoldWin(winner);
      }
      return;
    }

    this.advanceToNextActor(playerIndex);
  }

  private advanceToNextActor(fromIndex: number) {
    if (this.isBettingRoundComplete()) {
      this.currentPlayerIndex = null;
      this.scheduleSystemAction(this.prefs.fastPace ? 0.45 : 0.78, () => this.advanceStreet());
      return;
    }

    this.currentPlayerIndex = this.findNextEligibleFrom(fromIndex);

    if (this.currentPlayerIndex === null) {
      this.scheduleSystemAction(this.prefs.fastPace ? 0.45 : 0.78, () => this.advanceStreet());
    }
  }

  private advanceStreet() {
    this.pendingSystemAction = null;
    this.pendingSystemDelay = 0;

    if (this.getContendingPlayers().length <= 1) {
      const winner = this.getContendingPlayers()[0];
      if (winner !== undefined) this.awardFoldWin(winner);
      return;
    }

    for (const player of this.players) {
      player.bet = 0;
      player.acted = player.folded || player.allIn || player.out;
      player.reopenBlocked = false;
      if (!player.folded && !player.out && !player.allIn) {
        player.lastAction = null;
        player.lastActionKind = 'none';
      }
    }
    this.currentBet = 0;
    this.lastRaiseSize = BIG_BLIND;
    this.selectedRaiseTo = null;
    this.selectedRaiseContext = '';
    this.sizingPopoverOpen = false;

    if (this.stage === 'preflop') {
      this.stage = 'flop';
      this.dealCommunityCards(3);
      this.pushLog('Flop dealt', '翻牌发出');
    } else if (this.stage === 'flop') {
      this.stage = 'turn';
      this.dealCommunityCards(1);
      this.pushLog('Turn dealt', '转牌发出');
    } else if (this.stage === 'turn') {
      this.stage = 'river';
      this.dealCommunityCards(1);
      this.pushLog('River dealt', '河牌发出');
    } else if (this.stage === 'river') {
      this.stage = 'showdown';
      this.resolveShowdown();
      return;
    }

    const first = this.nextActingPlayerIndex(this.dealerIndex);
    this.beginBettingRound(first, 0);
  }

  private resolveShowdown() {
    if (this.state !== 'playing') return;
    this.pendingAllIn = null;
    this.sizingPopoverOpen = false;
    this.motion.showdown();
    this.audio.cardFlip(0.02);
    this.handPots = [];
    this.currentPlayerIndex = null;
    this.showdownHands.clear();

    const contenders = this.players
      .map((player, index) => ({ player, index }))
      .filter(({ player }) => !player.folded && player.hole.length === 2);

    for (const contender of contenders) {
      const hand = this.evaluateBestHand([...contender.player.hole, ...this.community]);
      this.showdownHands.set(contender.index, hand);
    }

    const levels = Array.from(
      new Set(this.players.map((player) => player.committed).filter((amount) => amount > 0)),
    ).sort((a, b) => a - b);

    let previousLevel = 0;
    for (const level of levels) {
      const segment = this.players.reduce((sum, player) => {
        return sum + Math.max(0, Math.min(player.committed, level) - previousLevel);
      }, 0);

      if (segment <= 0) {
        previousLevel = level;
        continue;
      }

      const eligible = contenders.filter(({ player }) => player.committed >= level);
      if (eligible.length === 0) {
        previousLevel = level;
        continue;
      }

      let winners = [eligible[0].index];
      let bestHand = this.showdownHands.get(eligible[0].index)!;

      for (let i = 1; i < eligible.length; i += 1) {
        const challenger = eligible[i].index;
        const challengerHand = this.showdownHands.get(challenger)!;
        const comparison = this.compareHands(challengerHand, bestHand);
        if (comparison > 0) {
          winners = [challenger];
          bestHand = challengerHand;
        } else if (comparison === 0) {
          winners.push(challenger);
        }
      }

      const orderedWinners = winners.sort((a, b) => this.distanceFromDealer(a) - this.distanceFromDealer(b));
      const share = Math.floor(segment / orderedWinners.length);
      let remainder = segment % orderedWinners.length;

      const payouts: Record<number, number> = {};
      for (const winnerIndex of orderedWinners) {
        const payout = share + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder -= 1;
        payouts[winnerIndex] = payout;
        this.players[winnerIndex].chips += payout;
        this.players[winnerIndex].wonThisHand += payout;
      }

      const refund = this.players.filter(player => player.committed >= level).length === 1;
      const loserHands = eligible.filter(({ index }) => !orderedWinners.includes(index))
        .map(({ index }) => this.showdownHands.get(index)!).sort((a, b) => this.compareHands(b, a));
      const explanation = refund
        ? { en: 'Uncalled chips returned', zh: '退回未被跟注的筹码' }
        : orderedWinners.length > 1
          ? explainComparison(bestHand, bestHand)
          : loserHands[0]
            ? explainComparison(bestHand, loserHands[0])
            : { en: 'Only eligible hand', zh: '唯一有资格赢取此底池的手牌' };
      const eligibleSeats = eligible.map(({ index }) => index);
      const previousPot = this.handPots[this.handPots.length - 1];
      if (!refund && previousPot && !previousPot.refund && previousPot.eligible.join(',') === eligibleSeats.join(',')) {
        previousPot.amount += segment;
        for (const [seat, payout] of Object.entries(payouts)) {
          previousPot.payouts[Number(seat)] = (previousPot.payouts[Number(seat)] ?? 0) + payout;
        }
      } else {
        this.handPots.push({
          amount: segment,
          winners: [...orderedWinners],
          eligible: eligibleSeats,
          payouts,
          explanation,
          refund,
        });
      }
      const names = orderedWinners.map((index) => this.players[index].name).join(' / ');
      const namesZh = orderedWinners.map((index) => this.players[index].nameZh).join(' / ');
      this.pushLog(
        `${names} win ${segment} with ${bestHand.label}`,
        `${namesZh} 以 ${bestHand.labelZh} 赢得 ${segment}`,
      );

      previousLevel = level;
    }

    this.finishHand();
  }

  private awardFoldWin(winnerIndex: number) {
    if (this.state !== 'playing') return;
    const pot = this.getPotSize();
    this.players[winnerIndex].chips += pot;
    this.players[winnerIndex].wonThisHand += pot;
    this.handPots = [{
      amount: pot,
      winners: [winnerIndex],
      eligible: [winnerIndex],
      payouts: { [winnerIndex]: pot },
      explanation: { en: 'Everyone else folded', zh: '其他玩家均已弃牌' },
      refund: false,
    }];
    this.pushLog(
      `${this.players[winnerIndex].name} wins ${pot} uncontested`,
      `${this.players[winnerIndex].nameZh} 直接收下 ${pot}`,
    );
    this.finishHand();
  }

  private emitPayoutFx() {
    let humanWon = false;
    for (const player of this.players) {
      if (player.wonThisHand > 0) {
        if (player.isHuman) humanWon = true;
        this.motion.transfer(player.seat, player.wonThisHand, 'payout', this.showdownHands.size ? 0.24 : 0);
      }
    }
    this.audio.potWin(humanWon);
  }

  private finishHand() {
    if (this.state !== 'playing') return;
    this.pendingAllIn = null;
    this.detailsOpen = false;
    this.sizingPopoverOpen = false;
    const contested = this.handPots.filter(pot => !pot.refund);
    const bestSeat = contested.some(pot => pot.winners.includes(0)) ? 0 : contested[0]?.winners[0];
    this.highlightedSeat = bestSeat !== undefined && this.showdownHands.has(bestSeat) ? bestSeat : null;
    this.pendingSystemAction = null;
    this.pendingSystemDelay = 0;
    this.currentPlayerIndex = null;
    this.stage = 'showdown';
    this.completedHands += 1;
    this.score = this.players[0].chips;
    this.emitPayoutFx();

    for (const player of this.players) {
      player.out = player.chips <= 0;
      if (player.wonThisHand > 0) {
        player.lastAction = { en: `Won ${player.wonThisHand}`, zh: `赢得 ${player.wonThisHand}` };
        player.lastActionKind = 'win';
      } else if (player.folded) {
        player.lastAction = player.lastAction ?? { en: 'Folded', zh: '已弃牌' };
        player.lastActionKind = 'fold';
      } else if (player.out) {
        player.lastAction = { en: 'Busted', zh: '出局' };
        player.lastActionKind = 'fold';
      }
    }

    if (this.shouldEndTournament()) {
      this.finishTournament();
      return;
    }

    this.state = 'betweenHands';
  }

  private finishTournament() {
    this.state = 'gameOver';
    this.currentPlayerIndex = null;
    this.sizingPopoverOpen = false;
    this.score = this.players[0].chips;
    const won = this.players[0].chips > 0;
    this.audio.tournamentFinish(won);
    const palette = getRetroPalette(this.isDarkTheme());
    if (won) {
      this.particles.emit(fx.confetti(this.width / 2, 72, ['#e8c474', palette.primary, '#ffffff', palette.amber]));
    } else {
      for (const emit of fx.explosion(this.seatLayout[0].x, this.seatLayout[0].y, [palette.red, palette.amber])) {
        if (!this.isDarkTheme()) emit.blend = 'source-over';
        this.particles.emit(emit);
      }
    }

    this.submitScoreOnce(this.score);
  }

  private shouldEndTournament(): boolean {
    const human = this.players[0];
    const opponentsAlive = this.players.slice(1).some((player) => player.chips > 0);
    return human.chips <= 0 || this.completedHands >= TOTAL_HANDS || !opponentsAlive;
  }

  private resetPlayerForHand(player: Player) {
    player.hole = [];
    player.folded = false;
    player.allIn = false;
    player.bet = 0;
    player.committed = 0;
    player.acted = false;
    player.reopenBlocked = false;
    player.lastAction = null;
    player.lastActionKind = 'none';
    player.wonThisHand = 0;
  }

  private postBlind(index: number, amount: number, label: string, labelZh: string) {
    const player = this.players[index];
    const posted = Math.min(player.chips, amount);
    this.commitChips(player, posted);
    player.lastAction = { en: `${label} ${posted}`, zh: `${labelZh} ${posted}` };
    player.lastActionKind = 'call';
  }

  private commitChips(player: Player, amount: number) {
    if (amount <= 0) return;
    player.chips -= amount;
    player.bet += amount;
    player.committed += amount;
    this.motion.transfer(player.seat, amount, 'bet');
    if (player.chips <= 0) {
      player.chips = 0;
      player.allIn = true;
    }
  }

  private getRaiseBounds(player: Player): { canRaise: boolean; min: number; max: number } {
    const maxTotal = player.bet + player.chips;
    if (player.reopenBlocked || maxTotal <= this.currentBet) {
      return { canRaise: false, min: this.currentBet, max: this.currentBet };
    }
    const minIncrement = Math.max(BIG_BLIND, this.lastRaiseSize);
    const minRaiseTo = this.currentBet === 0 ? BIG_BLIND : this.currentBet + minIncrement;
    if (maxTotal < minRaiseTo) {
      return { canRaise: false, min: this.currentBet, max: this.currentBet };
    }
    return { canRaise: true, min: minRaiseTo, max: maxTotal };
  }

  private getRaiseTarget(player: Player): number {
    const bounds = this.getRaiseBounds(player);
    if (!bounds.canRaise) return this.currentBet;
    if (player.isHuman && this.selectedRaiseTo !== null && this.selectedRaiseContext === this.confirmationKey()) {
      return Math.max(bounds.min, Math.min(bounds.max, this.selectedRaiseTo));
    }
    return bounds.min;
  }

  private isBettingRoundComplete(): boolean {
    const contenders = this.getContendingPlayers();
    if (contenders.length <= 1) return true;

    return !this.players.some((player) =>
      !player.folded &&
      !player.out &&
      !player.allIn &&
      (!player.acted || player.bet !== this.currentBet),
    );
  }

  private getContendingPlayers(): number[] {
    return this.players
      .map((player, index) => ({ player, index }))
      .filter(({ player }) => !player.folded && !player.out && player.hole.length === 2)
      .map(({ index }) => index);
  }

  private getLivePlayerIndices(): number[] {
    return this.players
      .map((player, index) => ({ player, index }))
      .filter(({ player }) => player.chips > 0)
      .map(({ index }) => index);
  }

  private nextLivePlayerIndex(fromIndex: number): number {
    for (let step = 1; step <= this.players.length; step += 1) {
      const index = (fromIndex + step + this.players.length) % this.players.length;
      if (this.players[index].chips > 0) return index;
    }
    return 0;
  }

  private nextActingPlayerIndex(fromIndex: number): number | null {
    return this.findNextEligibleFrom(fromIndex);
  }

  private findNextEligibleFrom(fromIndex: number): number | null {
    for (let step = 1; step <= this.players.length; step += 1) {
      const index = (fromIndex + step + this.players.length) % this.players.length;
      const player = this.players[index];
      if (!player.folded && !player.out && !player.allIn && player.hole.length === 2) {
        return index;
      }
    }
    return null;
  }

  private distanceFromDealer(index: number): number {
    return (index - this.dealerIndex + this.players.length) % this.players.length;
  }

  private getPotSize(): number {
    return this.players.reduce((sum, player) => sum + player.committed, 0);
  }

  private scheduleSystemAction(delay: number, action: () => void) {
    if (this.pendingSystemAction) return;
    this.pendingSystemDelay = delay;
    this.pendingSystemAction = action;
  }

  private dealCommunityCards(count: number) {
    for (let i = 0; i < count; i += 1) {
      const card = this.deck.pop();
      if (card) {
        this.motion.deal(`board:${this.community.length}`, i * 0.045, true);
        this.audio.cardFlip(i * 0.055);
        this.community.push(card);
      }
    }
  }

  private evaluateBestHand(cards: Card[]): HandValue { return evaluateBestHand(cards); }

  private compareHands(a: HandValue, b: HandValue): number { return compareHands(a, b); }

  private createDeck(): Card[] {
    const deck: Card[] = [];
    for (let suit = 0 as Suit; suit <= 3; suit = (suit + 1) as Suit) {
      for (let rank = 2; rank <= 14; rank += 1) {
        deck.push({ rank, suit });
      }
    }
    return deck;
  }

  private shuffleDeck(deck: Card[]) {
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }

  private pushLog(en: string, zh: string) {
    this.logs.unshift({ en, zh });
    this.logs = this.logs.slice(0, 4);
  }

  private getTheme(): PokerPalette {
    return createPokerPalette(this.isDarkTheme(), this.prefs.feltStyle, this.prefs.fourColorDeck);
  }

  private isZh(): boolean { return this.isZhLang(); }

  private text(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    align: CanvasTextAlign = 'center',
    weight = 400,
  ) {
    ctx.font = `${weight} ${size}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  private drawHeader(ctx: CanvasRenderingContext2D, theme: PokerPalette, zh: boolean, l: PokerLayout) {
    const hand = Math.min(TOTAL_HANDS, this.completedHands + (this.state === 'playing' ? 1 : 0));
    const y = l.top + 8;
    const handText = zh ? `第 ${hand} / ${TOTAL_HANDS} 局` : `Hand ${hand} / ${TOTAL_HANDS}`;
    this.text(ctx, handText, l.left + 4, y, 13, theme.text, 'left', 600);

    // Street breadcrumb pips on wide screens, concise label on narrow screens.
    if (l.wide) {
      const streets: readonly [Street, string, string][] = [
        ['preflop', 'Preflop', '翻牌前'],
        ['flop', 'Flop', '翻牌'],
        ['turn', 'Turn', '转牌'],
        ['river', 'River', '河牌'],
        ['showdown', 'Showdown', '摊牌'],
      ];
      const cx = l.left + l.width / 2;
      const spacing = 62;
      const startX = cx - ((streets.length - 1) * spacing) / 2;
      streets.forEach(([key, en, zhLabel], idx) => {
        const active = this.stage === key;
        const sx = startX + idx * spacing;
        this.text(ctx, zh ? zhLabel : en, sx, y, 12, active ? theme.gold : theme.muted, 'center', active ? 700 : 500);
        if (active) {
          ctx.fillStyle = theme.gold;
          ctx.fillRect(sx - 12, y + 4, 24, 1.8);
        }
      });
    } else {
      this.text(ctx, this.getStreetLabel(zh), l.left + l.width / 2, y, 13, theme.muted, 'center', 600);
    }

    this.text(
      ctx,
      zh ? `盲注 ${SMALL_BLIND} / ${BIG_BLIND}` : `Blinds ${SMALL_BLIND} / ${BIG_BLIND}`,
      l.left + l.width - 4,
      y,
      13,
      theme.muted,
      'right',
      500,
    );
  }

  private drawCommunity(ctx: CanvasRenderingContext2D, theme: PokerPalette, zh: boolean, l: PokerLayout) {
    const { x, y, w, h } = l.board;
    const cx = x + w / 2;
    const pulse = this.reducedMotion.matches ? 0 : this.motion.potPulse();
    const realPotCount = this.handPots.filter(p => !p.refund).length;
    this.renderer.drawPotDisplay(ctx, l.potAnchor, this.getPotSize(), realPotCount, zh, theme, l.compact, pulse);

    const gap = l.wide ? 8 : 6;
    const cw = Math.min((w - gap * 4) / 5, h * 0.71);
    const start = cx - (cw * 5 + gap * 4) / 2;
    const hasWinnerHighlight = this.state !== 'playing' && this.highlightedSeat !== null && (this.reducedMotion.matches || this.motion.highlightReady());

    for (let i = 0; i < 5; i += 1) {
      const card = this.community[i];
      const px = start + i * (cw + gap);
      if (card) {
        const isBest = this.highlighted(card);
        const dimNonWinner = hasWinnerHighlight && !isBest;
        this.drawAnimatedCard(
          ctx, px, y, cw, h, card, true, theme, dimNonWinner,
          `board:${i}`, true, undefined, isBest, l.deckAnchor,
        );
      } else {
        this.renderer.drawEmptyBoardSlot(ctx, px, y, cw, h, theme);
      }
    }
  }

  private drawStreetBets(ctx: CanvasRenderingContext2D, theme: PokerPalette, l: PokerLayout) {
    if (this.state !== 'playing') return;
    // Suppress separate felt bet pills on tight portrait or ultra-short landscape screens
    // where seat plaques already display the exact live action amount cleanly.
    if (!l.wide && (l.width < 340 || this.height <= 360)) return;
    for (const player of this.players) {
      if (player.bet <= 0 || player.out) continue;
      const anchor = l.betAnchors[player.seat];
      if (!anchor) continue;
      this.renderer.drawStreetBet(ctx, anchor, player.bet, theme, l.compact);
    }
  }

  private actionBadgeTone(player: Player, theme: PokerPalette): BadgeTone {
    if (player.wonThisHand > 0) return { bg: theme.badgeWinBg, text: theme.badgeWinText };
    if (player.folded || player.out) return { bg: theme.badgeFoldBg, text: theme.badgeFoldText };
    switch (player.lastActionKind) {
      case 'all-in': return { bg: theme.badgeAllInBg, text: theme.badgeAllInText };
      case 'raise': return { bg: theme.badgeRaiseBg, text: theme.badgeRaiseText };
      case 'call': return { bg: theme.badgeCallBg, text: theme.badgeCallText };
      case 'check': return { bg: theme.badgeCheckBg, text: theme.badgeCheckText };
      default: return { bg: theme.badgeCheckBg, text: theme.badgeCheckText };
    }
  }

  private drawPlayers(ctx: CanvasRenderingContext2D, theme: PokerPalette, zh: boolean, l: PokerLayout) {
    const hasWinnerHighlight = this.state !== 'playing' && this.highlightedSeat !== null && (this.reducedMotion.matches || this.motion.highlightReady());

    for (let index = 1; index < this.players.length; index += 1) {
      const player = this.players[index];
      const seat = l.opponents[index - 1];
      const active = this.currentPlayerIndex === index && this.state === 'playing';
      const dim = player.folded || player.out;
      const selected = this.highlightedSeat === index;
      const name = zh ? player.nameZh : player.name;
      const net = player.wonThisHand - player.committed;
      const ch = l.opponentCardHeight;
      const cw = ch * 0.72;
      const ultraShort = l.compact && this.height <= 350;
      const cardY = seat.y + (ultraShort ? 23 : 28);
      const narrowSeat = seat.width < 110;

      // Refined seat plaque backing card (rich opaque velvet glass so it stays crisp over rail edges)
      const plaqueW = Math.min(seat.width, l.wide ? 164 : narrowSeat ? seat.width - 2 : 138);
      const plaqueX = seat.x - plaqueW / 2;
      const plaqueY = seat.y - 13;
      const plaqueH = (ultraShort ? 23 : 28) + ch + (ultraShort ? 31 : 37);
      ctx.save();
      if (dim) ctx.globalAlpha = 0.72;
      roundRectPath(ctx, plaqueX, plaqueY, plaqueW, plaqueH, 10);
      ctx.fillStyle = selected
        ? 'rgba(34, 38, 22, 0.92)'
        : theme.dark
          ? 'rgba(10, 21, 17, 0.86)'
          : 'rgba(15, 33, 26, 0.88)';
      ctx.fill();
      ctx.strokeStyle = active
        ? '#5eead4'
        : selected
          ? '#f0cb72'
          : withAlpha(theme.gold, 0.34);
      ctx.lineWidth = active || selected ? 1.5 : 1;
      ctx.stroke();
      ctx.restore();

      // Persona avatar medallion (shown when plaque has room)
      if (!narrowSeat && player.persona) {
        this.renderer.drawAvatarMedallion(
          ctx,
          plaqueX + 15,
          seat.y + (ultraShort ? 4 : 6),
          ultraShort ? 9.5 : 11,
          player.persona,
          active,
          dim,
          theme,
        );
      }

      // Name + net settlement delta (fit cleanly inside narrow seats!)
      const nameLabel = `${active ? '› ' : selected ? '✓ ' : ''}${name}${this.state !== 'playing' && player.committed > 0 ? ` ${this.signed(net)}` : ''}`;
      let nameFont = narrowSeat ? 11.5 : ultraShort ? 11.5 : 13;
      ctx.font = `${active ? 650 : 600} ${nameFont}px system-ui, -apple-system, sans-serif`;
      const maxNameW = narrowSeat ? Math.min(86, plaqueW - 6) : plaqueW - 36;
      while (ctx.measureText(nameLabel).width > maxNameW && nameFont > 9) {
        nameFont -= 0.5;
        ctx.font = `${active ? 650 : 600} ${nameFont}px system-ui, -apple-system, sans-serif`;
      }
      this.text(
        ctx,
        nameLabel,
        seat.x + (!narrowSeat ? 6 : 0),
        seat.y - (ultraShort ? 1 : 0),
        nameFont,
        player.wonThisHand > 0 ? '#f4d27c' : dim ? theme.mutedOnFelt : theme.textOnFelt,
        'center',
        active ? 700 : 600,
      );

      // Chip stack readout
      this.text(
        ctx,
        String(player.chips),
        seat.x + (!narrowSeat ? 6 : 0),
        seat.y + (ultraShort ? 15 : 19),
        narrowSeat || ultraShort ? 14 : 17,
        dim ? theme.mutedOnFelt : '#f9f5e8',
        'center',
        700,
      );

      // Hole cards
      for (let i = 0; i < player.hole.length; i += 1) {
        const card = player.hole[i];
        const revealed = this.revealHole(player);
        const isBest = selected && this.highlighted(card);
        const cardDim = dim || (hasWinnerHighlight && revealed && !isBest);
        this.drawAnimatedCard(
          ctx,
          seat.x - cw - 2 + i * (cw + 4),
          cardY,
          cw,
          ch,
          card,
          revealed,
          theme,
          cardDim,
          `hole:${index}:${i}`,
          this.state !== 'playing' && revealed,
          player.folded ? index : undefined,
          isBest,
          l.deckAnchor,
        );
      }

      // Semantic action / showdown hand pill
      const actionText = this.playerStatus(player, zh);
      if (actionText) {
        const badgeW = narrowSeat ? Math.min(88, plaqueW - 4) : plaqueW - 10;
        const tone = this.actionBadgeTone(player, theme);
        this.renderer.drawPill(
          ctx,
          seat.x,
          cardY + ch + (ultraShort ? 10 : 12.5),
          actionText,
          tone,
          narrowSeat || ultraShort ? 9.5 : 11,
          badgeW,
          player.wonThisHand > 0 ? withAlpha('#f0cb72', 0.78) : undefined,
        );
      }

      const markerX = Math.min(this.width - 14, Math.max(14, plaqueX + plaqueW + (l.wide ? 4 : -4)));
      this.drawSeatMarkers(ctx, index, markerX, seat.y + (ultraShort ? 14 : 18), l.compact);
      this.seatLayout[index] = { x: seat.x, y: cardY + ch / 2 };

      if (active) {
        ctx.fillStyle = '#5eead4';
        const emphasis = this.reducedMotion.matches ? 1 : this.motion.turnProgress();
        const lineWidth = 30 + 14 * (1 - emphasis);
        roundRectPath(ctx, seat.x - lineWidth / 2, plaqueY + plaqueH - 2, lineWidth, 2.5, 1.25);
        ctx.fill();
      }
    }

    // Human Hero Seat
    const human = this.players[0];
    const { x, y, w: hw, h } = l.human;
    const cw = h * 0.71;
    const cardGap = l.wide ? 8 : 6;
    const humanSelected = this.highlightedSeat === 0;
    const humanActive = this.isHumanTurn();

    // Rich opaque velvet-glass hero dashboard (always high contrast in both light & dark themes)
    const infoX = x + cw * 2 + cardGap + (l.compact ? 10 : 14);
    const infoW = Math.max(92, x + hw - infoX + (l.wide ? 12 : 4));
    ctx.save();
    roundRectPath(ctx, infoX - 8, y + 1, infoW + 8, h - 2, 11);
    ctx.fillStyle = humanSelected
      ? 'rgba(34, 38, 22, 0.92)'
      : theme.dark
        ? 'rgba(10, 21, 17, 0.86)'
        : 'rgba(14, 32, 25, 0.88)';
    ctx.fill();
    ctx.strokeStyle = humanActive
      ? '#5eead4'
      : humanSelected
        ? '#f0cb72'
        : withAlpha(theme.gold, 0.34);
    ctx.lineWidth = humanActive || humanSelected ? 1.5 : 1;
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < human.hole.length; i += 1) {
      const card = human.hole[i];
      const isBest = humanSelected && this.highlighted(card);
      const cardDim = human.folded || human.out || (hasWinnerHighlight && !isBest);
      this.drawAnimatedCard(
        ctx,
        x + i * (cw + cardGap),
        y,
        cw,
        h,
        card,
        !human.folded,
        theme,
        cardDim,
        `hole:0:${i}`,
        false,
        human.folded ? 0 : undefined,
        isBest,
        l.deckAnchor,
      );
    }

    const tx = infoX + 2;
    const humanLabel = zh ? '你的筹码' : 'Your chips';
    this.text(
      ctx,
      humanLabel,
      tx,
      y + Math.round(h * 0.25),
      l.compact || h <= 60 ? 10.5 : 12,
      human.wonThisHand > 0 ? '#f4d27c' : theme.mutedOnFelt,
      'left',
      500,
    );
    this.text(
      ctx,
      String(human.chips),
      tx,
      y + Math.round(h * (l.wide ? 0.56 : 0.62)),
      l.compact || h <= 60 ? 19 : l.wide ? 26 : 23,
      '#faf6e8',
      'left',
      700,
    );

    const humanStatus = this.state === 'playing'
      ? (this.prefs.handHint && !human.folded && human.hole.length === 2
        ? describeLiveHand(human.hole, this.community, zh)
        : this.playerStatus(human, zh))
      : `${zh ? '净收益' : 'Net'} ${this.signed(human.wonThisHand - human.committed)}`;

    if (humanStatus) {
      let statusSize = l.compact || h <= 60 ? 10 : 11.5;
      ctx.font = `600 ${statusSize}px system-ui, -apple-system, sans-serif`;
      while (ctx.measureText(humanStatus).width > infoW - 6 && statusSize > 8.5) {
        statusSize -= 0.5;
        ctx.font = `600 ${statusSize}px system-ui, -apple-system, sans-serif`;
      }
      this.text(
        ctx,
        humanStatus,
        tx,
        y + Math.round(h * (l.wide ? 0.77 : 0.87)),
        statusSize,
        human.wonThisHand > 0 ? '#f4d27c' : '#6ef2dc',
        'left',
        600,
      );
    }

    // Secondary action line on generous desktop hero box when hand hint is shown
    if (this.state === 'playing' && this.prefs.handHint && l.wide && !human.folded) {
      const lastAct = this.playerStatus(human, zh);
      if (lastAct) {
        this.text(ctx, lastAct, tx, y + Math.round(h * 0.93), 10.5, theme.mutedOnFelt, 'left', 500);
      }
    }

    if (humanActive) {
      ctx.fillStyle = '#5eead4';
      const progress = this.reducedMotion.matches ? 1 : this.motion.turnProgress();
      ctx.globalAlpha = 0.45 + progress * 0.55;
      roundRectPath(ctx, x, y + h + 5, cw * 2 + cardGap, 2.5, 1.25);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    const heroMarkerX = x - (l.compact ? 14 : 18);
    if (heroMarkerX < 14) {
      this.drawSeatMarkers(ctx, 0, x + 11, y - 12, true);
    } else {
      this.drawSeatMarkers(ctx, 0, heroMarkerX, y + 20, l.compact);
    }
    this.seatLayout[0] = { x: x + cw, y: y + h / 2 };
  }

  private playerStatus(player: Player, zh: boolean): string {
    const hand = this.showdownHands.get(player.seat);
    if (player.wonThisHand > 0) return hand ? (zh ? hand.labelZh : hand.label) : (zh ? '赢得底池' : 'Won pot');
    if (player.out) return zh ? '出局' : 'Out';
    if (player.folded) return zh ? '已弃牌' : 'Folded';
    if (hand) return zh ? hand.labelZh : hand.label;
    if (player.allIn) return player.lastAction ? (zh ? player.lastAction.zh : player.lastAction.en) : (zh ? '全下' : 'All-in');
    if (player.bet > 0 && !player.lastAction) return zh ? `下注 ${player.bet}` : `Bet ${player.bet}`;
    return player.lastAction ? (zh ? player.lastAction.zh : player.lastAction.en) : '';
  }

  private drawSeatMarkers(ctx: CanvasRenderingContext2D, index: number, x: number, y: number, compact: boolean) {
    const markers: ('D' | 'SB' | 'BB')[] = [];
    if (index === this.dealerIndex) markers.push('D');
    if (index === this.smallBlindIndex) markers.push('SB');
    if (index === this.bigBlindIndex) markers.push('BB');
    const step = compact ? 20 : 23;
    markers.forEach((marker, i) => {
      const my = y - 6 + i * step;
      if (marker === 'D') {
        this.renderer.drawDealerButton(ctx, x, my, compact ? 19 : 22);
      } else {
        this.renderer.drawBlindChip(ctx, x, my, marker, compact ? 18 : 20);
      }
    });
  }

  private status(zh: boolean): string {
    if (this.state !== 'playing') {
      const actualPots = this.handPots.filter(pot => !pot.refund);
      const winners = [...new Set(actualPots.flatMap(pot => pot.winners))];
      if (actualPots.length > 1) return zh ? '多底池结算 · 点击详情查看' : 'Multiple pots · Details available';
      if (winners.length > 1) return zh ? '平分底池 · 点击详情查看' : 'Split pot · Details available';
      const winner = this.players[winners[0]];
      const hand = winner && this.showdownHands.get(winner.seat);
      return winner
        ? `${zh ? winner.nameZh : winner.name} ${zh ? '获胜' : 'wins'}${hand ? ` · ${zh ? hand.labelZh : hand.label}` : ''}`
        : (zh ? '本局结束' : 'Hand complete');
    }
    if (this.pendingAllIn) {
      return zh
        ? `确认投入剩余 ${this.players[0].chips} 筹码？`
        : `Commit your remaining ${this.players[0].chips} chips?`;
    }
    if (this.isHumanTurn()) {
      const toCall = Math.min(Math.max(0, this.currentBet - this.players[0].bet), this.players[0].chips);
      if (toCall > 0) {
        const pot = this.getPotSize();
        const odds = Math.round((toCall / Math.max(1, pot + toCall)) * 100);
        return zh
          ? `轮到你行动 · 需跟 ${toCall}（底池赔率 ${odds}%）`
          : `Your turn · ${toCall} to call (${odds}% pot odds)`;
      }
      return zh ? '轮到你行动 · 可免费过牌或下注' : 'Your turn · Check or open the betting';
    }
    if (this.currentPlayerIndex !== null) {
      const player = this.players[this.currentPlayerIndex];
      return zh ? `${player.nameZh} 正在思考…` : `${player.name} is thinking…`;
    }
    return zh ? '正在发牌…' : 'Dealing…';
  }

  private drawStatusBar(ctx: CanvasRenderingContext2D, theme: PokerPalette, zh: boolean, l: PokerLayout) {
    const color = this.pendingAllIn
      ? '#f28b96'
      : this.isHumanTurn()
        ? theme.primary
        : this.state !== 'playing'
          ? theme.gold
          : theme.muted;
    this.text(ctx, this.status(zh), l.left + l.width / 2, l.statusY, 13, color, 'center', 600);
  }

  private buildSizingOptions(l: PokerLayout, zh: boolean): PokerSizingOptions | null {
    if (this.state !== 'playing' || !this.isHumanTurn() || this.pendingAllIn) return null;
    const human = this.players[0];
    const bounds = this.getRaiseBounds(human);
    if (!bounds.canRaise) return null;
    if (!l.sizing && !this.sizingPopoverOpen) return null;

    const pot = this.getPotSize();
    const toCall = Math.max(0, this.currentBet - human.bet);
    const potAfterCall = pot + toCall;
    const clampSnap = (raw: number) => {
      const step = 5;
      const snapped = Math.round(raw / step) * step;
      return Math.max(bounds.min, Math.min(bounds.max, snapped));
    };

    const halfPot = clampSnap(this.currentBet + Math.max(BIG_BLIND, Math.round(potAfterCall * 0.5)));
    const threeQuarter = clampSnap(this.currentBet + Math.max(BIG_BLIND, Math.round(potAfterCall * 0.75)));
    const fullPot = clampSnap(this.currentBet + Math.max(BIG_BLIND, potAfterCall));
    const value = this.getRaiseTarget(human);

    const presets: PokerSizingPreset[] = [
      { id: 'min', label: zh ? '最小' : 'Min', value: bounds.min, enabled: true },
      { id: 'half', label: zh ? '½ 池' : '½ Pot', value: halfPot, enabled: halfPot > bounds.min && halfPot <= bounds.max },
      { id: 'three-quarter', label: '¾', value: threeQuarter, enabled: threeQuarter > halfPot && threeQuarter < fullPot && threeQuarter <= bounds.max },
      { id: 'pot', label: zh ? '满池' : 'Pot', value: fullPot, enabled: fullPot > bounds.min && fullPot <= bounds.max },
    ].filter((preset, idx, list) =>
      // Hide redundant presets on very narrow screens or when values collapse into one another.
      (preset.id !== 'three-quarter' || l.width >= 420) &&
      (idx === 0 || preset.value !== list[idx - 1].value),
    );

    const rect = l.sizing ?? {
      x: l.dock.x,
      y: Math.max(l.top + 8, l.dock.y - 44),
      w: l.dock.w,
      h: 38,
    };

    return {
      x: rect.x,
      y: rect.y,
      width: rect.w,
      min: bounds.min,
      max: bounds.max,
      step: 5,
      value,
      label: zh ? '加注金额' : 'Raise amount',
      valueText: zh ? `加注到 ${value}` : `Raise to ${value}`,
      presets,
      floating: !l.sizing,
    };
  }

  private syncActions(l: PokerLayout, zh: boolean) {
    this.actions ??= new PokerActions(
      this.canvas,
      id => this.activateAction(id),
      amount => this.setCustomRaiseSize(amount, false),
    );
    this.actions.sync({
      actions: this.getActions(),
      x: l.dock.x,
      y: l.dock.y,
      width: l.dock.w,
      columns: this.state === 'playing' ? l.columns : 2,
      dark: this.isDarkTheme(),
      hidden: this.presentationPaused,
      status: this.status(zh),
      details: this.detailsOpen && this.state !== 'playing' ? this.resultDetails(zh) : undefined,
      sizing: this.buildSizingOptions(l, zh),
    });
  }

  private activateAction(id: PokerActionId) {
    if (this.presentationPaused) return;
    this.audio.unlock();
    if (id === 'cancel') {
      this.pendingAllIn = null;
    } else if (id === 'details') {
      if (this.state !== 'playing') this.detailsOpen = !this.detailsOpen;
    } else if (id === 'next') {
      if (this.state === 'betweenHands') this.startNewHand();
      else if (this.state === 'gameOver') this.init();
    } else if (this.getActions().some(action => action.id === id && action.enabled)) {
      this.handleHumanAction(id);
    }
    this.renderFrame();
  }

  private getActions(): PokerAction[] {
    const zh = this.isZh();
    this.validateConfirmation();
    if (this.state !== 'playing') {
      return [
        { id: 'details', label: this.detailsOpen ? (zh ? '收起详情' : 'Hide details') : (zh ? '结算详情' : 'Hand details'), enabled: true, tone: 'neutral' },
        { id: 'next', label: this.state === 'gameOver' ? (zh ? '再玩一次' : 'Play again') : (zh ? '下一局' : 'Next hand'), enabled: true, primary: true, tone: 'call' },
      ];
    }
    const human = this.players[0];
    const toCall = Math.min(Math.max(0, this.currentBet - human.bet), human.chips);
    const canAct = this.isHumanTurn();
    const bounds = this.getRaiseBounds(human);
    const canRaise = bounds.canRaise;
    const raiseTarget = this.getRaiseTarget(human);
    if (this.pendingAllIn) {
      return [
        { id: 'cancel', label: zh ? '取消' : 'Cancel', enabled: true, tone: 'neutral' },
        { id: 'call', label: toCall === 0 ? (zh ? '过牌' : 'Check') : `${zh ? '跟注' : 'Call'} ${toCall}`, enabled: false, tone: 'call' },
        { id: 'raise', label: zh ? '加注' : 'Raise', enabled: false, tone: 'raise' },
        { id: 'all-in', label: zh ? `确认全下 ${human.chips}` : `Confirm ${human.chips}`, enabled: true, primary: true, tone: 'confirm-allin' },
      ];
    }
    return [
      { id: 'fold', label: zh ? '弃牌' : 'Fold', enabled: canAct, tone: 'fold' },
      { id: 'call', label: toCall === 0 ? (zh ? '过牌' : 'Check') : `${zh ? '跟注' : 'Call'} ${toCall}`, enabled: canAct, primary: true, tone: 'call' },
      {
        id: 'raise',
        label: canRaise
          ? (this.currentBet === 0 ? `${zh ? '下注' : 'Bet'} ${raiseTarget}` : `${zh ? '加到' : 'Raise to'} ${raiseTarget}`)
          : (zh ? '加注' : 'Raise'),
        enabled: canAct && canRaise,
        tone: 'raise',
      },
      { id: 'all-in', label: zh ? '全下' : 'All-in', enabled: canAct && human.chips > 0, tone: 'all-in' },
    ];
  }

  private drawOverlay(ctx: CanvasRenderingContext2D, _theme: PokerPalette, zh: boolean) {
    this.drawResultOverlay(ctx, {
      title: zh ? '牌局结束' : 'Tournament complete',
      tone: this.players[0].chips > 0 ? 'success' : 'danger',
      details: [`${zh ? '筹码' : 'Chips'} ${this.score}`, `${zh ? '完成局数' : 'Hands'} ${this.completedHands}/${TOTAL_HANDS}`],
      hint: zh ? '点击、空格或回车重新开始' : 'Click, Space or Enter to play again',
    });
  }

  private signed(amount: number) { return amount > 0 ? `+${amount}` : amount < 0 ? `−${Math.abs(amount)}` : '0'; }

  private revealHole(player: Player) {
    return (player.isHuman && !player.folded) || (this.state !== 'playing' && !player.folded && this.showdownHands.has(player.seat));
  }

  private highlighted(card: PokerCard): boolean {
    if (this.state === 'playing' || this.highlightedSeat === null) return false;
    return this.showdownHands.get(this.highlightedSeat)?.bestFive?.some(best => best.rank === card.rank && best.suit === card.suit) ?? false;
  }

  private resultDetails(zh: boolean) {
    const human = this.players[0];
    const selected = this.highlightedSeat === null ? null : this.players[this.highlightedSeat];
    const hand = selected && this.showdownHands.get(selected.seat);
    const title = selected && hand ? `${zh ? selected.nameZh : selected.name} · ${zh ? hand.labelZh : hand.label}` : (zh ? '本手结算' : 'Hand settlement');
    const rows = [zh
      ? `你的投入 ${human.committed} · 收回 ${human.wonThisHand} · 净收益 ${this.signed(human.wonThisHand - human.committed)}`
      : `You committed ${human.committed} · Returned ${human.wonThisHand} · Net ${this.signed(human.wonThisHand - human.committed)}`];
    if (hand?.bestFive) {
      rows.push(`${zh ? '高亮最佳五张' : 'Highlighted best five'}: ${hand.bestFive.map(card => `${rankLabel(card.rank)}${suitSymbol(card.suit)}`).join(' ')}`);
    }
    this.handPots.forEach((pot, i) => {
      const label = pot.refund ? (zh ? '退回' : 'Return') : i === 0 ? (zh ? '主池' : 'Main pot') : (zh ? `边池 ${i}` : `Side pot ${i}`);
      const names = pot.winners.map(index => `${zh ? this.players[index].nameZh : this.players[index].name} ${pot.payouts[index]}`).join(' / ');
      rows.push(`${label} ${pot.amount} → ${names}. ${zh ? pot.explanation.zh : pot.explanation.en}`);
    });
    return { title, body: rows.join('\n') };
  }

  private drawChipFlights(ctx: CanvasRenderingContext2D, theme: PokerPalette, l: PokerLayout) {
    if (this.reducedMotion.matches) return;
    const pot = l.potAnchor;
    for (const flight of this.motion.chips) {
      const raw = this.motion.progress(flight.start, flight.duration);
      if (raw <= 0 || raw >= 1) continue;
      const seat = this.seatLayout[flight.seat];
      const from = flight.kind === 'bet' ? seat : pot;
      const to = flight.kind === 'bet' ? pot : seat;
      const p = ease('outCubic', raw);
      const arc = Math.sin(p * Math.PI) * -14;
      const x = from.x + (to.x - from.x) * p;
      const y = from.y + (to.y - from.y) * p + arc;
      const chipColor = flight.kind === 'payout' ? theme.gold : flight.amount >= 100 ? '#242c30' : flight.amount >= 25 ? '#156a4b' : '#b82a38';
      const stackCount = flight.amount >= 80 ? 4 : 3;
      ctx.save();
      ctx.globalAlpha = Math.min(1, raw * 8, (1 - raw) * 6);
      for (let chip = 0; chip < stackCount; chip += 1) {
        const cy = y - chip * 3.2;
        // Clay rim outer body
        ctx.beginPath();
        ctx.ellipse(x, cy, 7.5, 4.4, 0, 0, Math.PI * 2);
        ctx.fillStyle = chipColor;
        ctx.fill();
        ctx.strokeStyle = 'rgba(248, 240, 220, 0.85)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Inner recessed medallion (exact 5×3 center inlay)
        ctx.beginPath();
        ctx.ellipse(x, cy, 5, 3, 0, 0, Math.PI * 2);
        ctx.fillStyle = flight.kind === 'payout' ? '#fff7dc' : '#f4eee0';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawAnimatedCard(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    card: Card,
    faceUp: boolean,
    theme: PokerPalette,
    dim: boolean,
    key: string,
    flip: boolean,
    foldedSeat?: number,
    highlighted = false,
    deckOrigin?: { x: number; y: number },
  ) {
    const reduce = this.reducedMotion.matches;
    let progress = reduce ? 1 : this.motion.card(key);
    if (flip && key.startsWith('hole:') && faceUp && !reduce) progress = Math.min(progress, this.motion.revealProgress());
    const fold = foldedSeat === undefined ? 0 : reduce ? 1 : this.motion.folded(foldedSeat);
    const hlReady = highlighted && (reduce || this.motion.highlightReady()) && progress >= 1;
    const hlLift = hlReady && !reduce ? -4 * ease('outCubic', this.motion.highlightProgress()) : 0;

    ctx.save();
    ctx.globalAlpha = progress < 1 ? Math.min(1, progress * 4) : 1;
    if (!reduce) {
      if (!flip && progress < 1 && deckOrigin) {
        const inv = 1 - ease('outCubic', progress);
        const dx = (deckOrigin.x - (x + w / 2)) * inv * 0.42;
        const dy = (deckOrigin.y - (y + h / 2)) * inv * 0.42 - inv * 10;
        ctx.translate(dx, dy + fold * 5);
      } else {
        ctx.translate(0, (flip ? 0 : (1 - ease('outCubic', progress)) * -10) + fold * 5 + hlLift);
      }
    }
    if (flip && progress < 1) {
      ctx.translate(x + w / 2, 0);
      ctx.scale(Math.max(0.03, Math.abs(1 - progress * 2)), 1);
      ctx.translate(-x - w / 2, 0);
    }
    this.drawCard(ctx, x, y, w, h, card, faceUp && (!flip || progress >= 0.5), theme, dim && foldedSeat === undefined);
    if (foldedSeat !== undefined) {
      // Face down from the first folded frame: even the transition cannot leak ranks.
      ctx.globalAlpha *= 0.55 * fold;
      roundRectPath(ctx, x, y, w, h, Math.max(4, Math.min(8, w * 0.12)));
      ctx.fillStyle = theme.feltEdge;
      ctx.fill();
    }
    if (hlReady) {
      this.renderer.drawWinnerCardHalo(ctx, x, y, w, h, theme, reduce ? 1 : this.motion.highlightProgress());
    }
    ctx.restore();
  }

  private drawCard(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    card: Card,
    faceUp: boolean,
    theme: PokerPalette,
    dim: boolean,
  ) {
    this.renderer.drawCard(ctx, x, y, w, h, card, faceUp, theme, dim);
  }

  private getStreetLabel(zh: boolean): string {
    if (this.stage === 'preflop') return zh ? '翻牌前' : 'Preflop';
    if (this.stage === 'flop') return zh ? '翻牌圈' : 'Flop';
    if (this.stage === 'turn') return zh ? '转牌圈' : 'Turn';
    if (this.stage === 'river') return zh ? '河牌圈' : 'River';
    return zh ? '摊牌' : 'Showdown';
  }
}
