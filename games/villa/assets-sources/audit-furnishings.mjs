/** Offline equality check for structural changes to furnishVilla. Run with
 * this same reader on each checkout and the same Node and Three versions.
 * The canvas stub cannot stand in for a browser lighting or image check.
 */
import { createServer } from 'vite';
import * as THREE from 'three';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const [expected] = process.argv.slice(2);
assert(process.argv.length <= 3);
if (expected !== undefined) assert.match(expected, /^[0-9a-f]{64}$/);
const server = await createServer({
  configFile:false, appType:'custom', optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null,ws:false,hmr:false}
});
let furnishVilla;
try { ({furnishVilla} = await server.ssrLoadModule('/games/villa/src/villaFurnishings.ts')); }
finally { await server.close(); }

const scene = new THREE.Scene();
const paint = new Proxy({}, {get:()=>()=>undefined,set:()=>true});
globalThis.document = {createElement:()=>({getContext:()=>paint})};
const pool = furnishVilla(scene);
scene.updateMatrixWorld(true);

const hex = v => createHash('sha256').update(v).digest('hex');
const json = v => hex(JSON.stringify(v));
const bytes = a => hex(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
const ids = new Map(), geometry = [], nodes = [];
let totalBytes = 0, triangles = 0;
function stream(b) {
  if (!b) return null;
  const a = b.array;
  assert(a?.buffer && !b.isInterleavedBufferAttribute);
  totalBytes += a.byteLength;
  return [b.constructor.name,a.constructor.name,b.count,b.itemSize,b.normalized,b.name,b.usage,b.gpuType,bytes(a)];
}
function capture(g) {
  if (!g) return null;
  if (ids.has(g)) return ids.get(g);
  const id = geometry.length;
  ids.set(g,id);
  const fields = Object.keys(g.attributes).map(k=>[k,stream(g.attributes[k])]);
  const index = stream(g.index);
  triangles += Math.floor((g.index?.count??g.getAttribute('position').count)/3);
  geometry.push(json([g.type,fields,index,g.groups,g.drawRange,g.boundingBox,g.boundingSphere]));
  return id;
}
const materials = new Map(), surfaces = [];
function record(m) {
  if (!m) return null;
  if (Array.isArray(m)) return m.map(record);
  if (!materials.has(m)) {
    materials.set(m,materials.size);
    const maps = Object.entries(m).filter(([,v])=>v?.isTexture).map(([key,v])=>{
      const raw = v.image?.data;
      return [key,v.name,v.image?.width,v.image?.height,v.colorSpace,ArrayBuffer.isView(raw)?bytes(raw):null];
    });
    surfaces.push(json([m.name,m.type,m.color,m.roughness,m.metalness,m.transparent,m.opacity,m.side,maps]));
  }
  return materials.get(m);
}
// Stable first-use identity, including geometries reachable only via the
// other detail level. Counts here are not a frame's draw or memory budget.
scene.traverse(o=>nodes.push(json([o.name,o.type,o.visible,o.castShadow,o.receiveShadow,
  o.renderOrder,o.matrixWorld.elements,capture(o.geometry),record(o.material)])));
const lod = pool.closeStock.variants.map(v=>[v.mesh.name,capture(v.distant),capture(v.near),v.deviation,v.sites]);
const groups = {nodes,geometry,surfaces,lod,colliders:pool.colliders};
const counts = Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length]));
const hashes = Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,json(v)]));
const summary = json(Object.values(hashes));
console.log(JSON.stringify({summary,counts,totalBytes,triangles,hashes},null,2));
if (expected !== undefined) assert.equal(summary,expected);
