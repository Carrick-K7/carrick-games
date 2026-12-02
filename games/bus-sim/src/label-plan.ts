/**
 * 0.4.25 label policy: which floating labels may appear at all, and in what order they
 * compete for the six-label budget.
 *
 * Three kinds share one screen budget:
 * - `cross`   a named cross road at the junction the bus is approaching (within 80 m,
 *             at most one): the strongest label because it is the next decision point;
 * - `road`    named main-class roads ahead (0.4.16 behaviour, unchanged);
 * - `building` named OSM buildings from the loaded 500 m chunks (name copied verbatim).
 *
 * Priority is absolute by kind — cross > road > building — then distance within each kind.
 * Building labels sort by distance and, at equal distance, by footprint area (larger
 * first), which is also what makes the DOM overlap pass hide the farther/smaller label:
 * the UI places labels in this order and drops a plate that overlaps one already placed.
 *
 * The 0.4.20 readability rule is unchanged: a plate whose trimmed visible text is
 * shorter than two characters is never shown, and one text is never stacked twice.
 * This module is pure (no DOM, no THREE) so the policy can be unit-tested directly.
 */
export type LabelKind = 'building' | 'road' | 'cross';

export interface LabelCandidate {
  id: string;
  /** Source name, before trimming/truncation. */
  name: string;
  kind: LabelKind;
  /** Road class: 1 trunk/motorway, 2 primary, 3 secondary+ (non-road kinds leave it undefined). */
  rank?: number;
  /** Straight-line distance from the camera bus, metres. */
  distanceM: number;
  /** Distance ahead along the route, metres; cross labels use it for the 80 m window. */
  alongM?: number;
  /** Building footprint area in square metres; only building labels carry it. */
  areaM2?: number;
  /** Normalised anchor inside the stage (0..1); passed through to the DOM label layer. */
  u: number;
  v: number;
  opacity: number;
}

export interface PlannedLabel extends LabelCandidate {
  /** Trimmed text that will actually be rendered; always at least two characters. */
  text: string;
  /** Lower wins. Exposed for tests, not for drawing. */
  priority: number;
}

export interface LabelPlanLimits {
  /** Total labels allowed at once (0.4.25 budget: six). */
  total?: number;
  /** At most this many building labels … */
  building?: number;
  /** … at most this many cross-road labels … */
  cross?: number;
  /** … and at most this many current/main-road labels. */
  road?: number;
  /** Longest rendered text before the visible ellipsis truncation. */
  maxChars?: number;
}

export const LABEL_LIMITS = { total: 6, building: 4, cross: 1, road: 3, maxChars: 22 } as const;

/**
 * Category bases keep the priorities absolute: any cross road outranks every road, and
 * any road outranks every building, regardless of raw distance. The per-kind offsets
 * (≤ 400 m at the far edge) are far below the 1000-point separation.
 */
const KIND_BASE: Record<LabelKind, number> = { cross: -2000, road: -1000, building: 0 };
const KIND_ORDER: Record<LabelKind, number> = { cross: 0, road: 1, building: 2 };

/**
 * One definition of "readable label text", shared by the DOM labels and the canvas-texture
 * labels. Returns null when the whole plate must stay hidden (empty, whitespace, or a single
 * character/punctuation mark — "…" alone is exactly the 0.4.18 defect).
 */
export function visibleLabelText(text: string, maxChars: number = LABEL_LIMITS.maxChars): string | null {
  const trimmed = (text ?? '').trim();
  const characters = Array.from(trimmed);
  if (characters.length < 2) return null;
  const limit = Math.max(2, Math.floor(maxChars));
  if (characters.length <= limit) return trimmed;
  return `${characters.slice(0, limit - 1).join('')}…`;
}

/** Priority the HUD gives a label; lower is stronger. */
export function labelPriority(candidate: Pick<LabelCandidate, 'kind' | 'rank' | 'distanceM' | 'alongM'>): number {
  if (candidate.kind === 'cross') {
    // The next junction is a decision point: always ahead of ordinary road/building plates.
    return KIND_BASE.cross + (candidate.alongM ?? candidate.distanceM);
  }
  if (candidate.kind === 'road') {
    const rank = candidate.rank ?? 3;
    // A main road earns a reach advantage, but a nearer secondary still wins within roads.
    const bonus = rank <= 1 ? 80 : rank === 2 ? 50 : 20;
    return KIND_BASE.road + candidate.distanceM - bonus;
  }
  return KIND_BASE.building + candidate.distanceM;
}

/**
 * Filter unreadable names, order by priority and apply the kind caps. Duplicate visible
 * texts collapse to the strongest entry (OSM splits one avenue into many ways; two plates
 * with the same name at one screen edge is the label soup the shared budget prevents).
 * Buildings are ordered by distance, then by larger footprint area. The caller still drops
 * entries that overlap in screen space, preserving this order.
 */
export function planLabels(candidates: readonly LabelCandidate[], limits: LabelPlanLimits = {}): PlannedLabel[] {
  const total = Math.max(0, Math.floor(limits.total ?? LABEL_LIMITS.total));
  const buildingCap = Math.max(0, Math.floor(limits.building ?? LABEL_LIMITS.building));
  const crossCap = Math.max(0, Math.floor(limits.cross ?? LABEL_LIMITS.cross));
  const roadCap = Math.max(0, Math.floor(limits.road ?? LABEL_LIMITS.road));
  const maxChars = Math.floor(limits.maxChars ?? LABEL_LIMITS.maxChars);
  if (!total || (!buildingCap && !crossCap && !roadCap)) return [];
  const ordered: PlannedLabel[] = [];
  for (const candidate of candidates) {
    const text = visibleLabelText(candidate.name, maxChars);
    if (!text) continue; // hide the whole plate, never a bare "…"
    ordered.push({ ...candidate, text, priority: labelPriority(candidate) });
  }
  ordered.sort((a, b) => a.priority - b.priority
    || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
    // At equal distance a building with the larger footprint keeps the plate when two
    // screen-space candidates collide; the UI hides the later (smaller) one.
    || (a.kind === 'building' ? (b.areaM2 ?? 0) - (a.areaM2 ?? 0) : 0)
    || a.distanceM - b.distanceM
    || a.id.localeCompare(b.id));
  const seen = new Set<string>();
  const selected: PlannedLabel[] = [];
  let buildings = 0, roads = 0, cross = 0;
  for (const candidate of ordered) {
    if (selected.length >= total) break;
    if (seen.has(candidate.text)) continue;
    if (candidate.kind === 'cross') {
      if (cross >= crossCap) continue;
      cross += 1;
    } else if (candidate.kind === 'road') {
      if (roads >= roadCap) continue;
      roads += 1;
    } else {
      if (buildings >= buildingCap) continue;
      buildings += 1;
    }
    seen.add(candidate.text);
    selected.push(candidate);
  }
  return selected;
}
