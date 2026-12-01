/**
 * 0.4.20 label policy (W66-1): which floating labels may appear at all, and in what order
 * they compete for the four-label budget.
 *
 * The 0.4.18 follow frame showed a plate whose only legible content was "…". A label with
 * no readable name is worse than no label: it is noise over the scene and cannot be read
 * even when it wins a slot. The rule is therefore absolute — a label whose trimmed visible
 * text is shorter than two characters is never shown; when several labels compete for the
 * same place, the nearer one and the main road win, and one text is never stacked twice.
 * This module is pure (no DOM, no THREE) so the policy can be unit-tested directly.
 */
export type LabelKind = 'landmark' | 'road';

export interface LabelCandidate {
  id: string;
  /** Source name, before trimming/truncation. */
  name: string;
  kind: LabelKind;
  /** Road class: 1 trunk/motorway, 2 primary, 3 secondary+ (landmarks leave it undefined). */
  rank?: number;
  /** Straight-line distance from the camera bus, metres. */
  distanceM: number;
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
  /** Total labels allowed at once; the follow HUD budget is four (0.4.16). */
  total?: number;
  /** At most this many landmark labels … */
  landmark?: number;
  /** … and at most this many road labels. */
  road?: number;
  /** Longest rendered text before the visible ellipsis truncation. */
  maxChars?: number;
}

export const LABEL_LIMITS = { total: 4, landmark: 3, road: 3, maxChars: 22 } as const;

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

/** Priority the follow view gives a label; lower is stronger. */
export function labelPriority(candidate: Pick<LabelCandidate, 'kind' | 'rank' | 'distanceM'>): number {
  if (candidate.kind === 'landmark') return candidate.distanceM;
  const rank = candidate.rank ?? 3;
  // A main road earns a reach advantage, but a landmark right beside the bus still wins.
  const bonus = rank <= 1 ? 80 : rank === 2 ? 50 : 20;
  return candidate.distanceM - bonus;
}

/**
 * Filter unreadable names, order by priority and apply the kind caps. Duplicate visible
 * texts collapse to the strongest entry (OSM splits one avenue into many ways; two plates
 * with the same name at one screen edge is the label soup the shared budget prevents).
 * The caller still drops entries that overlap in screen space, preserving this order.
 */
export function planLabels(candidates: readonly LabelCandidate[], limits: LabelPlanLimits = {}): PlannedLabel[] {
  const total = Math.max(0, Math.floor(limits.total ?? LABEL_LIMITS.total));
  const landmarkCap = Math.max(0, Math.floor(limits.landmark ?? LABEL_LIMITS.landmark));
  const roadCap = Math.max(0, Math.floor(limits.road ?? LABEL_LIMITS.road));
  const maxChars = Math.floor(limits.maxChars ?? LABEL_LIMITS.maxChars);
  if (!total || !landmarkCap && !roadCap) return [];
  const ordered: PlannedLabel[] = [];
  for (const candidate of candidates) {
    const text = visibleLabelText(candidate.name, maxChars);
    if (!text) continue; // hide the whole plate, never a bare "…"
    ordered.push({ ...candidate, text, priority: labelPriority(candidate) });
  }
  ordered.sort((a, b) => a.priority - b.priority
    || (a.kind === b.kind ? 0 : a.kind === 'road' ? -1 : 1)
    || a.distanceM - b.distanceM
    || a.id.localeCompare(b.id));
  const seen = new Set<string>();
  const selected: PlannedLabel[] = [];
  let landmarks = 0, roads = 0;
  for (const candidate of ordered) {
    if (selected.length >= total) break;
    if (seen.has(candidate.text)) continue;
    if (candidate.kind === 'road') {
      if (roads >= roadCap) continue;
      roads += 1;
    } else {
      if (landmarks >= landmarkCap) continue;
      landmarks += 1;
    }
    seen.add(candidate.text);
    selected.push(candidate);
  }
  return selected;
}
