import type { GolfOval } from './villaGolfCourse.js';

/** Protected rough planted in groups between the two returning nines.
 * Leave a clear strip past each hole's full 64 m lateral out-of-bounds
 * line, plus open cross-aisles between the tee and the preceding green. */
const islands: [number, number, number, number][] = [
  // Inner walks. A grove on the open side of the first and tenth tees,
  // then alternating high and low stands along the outward fairways.
  [651, 803, 25, 64], [641, 962, 21, 69], [653, 1123, 26, 73],
  [645, 1293, 25, 78], [653, 1450, 24, 70],
  [934, 810, 26, 70], [922, 982, 20, 81], [938, 1159, 28, 64],
  [928, 1338, 26, 84], [939, 1482, 20, 41],
  // Wider islands between holes 4–5 and 7, and 13–14 and 16.
  [401, 879, 33, 62], [443, 1040, 34, 70], [397, 1198, 30, 71],
  [438, 1376, 42, 91], [390, 1541, 38, 47],
  [1164, 877, 41, 61], [1190, 1034, 24, 77], [1142, 1205, 36, 63],
  [1190, 1356, 26, 74], [1145, 1510, 38, 56],
  // Beyond the seventh and sixteenth greens. Retain through routes around them.
  [256, 1364, 74, 63], [250, 1544, 62, 75],
  // Keep the long north–south riding strip east of the sixteenth green open.
  [1362, 1379, 49, 74], [1365, 1576, 55, 80],
  // Low hills behind the outer rows, clear of the road into the park.
  [79, 715, 39, 93], [78, 951, 42, 94], [84, 1180, 39, 89], [67, 1450, 36, 109],
  [1516, 717, 39, 100], [1542, 953, 43, 99], [1519, 1194, 39, 106], [1546, 1450, 40, 114],
  // Narrow stands between the entrance avenue and the ninth/eighteenth.
  // Keep both sides of the central buggy arrival open.
  [254, 582, 76, 14], [497, 586, 89, 11], [1081, 582, 82, 13], [1325, 583, 72, 13],
  // Backdrop behind the two short crossing holes.
  [351, 1771, 121, 80], [584, 1750, 88, 62], [790, 1785, 95, 82],
  [1021, 1755, 107, 68], [1212, 1797, 78, 76],
];

export const GOLF_GROVES: GolfOval[] = islands.map(([x, z, rx, rz]) => ({ x, z, rx, rz }));
