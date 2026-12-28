import { cup, saucer, upright } from './pottery.ts'
import { cafeFinish as glaze } from './cafeSurface.ts'
import { blade, trowel, cog, dip, hoop, jersey, leaf, shorts, tyre } from './gardenCraft.ts'
import { zinc } from './porchSurface.ts'
import { type Kit, cream, ink, iron } from './kit.ts'
import { pi } from './math.ts'

// The caller owns the unit transform and detail tier. All offsets start at
// the footprint centre, with the street on the positive Z side.
const timber = 0xb67144, honey = 0xde9d55, slate = 0x243d46, steel = 0xb1c7c2
const cloth=[96,1], denimWash=[96,2], bloom=[96,3]

export function planter(k: Kit, x: number, y: number, z: number, tone: number) {
  k.box(x, y + 0.076, z, 0.579, 0.122, 0.18, timber)
  k.box(x, y + 0.142, z, 0.612, 0.032, 0.207, honey)
  k.box(x, y + 0.158, z, 0.568, 0.014, 0.162, 0x624433)
  for (const s of [-1, 1]) k.box(x + s * 0.226, y + 0.011, z, 0.054, 0.022, 0.169, slate)

  for(const s of [-1,1]){
    k.box(x+s*.236,y+.073,z+.093,.023,.119,.012,slate,zinc)
    for(const h of [.044,.114])
      k.add('pole',x+s*.236,y+h,z+.101,.012,.009,.012,steel,zinc,0,pi/2)
  }
  for(let i=-2;i<=2;i++){
    const u=x+i*.109, h=y+[.311,.353,.396,.332,.358][i+2]
    const v=z+(i%2===0?.032:-.026)
    const petal=i===0||i===-2?cream:tone
    k.rod(u,y+.159,v,u,h,v,.009,0x43815a)
    for(const s of [-1,1]){
      k.add(leaf,u+s*.032,y+.214+.019*s,v,.112,.044,.079,
        s>0?0x40865b:0x7eae51,bloom,s===1?-.275:pi-.235,0,.589)
    }
    for(let j=0;j<7;j++){
      const a=(j+.37*i)*2*pi/7
      k.add(blade,u-.033*Math.sin(a),h+.033*Math.cos(a),v,.039,.071,.029,petal,bloom,0,0,a)
    }
    k.add('orb',u,h,v+.015,.043,.043,.027,0xffbc43,bloom)
    k.add('orb',u,h,v-.014,.039,.039,.022,0x749f43,bloom)
  }
}

export function rack(k: Kit, x: number, y: number, z: number, tone: number) {
  for (const s of [-1, 1]) {
    const u = x + s * 0.41
    for (const a of [-1, 1])
      k.rod(u + a * 0.011, y + 0.01, z + a * 0.099, u + a * 0.011, y + 0.635, z, 0.022, steel, 0, 'b')
    k.box(u, y + 0.012, z, 0.063, 0.024, 0.236, slate)
    k.box(u, y + 0.62, z, 0.043, 0.043, 0.06, honey)
  }
  k.box(x, y + 0.624, z, 0.865, 0.021, 0.026, slate)
  k.box(x, y + 0.104, z - 0.083, 0.822, 0.017, 0.017, steel)
  k.add(jersey, x - 0.18, y + 0.279, z, 1, 1, 1, tone, cloth)
  const denim = tone === 0x456689 ? 0x9b5541 : 0x456689
  k.add('round',x+.205,y+.581,z,.256,.077,.036,denim,[96,0])
  k.box(x+.205,y+.602,z,.254,.003,.038,0xdeb684)
  k.add('disc',x+.205,y+.608,z+.019,.014,.003,.014,honey,glaze.brass,0,pi/2)
  for (const s of [-1,1]) {
    k.add(shorts[s>0?1:0],x+.205+s*.071,y+.371,z,1,1,1,denim,denimWash)
    for (const mid of [-.18,.205]){
      const u=x+mid+s*.088
      for(const side of [-1,1])
        k.add('round',u,y+.628,z+side*.019,.018,.065,.011,honey,0,0,side*.19)
      k.rod(u-.013,y+.627,z,u+.013,y+.627,z,.014,slate,zinc)
    }
  }
}

export function cycle(k: Kit, x: number, y: number, z: number, tone: number) {
  for (const s of [-1, 1]) {
    const u = x + s * 0.214
    k.add(tyre, u, y + 0.128, z, 1, 1, 1.25, 0x24303e)
    k.add(hoop,u,y+.128,z,1,1,1.29,steel,zinc)
    for(let i=0;i<10;i++)
      k.add('pole',u,y+.128,z,.0036,.194,.0036,steel,zinc,0,0,pi*i/10)
    k.box(u, y + 0.128, z, 0.033, 0.032, 0.064, honey)
  }
  // Dropped top tube, saddle and fork, in front of the spokes.
  const tube = (a: number, b: number, c: number, d: number, color = tone) =>
    k.rod(x + a, y + b, z + 0.024, x + c, y + d, z + 0.024, 0.023, color, glaze.paint, 'c')
  tube(-0.214, 0.128, -0.028, 0.12)
  tube(-0.214, 0.128, -0.077, 0.278)
  tube(-0.028, 0.12, -0.089, 0.315)
  tube(-0.028, 0.12, 0.158, 0.31)
  tube(-0.063, 0.239, 0.111, 0.265)
  tube(0.214, 0.128, 0.148, 0.357)
  tube(0.148, 0.347, 0.175, 0.402, iron)
  k.add(cog,x-.028,y+.12,z+.05,1,1,1.3,steel,zinc)
  for(const side of [-1,1]){
    k.rod(x-.214,y+.128+side*.013,z+.051,x-.028,y+.12+side*.034,z+.051,.0054,ink,zinc)
    k.rod(x-.214,y+.128,z+side*.024,x-.077,y+.278,z,.013,tone,glaze.paint)
    k.rod(x+.214,y+.128,z+side*.024,x+.156,y+.319,z+.014,.015,tone,glaze.paint)
    k.add('disc',x+side*.214,y+.128,z+.036,.021,.013,.021,steel,zinc,0,pi/2)
  }
  k.add('orb',x+.183,y+.347,z+.027,.054,.047,.056,cream,glaze.porcelain)
  k.add('orb', x - 0.079, y + 0.317, z, 0.153, 0.052, 0.13, slate)
  k.box(x + 0.175, y + 0.402, z, 0.017, 0.017, 0.257, steel)
  for (const s of [-1, 1]) k.box(x + 0.175, y + 0.402, z + s * 0.104, 0.029, 0.026, 0.064, slate)
  k.add('pole', x - 0.028, y + 0.12, z + 0.044, 0.049, 0.019, 0.049, honey, glaze.brass, 0, pi / 2)
  k.box(x - 0.028, y + 0.094, z + 0.059, 0.016, 0.065, 0.012, slate)
  k.box(x - 0.028, y + 0.063, z + 0.072, 0.045, 0.018, 0.05, slate)
  k.rod(x - 0.045, y + 0.173, z + 0.024, x - 0.074, y + 0.006, z - 0.091, 0.014, iron, 0, 'b')
}

export function patio(k: Kit, x: number, y: number, z: number, tone: number) {
  const u = x - 0.226, chair = x + 0.244
  k.add('disc',u,y+.334,z,.454,.038,.454,timber,glaze.slab)
  k.add('disc',u,y+.318,z,.457,.01,.457,0x89492c,glaze.crosspiece)
  k.add('pole', u, y + 0.169, z, 0.044, 0.31, 0.044, ink)
  k.add('pole', u, y + 0.012, z, 0.268, 0.024, 0.268, ink)
  k.add(saucer,u+.071,y+.353,z,.182,.017,.182,cream,glaze.porcelain)
  k.add(cup,u+.071,y+.3608,z,.452,.454,.452,cream,glaze.cup,.27)
  k.add(upright,u+.071,y+.3608,z,.452,.454,.452,cream,glaze.porcelain,.27)
  k.add('disc',u+.071,y+.414,z,.082,.003,.082,0x57312b,glaze.coffee)
  k.add('round',u-.093,y+.355,z-.026,.105,.004,.167,0xf4e1c3,glaze.weave,-.17)
  k.rod(u-.093,y+.36,z+.038,u-.113,y+.36,z-.082,.009,steel,zinc)
  k.add('orb',u-.113,y+.36,z-.082,.023,.007,.035,steel,zinc,.17)
  // A slatted bistro chair facing in towards the table.
  for (const s of [-1, 1]) {
    const v = z + s * 0.139
    k.rod(chair - 0.155, y + 0.0101, v, chair + 0.125, y + 0.227, v, 0.025, slate, 0, 'b')
    k.rod(chair + 0.165, y + 0.0101, v, chair - 0.125, y + 0.227, v, 0.025, slate, 0, 'b')
    k.rod(chair + 0.121, y + 0.221, v, chair + 0.182, y + 0.558, v, 0.029, timber, 0, 'b')
  }
  for (let i = -1; i <= 1; i++) {
    k.add('round',chair+i*.105,y+.236,z,.1,.029,.343,tone,glaze.slab)
    for(const s of [-1,1]){
      k.cyl(chair+i*.105,y+.251,z+s*.135,.013,.005,steel,zinc)
      k.rod(chair+.167+i*.012,y+.468+i*.066,z+s*.139,
        chair+.18+i*.012,y+.468+i*.066,z+s*.139,.016,steel,zinc)
    }
    k.add('b', chair + 0.161 + i * 0.012, y + 0.468 + i * 0.066, z, 0.032, 0.061, 0.346, tone, 0, 0, 0, -0.18)
  }
}

export function tools(k: Kit, x: number, y: number, z: number, tone: number) {
  const u = x - 0.029
  k.add(dip,u,y,z,1,1,1,tone,glaze.paint)
  k.add('disc',u,y+.009,z,.19,.014,.19,ink,zinc)
  k.add('lowring',u,y+.148,z,.198,.198,.624,honey,glaze.brass,0,pi/2)
  k.add('disc',u,y+.105,z,.161,.004,.157,slate,[92,2])
  k.rod(u + 0.046, y + 0.043, z, x + 0.169, y + 0.204, z, 0.031, tone, 0, 'pole')
  k.add('disc',x+.168,y+.207,z,.082,.029,.082,honey,glaze.brass,0,0,-.76)
  k.add('disc',x+.178,y+.218,z,.069,.004,.069,steel,zinc,0,0,-.76)
  for(let j=0;j<13;j++){
    const radius=j<4?.011:.026,a=j<4?pi*j/2:2*pi*j/9
    const d=radius*Math.cos(a)
    k.add('pole',x+.18+d*.725,y+.22-d*.689,z+radius*Math.sin(a),.005,.003,.005,slate,0,0,0,-.76)
  }
  for (const s of [-1, 1])
    k.rod(u + s * 0.078, y + 0.151, z, u + s * 0.056, y + 0.244, z, 0.017, ink, 0, 'b')
  k.box(u, y + 0.242, z, 0.13, 0.021, 0.022, timber)
  // The short trowel leans against the can.
  k.add(trowel,x-.158,y,z+.026,1,1,1,steel,zinc)
  k.rod(x - 0.152, y + 0.07, z + 0.026, x - 0.123, y + 0.217, z + 0.026, 0.018, iron, 0, 'pole')
  k.add('pole', x - 0.113, y + 0.254, z + 0.026, 0.039, 0.098, 0.039, timber, 0, 0, 0, -0.208)
}
