import type { FirearmRig } from './firearm.js';
import type { GunInstance } from './models.js';
import { AK_HIDDEN, AK_KEEP, AK_PROBES, AK_ROOT, createAkRig } from './rigs/ak.js';
import { createMosinRig, MN_HIDDEN, MN_KEEP, MN_PROBES, MN_ROOT } from './rigs/mosin.js';

export type GunId = 'ak47' | 'mosin-nagant';
export type SceneId = 'studio' | 'bench' | 'range';

/**
 * Where a section label points: a fraction of a named node's box (a kept node's label
 * rides with the part), or a fixed point in gun space (metres, +X muzzle, +Y up).
 */
export type LabelAnchor = { node: string; u: number; v: number } | { x: number; y: number };

export interface LabelSpec {
  anchor: LabelAnchor;
  zh: string;
  en: string;
  /** The numbered pin sits above or below the part, as in the reference section drawing. */
  side: 'top' | 'bottom';
}

/**
 * Section callouts. The Mosin list is the action-view label set of the model project's
 * section script; the AKM has no internal mechanism parts in its source model, so its
 * list names the parts the cut actually shows.
 */
const AK_LABELS: readonly LabelSpec[] = [
  { anchor: { node: 'AK_Carrier', u: 0.5, v: 1 }, zh: '枪机框', en: 'Carrier', side: 'top' },
  { anchor: { node: 'AK_Bolt', u: 0.3, v: 1 }, zh: '枪栓', en: 'Bolt', side: 'top' },
  { anchor: { node: 'AK_Case_Spent', u: 0.5, v: 0.5 }, zh: '弹膛', en: 'Chamber', side: 'top' },
  { anchor: { node: 'AK_RearSight_Leaf', u: 0.5, v: 1 }, zh: '表尺', en: 'Rear sight', side: 'top' },
  { anchor: { node: 'AK_GasTube', u: 0.5, v: 1 }, zh: '导气管', en: 'Gas tube', side: 'top' },
  { anchor: { node: 'AK_Barrel', u: 0.8, v: 1 }, zh: '枪管', en: 'Barrel', side: 'top' },
  { anchor: { node: 'AK_FrontSight_Post', u: 0.5, v: 1 }, zh: '准星', en: 'Front sight', side: 'top' },
  { anchor: { node: 'AK_Stock', u: 0.2, v: 0.5 }, zh: '枪托', en: 'Stock', side: 'bottom' },
  { anchor: { node: 'AK_Receiver', u: 0.5, v: 0 }, zh: '机匣', en: 'Receiver', side: 'bottom' },
  { anchor: { node: 'AK_Selector', u: 0.5, v: 0.5 }, zh: '快慢机', en: 'Selector', side: 'bottom' },
  { anchor: { node: 'AK_Trigger', u: 0.5, v: 0.3 }, zh: '扳机', en: 'Trigger', side: 'bottom' },
  { anchor: { node: 'AK_PistolGrip', u: 0.5, v: 0.5 }, zh: '握把', en: 'Pistol grip', side: 'bottom' },
  { anchor: { node: 'AK_Magazine', u: 0.5, v: 0.6 }, zh: '弹匣', en: 'Magazine', side: 'bottom' },
];

const MN_LABELS: readonly LabelSpec[] = [
  { anchor: { node: 'MN_Cock_Body', u: 0.5, v: 1 }, zh: '机尾', en: 'Cocking piece', side: 'top' },
  { anchor: { node: 'MN_FiringPinSpring', u: 0.5, v: 1 }, zh: '击针簧', en: 'Firing pin spring', side: 'top' },
  { anchor: { node: 'MN_Bolt_Body', u: 0.25, v: 1 }, zh: '枪机', en: 'Bolt', side: 'top' },
  { anchor: { node: 'MN_FiringPin', u: 0.8, v: 0.5 }, zh: '击针', en: 'Firing pin', side: 'top' },
  { anchor: { node: 'MN_Receiver_ClipGuide_L', u: 0.5, v: 1 }, zh: '桥夹导槽', en: 'Clip guide', side: 'top' },
  { anchor: { node: 'MN_Receiver_Ring', u: 0.5, v: 1 }, zh: '机匣', en: 'Receiver', side: 'top' },
  { anchor: { x: 0.232, y: 0.0063 }, zh: '弹膛', en: 'Chamber', side: 'top' },
  { anchor: { node: 'MN_Round_1_Bullet', u: 0.5, v: 0.5 }, zh: '枪弹', en: 'Cartridge', side: 'top' },
  { anchor: { x: 0.292, y: 0 }, zh: '枪膛', en: 'Bore', side: 'top' },
  { anchor: { node: 'MN_FrontSight_Post', u: 0.5, v: 1 }, zh: '准星', en: 'Front sight', side: 'top' },
  { anchor: { node: 'MN_Trigger_Blade', u: 0.5, v: 0.3 }, zh: '扳机', en: 'Trigger', side: 'bottom' },
  { anchor: { node: 'MN_TriggerGuard', u: 0.6, v: 0 }, zh: '扳机护圈', en: 'Trigger guard', side: 'bottom' },
  { anchor: { x: 0.101, y: -0.03 }, zh: '弹仓', en: 'Magazine', side: 'bottom' },
  { anchor: { node: 'MN_MagSpring', u: 0.5, v: 0.5 }, zh: '弹仓簧', en: 'Magazine spring', side: 'bottom' },
  { anchor: { node: 'MN_Follower_Plate', u: 0.5, v: 0.5 }, zh: '托弹板', en: 'Follower', side: 'bottom' },
  { anchor: { node: 'MN_CrossBolt_L', u: 0.5, v: 0.5 }, zh: '横穿螺栓', en: 'Cross bolt', side: 'bottom' },
  { anchor: { x: 0.27, y: -0.03 }, zh: '枪托', en: 'Stock', side: 'bottom' },
];

/** Adding a gun means adding a GLB, one entry here and one rig adapter. */
export interface GunEntry {
  id: GunId;
  /** Path inside the release, resolved through this instance's host.assetUrl. */
  model: string;
  rootName: string;
  keep: readonly string[];
  hidden: readonly string[];
  probes: readonly string[];
  createRig(instance: GunInstance): FirearmRig;
  nameZh: string;
  nameEn: string;
  blurbZh: string;
  blurbEn: string;
  /** Game-scale round counter, not a real-world specification. */
  magazine: number;
  scenes: readonly SceneId[];
  /** Section callouts, in legend order. */
  labels: readonly LabelSpec[];
}

export const GUNS: readonly GunEntry[] = [
  {
    id: 'ak47',
    model: 'models/ak47.glb',
    rootName: AK_ROOT,
    keep: AK_KEEP,
    hidden: AK_HIDDEN,
    probes: AK_PROBES,
    createRig: createAkRig,
    nameZh: 'AKM',
    nameEn: 'AKM',
    blurbZh: '导气式自动步枪模型：枪机框、枪栓、扳机、快慢机与弹匣都可动，可单发也可连发。',
    blurbEn: 'Gas-operated automatic rifle model: carrier, bolt, trigger, selector and magazine all move; semi or automatic fire.',
    magazine: 30,
    scenes: ['studio', 'bench', 'range'],
    labels: AK_LABELS,
  },
  {
    id: 'mosin-nagant',
    model: 'models/mosin-nagant.glb',
    rootName: MN_ROOT,
    keep: MN_KEEP,
    hidden: MN_HIDDEN,
    probes: MN_PROBES,
    createRig: createMosinRig,
    nameZh: '莫辛纳甘 M91/30',
    nameEn: 'Mosin-Nagant M91/30',
    blurbZh: '栓动步枪模型：抬柄、拉栓、抛壳、推弹入膛，弹仓内 5 发枪弹与托弹板随装弹动作移动。',
    blurbEn: 'Bolt-action rifle model: lift, draw, eject and feed, with five magazine rounds and a follower that move with the action.',
    magazine: 5,
    scenes: ['studio', 'bench', 'range'],
    labels: MN_LABELS,
  },
];

export interface SceneEntry {
  id: SceneId;
  nameZh: string;
  nameEn: string;
}

export const SCENES: readonly SceneEntry[] = [
  { id: 'studio', nameZh: '摄影棚', nameEn: 'Studio' },
  { id: 'bench', nameZh: '展台', nameEn: 'Bench' },
  { id: 'range', nameZh: '靶场', nameEn: 'Range' },
];

export function gunById(id: GunId): GunEntry {
  const entry = GUNS.find(gun => gun.id === id);
  if (!entry) throw new Error(`Unknown gun: ${id}`);
  return entry;
}

export function nextScene(current: SceneId): SceneId {
  const index = SCENES.findIndex(scene => scene.id === current);
  return SCENES[(index + 1) % SCENES.length].id;
}
