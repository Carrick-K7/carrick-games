/** Public RA2/YR observation and result data, without VM implementation dependencies. */
// Extracted from .agents/skills/ra2-battle-control/scripts/contracts.ts at the pinned upstream revision.
// Modified 2026-10-31: retain only the pure BattleResult contract, not the AI/control runtime.
export interface BattleResult {
  sessionId: string;
  frame: number;
  player: number;
  outcome: 'victory' | 'defeat' | 'unknown';
  source: 'native-game-loop';
}
