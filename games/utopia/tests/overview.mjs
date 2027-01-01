import { mooring, ring } from '../src/breakwater.ts'
import { eyeHub } from '../src/eyeBearing.ts'
import { fastener } from '../src/permanentWay.ts'
import { alertTile } from '../src/tactile.ts'
import { spinner } from '../src/turbofan.ts'
import { rollerPart } from '../src/ropeway.ts'
import { civicParts } from '../src/civicObjects.ts'
import assert from 'node:assert/strict'
import * as T from 'three'
import { webPlate } from '../src/diagrid.ts'
import { escutcheon } from '../src/doorLever.ts'
import { hipTiles, eastTiles, westTiles } from '../src/roofTiles.ts'
import { Kit, marketParts, woodyDetail, groundCover, fineFoliage, shapes, closeCastings, tiledRoofs } from '../src/kit.ts'
import { landscape } from '../src/landscape.ts'
import { sample } from '../src/city.ts'
import { building } from '../src/architecture.ts'

// Evaluate the architectural pairs by name, independently of the
// renderer registries. All pre-existing geometry keeps the old distance.
const reach = new Map([[fastener,9],[eyeHub,9],[mooring,9],[ring,9],[escutcheon,9],[webPlate,9],[hipTiles,25],[westTiles,25],[eastTiles,25]])
for(const id of marketParts)reach.set(id,15)
assert.deepEqual(closeCastings, new Set([escutcheon,webPlate,...civicParts,fastener,alertTile,spinner,rollerPart,mooring,ring,eyeHub]))
assert.deepEqual(tiledRoofs, new Set([hipTiles,eastTiles,westTiles]))
const levels = new Map([...reach.keys()].map(id=>[id,new Set()]))
const k = new Kit(null, false, true)
landscape(k, true)
for (const lot of sample()) building(k, lot)
k.flush()

// Compare every pass with a full, uncached evaluation. The mirror uses
// the actual viewer's position but suppresses nearby detail.
function verify(eye, dist) {
  k.detail(eye, dist)
  let before = 0, after = 0
  for (const b of k.buckets.values()) {
    const m = b.mesh
    if (!m || !b.mat.length) continue
    const s = m.boundingSphere
    const d = eye.distanceTo(s.center) - s.radius
    const near = dist > 0 && d < dist * (fineFoliage.has(b.kind) ? .42 : .61)
    const count = b.levels ? b.levels[d > 480 ? 0 : d > 225 ? 1 : d > 109 ? 2 : 3] : b.mat.length / 16
    assert.equal(m.visible, (!b.near || near) && count > 0)
    if (!m.visible) continue
    assert.equal(m.count, count)
    const distance = woodyDetail.has(b.kind) ? 14 : groundCover.has(b.kind) || civicParts.has(b.kind) || b.kind===alertTile || b.kind===spinner || b.kind===rollerPart ? 9 : reach.get(b.kind) ?? Math.max(49, dist * .49)
    const base = b.skyline && (d > 178 || !dist) ? b.skyline
      : b.reduced && d > distance ? b.reduced : b.full
    const expected = d > 480 && b.overview ? b.overview : base
    assert(m.geometry === expected,b.kind+' at '+d+' / '+distance)
    if(levels.has(b.kind)){
      // The wheel hub is part of the silhouette even at long range.
      assert.equal(b.near,b.kind!==eyeHub)
      assert(b.reduced && b.reduced !== b.full)
      levels.get(b.kind).add(m.geometry === b.full ? 'full' : 'reduced')
    }
    assert(m.geometry.attributes.fx === b.full.attributes.fx)
    assert(m.geometry.attributes.tint === b.full.attributes.tint)
    const cost = g => (g.index?.count ?? g.attributes.position.count) * count / 3
    before += cost(base)
    after += cost(m.geometry)
  }
  return { before, after }
}
const map = new T.Vector3(87, 1148, -82)
const cost = verify(map, 150)
assert(cost.after < cost.before * .79)
assert(shapes.outcrop.index.count / 3 === 24)
assert(k.mapAltitude < map.y)
let scans = 0
const values = k.buckets.values.bind(k.buckets)
k.buckets.values = () => { scans++; return values() }
k.detail(map, 0)
k.detail(map.clone().addScalar(11), 43)
assert.equal(scans, 0)
delete k.buckets.values
for (const height of [1148, 720, 480, 232, 179, 89, 1.25, 122, 520, 913, 1148]) {
  const eye = new T.Vector3(43.5, height, 29)
  for (const quality of [150, 0, 150, 87, 0, 43])
    verify(eye, quality)
}
// The city descent above can miss a door by more than nine units.
// Approach a real populated tile on each side of every new boundary.
for(const [kind,distance] of reach){
  const b = [...k.buckets.values()].find(b=>b.kind===kind && b.mat.length)
  assert(b,kind)
  const {center,radius}=b.mesh.boundingSphere
  for(const shift of [-1,-.01,.01,-.01,1,-1]){
    verify(center.clone().add(new T.Vector3(0,0,radius+distance+shift)),150)
    assert.equal(b.mesh.geometry,shift<0?b.full:b.reduced,kind)
  }
}
for(const [kind,seen] of levels)
  assert.deepEqual(seen,new Set(['full','reduced']),kind)
k.reset()
k.at(87, 1148, -82).add('boulder', 0, 0, 0, 1, 1, 1, 0xb3aa97, 60)
k.flush()
verify(map, 150)
assert(k.mapAltitude > map.y)
console.log('PASS overview, mirror, descent, all quality levels, rebuild and map triangle budget', cost)
