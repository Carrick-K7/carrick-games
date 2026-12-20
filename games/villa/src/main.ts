import { mountGame } from '@carrick/game-page';
import meta from '../game.json';
import * as game from './index.js';
import { prepareVillaType } from './villaTypography.js';
import './villaTypography.css';

await prepareVillaType();
mountGame(meta, game, import.meta.env.BASE_URL);
