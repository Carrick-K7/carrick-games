// Modified 2026-10-31 for Carrick RA2-only integration; see third-party/ra2vm/MODIFICATIONS.md.
import type { BattleResult } from './controlContracts';

/** Serializable game control contract shared by main-thread and Worker execution. */
export interface GameControl {
  request(method: string, params: unknown): unknown;
  /** Retained native local-player result, readable after battlefield teardown. */
  battleResult?(): BattleResult | null;
  dispose(): void;
}
