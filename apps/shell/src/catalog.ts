import { GAME_GROUPS, parseCatalog, type GameRelease } from '@carrick/game-sdk/catalog';
import { prepareCardItem, type PreparedCardItem } from './ui/catalog-presentation.js';
export { GAME_GROUPS };
export type { GameCtor, GameInstance, GameModule } from '@carrick/game-sdk/catalog';
export type GameMeta = GameRelease;

export interface CatalogIndexEntry extends PreparedCardItem {
  readonly game: GameRelease;
  readonly group: string;
  readonly searchHaystack: string;
}

interface BootCatalogFetch {
  timer: number;
  promise: Promise<{ ok: true; response: Response } | { ok: false; error: unknown }>;
}

const KNOWN_GROUPS = new Set(GAME_GROUPS.map(group => group.id));

/** The only browser registry is fetched data. No game implementation is imported here. */
export let GAMES: GameRelease[] = [];
export let GAME_GROUP_MAP: Record<string, string> = {};
export let GAME_LIST_ORDER: string[] = [];
export let GAME_LIST_ORDER_INDEX = new Map<string, number>();
export let GAME_BY_ID = new Map<string, GameRelease>();
export let GAME_INDEX: CatalogIndexEntry[] = [];
export let CATALOG_REVISION = 0;

let pending: Promise<void> | undefined;
let lastCatalogRaw = '';
let lastEntriesFingerprint = '';

export function getGameById(id: string | null | undefined): GameRelease | undefined {
  return id ? GAME_BY_ID.get(id) : undefined;
}

function consumeBootFetch(): BootCatalogFetch | undefined {
  const holder = window as unknown as { __CARRICK_BOOT_CATALOG__?: BootCatalogFetch };
  const boot = holder.__CARRICK_BOOT_CATALOG__;
  if (boot) delete holder.__CARRICK_BOOT_CATALOG__;
  return boot;
}

export function refreshCatalog(): Promise<void> {
  if (pending) return pending;
  pending = (async () => {
    const boot = consumeBootFetch();
    let response: Response;
    if (boot) {
      try {
        const settled = await boot.promise;
        if (!settled.ok) throw settled.error;
        response = settled.response;
      } finally {
        if (boot.timer) window.clearTimeout(boot.timer);
      }
    } else {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15_000);
      try {
        const init = {
          cache: 'no-cache',
          credentials: 'same-origin',
          priority: 'high',
          signal: controller.signal,
        } as RequestInit;
        response = await fetch('/games/index.json', init);
      } finally {
        window.clearTimeout(timeout);
      }
    }
    if (!response.ok) throw new Error(`Game catalog unavailable (${response.status})`);
    const raw = await response.text();
    if (raw === lastCatalogRaw && GAMES.length > 0) return;
    const { catalog, rejected } = parseCatalog(JSON.parse(raw), window.location.origin);
    if (rejected.length) console.warn('Ignored invalid game releases:', rejected);
    if (!catalog.games.length && rejected.length) throw new Error('No compatible games in the catalog');
    const nextGames = catalog.games
      .map(game => ({ ...game, group: KNOWN_GROUPS.has(game.group) ? game.group : 'other' }))
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    lastCatalogRaw = raw;
    if (GAMES.length > 0) {
      if (!lastEntriesFingerprint) lastEntriesFingerprint = JSON.stringify(GAMES);
      const fingerprint = JSON.stringify(nextGames);
      if (fingerprint === lastEntriesFingerprint) return;
      lastEntriesFingerprint = fingerprint;
    } else {
      lastEntriesFingerprint = '';
    }
    GAMES = nextGames;
    const groupMap: Record<string, string> = {};
    const orderList: string[] = [];
    const orderIndex = new Map<string, number>();
    const byId = new Map<string, GameRelease>();
    const index: CatalogIndexEntry[] = new Array(nextGames.length);
    for (let i = 0; i < nextGames.length; i++) {
      const game = nextGames[i]!;
      groupMap[game.id] = game.group;
      orderList.push(game.id);
      orderIndex.set(game.id, i);
      byId.set(game.id, game);
      const prepared = prepareCardItem(game);
      index[i] = {
        ...prepared,
        game,
        group: game.group,
        searchHaystack: `${game.name}\0${game.nameZh}\0${game.desc}\0${game.descZh}`.toLowerCase(),
      };
    }
    GAME_GROUP_MAP = groupMap;
    GAME_LIST_ORDER = orderList;
    GAME_LIST_ORDER_INDEX = orderIndex;
    GAME_BY_ID = byId;
    GAME_INDEX = index;
    CATALOG_REVISION++;
  })().finally(() => { pending = undefined; });
  return pending;
}
