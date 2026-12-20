/* Animation factories receive the already-settled award and per-instance host. */
import type { GachaSfx } from './gachaAudio.js';
import type { GachaRoll } from './gachaData.js';
import { createCsgoStripMode } from './gachaModeCsgo.js';

export interface GachaOpenContext {
  width: number;
  height: number;
  dark: boolean;
  zh: boolean;
  sfx: GachaSfx;
  roll: GachaRoll;
  factor?: number;
  assetUrl?: (relativePath: string) => string;
}

export interface GachaOpenMode {
  readonly id: string;
  /**
   * Advance the animation by dt seconds. Returns true once the mode is
   * finished. The winning item is always settled on screen in the final
   * frame before this returns true. Animations run to completion on
   * their own — there is no user-initiated stopping.
   */
  update(dt: number): boolean;
  resize(width: number, height: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
}

export interface GachaOpenModeFactory {
  readonly name: string;
  readonly nameZh: string;
  create(ctx: GachaOpenContext): GachaOpenMode;
}


export const OPENING_MODES: GachaOpenModeFactory[] = [
  createCsgoStripMode,
];

export function createOpeningMode(index: number, ctx: GachaOpenContext): GachaOpenMode {
  const factory = OPENING_MODES[((index % OPENING_MODES.length) + OPENING_MODES.length) % OPENING_MODES.length];
  return factory.create(ctx);
}

export function openingModeCount(): number {
  return OPENING_MODES.length;
}

/** Label for a mode index; safe for any integer (wraps around). */
export function openingModeLabel(index: number): { name: string; nameZh: string } {
  const factory = OPENING_MODES[((index % OPENING_MODES.length) + OPENING_MODES.length) % OPENING_MODES.length];
  return { name: factory.name, nameZh: factory.nameZh };
}
