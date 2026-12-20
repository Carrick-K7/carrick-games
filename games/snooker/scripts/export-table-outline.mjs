// Run from games/snooker with Node >=22.18, then run the Blender authoring script.
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { W, H, R, POCKETS, CUSHIONS, POCKET_CAPS, TABLE, shoulderSections } from '../src/table-spec.ts';

const data = {
  units: 'metres',
  W,
  H,
  R,
  table: TABLE,
  pockets: POCKETS.map(({ profile, ...point }) => ({ ...point, kind: profile.kind })),
  cushions: CUSHIONS,
  caps: POCKET_CAPS,
  shoulders: shoulderSections(),
};
const hashes = { dimensions: createHash('sha256').update(JSON.stringify(data)).digest('hex') };
await writeFile(
  new URL('../assets/table-source/collision-outlines.json', import.meta.url),
  JSON.stringify({ ...data, hashes }, null, 2) + '\n',
);
