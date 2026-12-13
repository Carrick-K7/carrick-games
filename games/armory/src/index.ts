import { ArmoryGame } from './armory.js';
import type { GameHost } from '@carrick/game-sdk/game';
import packageJson from '../package.json';

export { ArmoryGame } from './armory.js';

export const apiVersion = 1 as const;
export const id = 'armory';
export const version = packageJson.version;

export function create(host: GameHost) {
  return new ArmoryGame(host);
}
