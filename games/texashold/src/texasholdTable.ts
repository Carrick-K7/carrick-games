export const TABLE_OPTIONS = {
  seats: [2, 3, 4, 5, 6, 7, 8, 9, 10],
  hands: [1, 5, 10, 20, 50, 100],
  stack: [200, 500, 1000, 2000, 5000, 10000],
  difficulty: ['casual', 'standard', 'expert'],
} as const;

export type TableSettings = {
  [K in keyof typeof TABLE_OPTIONS]: (typeof TABLE_OPTIONS)[K][number]
};
export const DEFAULT_TABLE: TableSettings = { seats: 4, hands: 10, stack: 200, difficulty: 'standard' };
const TABLE_KEY = 'carrick:texashold:table:v1';

export function tableSettings(input: unknown): TableSettings {
  const source = input && typeof input === 'object' ? input as Record<string, unknown> : {};
  function read<K extends keyof TableSettings>(key: K): TableSettings[K] {
    const options: readonly unknown[] = TABLE_OPTIONS[key];
    return options.includes(source[key]) ? source[key] as TableSettings[K] : DEFAULT_TABLE[key];
  }
  return { seats: read('seats'), hands: read('hands'), stack: read('stack'), difficulty: read('difficulty') };
}

export function loadTable(): TableSettings {
  try {
    return tableSettings(JSON.parse(window.localStorage.getItem(TABLE_KEY) ?? 'null'));
  } catch {
    return { ...DEFAULT_TABLE };
  }
}

export function saveTable(settings: TableSettings) {
  try {
    window.localStorage.setItem(TABLE_KEY, JSON.stringify(settings));
  } catch {
    // The current session still uses the selected table in private browsing.
  }
}
