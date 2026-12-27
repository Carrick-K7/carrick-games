import { teaLeaf, teaSteepSeconds } from './villaTeaCollection.js';

/** Ground-floor former study. +Z is south. The existing cushions keep their
 * original origins and collision identities; the southeast host's corner is
 * neither a cushion nor an exit. The east case fits the solid return ONLY. */
export const TEA_CABINET = { x: -13.37, z: -10.83, width: 3, depth: .48, height: 2.16, yaw: -Math.PI / 2 } as const;
export const TEA_TABLE = { x: -18.6, z: -15.8, width: 1.95, depth: 1.3, top: .444, trayTop: .486 } as const;
export const VILLA_TEA_ROOM_HOTSPOTS = [
  { id: 'tea-cabinet', name: 'Choose tea leaves', zh: '到茶柜选茶', x: -14.47, y: 0, z: TEA_CABINET.z, radius: 1.1 },
  { id: 'tea-service', name: 'Tea service', zh: '在茶席泡茶', x: -17.68, y: 0, z: -14.56, radius: 1.06 },
] as const;
export const VILLA_TEA_ROOM_ANCHORS = {
  'tea-cabinet': { x: TEA_CABINET.x - TEA_CABINET.depth / 2, y: 1.49, z: TEA_CABINET.z - .34 },
  'tea-service': { x: TEA_TABLE.x + .40, y: TEA_TABLE.trayTop + .15, z: TEA_TABLE.z + .17 },
} as const;
export type TeaRoomTarget = keyof typeof VILLA_TEA_ROOM_ANCHORS;
/** The three guest places at the tea table. Sitting at one of them is what
 * turns the standing service into a seated tasting. */
export const TEA_ROOM_SEATS = ['stool-tea-1', 'stool-tea-2', 'stool-tea-3'] as const;
export function isTeaRoomSeat(id: string | null | undefined): boolean {
  return !!id && (TEA_ROOM_SEATS as readonly string[]).includes(id);
}
export type TeaRoomAction = 'select' | 'brew' | 'pour' | 'drink' | 'busy';
export type TeaRoomPhase = 'idle' | 'steeping' | 'infused' | 'pouring' | 'served' | 'drinking';
export interface TeaRoomState { carried?: boolean; leaf: string | null; phase: TeaRoomPhase; elapsed: number }
export const TEA_POUR_SECONDS = 2.4, TEA_DRINK_SECONDS = 2.8;
export function createTeaRoom(): TeaRoomState { return { leaf: null, phase: 'idle', elapsed: 0 }; }
/** No mutable inventory, real clocks or callbacks survive the owning session. */
export function selectTeaRoomLeaf(state: TeaRoomState, id: string): boolean {
  if (state.phase !== 'idle' || !teaLeaf(id) || state.leaf === id) return false;
  state.leaf = id; return true;
}
export function interactTeaRoom(state: TeaRoomState): TeaRoomAction {
  if (state.phase === 'idle') {
    if (!teaLeaf(state.leaf)) return 'select';
    state.elapsed = 0; state.phase = 'steeping'; return 'brew';
  }
  if (state.phase === 'infused') { state.elapsed = 0; state.phase = 'pouring'; return 'pour'; }
  if (state.phase === 'served') { state.elapsed = 0; state.phase = 'drinking'; return 'drink'; }
  return 'busy';
}
/** Advance one gesture only. A ready bowl or served cup waits for another
 * explicit Use even if the game later supplies an enormous delta. */
export function advanceTeaRoom(state: TeaRoomState, dt: number): boolean {
  if (!Number.isFinite(dt) || dt <= 0) return false;
  const recipe = teaLeaf(state.leaf); if (!recipe) return false;
  let duration: number, next: TeaRoomPhase;
  switch (state.phase) {
    case 'steeping': duration = teaSteepSeconds(recipe); next = 'infused'; break;
    case 'pouring': duration = TEA_POUR_SECONDS; next = 'served'; break;
    case 'drinking': duration = TEA_DRINK_SECONDS; next = 'idle'; break;
    default: return false;
  }
  state.elapsed += dt;
  if (state.elapsed >= duration) { state.phase = next; state.elapsed = 0; if (next === 'idle') state.leaf = null; }
  return true;
}
const both = (name: string, zh: string) => ({ name, zh });
export function teaRoomPrompt(state: TeaRoomState, target: TeaRoomTarget) {
  if (target === 'tea-cabinet') return state.phase === 'idle' ? both('Choose tea leaves', '开茶柜选茶') : both('Finish the tea at the table', '请先品完茶席上的茶');
  if (state.carried) return both('Return the cup', '放回茶杯');
  const recipe = teaLeaf(state.leaf);
  if (!recipe) return both('Take tea from the caddy', '从茶罐取茶');
  switch (state.phase) {
    case 'idle': return both(`Brew ${recipe.name} · ${recipe.celsius}°C`, `冲泡${recipe.zh} · ${recipe.celsius}°C`);
    case 'steeping': {
      const left = Math.max(0, Math.ceil(teaSteepSeconds(recipe) - state.elapsed));
      return both(`${recipe.name} · steeping ${left}s`, `${recipe.zh} · 浸泡中，余 ${left} 秒`);
    }
    case 'infused': return both(`Pour ${recipe.name}`, `为${recipe.zh}出汤`);
    case 'pouring': return both('Pouring into the tasting cup', '出汤入品茗杯');
    case 'served': return both(`Drink ${recipe.name}`, `品饮${recipe.zh}`);
    case 'drinking': return both('Sipping the tea', '慢慢品茶');
  }
}
export function teaRoomFeedback(state: TeaRoomState, action: TeaRoomAction | 'chosen' | 'infused' | 'served' | 'finished', zh: boolean): string {
  const t = teaLeaf(state.leaf);
  switch (action) {
    case 'select': return zh ? '先挑一罐茶，茶叶就装进茶桌上的茶罐。' : 'Choose a caddy; the leaves go into the caddy on the tea table.';
    case 'chosen': return t ? (zh ? `已从茶罐取出${t.zh}。到茶席冲泡。` : `Took ${t.name} from the caddy. Brew it at the low table.`) : '';
    case 'brew': return t ? (zh ? `${t.celsius}°C 注水，浸泡 ${teaSteepSeconds(t)} 游戏秒。` : `Water at ${t.celsius}°C. Steep for ${teaSteepSeconds(t)} game seconds.`) : '';
    case 'infused': return zh ? '茶已泡好，可以出汤。' : 'The infusion is ready to pour.';
    case 'pour': return t ? (zh ? `${t.liquorZh}的茶汤正流入杯中。` : `${t.liquor} liquor is pouring into the cup.`) : '';
    case 'served': return zh ? '茶已斟好，可以品饮。' : 'The cup is poured and ready to sip.';
    case 'drink': return t ? (zh ? `端杯，细品${t.zh}。` : `Lift the cup and sip ${t.name}.`) : '';
    case 'finished': return zh ? '放下空杯。可回茶柜再选一款。' : 'Cup set down. Choose another tea at the cabinet.';
    case 'busy': { const prompt = teaRoomPrompt(state, 'tea-service'); return zh ? prompt.zh : prompt.name; }
  }
}
