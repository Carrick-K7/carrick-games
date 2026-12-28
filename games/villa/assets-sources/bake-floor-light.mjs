/** Offline only. Run from the workspace root with --check or --write.
 * Vite resolves the very same TS modules as the game, without a browser or
 * a dev server socket. Keep the old 80 mm bridge for small WebGL contexts. */
import { createServer } from 'vite';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { packHeightfield } from '../tests/bake-exterior-sun.mjs';
import assert from 'node:assert/strict';

const mode = process.argv[2];
assert(['--check','--write'].includes(mode) && process.argv.length === 3);
const vite = await createServer({configFile:false, server:{middlewareMode:true, watch:null, hmr:false, ws:false},
  appType:'custom', optimizeDeps:{noDiscovery:true, include:[]}});
const load = file => vite.ssrLoadModule('/games/villa/' + file + '.ts');
const { analyticScene, getTriangles, nearestSurvey, bakeRoomContacts } = await load('tests/villaInteriorContactBake');
const { VILLA_INDOOR_FINE_GRID:g } = await load('src/villaInteriorContactGrid');
await bakeRoomContacts(mode === '--write');
const floors = getTriangles(analyticScene());
await vite.close();
const sha = a => createHash('sha256').update(a).digest('hex');
const n = g.w*g.h;
assert.equal(g.w,3840);
assert.equal(g.h,1408);

// Uniform samples over the projected hemisphere, paired diametrically so the
// penumbra stays centred even round a 60 mm turned foot. The visibility kernel
// attenuates with distance along the *ray*, never the vertical component alone.
function develop(triangles) {
  const count = 112, ambient = new Float32Array(n), sun = new Float32Array(n);
  const raw = Buffer.alloc(2*n);
  assert(triangles.length > 90_000);
  for (let i=0; i<count; i++) {
    const t = (i+.5)/count, slope = Math.sqrt(t/(1-t)), angle = Math.PI*i*.618033988749895;
    const dx = slope*Math.cos(angle), dz = slope*Math.sin(angle);
    const depthFactor = -1.12/Math.sqrt(1-t);
    for(const sign of [-1,1]) {
      const field = nearestSurvey(triangles,sign*dx,sign*dz,g);
      for(let k=0;k<n;k++) if (field[k]<g.high) ambient[k]+=Math.exp(field[k]*depthFactor);
    }
  }
  // Area sample the apparent solar disc about (-24,26,24). Project a centred
  // 20 mm receiver footprint as well as the finite area of the emitter.
  const s = Math.SQRT1_2, len = Math.hypot(24,26,24);
  const x=-24/len, y=26/len, z=24/len;
  const rays=32;
  for(let i=0; i<rays; i++) {
    const r = .00465*Math.sqrt((i+.5)/rays), angle = i*2.399963229728653;
    const a=r*Math.cos(angle), b=r*Math.sin(angle);
    const dy=y-2*z*s*b, dx=(x+s*a-y*s*b)/dy, dz=(z+s*a+y*s*b)/dy;
    const offset={...g,x0:g.x0+g.p*(((i*13)%32+.5)/32-.5), z0:g.z0+g.p*(((i*7)%32+.5)/32-.5)};
    const field=nearestSurvey(triangles,dx,dz,offset);
    for(let k=0;k<n;k++) if(field[k]<g.high) sun[k]+=.88-.05*field[k];
  }
  for(let k=0;k<n;k++) {
    raw[k]=Math.round(255*(1-.91*ambient[k]/(2*count)));
    raw[k+n]=Math.round(255*(1-sun[k]/rays));
  }
  return raw;
}

const shape = floors.map(t=>[t.length/9,sha(t)]);
console.log('Fixed furniture and millwork',shape);
const bytes = Buffer.concat(floors.map((t,i)=>{
  const data=develop(t);
  console.log('Storey',i,sha(data));
  return data;
}));
const encoded=packHeightfield(bytes);
const dir='assets/lighting/interior-fine.bin';
const source = [
  '// Rebuild via assets-sources/bake-floor-light.mjs. Counts and transformed positions:',
  '// '+JSON.stringify(shape),
  "export const VILLA_FINE_PATH = '"+dir+"';",
  'export const VILLA_FINE_BYTES_LENGTH = '+encoded.length+';',
  "export const VILLA_FINE_ENCODED_SHA256 = '"+sha(encoded)+"';",
  "export const VILLA_FINE_RAW_SHA256 = '"+sha(bytes)+"';",'',
].join('\n');
for (const [path,b] of [['public/'+dir,encoded],['src/villaFineContactData.ts',Buffer.from(source)]]) {
  const url=new URL('../'+path,import.meta.url);
  if(mode==='--write') await writeFile(url,b);
  else assert((await readFile(url)).equals(b),'Outdated floor projection '+path);
}
console.log({mode,raw:bytes.length,packed:encoded.length,sha256:sha(encoded)});
