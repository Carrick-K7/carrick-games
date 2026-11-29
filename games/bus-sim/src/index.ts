import { BusGame } from './game.js';
import type { GameHost } from '@carrick/game-sdk/game';
import packageJson from '../package.json';

export { BusGame } from './game.js';

export const apiVersion = 1 as const;
export const id = 'bus-sim';
export const version = packageJson.version;

export function create(host: GameHost) {
  return new BusGame(host);
}
