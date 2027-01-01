import { openCourtyard } from './villaCourtyardArrival.js';
import { installVillaMenu } from './villaMenu.js';
import { mountGame } from '@carrick/game-page';
import meta from '../game.json';
import { loadVillaType } from './villaTypography.js';
import './villaTypography.css';

// Fetch in parallel. The scene download doesn't spend the font wait budget.
// A slow or unavailable font file must never hold the opening screen indefinitely.
const base = import.meta.env.BASE_URL;
const fonts = loadVillaType(base);
const courtyard = openCourtyard(base, location.origin);
const game = await import('./index.js');
let timer: number | undefined;
const limit = new Promise<void>(resolve => { timer = window.setTimeout(resolve, 1500); });
await Promise.race([fonts, limit]);
window.clearTimeout(timer);
await game.enterVilla(base, courtyard, take => {
  mountGame(meta, { ...game, create: host => new game.VillaGame(host, courtyard, take) }, base);
  installVillaMenu();
});
