import { dock, lorry, shippingBox } from './freightYard.ts'
import { cottage, swan } from './lakeside.ts'
import { lakePier, finger, boardwalk } from './jetty.ts'
import { yacht, mooring } from './yacht.ts'
import { labDoor, arrayMount, orbits, labConnector, pavilion } from './researchPark.ts'
import { teaHouse, streetGate } from './oldTown.ts'
import { collegeColumn, collegeClock, collegeDoor, racecourse, sash } from './academy.ts'
import { masonry } from './brick.ts'
import { elevation as arch } from './facadeSurface.ts'
import { Kit, sign, labels, paper, cream, glass, ink, gold } from './kit.ts'
import { tree, shrub, palm } from './botany.ts'
import { sin, cos, pi } from './math.ts'
import { sites, siteSize, type Site } from './quarters.ts'
const jade = 0x237f78,
  wood = 0xad6944,
  brick = 0xb86245,
  path = 0xefe0c1,
  roof = 0x4b5e64
type R = () => number
function plaque(k: Kit, text: string, x: number, y: number, z: number, w: number, c = jade) {
  k.box(x, y, z, w, 0.98, 0.15, c)
  sign(k, x, y, z + 0.086, w - 0.13, 0.83, c, labels.indexOf(text))
}
function lamp(k: Kit, x: number, z: number) {
  k.cyl(x, 1.48, z, 0.11, 2.8, ink)
  k.cyl(x, 2.89, z, 0.52, 0.56, cream, 9)
  k.cyl(x, 3.2, z, 0.66, 0.12, ink)
}
function academy(k: Kit, r: R) {
  // Georgian brick wings and covered colonnade shelter the quadrangle.
  for (const side of [-1, 1]) {
    const x = side * 8.4
    k.box(x, 3.8, -10, 12.7, 7.27, 7.5, brick, masonry(12.7,7.27,7.5))
    k.box(x, 7.49, -10, 13.4, 0.27, 8.1, cream)
    k.add('wedge', x, 8.54, -10, 13.73, 1.96, 8.4, roof)
    k.box(x, 3.16, -5.21, 13.59, 0.37, 2.55, cream)
    k.box(x, 0.29, -5.21, 13.65, 0.3, 2.6, path)
    for(let i=-3;i<=3;i++){
      collegeColumn(k,x+i*2.07)
      const u=x+i*1.791
      if(Math.abs(u)>3.475){
        for(let j=0;j<3;j++)sash(k,u,[1.731,4.417,6.314][j],-6.25,1.015,j===0?1.762:1.274,i*3+j)
      }
      for(let j=0;j<3;j++)sash(k,u,[1.731,4.417,6.314][j],-13.75,1.108,1.382,47+i*3+j,pi)
    }
    for(let j=-1;j<=1;j++)for(const y of [1.731,4.417,6.314])
      sash(k,side*14.75,y,-10+j*2.02,1.152,1.399,j+16,side*pi/2)
    for(const y of [.578,3.54,5.41,7.145]){
      k.box(x,y,-10,12.891,.16,7.746,cream,arch.stone(12.891,.16,7.746))
    }
    for (let j = 0; j < 7; j++) tree(k, side * 15, -13 + j * 4.32, 4.21 + r() * 2, r, 0.13, j === 4)
    for (let j = 0; j < 3; j++) {
      lamp(k, side * 12.6, -1 + j * 6.71)
      shrub(k, side * 13.26, 1 + j * 6.35, 1.96, r)
    }
  }
  k.box(0, 5.68, -8.2, 5.64, 11.1, 8.15, brick, masonry(5.64,11.1,8.15))
  for (let j = 0; j < 4; j++) k.box(0, [3.42, 7.3, 8.21, 11.2][j], -8.2, 6.26, 0.28, 8.61, cream)
  k.add('wedge', 0, 12.4, -8.2, 6.34, 2.21, 8.87, jade)
  k.cyl(0, 14.1, -8.2, 0.12, 2.2, gold)
  k.ball(0, 15.25, -8.2, 0.4, 0.4, 0.4, gold, 9)
  collegeClock(k)
  collegeDoor(k)
  for(const j of [-1,0,1])sash(k,j*1.474,5.351,-4.125,1.045,2.489,21+j)
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const y=.513+i*.483
      k.box(side*2.631,y,-4.111,.328+.058*(i%2),.411,.173,cream,arch.stone(.374,.411,.173))
    }
    for(const z of [-5.165,-7.151,-9.236,-11.169])
      sash(k,side*2.82,9.673,z,1.041,1.573,82,side*pi/2)
  }
  for(let i=-6;i<=6;i++)k.box(i*.426,10.977,-4.027,.219,.205,.233,cream)
  plaque(k, '杉谷大学', 0, 3.298, -3.834, 4.7, ink)
  k.box(0, 0.17, 5, 3, 0.05, 23, path)
  racecourse(k)
}
function oldTown(k: Kit, r: R) {
  k.box(0, 0.143, 0, 25.8, 0.08, 25.8, 0xdbc8a8)
  for (let j = -12; j <= 12; j++) k.box(0, 0.186, j, 9, 0.01, 0.026, 0xc3a988)
  for (const s of [-1, 1]) {
    for(let j=0;j<4;j++)teaHouse(k,s,j,r)
    k.cyl(2.86 * s, 2.36, 11.37, 0.31, 4.354, brick)
    tree(k, 10.4 * s, 10.04, 4.19, r, 0.22, true)
  }
  streetGate(k)
  plaque(k, '枫桥老街', 0, 3.91, 11.74, 4.52, 0x883722)
}
function innovation(k: Kit, r: R) {
  k.box(0, 0.163, 0, 25, 0.066, 27, path)
  for (const s of [-1, 1]) {
    const x = s * 7.61,
      h = s < 0 ? 14 : 10
    k.add('round', x, h * 0.5, -3, 8.96, h, 16.48, glass, [31, 7, h / 2, 21])
    for (let i = 2; i <= h; i += 2) {
      k.add('round', x, i, -3, 9.66, 0.36, 17.23, cream)
      k.add('round', x, i - 0.26, -3, 9.31, 0.19, 16.94, jade)
      if (i % 4 === 2) for (let b = 0; b < 3; b++) shrub(k, x - 2.7 + b * 2.15, 5.31, 0.97, r, i + 0.11)
    }
    for (const d of [-1, 1]) k.box(x + 3.27 * d, h / 2, 5.28, 0.25, h, 0.38, wood)
    k.add('round', x, h + 0.29, -3, 8.89, 0.14, 16.3, 0x90b569)
    labDoor(k,x)
    for (let i = -2; i <= 2; i++)arrayMount(k,x,h,-4.2+i*2.4)
    for (let i = -2; i <= 2; i++) tree(k, 13.24 * s, i * 5.49, 3.91 + r() * 2, r, 0.18)
    k.add('round', x, 0.37, 9.13, 7.63, 0.39, 2.24, cream)
    for (let j = -2; j <= 2; j++) shrub(k, x + j * 1.32, 9.13, 1.26, r, 0.57)
    lamp(k, s * 3.2, 11.67)
  }
  k.box(0, 7.31, 0.62, 7.6, 2.34, 3.45, glass, [31, 6, 1, 33])
  for (const s of [-1, 1]) k.box(0, 7.31 + s * 1.15, 0.62, 7.75, 0.26, 3.85, cream)
  plaque(k, '晴川科技园', 0, 7.31, 2.46, 6.06)
  orbits(k)
  labConnector(k)
}
function lakeside(k: Kit, r: R) {
  k.add('disc', 0, 0.16, -0.92, 32.6, 0.08, 23.6, path)
  k.add('disc', 0, 0.22, -0.92, 29.6, 0.08, 20.8, 0x65afad, 14)
  k.add('disc', -0.11, 0.27, -1.27, 27.62, 0.04, 18.56, 0x479b9e, 14)
  for (let i = -2; i <= 2; i++) {
    const x = i * 6.76
    cottage(k,x,i)
    for (const side of [-1, 1]) {
      shrub(k, x + side * 2.31, -11.42, 1.63, r)
    }
    tree(k, x + 2.88, -12.18, 3.41 + r() * 1.56, r, 0.2, i % 2 === 0)
  }
  for (let j = 0; j < 21; j++) {
    const a = pi * (0.042 + (0.92 * j) / 20)
    const x = 17.38 * cos(a),
      z = 13.35 * sin(a)
    if (Math.abs(x) > 3.5) tree(k, x, z, 3.22 + r() * 3.21, r, 0.13, j % 5 === 1)
    if (j % 3 === 0) lamp(k, x * 0.9, z * 0.91)
  }
  for (let j = 0; j < 28; j++) {
    const x = (r() - 0.5) * 21,
      z = (r() - 0.5) * 10
    k.box(x, 0.3, z, r() * 1.45 + 0.29, 0.015, 0.062, 0x94d5cf, 0, 0.25)
  }
  k.box(0, 0.177, 16.86, 2.64, 0.074, 4.91, path)
  lakePier(k)
  for(const s of [-1,1]){
    k.box(s * 6, 0.62, 14.57, 4.2, 0.61, 0.64, wood)
  }
  plaque(k, '白石湖', 6, 1.21, 14.58, 3.82)
  for (let i = 0; i < 3; i++) {
    const x = -6.9 + i * 1.23
    swan(k,x,1-i*.57)
  }
}
function marina(k: Kit, r: R) {
  k.box(0, -0.57, 11.37, 30.6, 1.44, 9.13, 0xd7c6af)
  for (let j = -1; j <= 1; j += 2) {
    k.add('round', j * 8.25, 1.9, 11.45, 8.9, 3.56, 5.22, paper, [2, 5, 2, 12])
    k.add('round', j * 8.25, 3.86, 11.45, 9.29, 0.35, 5.8, jade)
    k.box(j * 8.25, 1.51, 14.11, 6.6, 2.54, 0.11, glass, [1, 6, 1, 7])
    k.box(j * 8.25, 2.89, 14.77, 8.82, 0.15, 1.71, cream)
    pavilion(k,j*8.25)
    palm(k, j * 3.21, 10.8, 4.57, r)
    palm(k, j * 13.52, 8.93, 3.62, r)
    plaque(k, j > 0 ? '风铃帆船会' : 'UTOPIA', j * 8.25, 3.52, 14.16, 6.92)
  }
  boardwalk(k,0,-3.789,2.102,21.421,.15,true)
  for(let j=0;j<4;j++){
    const z=4-j*5.89
    finger(k,z,j===3)
    if(j===3)continue
    for(const s of [-1,1]){
      yacht(k,s*6.7,z-3.02,(j+s+2)%3!==2)
      mooring(k,s*6.7,z-3.02)
    }
  }
}
function logistics(k: Kit) {
  k.box(0, -0.55, 0, 24, 1.41, 24, 0x989e9b)
  k.box(11.91, -0.61, 3.82, 6.66, 1.48, 15.97, 0x989e9b)
  k.box(0, -0.53, 14.83, 7.98, 1.36, 6.18, 0x989e9b)
  for (const s of [-1, 1]) k.box(s * 3.92, 0.179, 14.76, 0.103, 0.042, 6.04, gold)
  k.box(0,3.065,-5.45,22.84,5.82,11.97,0xe7e1cf,63)
  for(let i=-2;i<=2;i++)dock(k,i*4.33)
  for(const s of [-1,1]){
    lorry(k,4.33*s,s>0?0x2c8987:brick)
    for(let j=0;j<3;j++)shippingBox(k,s*9.58,j)
  }
  plaque(k,'西港物流',0,5.09,.721,6.64)
}
export function districtModel(k: Kit, kind: Site, r: R) {
  const w = siteSize[kind]
  if (kind !== 'depot' && kind !== 'marina') {
    k.add('round', 0, 0.067, 0, w, 0.14, w, 0xa2c681, 8)
    k.box(0, 0.158, w / 2, 3.27, 0.074, Math.max(4, 2 * (sites[kind].gap - 4.35)), path)
  }
  if (kind === 'campus') academy(k, r)
  if (kind === 'lab') innovation(k, r)
  if (kind === 'market') oldTown(k, r)
  if (kind === 'lake') lakeside(k, r)
  if (kind === 'marina') marina(k, r)
  if (kind === 'depot') logistics(k)
}
