import type { GameHost } from '@carrick/game-sdk/game';
import packageJson from '../package.json';
import { Snooker } from './snooker.js';
import './snooker.css';

export const id = 'snooker';
export const apiVersion = 1 as const;
export const version = packageJson.version;
export function create(host: GameHost) {
  return new Snooker(host);
}
