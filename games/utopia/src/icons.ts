const paths: Record<string, string> = {
  time: 'M3 10h14v4a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 11h2a3 3 0 0 1 0 6h-3M7 7c2-2-2-2 0-5M12 7c2-2-2-2 0-5',
  catalog: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  walk: 'M14 4a1.65 1.65 0 1 1-3.3 0 1.65 1.65 0 0 1 3.3 0 M5 13l2-4 4-1 4 4 4 .4 M12 8l-2 7 4 2 2 5 M10 15l-2 4-4 2',
  grow: 'M4 20h16M12 20V9M12 11Q2 12 3 4Q12 3 12 11M12 15Q12 6 21 7Q21 16 12 15',
  browse: 'M5 3l15 10-7 1-4 7z',
  build: 'M3 20V8h8v12M11 4h7v6M6 11h2m-2 4h2m6-8h1M2 20h11m5-7v8m-4-4h8',
  plan: 'M3 21L8 3m13 18L16 3M12 3v2m0 4v3m0 5v4',
  traffic: 'M8 2h8q1 0 1 1v16q0 1-1 1H8q-1 0-1-1V3q0-1 1-1M12 20v2M4 6l3 3m-3 3 3 3m13-9-3 3m3 3-3 3M12 6h.01M12 11h.01M12 16h.01',
  heat: 'M2 18h4l3-11 4 14 3-11 2 8h4M3 12V7m17 5V7M13 5V3',
  bridge: 'M2 16h20M5 16v5m14-5v5M6 16V4m12 12V4M2 13l4-7q6 12 12 0l4 7M9 10v6m6-6v6',
  rapid: 'M2 18h5m-3-5h5M8 6l3 3-3 3m6-6 3 3-3 3M11 18h10',
  raised: 'M3 6h18M3 10h18M6 10v10m12-10v10M4 20h4m8 0h4M12 13v2m0 4v2',
  shop: 'M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v7h14v-7m-9 7v-4h4v4',
  office: 'M3 21h18M5 21V3h10v18m0-12h4v12M8.5 7h3m-3 4h3m-3 4h3',
  park: 'M12 21v-9m0 4-3-3m3 2 3-3M4 21h16M9 17a5 5 0 0 1-2-9 5 5 0 0 1 10 0 5 5 0 0 1-2 9',
  erase: 'M10 20H7l-5-5L14 3l7 7-10 10h10M7 10l7 7',
  move: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  remove: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',
  tour: 'M10 4l11 4-5 13-5-10-9-3zM11 11l9-3',
  chart: 'M4 20V9M10 20V4M16 20v-7M22 20H2',
  play: 'M6 4l13 8-13 8z',
  pause: 'M8 5v14M16 5v14',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M6 18L18 6',
  home: 'M3 10l9-7 9 7M5 9v12h5v-7h4v7h5V9',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  save: 'M4 3h13l4 4v14H3V3zM8 21v-7h8v7M8 3v6h7V3',
  people: 'M12 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M2 20v-2q0-4 6.5-4t6.5 4v2M16 5q6 3 0 6M18 14q4 .5 4 6',
  down: 'M6 9l6 6 6-6',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon: 'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z',
  cloud: 'M6 17a4 4 0 0 1-1-8 6 6 0 0 1 12 0 4 4 0 1 1 1 8z',
  rain: 'M6 14a4 4 0 0 1-1-8 6.3 6.3 0 0 1 12 0 4 4 0 1 1 1 8zM8 17l-2 4m7-4-2 4m7-4-2 4',
  gear: 'M4 7h8m4 0h4M4 17h3m5 0h8M16 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5',
  volume: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 4q7 8 0 16',
  hide: 'M4 4l16 16M9 6q8-2 13 6l-3 4M5 8l-3 4q5 8 13 6M9 10q-1 5 5 5',
  undo: 'M4 11h10q6 0 6 8M9 6l-5 5 5 5',
  redo: 'M20 11H10q-6 0-6 8M15 6l5 5-5 5',
  spin: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  pin: 'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 0 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  heart: 'M12 21L3 12C-2 5 7 0 12 6c5-6 14-1 9 6z',
  family: 'M3 10l9-7 9 7M5 10v10h14V10M12 17l-3-3c-2-3 1-5 3-3 2-2 5 0 3 3z',
  school: 'M2 9l10-5 10 5-10 5zM6 11v6q6 4 12 0v-6M22 9v8',
  career: 'M3 7h18v13H3zM8 7V4h8v3M3 12q9 4 18 0M12 13v3',
  book: 'M12 6q-5-3-10-1v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  forward: 'M4 12h16m-6-6 6 6-6 6',
  full: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  follow:
    'M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  train: 'M8 3h8q3 0 3 3v10q0 2-3 2H8q-3 0-3-2V6q0-3 3-3M6 11h12M8 18l-3 3m11-3 3 3M8 14h1m6 0h1',
  car: 'M3 10l3-6h12l3 6v8H3zM3 10h18M6 14h2m8 0h2M6 18v2m12-2v2',
  layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  check: 'M4 12l5 5L20 6',
  back: 'M20 12H4m6-6-6 6 6 6',
}
export function icon(name: string, w = 20) {
  return (
    '<svg aria-hidden="true" width="' +
    w +
    '" height="' +
    w +
    '" viewBox="0 0 24 24" fill="' +
    (['sun', 'play', 'moon'].includes(name) ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="' +
    (name === 'pause' ? 3.3 : 1.85) +
    '" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>'
  )
}
export const logo =
  '<svg width="38" height="38" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="13" fill="#0b4b51"/><circle cx="28.5" cy="13" r="6.2" fill="#ffc478"/><path fill="#a3ebca" d="M14 26v-7l6-3v10l5-3v5z"/><path fill="#fff9e9" d="M8 12l5-3v14c0 15 22 15 22 0V11l5 3v10c0 21-32 21-32 0Z"/><path fill="none" stroke="#5ed9cb" stroke-width="2.9" stroke-linecap="round" d="M13 26c7-6 14 6 22-2"/></svg>'
