import { mountGame } from '@carrick/game-page';
import meta from '../game.json';
import * as game from './index.js';

mountGame(meta, game, import.meta.env.BASE_URL);
