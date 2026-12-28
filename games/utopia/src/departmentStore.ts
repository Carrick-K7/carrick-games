import { elevation as e } from './facadeSurface.ts'
import { cafeFinish } from './cafeSurface.ts'
import { finish } from './finishes.ts'
import { type Kit, cream, gold, ink, paper, sign } from './kit.ts'

const brass = 0xe9b46b,
  bronze = 0x8f5439,
  teal = 0x225568,
  clay = 0xda6b48

function luggage(k: Kit, x: number, y: number, z: number, w: number, h: number, leather: number) {
  // Turn the rounded plan upright to soften the four corners of the case.
  k.add('round', x, y + h / 2, z, w, 0.23, h, leather, finish.enamel, 0, Math.PI / 2)
  for (const side of [-1, 1]) {
    k.box(x + side * w * 0.31, y + h / 2, z, 0.041, h + 0.008, 0.244, bronze,e.dark)
    k.box(x + side * w * 0.31, y + h * 0.68, z + 0.128, 0.052, 0.044, 0.016, gold,e.bronze)
    k.box(x + side * 0.072, y + h + 0.032, z, 0.018, 0.064, 0.025, brass)
  }
  k.box(x, y + h + 0.066, z, 0.16, 0.024, 0.03, bronze,e.dark)
  // Badge, corner guards and the tongue of each buckle appear on both
  // the window cases and the corresponding stack in the cutaway.
  k.box(x,y+h*.698,z+.116,.103,.042,.011,brass,e.bronze)
  for(const side of [-1,1]){
    k.box(x+side*w*.31,y+h*.678,z+.138,.023,.022,.005,bronze,e.bronze)
    for(const corner of [-1,1])
      k.box(x+side*w*.38,y+h*(corner>0?.884:.116),z+.115,.069,.052,.017,brass,e.bronze)
  }
}

function lamp(k: Kit, x: number, y: number, z: number, height: number) {
  k.cyl(x, y + 0.022, z, 0.245, 0.044, bronze,e.bronze)
  k.cyl(x, y + height / 2, z, 0.029, height, brass,e.bronze)
  k.cyl(x, y + height, z, 0.435, 0.26, cream, 3)
  for (const dy of [-0.13, 0.13]) k.cyl(x, y + height + dy, z, 0.45, 0.018, brass,e.bronze)
}

// The cutaway repeats the window displays at the same scale, with a central
// aisle between luggage and lighting. Everything rests on the counter tops.
export function salesFloor(k: Kit) {
  const colors = [clay, teal, brass, 0x50836c, 0x8d504d]
  for (const side of [-1, 1])
    for (let row = 0; row < 3; row++) {
      const x = side * 2.1, z = (row - 1) * 2.14
      k.add('round', x, .31, z, 2.42, .18, .828, bronze)
      k.add('round', x, .602, z, 2.51, .454, .894, side < 0 ? teal : clay)
      k.add('round', x, .83, z, 2.61, .075, .96, brass)
      k.add('round', x, .891, z, 2.62, .053, .97, cream)
      for (let j = -1; j <= 1; j++) {
        const px = x + j * .785, style = (row + j + 2) % 3
        if (side < 0) luggage(k, px, .917, z, .572, .366 + style * .117, colors[row + j + 1])
        else lamp(k, px, .917, z, .464 + style * .147)
        k.box(px, .954, z + .359, .213, .07, .053, bronze)
        k.box(px, .965, z + .39, .158, .038, .012, paper)
      }
    }
}

function showcase(k: Kit, x: number) {
  const travel = x < 0,
    outer = Math.abs(x) > 3,
    side = outer ? -1 : 1
  k.box(x, 1.07, 5.58, 1.94, 1.52, 0.078, travel ? 0x265467 : 0x963f37)
  const center = x + side * 0.23
  k.add('disc', center, 1.135, 5.62, 1.07, 0.022, 1.07, brass, 21, 0, Math.PI / 2)
  k.add('disc', center, 1.135, 5.636, 1.02, 0.021, 1.02, travel ? 0x30667b : 0xad4b41, 0, 0, Math.PI / 2)
  k.box(x, 1.774, 5.98, 1.48, 0.033, 0.1, cream, 16)
  // Stepped platforms with contrasting brass edging, set back from the sill.
  for (const s of [-1, 1]) {
    const px = x + side * s * 0.395,
      top = s > 0 ? 0.657 : 0.509
    k.add('round', px, (top + 0.34) / 2, 5.98, 0.758, top - 0.34, 0.59, s > 0 ? teal : paper)
    k.box(px, top - 0.048, 6.278, 0.59, 0.018, 0.015, brass)
    if (travel) {
      if (s > 0) luggage(k, px, top, 5.98, outer ? 0.46 : 0.56, outer ? 0.645 : 0.46, outer ? clay : cream)
      else luggage(k, px, top, 6.079, 0.604, 0.35, outer ? cream : 0xa7d8c8)
    } else if (s > 0) lamp(k, px, top, 5.979, outer ? 0.52 : 0.69)
    else {
      const ceramic = outer ? 0x67b5b2 : 0xf7ce86
      k.ball(px, top + 0.183, 5.99, 0.342, 0.387, 0.342, ceramic,cafeFinish.porcelain)
      k.cyl(px, top + 0.398, 5.99, 0.135, 0.18, ceramic,cafeFinish.porcelain)
      k.cyl(px, top + 0.485, 5.99, 0.16, 0.021, brass)
      for (const lean of [-0.14, 0.045, 0.158]) {
        const end = top + 0.79 - Math.abs(lean)
        k.rod(px, top + 0.49, 5.99, px + lean, end, 5.99, 0.012, 0x588863, 0, 'pole')
        k.add('soft', px + lean, end, 5.99, 0.097, 0.084, 0.095, lean < 0 ? gold : cream)
      }
    }
  }
}

function entrance(k: Kit) {
  for (const side of [-1, 1]) {
    // Double doors, narrower sidelights and a continuous transom.
    k.box(side * 0.6, 1.006, 5.827, 1.2, 1.64, 0.61, 0x376a77)
    k.box(side * 0.373, 0.93, 6.14, 0.715, 1.177, 0.028, 0x346979, [e.flat, 1, 1, 61])
    k.box(side * 0.766, 0.869, 6.15, 0.049, 1.356, 0.08, brass)
    k.box(side * 0.965, 0.843, 6.14, 0.344, 1.27, 0.026, teal, [e.flat, 1, 1, 61])
    k.box(side * 0.373, 0.295, 6.149, 0.727, 0.136, 0.052, bronze)
    const x = side * 0.108
    for (const y of [0.639, 0.972]) k.box(x, y, 6.174, 0.021, 0.021, 0.09, brass)
    k.cyl(x, 0.805, 6.222, 0.03, 0.401, gold,e.bronze)
  }
  k.box(0, 0.863, 6.15, 0.047, 1.346, 0.074, brass)
  k.box(0, 1.533, 6.152, 2.385, 0.058, 0.083, brass)
  k.box(0, 0.206, 6.29, 2.36, 0.041, 0.419, brass)
  k.box(0, 1.866, 6.598, 3.635, 0.066, 1.294, bronze)
  for (const x of [-1.37, 1.37]) {
    k.rod(x, 2.986, x < 0 ? 6.562 : 6.125, x, 2.062, 7.153, 0.034, brass)
    k.cyl(x, 1.829, 6.88, 0.137, 0.026, cream, 16)
  }
}

// The caller supplies the plaza and service roof. Keep their seeded layout unchanged.
export function departmentStore(k: Kit, _r: () => number) {
  const near = k.near
  k.add('round', 0, 1.05, -0.27, 12.9, 1.73, 11.6, 0xd6a387)
  k.add('round', 0, 5.294, 0, 13, 6.82, 12.34, 0xe2b498, [2, 9, 3, 54])
  for (let i = 0; i < 4; i++) {
    const y = 2.035 + 2.18 * i
    k.add('round', 0, y, 0, 13.31, 0.316, 12.61, paper)
    k.add('round', 0, y - 0.166, 0, 13.23, 0.062, 12.55, brass)
  }
  // Glazed atrium with a stepped lantern on the left corner.
  k.add('round', -3.09, 5.423, 4.75, 5.21, 7.114, 3.68, 0x3d8793, [e.flat, 5, 4, 61])
  k.add('round', -3.09, 8.995, 4.75, 5.41, 0.163, 3.834, cream)
  k.add('round', -3.09, 9.165, 5.555, 4.425, 0.187, 1.712, teal)
  k.add('round', -3.09, 9.302, 5.555, 4.52, 0.105, 1.81, brass, 15)
  k.add('round', -3.09, 9.405, 5.555, 3.78, 0.129, 1.381, cream)
  k.box(2.13, 5.67, 6.347, 5.59, 1.796, 0.463, brass)
  k.box(2.13, 5.67, 6.595, 5.495, 1.702, 0.06, bronze)
  sign(k, 2.13, 5.67, 6.637, 5.43, 1.63, clay, 0)

  k.box(0, 1.029, 5.544, 10.683, 1.68, 0.101, teal)
  k.add('round', 0, 1.986, 6.531, 3.76, 0.193, 1.586, cream)
  k.add('round', 0, 1.908, 6.531, 3.8, 0.057, 1.612, brass, 15)
  for (const side of [-1, 1]) {
    k.box(side * 3.204, 0.274, 5.934, 4.144, 0.173, 0.873, ink)
    k.box(side * 3.204, 1.857, 5.947, 4.144, 0.14, 0.915, cream)
    k.box(side * 1.217, 1.024, 5.949, 0.164, 1.67, 0.975, cream)
    k.box(side * 5.24, 1.024, 5.923, 0.2, 1.67, 1.028, cream)
  }

  k.near = true
  for (const x of [-5.1, -4.095, -2.085, -1.08]) k.box(x, 5.418, 6.604, 0.048, 7.025, 0.068, brass)
  for (const y of [3.641, 5.397, 7.153]) k.box(-3.09, y, 6.601, 4.074, 0.052, 0.052, cream)
  for (const side of [-1, 1]) {
    k.box(side * 3.212, 0.364, 5.946, 3.886, 0.043, 0.931, brass)
    k.box(side * 3.212, 1.785, 6.38, 3.911, 0.047, 0.078, brass)
    for (const x of [1.22, 3.22, 5.245]) k.box(side * x, 1.079, 6.413, 0.066, 1.449, 0.098, brass)
    for (const x of [2.22, 4.22]) showcase(k, side * x)
  }
  for(const side of [-1,1]){
    k.box(side*3.221,1.754,6.392,3.956,.021,.031,0xf3d291,16)
    k.box(side*3.22,.444,6.392,3.996,.077,.052,0x487589,e.balustrade(3.996,.077))
    for(const j of [-1,1])
      k.box(side*3.21+j*.973,1.676,6.39,1.794,.101,.022,0x6894a2,e.balustrade(1.794,.101))
    k.box(side*.814,1.651,6.177,.612,.094,.042,0x4e8b91,e.balustrade(.612,.094))
    k.box(side*2.105,1.995,6.25,.629,.051,.26,brass,e.bronze)
  }
  entrance(k)
  k.near = near
}
