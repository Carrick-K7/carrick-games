import type { GameHost } from '@carrick/game-sdk/game';
import { LOCAL_INPUT_PREPARATION_PROTOCOL, type LocalInputPreparationDeclaration } from '@carrick/lifecycle';
import packageJson from '../package.json';
import { NativeGame } from './nativeGame.js';

export const id = 'red-homestead';
export const version = packageJson.version;
export const apiVersion = 1 as const;
export const localInputPreparation = Object.freeze({
  protocol: LOCAL_INPUT_PREPARATION_PROTOCOL, version: 1, kind: 'files',
} as const satisfies LocalInputPreparationDeclaration);
export function create(host: GameHost) { return new NativeGame(host); }
export { NativeGame };
