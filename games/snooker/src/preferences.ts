import { guidePreset, type ClothPace, type Difficulty } from './engine';

export type View = '2d' | 'table' | 'smart';
export type Preferences = {
  view: View;
  venue: 'club' | 'masters';
  difficulty: Difficulty;
  pace: ClothPace;
  guideLength: number;
  sound: boolean;
};

const key = 'carrick.snooker.preferences.v1';
export function readPreferences(): Preferences {
  const prefs: Preferences = {
    view: 'smart',
    difficulty: 'club',
    venue: 'masters',
    pace: 'standard',
    guideLength: 100,
    sound: true,
  };
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (data.view === '2d' || data.view === 'table' || data.view === 'smart') prefs.view = data.view;
    if (data.venue === 'club') prefs.venue = data.venue;
    if (data.pace === 'fast') prefs.pace = data.pace;
    if (data.difficulty === 'easy' || data.difficulty === 'expert') prefs.difficulty = data.difficulty;
    if (typeof data.sound === 'boolean') prefs.sound = data.sound;
    prefs.guideLength = guidePreset(data.guideLength).value;
  } catch {
    /* Storage may be disabled. */
  }
  return prefs;
}

export function savePreferences(prefs: Preferences) {
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    /* Storage is optional. */
  }
}
