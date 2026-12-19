import { BaseGame, createDefaultGameHost, type GameHost, type GameMenuAction, type GameShellSnapshot, type GameViewport } from '@carrick/game-sdk/game';
import { getRetroPalette } from '@carrick/game-sdk/render';
import {
  Particles,
  fx,
  ease,
} from '@carrick/game-sdk/fx';
import {
  dealPack,
  describeLiveHand,
  type PokerCard,
} from './texasholdRules.js';
import { boardGap, pokerLayout, type PokerLayout } from './texasholdLayout.js';
import { PokerActions, type PokerAction, type PokerActionId, type PokerSizingOptions, type PokerSizingPreset } from './texasholdActions.js';
import { evaluateBestHand, compareHands, explainComparison, type PokerHandValue } from './texasholdHands.js';
import { PokerMotion } from './texasholdMotion.js';
import { AI_PERSONAS, chooseAiDecision, type AiPersona } from './texasholdAi.js';
import { loadTable, saveTable, type TableSettings } from './texasholdTable.js';
import { PokerTablePicker } from './texasholdPicker.js';
import { PokerOddsView } from './texasholdOddsView.js';
import { PokerAudio } from './texasholdAudio.js';
import {
  chipText,
  createPokerPalette,
  tableFont,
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
const SMALL_BLIND = 10;
const BIG_BLIND = 20;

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
  private settings = loadTable();
  private picker: PokerTablePicker | null = null;
  private odds: PokerOddsView | null = null;
  score: number = this.settings.stack;

  override getShellSnapshot(): GameShellSnapshot {
    return { score: this.score };
  }

  private players = this.createPlayers();
  private readonly seatLayout: SeatLayout[] = [];

  private createPlayers(): Player[] {
    return Array.from({ length: this.settings.seats }, (_, seat) => {
      const persona = AI_PERSONAS[seat - 1];
      return {
        seat, persona, isHuman: seat === 0,
        name: persona?.name ?? 'You', nameZh: persona?.nameZh ?? '你',
        chips: this.settings.stack, hole: [], folded: false, allIn: false, out: false,
        bet: 0, committed: 0, acted: false, reopenBlocked: false,
        lastAction: null, lastActionKind: 'none', wonThisHand: 0,
      };
    });
  }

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
  private readonly renderer: PokerRenderer;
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
    this.renderer = new PokerRenderer(this.host.assetUrl);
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
        id: 'table-settings', label: 'Table settings', labelZh: '牌局设置',
        run: () => this.openSettings(),
      },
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
        label: 'Hand hints & win odds',
        labelZh: '牌力与胜率提示',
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

  private openSettings() {
    if (!this.picker || this.presentationPaused || this.picker.open || this.odds?.open) return;
    this.pendingAllIn = null;
    this.detailsOpen = false;
    this.sizingPopoverOpen = false;
    this.audio.setPaused(true);
    this.picker.show(this.settings, this.isZh(), this.isDarkTheme(), this.state === 'gameOver');
    this.renderFrame();
  }

  private exitSettings(next?: TableSettings) {
    if (!this.picker?.open || this.presentationPaused) return;
    this.picker.close();
    this.audio.setPaused(false);
    if (next) {
      this.settings = next;
      saveTable(next);
      this.init();
    }
    this.canvas.focus({ preventScroll: true });
    this.renderFrame();
  }

  init() {
    this.picker?.close();
    this.odds?.reset();
    this.audio.setPaused(this.presentationPaused);
    this.players = this.createPlayers();
    this.seatLayout.length = 0;
    this.score = this.settings.stack;
    this.state = 'playing';
    this.stage = 'preflop';
    // Seat the human first to act preflop in hand one. The button then rotates.
    this.dealerIndex = Math.max(0, this.players.length - 3) - 1;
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

    this.syncMenuActions();
    this.startNewHand();
  }

  update(dt: number) {
    if (this.presentationPaused || this.picker?.open || this.odds?.open) return;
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
      this.picker?.close();
      this.odds?.close();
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
      settings: { ...this.settings },
      settingsOpen: this.picker?.open ?? false,
      dealer: this.dealerIndex,
      smallBlind: this.smallBlindIndex,
      bigBlind: this.bigBlindIndex,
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
    return pokerLayout(this.width, this.height, this.viewport?.safeArea, this.players.length);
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
    const oddsWidth = this.oddsWidth(layout);
    this.drawStatusBar(ctx, theme, zh, layout, oddsWidth);
    this.drawChipFlights(ctx, theme, layout);
    if (!this.reducedMotion.matches) this.particles.draw(ctx);
    if (this.state === 'gameOver') this.drawOverlay(ctx, theme, zh);
    this.syncActions(layout, zh);
    this.syncOdds(layout, theme, zh, oddsWidth);
  }

  handleInput(e: KeyboardEvent | TouchEvent | MouseEvent) {
    if (this.presentationPaused || this.picker?.open || this.odds?.open) return;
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
    this.picker?.destroy();
    this.picker = null;
    this.odds?.destroy();
    this.odds = null;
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
    if (this.picker?.open || this.odds?.open) return;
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
    // Taking the slider to the end is still an all-in. Keep the same separate
    // confirmation as the dedicated button, including for the R shortcut.
    const human = this.players[0];
    const fullStack = action === 'raise' && this.getRaiseTarget(human) === human.chips + human.bet;
    if (action === 'all-in' || fullStack) {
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
    return !this.picker?.open && !this.odds?.open && this.state === 'playing' &&
      this.pendingSystemAction === null &&
      this.currentPlayerIndex === 0 &&
      !this.players[0].folded &&
      !this.players[0].allIn &&
      !this.players[0].out;
  }

  private startNewHand() {
    this.odds?.reset();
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
    // A short blind does not lower the bring-in while two players can still bet.
    const bringIn = this.actingCount() > 1 ? BIG_BLIND : Math.max(...this.players.map(p => p.bet));
    this.beginBettingRound(this.nextActingPlayerIndex(this.bigBlindIndex), bringIn);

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

    this.currentPlayerIndex = firstPlayerIndex;
    if (this.currentPlayerIndex === null || this.isBettingRoundComplete()) {
      this.currentPlayerIndex = null;
      this.scheduleSystemAction(this.prefs.fastPace ? 0.42 : 0.72, () => this.advanceStreet());
    }
  }

  private planAiDecision(playerIndex: number) {
    const player = this.players[playerIndex];
    if (!player.persona || player.isHuman) throw new Error('Expected an AI seat');
    const persona = player.persona;
    const bounds = this.getRaiseBounds(player);
    // Only public betting state and detached copies of this player's known
    // cards cross into the strategy. Never pass a Player, game or dealer object.
    const order = this.getContendingPlayers().sort((a, b) => this.actionOrder(a) - this.actionOrder(b));
    const copy = ({ rank, suit }: Card) => ({ rank, suit });
    return chooseAiDecision({
      seat: playerIndex,
      persona: { ...persona },
      difficulty: this.settings.difficulty,
      stage: this.stage === 'showdown' ? 'river' : this.stage,
      hole: player.hole.map(copy),
      community: this.community.map(copy),
      chips: player.chips,
      bet: player.bet,
      currentBet: this.currentBet,
      minRaiseTo: bounds.min,
      canRaise: bounds.canRaise,
      canAllIn: this.canAllIn(player),
      pot: this.getPotSize(),
      bigBlind: BIG_BLIND,
      activeContenders: order.length,
      positionRatio: order.indexOf(playerIndex) / Math.max(1, order.length - 1),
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
    // Identical enforcement for both kinds of player, including an attempted
    // shove after a short all-in which has not reopened betting.
    const illegal = (requestedAction === 'raise' && !bounds.canRaise)
      || (requestedAction === 'all-in' && !this.canAllIn(player));
    const action = illegal ? 'call' : requestedAction;
    let fullRaiseReopen = false;
    let shortAllInRaise = false;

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
        player.lastAction = { en: `Call all-in ${chipText(player.bet)}`, zh: `跟注全下 ${chipText(player.bet)}` };
        player.lastActionKind = 'all-in';
        this.audio.allInSplash();
      } else {
        player.lastAction = { en: `Call ${chipText(toCall)}`, zh: `跟注 ${chipText(toCall)}` };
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
        player.lastAction = { en: `All-in ${chipText(player.bet)}`, zh: `全下 ${chipText(player.bet)}` };
        player.lastActionKind = 'all-in';
        this.audio.allInSplash();
      } else {
        player.lastAction = { en: `Raise to ${chipText(player.bet)}`, zh: `加注到 ${chipText(player.bet)}` };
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
      player.lastAction = { en: `All-in ${chipText(target)}`, zh: `全下 ${chipText(target)}` };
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
        if (other.acted || other.reopenBlocked) {
          other.reopenBlocked = this.currentBet - other.bet < this.lastRaiseSize;
        }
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

      const orderedWinners = winners.sort((a, b) => this.actionOrder(a) - this.actionOrder(b));
      const refund = this.players.filter(player => player.committed >= level).length === 1;
      const eligibleSeats = eligible.map(({ index }) => index);
      const previousPot = this.handPots[this.handPots.length - 1];
      const merged = !refund && previousPot && !previousPot.refund && previousPot.eligible.join(',') === eligibleSeats.join(',');
      // A folded stack can introduce another level of the same pot. Split its
      // combined amount once so a seat cannot collect repeated odd chips.
      const total = segment + (merged ? previousPot.amount : 0);
      const share = Math.floor(total / orderedWinners.length);
      const remainder = total % orderedWinners.length;

      const payouts: Record<number, number> = {};
      for (const [position, winnerIndex] of orderedWinners.entries()) {
        const payout = share + (position < remainder ? 1 : 0) - (merged ? previousPot.payouts[winnerIndex] : 0);
        payouts[winnerIndex] = payout;
        this.players[winnerIndex].chips += payout;
        this.players[winnerIndex].wonThisHand += payout;
      }

      const loserHands = eligible.filter(({ index }) => !orderedWinners.includes(index))
        .map(({ index }) => this.showdownHands.get(index)!).sort((a, b) => this.compareHands(b, a));
      const explanation = refund
        ? { en: 'Uncalled chips returned', zh: '退回未被跟注的筹码' }
        : orderedWinners.length > 1
          ? explainComparison(bestHand, bestHand)
          : loserHands[0]
            ? explainComparison(bestHand, loserHands[0])
            : { en: 'Only eligible hand', zh: '唯一有资格赢取此底池的手牌' };
      if (merged) {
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
        player.lastAction = { en: `Won ${chipText(player.wonThisHand)}`, zh: `赢得 ${chipText(player.wonThisHand)}` };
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
      for (const emit of fx.explosion(this.seatLayout[0]?.x ?? this.width / 2, this.seatLayout[0]?.y ?? this.height * 0.7, [palette.red, palette.amber])) {
        if (!this.isDarkTheme()) emit.blend = 'source-over';
        this.particles.emit(emit);
      }
    }

    this.submitScoreOnce(this.score);
  }

  private shouldEndTournament(): boolean {
    const human = this.players[0];
    const opponentsAlive = this.players.slice(1).some((player) => player.chips > 0);
    return human.chips <= 0 || this.completedHands >= this.settings.hands || !opponentsAlive;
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
    player.lastAction = { en: `${label} ${chipText(posted)}`, zh: `${labelZh} ${chipText(posted)}` };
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

  private canIncreaseBet(player: Player): boolean {
    return !player.reopenBlocked && this.players.some(other =>
      other !== player && !other.folded && !other.out && !other.allIn);
  }

  private canAllIn(player: Player): boolean {
    return player.chips > 0 && (player.chips + player.bet <= this.currentBet || this.canIncreaseBet(player));
  }

  private getRaiseBounds(player: Player): { canRaise: boolean; min: number; max: number } {
    const maxTotal = player.bet + player.chips;
    if (!this.canIncreaseBet(player) || maxTotal <= this.currentBet) {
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

  private actingCount() {
    return this.players.filter(p => !p.folded && !p.out && !p.allIn).length;
  }

  private isBettingRoundComplete(): boolean {
    const contenders = this.getContendingPlayers();
    if (contenders.length <= 1) return true;

    const canBet = this.actingCount() > 1;
    return !this.players.some((player) =>
      !player.folded &&
      !player.out &&
      !player.allIn &&
      ((canBet && !player.acted) || player.bet < this.currentBet),
    );
  }

  private getContendingPlayers(): number[] {
    return this.players
      .map((player, index) => ({ player, index }))
      .filter(({ player }) => !player.folded && !player.out)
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
      if (!player.folded && !player.out && !player.allIn) {
        return index;
      }
    }
    return null;
  }

  private actionOrder(index: number) {
    return this.distanceFromDealer(index) || this.players.length;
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

  private createDeck = dealPack;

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
    weight: number | 'display' = 440,
  ) {
    ctx.font = tableFont(size, weight);
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  private drawHeader(ctx: CanvasRenderingContext2D, theme: PokerPalette, zh: boolean, l: PokerLayout) {
    const hand = Math.max(1, Math.min(this.settings.hands, this.completedHands + (this.state === 'playing' ? 1 : 0)));
    const size = l.wide ? Math.max(14, Math.min(21, l.width / 85)) : l.width < 380 ? 12 : l.compact ? 13 : 14;
    const y = l.top + Math.round((l.table.y - l.top) * 0.36 + size * 0.32);
    const cx = l.left + l.width / 2;
    const handText = zh ? `第 ${hand} / ${this.settings.hands} 局` : `Hand ${hand} / ${this.settings.hands}`;
    const blindText = zh ? `盲注 ${SMALL_BLIND} / ${BIG_BLIND}` : `Blinds ${SMALL_BLIND} / ${BIG_BLIND}`;
    const stage = this.getStreetLabel(zh);
    const offset = Math.min(l.width * 0.215, size * (l.wide ? 6.8 : 4.6));
    const gap = Math.min(size * 0.9, l.width * 0.02);
    this.text(ctx, handText, cx - offset, y, size, theme.muted, 'right');
    this.text(ctx, blindText, cx + offset, y, size, theme.muted, 'left');
    const stageSize = l.compact ? size : Math.round(size * 1.17);
    ctx.save();
    ctx.letterSpacing = `${stageSize * (zh ? 0.12 : 0.025)}px`;
    this.text(ctx, stage, cx, y + Math.round((stageSize - size) * 0.35), stageSize,
      theme.primary, 'center', stageSize >= 16 ? 'display' : 570);
    const half = ctx.measureText(stage).width / 2;
    ctx.restore();
    ctx.fillStyle = theme.border;
    for (const side of [-1, 1]) {
      const rule = offset - half - gap * 2;
      if (rule > 0) ctx.fillRect(cx + side * (half + gap), y - Math.round(size * 0.37), side * rule, 1);
    }
  }

  private drawCommunity(ctx: CanvasRenderingContext2D, theme: PokerPalette, zh: boolean, l: PokerLayout) {
    const { x, y, w, h } = l.board;
    const cx = x + w / 2;
    const pulse = this.reducedMotion.matches ? 0 : this.motion.potPulse();
    const realPotCount = this.handPots.filter(p => !p.refund).length;
    this.renderer.drawPotDisplay(ctx, l.potAnchor, this.getPotSize(), realPotCount, zh, l.potHeight, pulse);

    const gap = boardGap(h);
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
    for (const player of this.players) {
      if (player.bet <= 0 || player.out) continue;
      const anchor = l.betAnchors[player.seat];
      if (!anchor) continue;
      this.renderer.drawStreetBet(ctx, anchor, player.bet, theme, l.width < 1100);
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
    const highlighting = this.highlightedSeat !== null && (this.reducedMotion.matches || this.motion.highlightReady());
    const ch = l.opponentCardHeight;
    for (const player of this.players.slice(1)) {
      const { seat: index, persona } = player;
      if (!persona) continue;
      const seat = l.opponents[index - 1];
      const { plaque, cards } = seat;
      const active = this.currentPlayerIndex === index && this.state === 'playing';
      const dim = player.folded || player.out;
      const selected = this.highlightedSeat === index;
      const revealed = this.revealHole(player);
      const name = zh ? player.nameZh : player.name;
      const net = player.wonThisHand - player.committed;
      const delta = this.state !== 'playing' && player.committed > 0 ? ` ${this.signed(net)}` : '';
      const many = this.players.length > 4;
      const role = [this.dealerIndex === index ? 'D' : '', this.smallBlindIndex === index ? 'SB' : '',
        this.bigBlindIndex === index ? 'BB' : ''].filter(Boolean).join('/');
      const roleLabel = many && !l.wide && role ? role + ' ' : '';
      const label = `${roleLabel}${active ? '› ' : selected ? '✓ ' : ''}${name}${delta}`;
      const status = this.playerStatus(player, zh);
      // On wide tables the chips already show the amount, and the puck marks the blind.
      const blindPosted = l.betAnchors[index] && this.state === 'playing' && this.stage === 'preflop' && player.bet > 0 &&
        !player.acted && !player.allIn && !dim && (index === this.smallBlindIndex || index === this.bigBlindIndex);
      const street = many && this.state === 'playing' && player.bet > 0 && !dim
        ? (player.allIn ? (zh ? '全下 ' : 'All-in ') : (zh ? '下注 ' : 'Bet ')) + chipText(player.bet)
        : blindPosted ? '' : status;

      this.renderer.drawSeat(ctx, plaque, persona, label, player.chips, active, selected, dim,
        this.reducedMotion.matches ? 1 : this.motion.turnProgress(), seat.inlineStatus ? street : '');
      for (let i = 0; i < player.hole.length; i++) {
        const card = player.hole[i];
        const isBest = selected && this.highlighted(card);
        const gap = revealed ? ch * 0.05 : -ch * 0.15;
        this.drawAnimatedCard(ctx, cards.x + (i - 1) * ch * 0.71 + (i - 0.5) * gap, cards.y,
          ch * 0.71, ch, card, revealed, theme, dim || (highlighting && revealed && !isBest),
          `hole:${index}:${i}`, revealed, player.folded ? index : undefined, isBest, l.deckAnchor,
          revealed ? 0 : (i - 0.5) * 0.23);
      }
      if (street && !seat.inlineStatus) {
        const size = l.wide ? Math.min(22, Math.max(13, ch * 0.17)) : Math.min(16, Math.max(11, ch * 0.22));
        const badgeX = (l.compact && !many) || (l.wide && many) ? plaque.x + plaque.w / 2 : seat.x;
        this.renderer.drawPill(ctx, badgeX, seat.badgeY, street, this.actionBadgeTone(player, theme),
          size, (l.wide && many ? plaque.w : seat.width) - 4, selected ? '#f0cb72' : undefined);
      }

      const markerSize = l.wide ? Math.min(40, Math.max(22, ch * 0.36)) : Math.min(26, Math.max(17, ch * 0.39));
      // Two markers can belong to one player heads-up. Keep them off the card indices.
      const outsideLeft = many && cards.x > plaque.x;
      const markerX = many ? plaque.x + (outsideLeft ? markerSize * 0.33 : plaque.w + markerSize * 0.28) : l.wide
        ? cards.x > plaque.x + plaque.w ? seat.x + seat.width / 2 + markerSize * 0.81 : plaque.x + plaque.w
        : l.compact ? plaque.x + markerSize * 0.14 : seat.x + ch * 0.76 + markerSize / 2;
      const markerY = l.wide ? plaque.y + plaque.h * (outsideLeft ? 0.89 : 0.5) : l.compact
        ? plaque.y + plaque.h * 0.62 : cards.y + ch / 2;
      if (!many || l.wide) {
        const maxX = this.width - (this.viewport?.safeArea.right ?? 0) - markerSize * 0.59 - 1;
        this.drawSeatMarkers(ctx, index, Math.min(markerX, maxX), markerY, markerSize);
      }
      this.seatLayout[index] = { x: cards.x, y: cards.y + ch / 2 };
    }
    this.drawHuman(ctx, theme, zh, l, highlighting);
  }

  private drawHuman(ctx: CanvasRenderingContext2D, theme: PokerPalette, zh: boolean, l: PokerLayout, highlighting: boolean) {
    const human = this.players[0];
    const { x, y, w, h } = l.human;
    const cx = x + w / 2;
    const cy = y + h * 0.48;
    const selected = this.highlightedSeat === 0;
    const balance = zh ? '你的筹码' : 'Your stack';
    const showHand = this.prefs.handHint && !human.folded && this.cardsRevealed();
    const caption = this.state === 'playing'
      ? showHand ? describeLiveHand(human.hole, this.community, zh) : this.playerStatus(human, zh)
      : `${zh ? '净收益' : 'Net'} ${this.signed(human.wonThisHand - human.committed)}`;
    const playing = this.state === 'playing';
    const color = selected ? '#ffe2a8' : theme.textOnFelt;
    const cardGap = h * 0.045;
    const cw = h * 0.71;
    const pairW = 2 * cw + cardGap;
    const cardsX = l.splitHand ? cx - pairW / 2 : x;
    const marker = Math.min(l.splitHand ? 44 : 25, Math.max(18, h * 0.23));
    if (l.splitHand) {
      const wing = (w - pairW) / 2;
      const size = Math.max(13, Math.min(23, h * 0.095));
      const amountX = x + wing * 0.51;
      const infoX = x + w - wing * 0.51;
      const title = !playing ? (zh ? '本局结算' : 'This hand')
        : showHand ? (zh ? '当前牌型' : 'Your hand') : (zh ? '本轮行动' : 'Your action');
      ctx.save();
      ctx.letterSpacing = `${size * (zh ? 0.08 : 0.025)}px`;
      this.text(ctx, balance, amountX, cy - h * 0.09, size, theme.mutedOnFelt);
      this.text(ctx, title, infoX, cy - h * 0.09, size, theme.mutedOnFelt);
      ctx.restore();
      this.renderer.fitText(ctx, chipText(human.chips), amountX, cy + h * 0.172, h * 0.24, '#ffebc5', wing - 18, 'display');
      this.renderer.fitText(ctx, caption || '—', infoX, cy + h * 0.14, Math.max(17, h * 0.163), color, wing - 22,
        playing && showHand ? 'display' : 530);
      this.drawSeatMarkers(ctx, 0, x, cy, marker);
    } else {
      const infoX = x + pairW + Math.min(10, h * 0.08);
      const infoW = w - (infoX - x);
      const mid = infoX + infoW / 2;
      const size = Math.min(16, Math.max(11, h * 0.143));
      this.renderer.fitText(ctx, balance, mid, y + h * 0.204, size, theme.mutedOnFelt, infoW - 8, 440);
      this.renderer.fitText(ctx, chipText(human.chips), mid, y + h * 0.558, Math.min(37, h * 0.335), '#ffebc5', infoW - 8, 'display');
      const divider = caption.lastIndexOf(' · ');
      if (divider > 0 && h >= 85 && caption.length * size * 0.59 > infoW - 6) {
        this.renderer.fitText(ctx, caption.slice(0, divider), mid, y + h * 0.78, size * 0.9, color, infoW - 8);
        this.renderer.fitText(ctx, caption.slice(divider + 3), mid, y + h * 0.93, size * 0.9, color, infoW - 8);
      } else {
        // Clear the comma in a five-digit stack even if the cards are only 45px tall.
        this.renderer.fitText(ctx, caption, mid, y + h * (h < 70 ? 0.875 : 0.81), size, color, infoW - 8);
      }
      this.drawSeatMarkers(ctx, 0, x - marker * 0.68, cy, marker);
    }

    for (let i = 0; i < human.hole.length; i++) {
      const card = human.hole[i];
      const best = selected && this.highlighted(card);
      this.drawAnimatedCard(ctx, cardsX + i * (cw + cardGap), y, cw, h, card, !human.folded,
        theme, human.folded || human.out || (highlighting && !best), `hole:0:${i}`, false,
        human.folded ? 0 : undefined, best, l.deckAnchor, (i - 0.5) * 0.11);
    }
    this.seatLayout[0] = { x: cardsX + pairW / 2, y: cy };
  }

  private playerStatus(player: Player, zh: boolean): string {
    const hand = this.showdownHands.get(player.seat);
    if (player.wonThisHand > 0) return hand ? (zh ? hand.labelZh : hand.label) : (zh ? '赢得底池' : 'Won pot');
    if (player.out) return zh ? '出局' : 'Out';
    if (player.folded) return zh ? '已弃牌' : 'Folded';
    if (hand) return zh ? hand.labelZh : hand.label;
    if (player.allIn && !player.lastAction) return zh ? '全下' : 'All-in';
    if (player.bet > 0 && !player.lastAction) return zh ? `下注 ${chipText(player.bet)}` : `Bet ${chipText(player.bet)}`;
    const last = player.lastAction;
    return last ? (zh ? last.zh : last.en) : '';
  }

  private drawSeatMarkers(ctx: CanvasRenderingContext2D, index: number, x: number, y: number, size: number) {
    const markers: ('D' | 'SB' | 'BB')[] = [];
    if (index === this.dealerIndex) markers.push('D');
    if (index === this.smallBlindIndex) markers.push('SB');
    if (index === this.bigBlindIndex) markers.push('BB');
    const step = size + 2;
    markers.forEach((marker, i) => {
      const my = y + (i - (markers.length - 1) / 2) * step;
      if (marker === 'D') {
        this.renderer.drawDealerButton(ctx, x, my, size * 1.14);
      } else {
        this.renderer.drawBlindChip(ctx, x, my, marker, size);
      }
    });
  }

  private callPrice() {
    const player = this.players[0];
    const amount = Math.min(Math.max(0, this.currentBet - player.bet), player.chips);
    const odds = amount ? Math.round(100 * amount / (this.getPotSize() + amount)) : 0;
    return { amount, odds };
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
        ? `确认投入剩余 ${chipText(this.players[0].chips)} 筹码？`
        : `Commit your remaining ${chipText(this.players[0].chips)} chips?`;
    }
    if (this.isHumanTurn()) {
      const { amount: toCall, odds } = this.callPrice();
      if (toCall > 0) {
        return zh
          ? `轮到你 · 跟注 ${chipText(toCall)} · 底池赔率 ${odds}%`
          : `Your turn · Call ${chipText(toCall)} · ${odds}% pot odds`;
      }
      return zh ? '轮到你 · 可过牌或下注' : 'Your turn · Check or bet';
    }
    if (this.currentPlayerIndex !== null) {
      const player = this.players[this.currentPlayerIndex];
      return zh ? `${player.nameZh} 正在思考…` : `${player.name} is thinking…`;
    }
    return zh ? '正在发牌…' : 'Dealing…';
  }

  private canSizeBet() {
    return this.isHumanTurn() && !this.pendingAllIn && this.getRaiseBounds(this.players[0]).canRaise;
  }

  private cardsRevealed() {
    return this.players[0].hole.length === 2 &&
      this.motion.card('hole:0:0') === 1 && this.motion.card('hole:0:1') === 1 &&
      this.community.every((_, i) => this.motion.card(`board:${i}`) === 1);
  }

  private showOdds() {
    const hero = this.players[0];
    return this.prefs.handHint && this.state === 'playing' && !hero.folded && !hero.out;
  }

  private oddsWidth(l: PokerLayout) {
    if (!this.showOdds() || this.pendingAllIn || (!l.sizing && this.sizingPopoverOpen)) return 0;
    return l.status.w < 330 ? 118 : l.status.w < 400 ? 128 : 154;
  }

  // Use only the human's visible cards and public information. The actual
  // pack and the opponents' cards never enter the calculator.
  private oddsInput() {
    if (!this.showOdds() || !this.cardsRevealed()) return null;
    const opponents = this.players.reduce((n, p) => n + Number(!p.isHuman && !p.folded && !p.out), 0);
    return opponents > 0 ? { hole: this.players[0].hole, board: this.community, opponents } : null;
  }

  private syncOdds(l: PokerLayout, theme: PokerPalette, zh: boolean, width: number) {
    this.odds ??= new PokerOddsView(this.canvas, () => {
      if (this.presentationPaused || this.picker?.open || this.odds?.open) return;
      this.odds?.show(this.getStreetLabel(this.isZh()), this.getTheme());
      if (this.odds?.open) {
        this.audio.setPaused(true);
        this.renderFrame();
      }
    }, () => {
      this.odds?.close();
      this.audio.setPaused(this.presentationPaused);
      this.canvas.focus({ preventScroll: true });
      this.renderFrame();
    });
    const hidden = this.presentationPaused || this.picker?.open;
    this.odds.sync(this.oddsInput(), zh, theme.dark, l.status.x, l.statusY - 22, hidden ? 0 : width);
  }

  private drawStatusBar(ctx: CanvasRenderingContext2D, theme: PokerPalette, zh: boolean, l: PokerLayout, oddsWidth: number) {
    if (this.detailsOpen) return;
    const sizing = this.canSizeBet();
    const adjust = !l.sizing && sizing;
    if (adjust && this.sizingPopoverOpen) return;
    const inline = l.wide && sizing;
    const color = this.pendingAllIn ? (theme.dark ? '#ffacb0' : '#a01727')
      : this.state !== 'playing' ? (theme.dark ? '#efcf8b' : '#734605')
      : this.isHumanTurn() ? theme.primary : theme.text;
    const offset = oddsWidth ? oddsWidth + (l.status.w >= 400 ? 18 : 8) : 0;
    const x = l.dock.x + offset;
    const w = (inline ? l.status.w : l.dock.w) - (adjust ? 56 : 0) - offset;
    const size = l.wide ? Math.max(15, Math.min(25, l.width * 0.0135)) : w < 340 ? 13 : 15;
    const settled = this.state === 'betweenHands' && l.columns === 2;
    const waiting = !l.wide && l.sizing && !sizing;
    const y = waiting && !settled && !oddsWidth ? (l.status.y + l.dock.y) / 2 : l.statusY;
    if (sizing) {
      // The native controls already name the legal actions and their prices.
      // Keep the full announcement in the live region for assistive technology.
      const { amount: call, odds } = this.callPrice();
      const turn = zh ? '轮到你' : 'Your turn';
      const hint = call ? (zh ? `底池赔率 ${odds}%` : `${odds}% pot odds`) : '';
      ctx.font = tableFont(size);
      const hintW = hint ? ctx.measureText(hint).width + size * 1.3 : 0;
      const turnW = ctx.measureText(turn).width;
      if (hint && turnW + hintW + size > w) {
        this.text(ctx, turn, x + w / 2, y - 3, 13, theme.text, 'center', 535);
        this.text(ctx, hint, x + w / 2, y + 14, 12, theme.muted);
        return;
      }
      const start = x + (inline ? size * 0.9 : (w - turnW - hintW + size) / 2);
      ctx.beginPath();
      ctx.arc(start - size * 0.74, y, size * 0.19, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      this.text(ctx, turn, start, y + size * 0.35, size, theme.text, 'left', 500);
      if (hint) this.text(ctx, hint, start + turnW + size * 1.3, y + size * 0.35, size, theme.muted, 'left');
    } else {
      this.renderer.fitText(ctx, this.status(zh), x + w / 2, y + size * 0.35, size, color, w - 4);
    }
    if (settled) {
      // The second row vacated by betting controls can show the settlement
      // without moving the board or opening the detailed pot breakdown.
      const human = this.players[0];
      const rowY = (l.status.y + l.status.h + l.dock.y + l.dock.h - l.buttonHeight) / 2;
      const label = zh ? ['投入', '收回'] : ['Committed', 'Returned'];
      [human.committed, human.wonThisHand].forEach((amount, i) => {
        const cx = l.dock.x + l.dock.w * (0.25 + i * 0.5);
        this.text(ctx, label[i], cx, rowY - 3, 13, theme.muted, 'center', 500);
        this.text(ctx, chipText(amount), cx, rowY + 20, 20, theme.text, 'center', 700);
      });
    }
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
      { id: 'three-quarter', label: zh ? '¾ 池' : '¾ Pot', value: threeQuarter, enabled: threeQuarter > halfPot && threeQuarter < fullPot && threeQuarter <= bounds.max },
      { id: 'pot', label: zh ? '满池' : 'Pot', value: fullPot, enabled: fullPot > bounds.min && fullPot <= bounds.max },
    ].filter((preset, idx, list) =>
      // Hide redundant presets on very narrow screens or when values collapse into one another.
      (preset.id !== 'three-quarter' || l.width >= 420) &&
      (idx === 0 || preset.value !== list[idx - 1].value),
    );

    const rect = l.sizing ?? {
      x: l.dock.x,
      y: l.dock.y - 44,
      w: l.dock.w - 56,
      h: 44,
    };

    return {
      x: rect.x,
      y: rect.y,
      width: rect.w,
      height: rect.h,
      min: bounds.min,
      max: bounds.max,
      step: bounds.min % 5 === 0 && bounds.max % 5 === 0 ? 5 : 1,
      value,
      label: zh ? '加注金额' : 'Raise amount',
      valueText: zh ? `加注到 ${chipText(value)}` : `Raise to ${chipText(value)}`,
      presets,
      floating: !l.sizing,
    };
  }

  private syncActions(l: PokerLayout, zh: boolean) {
    this.actions ??= new PokerActions(
      this.canvas,
      id => this.activateAction(id),
      amount => this.setCustomRaiseSize(amount, false),
      () => {
        if (this.presentationPaused || this.odds?.open || this.layout().sizing || !this.canSizeBet()) return;
        this.sizingPopoverOpen = !this.sizingPopoverOpen;
        this.renderFrame();
      },
    );
    this.picker ??= new PokerTablePicker(this.canvas, () => this.openSettings(), next => this.exitSettings(next));
    this.picker.sync(this.settings, zh, this.isDarkTheme(), this.presentationPaused, this.viewport?.safeArea);
    this.actions.sync({
      actions: this.getActions(),
      x: l.dock.x,
      y: this.state === 'playing' ? l.dock.y : l.dock.y + l.dock.h - l.buttonHeight,
      width: l.dock.w,
      top: l.top,
      buttonHeight: l.buttonHeight,
      adjustLabel: !l.sizing && this.canSizeBet()
        ? this.sizingPopoverOpen ? (zh ? '收起调注' : 'Hide bet sizing') : (zh ? '调节下注金额' : 'Adjust bet size')
        : undefined,
      columns: this.state === 'playing' ? l.columns : 2,
      dark: this.isDarkTheme(),
      hidden: this.presentationPaused || this.picker.open || this.odds?.open === true,
      status: this.status(zh),
      details: this.detailsOpen && this.state !== 'playing' ? this.resultDetails(zh) : undefined,
      sizing: this.buildSizingOptions(l, zh),
    });
  }

  private activateAction(id: PokerActionId) {
    if (this.presentationPaused || this.picker?.open || this.odds?.open) return;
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
        { id: 'call', label: toCall === 0 ? (zh ? '过牌' : 'Check') : `${zh ? '跟注' : 'Call'} ${chipText(toCall)}`, enabled: false, tone: 'call' },
        { id: 'raise', label: zh ? '加注' : 'Raise', enabled: false, tone: 'raise' },
        { id: 'all-in', label: zh ? `确认全下 ${chipText(human.chips)}` : `Confirm ${chipText(human.chips)}`, enabled: true, primary: true, tone: 'confirm-allin' },
      ];
    }
    return [
      { id: 'fold', label: zh ? '弃牌' : 'Fold', enabled: canAct, tone: 'fold' },
      { id: 'call', label: toCall === 0 ? (zh ? '过牌' : 'Check') : `${zh ? '跟注' : 'Call'} ${chipText(toCall)}`, enabled: canAct, primary: true, tone: 'call' },
      {
        id: 'raise',
        label: canRaise
          ? (this.currentBet === 0 ? `${zh ? '下注' : 'Bet'} ${chipText(raiseTarget)}` : `${zh ? '加到' : 'Raise to'} ${chipText(raiseTarget)}`)
          : (zh ? '加注' : 'Raise'),
        enabled: canAct && canRaise,
        tone: 'raise',
      },
      { id: 'all-in', label: zh ? '全下' : 'All-in', enabled: canAct && this.canAllIn(human), tone: 'all-in' },
    ];
  }

  private drawOverlay(ctx: CanvasRenderingContext2D, _theme: PokerPalette, zh: boolean) {
    this.drawResultOverlay(ctx, {
      title: zh ? '牌局结束' : 'Tournament complete',
      tone: this.players[0].chips > 0 ? 'success' : 'danger',
      details: [`${zh ? '筹码' : 'Chips'} ${chipText(this.score)}`, `${zh ? '完成局数' : 'Hands'} ${this.completedHands}/${this.settings.hands}`],
      hint: zh ? '点击、空格或回车重新开始' : 'Click, Space or Enter to play again',
    });
  }

  private signed(amount: number) { return amount > 0 ? `+${chipText(amount)}` : amount < 0 ? `−${chipText(Math.abs(amount))}` : '0'; }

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
      ? `你的投入 ${chipText(human.committed)} · 收回 ${chipText(human.wonThisHand)} · 净收益 ${this.signed(human.wonThisHand - human.committed)}`
      : `You committed ${chipText(human.committed)} · Returned ${chipText(human.wonThisHand)} · Net ${this.signed(human.wonThisHand - human.committed)}`];
    if (hand?.bestFive) {
      rows.push(`${zh ? '高亮最佳五张' : 'Highlighted best five'}: ${hand.bestFive.map(card => `${rankLabel(card.rank)}${suitSymbol(card.suit)}`).join(' ')}`);
    }
    this.handPots.forEach((pot, i) => {
      const label = pot.refund ? (zh ? '退回' : 'Return') : i === 0 ? (zh ? '主池' : 'Main pot') : (zh ? `边池 ${i}` : `Side pot ${i}`);
      const names = pot.winners.map(index => `${zh ? this.players[index].nameZh : this.players[index].name} ${chipText(pot.payouts[index])}`).join(' / ');
      rows.push(`${label} ${chipText(pot.amount)} → ${names}. ${zh ? pot.explanation.zh : pot.explanation.en}`);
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
    rotation = 0,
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
    if (rotation && !reduce) {
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate(rotation);
      ctx.translate(-x - w / 2, -y - h / 2);
    }
    if (flip && progress < 1) {
      ctx.translate(x + w / 2, 0);
      ctx.scale(Math.max(0.03, Math.abs(1 - progress * 2)), 1);
      ctx.translate(-x - w / 2, 0);
    }
    this.drawCard(ctx, x, y, w, h, card, faceUp && (!flip || progress >= 0.5), theme, dim && foldedSeat === undefined);
    if (foldedSeat !== undefined) {
      // Face down from the first folded frame: even the transition cannot leak ranks.
      ctx.globalAlpha *= 0.61 * fold;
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
