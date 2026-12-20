import { mountGame } from '@carrick/game-page';
import meta from '../game.json';
import * as game from './index.js';

mountGame(meta, game, import.meta.env.BASE_URL);

// This standalone game owns its navigation. Keep the shell's accessible help
// dialog and pause handling, without a second menu or a game picker.
for (const id of ['siteBrand', 'overflowBtn', 'overflowMenu']) {
  document.getElementById(id)?.remove();
}
