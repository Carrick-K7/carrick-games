import { Vector4 } from 'three'
import type { Dog } from './pets.ts'
import type { Lot } from './city.ts'
import { lotAngle, offset } from './curves.ts'
import { isCoffee } from './designs.ts'
import { depth, room, tables } from './interiors.ts'
import { bulbLimit } from './roomShader.ts'
import { layout } from './sectionRooms.ts'
import { dwelling, unit } from './units.ts'

export function roomUniforms() {
  return {
    roomWindow: { value: new Vector4() },
    petPatch: { value: new Vector4(0,0,0,0) },
    roomSun: { value: new Vector4() },
    roomFrame: { value: new Vector4(0, 0, 1, 0) },
    roomExtent: { value: new Vector4(0, 0, 0, 0) },
    roomBulbs: { value: Array.from({ length: bulbLimit }, () => new Vector4(0, 0, 0, 0)) },
  }
}

// One set per Display or Section, never allocated per fixture or per draw.
// Positions are relative to the unit centre. A negative radius denotes a
// diffusing shade, a positive one a downward pendant or recessed ceiling spot.
export function setRoomLights(
  uniforms: ReturnType<typeof roomUniforms>, l?: Lot | null, j = 0, sectionFloor?: number,
) {
  const frame = uniforms.roomFrame.value, extent = uniforms.roomExtent.value,
    bulbs = uniforms.roomBulbs.value
  if (!l || !room(l)) {
    if (extent.x) {
      extent.set(0, 0, 0, 0)
      uniforms.roomWindow.value.set(0, 0, 0, 0)
      uniforms.roomSun.value.set(0, 0, 0, 0)
      for (const light of bulbs) light.set(0, 0, 0, 0)
    }
    return
  }
  const section = sectionFloor !== undefined, home = dwelling(l)
  const m = layout(l, j)
  const angle = section ? 0 : lotAngle(l)
  const center = section ? { x: 0, z: 0 } : offset(l, angle, m.cx, m.cz)
  frame.set(center.x, center.z, Math.cos(angle), Math.sin(angle))
  extent.set(m.width / 2, m.depth / 2, home ? (section ? 2.1 : 3.9) : m.height + .12,
    home && !sectionFloor ? m.depth / 2 - 3.506 : 0)
  // Type, offset of the solid door, section floor and lot bearing.
  const u = unit(l, j)
  uniforms.roomWindow.value.set(home ? 1 : l.kind === 'shop' || l.kind === 'library' ? 2 : 3,
    home ? u.entry - u.x : 0, sectionFloor ?? -1, lotAngle(l))
  let i = 0
  if (home) {
    const half = m.width / 2, f = m.depth / 2
    // The ceiling is cut away in section views, but the pool of light remains.
    if (!sectionFloor) {
      bulbs[i++].set(0, 1.433, f - 1.75, 2.61)
      bulbs[i++].set(u.mirror * (half - .618 + .236), .231 + .8295 + .192, f - 4.47 - .646 + .006, -1.83)
    }
    if (sectionFloor || !section) {
      const shift = section ? -1.84 : 0
      bulbs[i++].set(0, 1.433 + 1.84 + shift, f - 1.75, 2.61)
      bulbs[i++].set(u.mirror * (half - .45), 2.788 + shift, f - 1.716, -1.76)
    }
  } else if (l.kind === 'shop' || l.kind === 'library') {
    const library = l.kind === 'library'
    for (const x of tables(library))
      bulbs[i++].set(x, (library ? 3.12 : 2.59) - .71, depth(l) - 1.031, library ? 3.49 : 2.93)
    if (library) {
      for (const x of [-1.27, 1.27]) bulbs[i++].set(x, 3.12 - .71, -1.18, 4.31)
    } else if (isCoffee(l)) {
      for (const x of [-2.35, -.528, .81]) bulbs[i++].set(x, 1.946, -.84, 2.64)
    }
  } else {
    // Clinics and civic rooms have an uninterrupted recessed ceiling.
    for (const s of [-1, 1]) bulbs[i++].set(s * 1.77, m.height - .13, .78, 3.33)
    bulbs[i++].set(-.9, m.height - .13, -.82, 2.89)
  }
  for (; i < bulbs.length; i++) bulbs[i].set(0, 0, 0, 0)
}


// Both views see the same sun, transformed to room coordinates even if
// the cutaway itself is drawn in the unrotated building frame.
export function roomDaylight(u: ReturnType<typeof roomUniforms>, minutes:number, rain:number) {
  if (u.roomWindow.value.x===0) return
  const a = (minutes/60 - 6) * Math.PI / 12, bearing = u.roomWindow.value.w
  const x = Math.cos(a), y = Math.max(.18, 1.4 * Math.sin(a) + .22)
  const z = Math.sin(a + .83) * .52 + .55
  const length = Math.hypot(x,y,z), c = Math.cos(bearing), s = Math.sin(bearing)
  u.roomSun.value.set((c*x-s*z)/length, y/length, (s*x+c*z)/length,
    Math.max(0, Math.min(1, Math.sin(a)*8)) * (1-.94*rain))
}

// Instance-local contact footprint. Use the unmirrored room coordinates
// shared by the two views, fading with the real jump and never pooling light
// in a neighbouring apartment after leaving.
export function petPatch(patch: Vector4, dog?: Dog | false) {
  if (!dog) patch.set(0,0,0,0)
  else {
    const jump=dog.action==='jump' ? Math.sin(Math.PI*dog.animation) : 0
    patch.set(dog.x,dog.back,dog.a,1-.79*jump)
  }
}
