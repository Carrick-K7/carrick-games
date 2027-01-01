import { floating as boat } from './shipyard.ts'
export { floating as boat } from './shipyard.ts'
import type { CourierGround } from './courierGround.ts'
import { tyrePlane } from './tyrePlane.ts'
import { enamelPaint, smokedGlass } from './vehicleSurface.ts'
import { parkingPaint } from './driveMap.ts'
import { cockpitArt, coupeArt } from './coupeArt.ts'
import { incidentArt } from './incidentArt.ts'
import { emergencyVehicle } from './emergencyArt.ts'
import { cafeMotion, cafeHands } from './cafeArt.ts'
import { petScene } from './petView.ts'
import { courier } from './courier.ts'
import { cycleMotion } from './cycleArt.ts'
import { lotAngle } from './curves.ts'
import { working } from './works.ts'
import { parkMotion } from './parkArt.ts'
import { liftCars } from './stationModels.ts'
import { bridgeCars } from './bridgeModels.ts'
import { express } from './lightRail.ts'
import { busBody } from './bus.ts'
import { freightDetail, coachDetail } from './fleetDetail.ts'
import { commercial, greenhouse, models } from './coachwork.ts'
import { runningLights, wheels } from './runningGear.ts'
import { building } from './architecture.ts'
import { gardens } from './gardens.ts'
import type { Lot } from './city.ts'
import { household } from './living.ts'
import { dwelling } from './units.ts'
import { amuse } from './park.ts'
import { boardHeight, ferry } from './places.ts'
import { harvest } from './village.ts'
import { cabins } from './heights.ts'
import { traffic } from './airport.ts'
import { vessels } from './water.ts'
import { serviceTypes } from './hulls.ts'
import { pedestrian } from './residents.ts'
import { fleet } from './fleet.ts'
import { Kit, sign, labels, ink, cream, paper, iron } from './kit.ts'
import { signals } from './landscape.ts'
import { schoolClock } from './civicDetails.ts'
import { spin } from './architecture.ts'
import { pi } from './math.ts'
import { type Car, type Simulation } from './simulation.ts'
import { Frustum, Matrix4, Sphere, type PerspectiveCamera } from 'three'
import { cabin, type Street } from './street.ts'
const frustum = new Frustum(),
  matrix = new Matrix4(),
  ball = new Sphere()
function visible(a: { x: number; y: number; z: number }, r: number) {
  ball.center.set(a.x, a.y + 0.65, a.z)
  ball.radius = r
  return frustum.intersectsSphere(ball)
}
const black = 0x213344,
  red = 0xfe5134,
  warm = 0xffeca8
export function car(k: Kit, c: Car, close: boolean, far = false, detail = close, fine = true) {
  const plane = tyrePlane(c)
  k.at(c.x, plane.y, c.z, c.a).grade(plane.slope)
  const t = c.kind,
    bus = t === 2 || t === 11 || t === 13,
    truck = t === 3 || t === 10,
    suv = t === 7,
    [_, L, w] = fleet[t],
    col = c.color,
    paint = close ? 'round' : 'b',
    sports = t === 5,
    pickup = t === 8,
    camper = t === 9,
    model = models[t],
    belt = model?.belt ?? (bus ? .73 : .68),
    rad = model?.r ?? (bus ? .24 : .208)
  if (close) k.add(model?.body ?? commercial[t]!, 0, 0, 0, 1, 1, 1, col, enamelPaint)
  else k.add(paint, 0, (belt + 0.16) * 0.5, 0, L, belt - 0.16, w, col, enamelPaint)
  if (c.ev) {
    const Y = model!.h + (model!.estate ? .228 : .114)
    k.cyl(0, Y, 0, 0.37, 0.134, 0x1f4155)
    k.cyl(0, Y + 0.064, 0, 0.34, 0.066, c.ev.order ? 0xffbd61 : 0x56fff1, 10)
    if (close) {
      for (const s of [-1, 1]) k.box(0, 0.51, s * w * 0.505, L * 0.7, 0.057, 0.014, 0x008d90)
      if (c.parking?.phase === 'park' && c.ev.soc < 98)
        k.add('lowring', 0, 1.77, 0, 0.58, 0.58, 0.58, 0x48ffe6, 10, 0, Math.PI / 2)
    }
  }
  if (far) {
    const H = bus ? (t === 11 ? 1.96 : t === 13 ? 1.28 : 1.48) - belt : truck ? .96 : model!.ch
    k.box(
      0,
      belt + H * 0.44,
      0,
      L * (bus ? 0.988 : truck ? 0.844 : 0.682),
      H * 0.92,
      w * 0.926,
      truck ? 0xe5ddd4 : black,
    )
    k.box(0, belt + H * 0.902, 0, L * (bus ? 0.975 : truck ? 0.824 : 0.605), 0.113, w * 0.89, col)
    k.box(0.5 * L, belt * 0.626, 0, 0.046, 0.162, w * 0.726, warm, c.parking?.phase === 'park' ? 0 : 9)
    k.box(-0.5 * L, belt * 0.611, 0, 0.048, 0.139, w * 0.788, red, c.parking?.phase === 'park' ? 0 : 9)
    return
  }
  k.box(0, .213, 0, L - (model ? .31 : .11), .134, w * (close ? .496 : .968), 0x243844)
  const occupant = (x: number, y: number, z: number, h: number, side: number) => {
    if (c.parking?.phase === 'park') return
    const rider = c.ev?.order?.aboard ? c.ev.order.p : c.onboard
    const person = side > 0 === (!!c.ev || c.kind === 1 || bus) ? rider : undefined
    const index = person?.id ?? c.id
    const skin = [0xb5a58b, 0xceab8b, 0x916c5d, 0xaf9982][index % 4]
    const hair = index % 2 ? 0x1b2d37 : 0x3d393c
    k.ball(x, y - h * 0.26, z, 0.295, h * 0.54, 0.038, person?.clothes ?? 0x38586a)
    k.ball(x, y + h * 0.04, z, 0.171, h * 0.51, 0.041, skin)
    k.ball(x - 0.021, y + h * 0.17, z + side * 0.007, 0.187, h * 0.35, 0.045, hair)
    k.ball(x + 0.049, y + h * 0.042, z + side * 0.021, 0.021, 0.026, 0.011, ink)
    k.rod(x + 0.043, y - 0.07, z, x + 0.205, y - 0.038, z, 0.037, 0x798e93)
  }
  if (bus) {
    if (close && !detail) occupant(L * .5 - .47, 1.052, -w * .496, .46, -1)
    if (close && !detail && c.onboard) occupant(-.38, 1.052, w * .496, .46, 1)
    busBody(k, c, close, detail)
    if (detail) coachDetail(k, t, L, w)
  } else if (truck) {
    const cc = t === 10 ? 0x85bbc7 : cream
    k.box(-.568, 1.074, 0, L-1.12, 1.112, w+.022, cc, enamelPaint)
    k.add(paint, L * 0.5 - 0.56, 0.974, 0, 0.974, 0.608, w * 0.95, black, smokedGlass)
    k.box(L * 0.5 - 0.56, 1.31, 0, 1.02, 0.12, w, col, enamelPaint)
    k.box(-0.573, 0.82, 0, L - 1.11, 0.136, w + 0.032, t === 10 ? paper : col)
    if (close) occupant(L * 0.5 - 0.536, 0.98, -w * 0.48, 0.55, -1)
    if (t === 10) k.box(L * 0.5 - 1.06, 1.471, 0, 0.34, 0.249, 0.97, cream, enamelPaint)
    if (c.delivery && close) {
      const label = labels.indexOf('鲜送 117')
      k.box(-L / 2 - 0.061, 1.164, 0, 0.032, 0.305, 0.987, 0x117269)
      sign(k, -L / 2 - 0.082, 1.164, 0, 1.02, 0.285, 0x117269, label, -pi / 2)
      for (const side of [-1, 1]) {
        k.box(-0.6, 1.198, side * w * 0.539, 1.75, 0.418, 0.025, 0x117269)
        sign(k, -0.6, 1.198, side * w * 0.555, 1.76, 0.396, 0x117269, label, side > 0 ? 0 : pi)
      }
    }
    if(detail)freightDetail(k,L,w,col,t===10,!!c.delivery)
    else if(close)for(const side of [-1,1])
      k.box(-L*.5-.053,1.074,side*.245,.03,1.045,.03,iron)
  } else if (model) {
    const { h: roof, ch, cx } = model
    greenhouse(k, model, col, close, detail)
    if (close && c.parking?.phase !== 'park') {
      if (!c.ev) occupant(cx + .146, belt + ch * .49, -w * .441, ch, -1)
      if (c.onboard || c.ev?.order?.aboard) occupant(cx - .237, belt + ch * .49, w * .441, ch, 1)
    }
    if (t === 1) {
      k.add('round', 0, roof + .12, 0, .214, .14, .426, cream, c.parking?.phase === 'park' ? 0 : 9)
      if (detail) {
        k.box(0, roof + .057, 0, .252, .038, .46, black)
        for (let i = -2; i <= 2; i++) k.box(0, roof + .12 + (i % 2 ? .018 : -.018), i * .048, .22, .035, .048, black)
      }
    }
    if (sports) {
      k.box(-0.935, 0.675, 0, 0.132, 0.07, 1.043, ink)
      k.box(.583, .588, 0, .326, .018, .142, cream)
      k.add('b', .895, .556, 0, .309, .016, .142, cream, 0, 0, 0, -.217)
      for (const s of [-1, 1]) k.box(-.935, .623, .29 * s, .06, .086, .067, ink)
    }
    if (camper || t === 4) k.add('round', -0.2, roof + 0.103, 0, 0.86, 0.132, 0.72, camper ? cream : ink)
    if (camper) k.box(0, 0.679, 0, L + 0.002, 0.178, w + 0.013, cream)
    if (pickup) {
      k.box(-0.846, 0.778, 0, 0.94, 0.044, 0.86, ink)
      for (let j of [-1, 1]) k.box(-0.846, 0.83, j * 0.491, 0.963, 0.14, 0.092, col)
    }
    if (suv) k.add('c', -L * 0.5, 0.627, 0, 0.533, 0.179, 0.533, ink, 0, 0, 0, pi / 2)
  }
  wheels(k, c, rad, close, detail, fine)
  runningLights(k, c, belt, close, detail)
}
function surroundings(k: Kit, t: number) {
  vessels(t).forEach((v, i) =>
    boat(k, v.x, v.y, i === 3 ? ferry(t).a : Math.atan2(-v.w, v.z), t, serviceTypes[i]),
  )
  traffic(k, t)
}
export function move(k: Kit, w: Simulation, cam: PerspectiveCamera, street: Street | null, moving?: Lot | null, deliveryFloor?: CourierGround) {
  const eye = cam.position
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  k.reset(eye)
  if (eye.y < -1 && w.rides.mode === 'dive') {
    w.rides.breakers.draw(k, 'dive', w.t)
    k.flush()
    return
  }
  const enclosed = cam.userData.closedRoom
  const shop = w.breakfast.shop
  const cafe =
    shop &&
    ((enclosed && shop === enclosed) || (!enclosed && Math.hypot(eye.x - shop.x, eye.z - shop.z, eye.y) < 18))
      ? w.breakfast.scene(w)
      : undefined
  if (cafe && shop) {
    k.at(shop.x, 0, shop.z, lotAngle(shop))
    cafeMotion(k, cafe)
    k.at()
  }
  if (enclosed) {
    const j = street?.unit ?? w.rooms.watching?.visit?.unit ?? 0
    const floor = street?.upstairs ? 1 : w.rooms.watching?.visit?.floor ?? 0
    if (dwelling(enclosed)) {
      household(k, w, enclosed, j)
      const pet = !floor && w.pets.at(enclosed, j)
      if (pet) petScene(k, pet)
    } else building(k, enclosed)
    for (const p of w.rooms.blocks.get(enclosed.id) ?? [])
      if (p.visit?.unit === j && ((p.visit.floor ?? 0) === floor || p.visit.motion?.stair) && !p.visit.waiting && visible(p, 1.84))
        pedestrian(k, p, 4, false, w.t, cafeHands(cafe, p.id))
    k.flush()
    return
  }
  const near = (a: { x: number; z: number }, d: number) =>
    (eye.x - a.x) ** 2 + (eye.z - a.z) ** 2 + eye.y * eye.y < d * d
  gardens(k, w, eye, visible, moving)
  incidentArt(k, w)
  const coupe = w.coupe
  if (coupe?.active) {
    parkingPaint(k,w)
    if (coupe.cockpit) cockpitArt(k,coupe)
  }
  if (coupe?.owned && !(coupe.active && coupe.cockpit) && visible(coupe,2)) coupeArt(k,coupe,near(coupe,62),near(coupe,6.5))
  for (const c of w.cars) if (c !== w.driver && visible(c, 3.2)) {
    if (c.response) emergencyVehicle(k,c,c.response,w.t,near(c,50),!!w.services.current(c),near(c,18),near(c,6.5))
    else car(k, c, near(c, 50), !near(c, 132), near(c, 18), near(c, 6.5))
  }
  if (near(w.breakfast.truck, 80) && visible(w.breakfast.truck, 32)) courier(k, w.breakfast, deliveryFloor)
  for (const p of w.people)
    if ((!p.hidden || (p.visit && !p.visit.waiting && near(p, 28))) && visible(p, 1.84))
      pedestrian(
        k,
        p,
        (eye.x - p.x) ** 2 + (eye.y - p.y) ** 2 + (eye.z - p.z) ** 2,
        !p.visit &&
          !p.route[0]?.shaft &&
          !(w.trip.owner === p && w.trip.indoor) &&
          (w.weather === 2 || w.weather === 3),
        w.t,
        cafeHands(cafe, p.id),
      )
  if (visible({ x: 174, y: 0, z: 246 }, 111)) {
    k.at()
    w.rides.breakers.draw(k, w.rides.mode, w.t)
  }
  if (visible({ x: 428, y: 12, z: -325 }, 125)) working(k, w, eye)
  if (visible({ x: 398, y: 3, z: -209 }, 69)) cycleMotion(k, w.supply, eye)
  if (visible({ x: 162, y: 10, z: 145 }, 108)) parkMotion(k, w.t, eye)
  liftCars(k, w.t, eye.x, eye.z)
  bridgeCars(k, w.t, eye, w.network)
  for (const tr of w.trains) if (visible(tr, 13)) express(k, tr, near(tr, 76), eye)
  for (const l of w.lots) {
    if (l.kind === 'wheel' && visible({ ...l, y: 8 }, 13)) spin(k, l, w.t, eye)
    else if (l.kind === 'school' && l !== moving && near(l, 125) && visible({ ...l, y: 4.6 }, 4))
      schoolClock(k, l, w.minutes)
  }
  const current = street?.building ?? w.rooms.watching?.visit?.l
  if (current && dwelling(current)) {
    const j = street?.unit ?? w.rooms.watching?.visit?.unit ?? 0
    household(k, w, current, j)
    const pet = !street?.upstairs && !w.rooms.watching?.visit?.floor && w.pets.at(current, j)
    if (pet) petScene(k, pet)
  }
  if (street?.car) cabin(k, street)
  signals(k, w.t, (n) => visible({ ...n.center, y: 1 }, 6.6), w.network)
  surroundings(k, w.t)
  if (visible({ x: 102, y: 4, z: 102 }, 41)) amuse(k, w.rides, w.t)
  if (w.rides.mode === 'climb') {
    const { x, y, z, a } = w.rides.hike
    const hiker = {
      ...w.profiles[0],
      id: 901,
      x,
      y: y + 0.036,
      z,
      ox: 0,
      oz: 0,
      a,
      walk: w.rides.distance * 4.7,
      speed: Math.abs(w.rides.climbDirection),
      clothes: 0xea5234,
    }
    pedestrian(k, hiker, 13, false, w.t, undefined, boardHeight)
    k.at(x, y, z, a)
    k.add('round', -0.147, 0.565, 0, 0.211, 0.41, 0.335, 0xe9a333)
    k.box(-0.259, 0.56, 0, 0.044, 0.079, 0.257, 0xfff0ed)
  }
  if (visible({ x: -308, y: 3, z: 0 }, 64)) harvest(k, w.t, eye)
  if (visible({ x: -172, y: 25, z: -98 }, 47)) cabins(k, w.t)
  k.at()
  k.flush()
}
