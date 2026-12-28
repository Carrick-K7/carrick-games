import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { type Kit, custom, distantCanopies } from './kit.ts'
import { cafeFinish } from './cafeSurface.ts'
import { brassPlate, shadeGlass, zinc } from './porchSurface.ts'
import { pi } from './math.ts'

const patina = 0x29474c, gold = 0xdfac5b
const rolled = custom(new RoundedBoxGeometry(1, 1, 1, 2, .086))
distantCanopies.set(rolled, 'chamfer')

// Map the same stepped moulding to a jamb and a lintel. A straight run
// keeps a constant radiused section regardless of the opening width.
function run(profile: number[][], upright: boolean) {
  const path = new T.Shape(profile.map(([x,z])=>new T.Vector2(x,z)))
  const g = new T.ExtrudeGeometry(path, { depth: 1, bevelEnabled: false }).translate(0,0,-.5)
  if (upright) g.rotateX(pi / 2)
  else g.rotateX(pi / 2).rotateZ(pi / 2)
  return custom(g)
}
const section = [
  [-.5,-.5],[.5,-.5],[.5,.21],[.468,.256],[.375,.267],[.321,.411],
  [.281,.461],[.226,.482],[.16,.488],[.14,.438],[-.14,.438],[-.16,.488],
  [-.226,.482],[-.281,.461],[-.321,.411],[-.375,.267],[-.468,.256],[-.5,.21],
]
export const stile = run(section, true), crossbar = run(section, false)
export const drip = run([
  [-.5,-.5],[.5,-.5],[.482,.31],[.39,.5],[-.23,.5],[-.28,.464],
  [-.31,.371],[-.36,.27],[-.5,.188],
], false)
for (const part of [stile, crossbar, drip]) distantCanopies.set(part, 'b')

function turned(path: number[][], count: number) {
  return custom(new T.LatheGeometry(path.map(([r,y])=>new T.Vector2(r,y)),count))
}

// One diffusing shade and an overlapping spun metal bell. The rolled lip
// conceals the top of the glass even when viewed from below.
const bell = turned([
  [0,-.014],[.094,-.014],[.101,-.013],[.103,-.01],[.103,-.005],[.099,-.002],
  [.09,0],[.084,.006],[.067,.023],[.046,.04],[.037,.045],[.028,.047],[.028,.057],[0,.057],
],32)
const globe = turned([
  [0,-.086],[.046,-.086],[.054,-.084],[.059,-.079],[.062,-.069],
  [.063,-.043],[.065,.036],[.064,.072],[.06,.083],[0,.083],
],32)
const cup = turned([
  [0,-.028],[.023,-.028],[.027,-.024],[.029,-.021],
  [.061,-.012],[.071,-.008],[.074,-.004],[.074,.013],[0,.013],
],28)
const hanger = custom(new T.TubeGeometry(new T.CatmullRomCurve3([
  new T.Vector3(0, .128, .025), new T.Vector3(0, .146, .069),
  new T.Vector3(0, .148, .114), new T.Vector3(0, .135, .14),
  new T.Vector3(0, .109, .141),
]), 16, .014, 10, false))

export function porchLamp(k: Kit, x: number, y: number, wall: number) {
  const z = wall + .141
  k.add(rolled, x, y+.06, wall+.021, .102, .193, .047, patina, zinc)
  k.add(hanger,x,y,wall,1,1,1,0xb07739,brassPlate)
  k.add('disc',x,y+.122,wall+.046,.061,.014,.061,gold,brassPlate,0,pi/2)
  k.add('pole',x,y+.128,z,.049,.016,.049,gold,brassPlate)
  k.add(bell,x,y+.085,z,1,1,1,patina,zinc)
  k.add('c',x,y+.073,z,.204,.007,.204,gold,brassPlate)
  k.add(globe,x,y-.009,z,1,1,1,0xffdc99,shadeGlass)
  for (const j of [-1,1]) for (const a of [-1,1])
    k.add('pole',x+j*.048,y-.012,z+a*.048,.007,.168,.007,patina,zinc)
  k.add(cup,x,y-.102,z,1,1,1,patina,zinc)
  k.add('pole',x,y-.099,z,.149,.006,.149,gold,brassPlate)
  k.add('orb',x,y-.132,z,.047,.024,.047,gold,brassPlate)
}

const lid = run([
  [-.5,-.5],[.5,-.5],[.48,.404],[.39,.465],[.16,.49],
  [-.18,.496],[-.42,.484],[-.55,.438],[-.55,.41],[-.5,.384],
], false)
export function postBox(k: Kit, x: number, y: number, z: number, w: number, paint: number) {
  k.add(rolled, x,y,z+.063,w,.257,.137,patina,zinc)
  k.add(rolled,x,y,z+.133,w-.019,.232,.024,paint,cafeFinish.paint)
  k.add(lid,x,y+.127,z+.087,w+.037,.034,.185,gold,brassPlate,0,.15)
  k.add(rolled,x,y+.056,z+.147,w*.788,.044,.012,0x35271e)
  k.add(rolled,x,y+.073,z+.157,w*.811,.013,.029,gold,brassPlate,0,.21)
  k.add(rolled,x,y+.034,z+.149,w*.796,.006,.011,0x97683c,brassPlate)
  for (const s of [-1,1]) {
    k.add('pole',x+s*(w/2-.055),y-.108,z+.148,.014,.059,.014,patina,zinc,0,0,pi/2)
    k.add('orb',x+s*(w/2-.026),y+.074,z+.15,.01,.01,.01,gold,brassPlate)
  }
  k.add('disc',x,y-.043,z+.15,.043,.014,.043,gold,brassPlate,0,pi/2)
  k.add('plane',x,y-.043,z+.158,.005,.017,1,0x37261c)
}
