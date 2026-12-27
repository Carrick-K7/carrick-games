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
export interface TeaRoomState {
  carried?: boolean;
  /** Guest cup being served. Absent for the single-cup gaiwan. */
  gongfu?: 0 | 1 | 2;
  largePot?: boolean;
  secondRound?: boolean;
  leaf: string | null;
  phase: TeaRoomPhase;
  elapsed: number;
}
export const HOUSE_DANCONG = 'fenghuang-milanxiang';
export const GONGFU_PREP = 6, GONGFU_POUR = 5.6;
// Six servings of about 21 mL from the broad pot leave room for the leaves.
export const LARGE_CUP_RATIO = .84;
export const holdBackTea = (s: TeaRoomState) => !!s.largePot && !s.secondRound;
export const gongfuPourTime = (s: TeaRoomState) => holdBackTea(s) ? 4.2 : GONGFU_POUR;
export function tableSteepSeconds(state: TeaRoomState) {
  const t = teaLeaf(state.leaf);
  return t ? teaSteepSeconds(t) + (state.gongfu === undefined ? 0 : GONGFU_PREP) : 0;
}
export function finishRoomCup(state: TeaRoomState) {
  delete state.carried;
  state.elapsed = 0;
  if (state.gongfu === 0 || state.gongfu === 1) {
    state.gongfu = state.gongfu === 0 ? 1 : 2;
    state.phase = 'served';
  } else if (state.gongfu === 2 && holdBackTea(state)) {
    state.gongfu = 0;
    state.secondRound = true;
    state.phase = 'infused';
  } else {
    delete state.gongfu;
    delete state.largePot;
    delete state.secondRound;
    state.phase = 'idle';
    state.leaf = null;
  }
}
export const TEA_POUR_SECONDS = 2.4, TEA_DRINK_SECONDS = 2.8;
export function createTeaRoom(): TeaRoomState { return { leaf: null, phase: 'idle', elapsed: 0 }; }
/** No mutable inventory, real clocks or callbacks survive the owning session. */
export function selectTeaRoomLeaf(state: TeaRoomState, id: string, gongfu = false, largePot = false): boolean {
  const t = teaLeaf(id);
  if (state.phase !== 'idle' || !t || (gongfu && t.family !== 'oolong')) return false;
  if (largePot && !gongfu) return false;
  if (state.leaf === id && (state.gongfu !== undefined) === gongfu && !!state.largePot === largePot) return false;
  if (largePot) state.largePot = true;
  else delete state.largePot;
  delete state.secondRound;
  if (gongfu) state.gongfu = 0;
  else delete state.gongfu;
  state.leaf = id; return true;
}
export function interactTeaRoom(state: TeaRoomState): TeaRoomAction {
  if (state.carried) return 'busy';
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
    case 'steeping': duration = tableSteepSeconds(state); next = 'infused'; break;
    case 'pouring': duration = state.gongfu === undefined ? TEA_POUR_SECONDS : gongfuPourTime(state); next = 'served'; break;
    case 'drinking': duration = TEA_DRINK_SECONDS; next = 'idle'; break;
    default: return false;
  }
  state.elapsed += dt;
  if (state.elapsed >= duration) {
    if (next === 'idle') finishRoomCup(state);
    else { state.phase = next; state.elapsed = 0; }
  }
  return true;
}
const both = (name: string, zh: string) => ({ name, zh });
export function teaRoomPrompt(state: TeaRoomState, target: TeaRoomTarget) {
  if (target === 'tea-cabinet') return state.phase === 'idle' ? both('Choose tea leaves', '开茶柜选茶') : both('Finish the tea at the table', '请先品完茶席上的茶');
  if (state.carried) return both('Return the cup', '放回茶杯');
  const recipe = teaLeaf(state.leaf);
  if (!recipe) return both('Take tea from the caddy', '从茶罐取茶');
  if (state.gongfu !== undefined) {
    const t = state.elapsed;
    switch (state.phase) {
      case 'idle': return both(`Brew ${recipe.name} · ${state.largePot?'large':'small'} clay pot`, `潮州工夫茶 · ${state.largePot?'大壶':'小壶'}冲泡${recipe.zh}`);
      case 'steeping':
        if (t < 1.2) return both('Warm the clay pot', '开水热罐');
        if (t < 3.3) return both('Warm the three cups', '温杯 · 水入茶船');
        if (t < 4.5) return both('Add the oolong leaves', '壶纳乌龙');
        if (t < GONGFU_PREP) return both('Pour from high along the rim', '提铫高冲 · 沿壶口注水');
        return both(`Steep · ${Math.ceil(tableSteepSeconds(state)-t)}s`, `静候茶香 · 余 ${Math.ceil(tableSteepSeconds(state)-t)} 秒`);
      case 'infused': return state.secondRound ? both('Refill three cups · second round','大壶续茶 · 再斟三杯') : both('Pour low into three cups', '低斟 · 三杯分茶');
      case 'pouring': return t < 3.6 || holdBackTea(state) ? both('Circle the cups · share each pour', '关公巡城 · 三杯轮斟') : both('Share the last drops', '韩信点兵 · 点尽余汤');
      case 'served': {
        const count=`${state.gongfu+(state.secondRound?4:1)}/${state.largePot?6:3}`;
        return both(`Sip ${recipe.name} · ${count}`, `闻香细啜 · ${recipe.zh} ${count}`);
      }
      case 'drinking': return both('Smell the empty cup', '细啜回甘 · 闻杯底香');
    }
  }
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
  if (state.gongfu !== undefined && t) {
    if (action === 'chosen') return zh ? `潮州工夫茶 · ${t.zh}，到茶席温壶。` : `Chaozhou style · Warm the pot for ${t.name} at the table.`;
    if (action === 'brew') return zh ? `温壶烫杯，再用 ${t.celsius}°C 水高冲。` : `Warm the pot and cups, then pour from high at ${t.celsius}°C.`;
    if (action === 'pour') return zh ? `关公巡城 · 让三杯${t.liquorZh}茶汤一样浓。` : `Circle the cups to share the ${t.liquor.toLowerCase()} tea evenly.`;
    if (action === 'drink') return zh ? '先闻香，再细啜。' : 'Breathe in the aroma before sipping.';
  }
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
