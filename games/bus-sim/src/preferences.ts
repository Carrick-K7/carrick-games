import { QUALITY_ORDER, type QualityLevel } from './quality';

/**
 * Player-facing UI preferences (0.8.1). One JSON object in localStorage; every field is
 * validated on read so a hand-edited or old value cannot break the boot.
 *
 * `quality: null` means "no explicit player choice": BusScene keeps its device default
 * (and its own `ds-bus-quality` migration). Once the player picks a tier here, both the
 * scene and this object remember it.
 */
export interface BusPreferences {
  quality: QualityLevel | null;
  hudNext: boolean;
  hudSpeed: boolean;
  hudRemaining: boolean;
  showFps: boolean;
  /** 0.4–2.5 multiplier applied to pointer drag yaw/pitch. */
  sensitivity: number;
  dragLook: boolean;
  defaultMode: 'auto' | 'manual';
  arrivalPrompt: boolean;
  guideLine: boolean;
  /** 0.8.x B: basic synthesized sound; all 0..1, mute wins over master. */
  soundMaster: number;
  soundMuted: boolean;
  soundEngine: number;
  soundDoors: number;
  soundChime: number;
  soundUi: number;
}

export const DEFAULT_PREFERENCES: BusPreferences = {
  quality: null,
  hudNext: true,
  hudSpeed: true,
  hudRemaining: true,
  showFps: false,
  sensitivity: 1,
  dragLook: true,
  defaultMode: 'auto',
  arrivalPrompt: true,
  guideLine: true,
  soundMaster: 0.7,
  soundMuted: false,
  soundEngine: 0.8,
  soundDoors: 0.8,
  soundChime: 0.8,
  soundUi: 0.6,
};

const STORAGE_KEY = 'carrick:bus-sim:preferences:v1';
const QUALITY = new Set<string>(QUALITY_ORDER);

export function loadPreferences(): BusPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<BusPreferences> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PREFERENCES };
    const quality = typeof parsed.quality === 'string' && QUALITY.has(parsed.quality) ? parsed.quality as QualityLevel : null;
    const bool = (value: unknown, fallback: boolean) => typeof value === 'boolean' ? value : fallback;
    const sensitivity = typeof parsed.sensitivity === 'number' && Number.isFinite(parsed.sensitivity)
      ? Math.max(0.4, Math.min(2.5, parsed.sensitivity)) : DEFAULT_PREFERENCES.sensitivity;
    const defaultMode = parsed.defaultMode === 'manual' ? 'manual' : 'auto';
    const level = (value: unknown, fallback: number) => typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, Math.min(1, value)) : fallback;
    return {
      quality,
      hudNext: bool(parsed.hudNext, DEFAULT_PREFERENCES.hudNext),
      hudSpeed: bool(parsed.hudSpeed, DEFAULT_PREFERENCES.hudSpeed),
      hudRemaining: bool(parsed.hudRemaining, DEFAULT_PREFERENCES.hudRemaining),
      showFps: bool(parsed.showFps, DEFAULT_PREFERENCES.showFps),
      sensitivity,
      dragLook: bool(parsed.dragLook, DEFAULT_PREFERENCES.dragLook),
      defaultMode,
      arrivalPrompt: bool(parsed.arrivalPrompt, DEFAULT_PREFERENCES.arrivalPrompt),
      guideLine: bool(parsed.guideLine, DEFAULT_PREFERENCES.guideLine),
      soundMaster: level(parsed.soundMaster, DEFAULT_PREFERENCES.soundMaster),
      soundMuted: bool(parsed.soundMuted, DEFAULT_PREFERENCES.soundMuted),
      soundEngine: level(parsed.soundEngine, DEFAULT_PREFERENCES.soundEngine),
      soundDoors: level(parsed.soundDoors, DEFAULT_PREFERENCES.soundDoors),
      soundChime: level(parsed.soundChime, DEFAULT_PREFERENCES.soundChime),
      soundUi: level(parsed.soundUi, DEFAULT_PREFERENCES.soundUi),
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(preferences: BusPreferences): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences)); } catch { /* private mode: UI still works */ }
}
