import { mountGame } from '@carrick/game-page';
import meta from '../game.json';
import { prepareVillaType } from './villaTypography.js';
import './villaTypography.css';

// Load the scene alongside the typefaces. Duplicate preload links make
// WebKit request the same font a second time on a cold launch.
const [game] = await Promise.all([import('./index.js'), prepareVillaType()]);
mountGame(meta, game, import.meta.env.BASE_URL);
