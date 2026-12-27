import assert from 'node:assert/strict'
import * as T from 'three'
import { busBody } from '../src/bus.ts'
import { sample } from '../src/city.ts'
import { fleet } from '../src/fleet.ts'
import { Kit, labels, shapes } from '../src/kit.ts'
import { Simulation } from '../src/simulation.ts'

const w = new Simulation(sample())
const kit = new Kit(null, true), material = new T.MeshBasicMaterial()
const buses = w.cars.filter(c => [2, 11, 13].includes(c.kind))
const routes = new Set()
for (const car of buses) {
  const [, length, width] = fleet[car.kind]
  const roof = car.kind === 11 ? 1.96 : car.kind === 13 ? 1.28 : 1.48
  const route = car.shuttle ? 'A1' : w.drivers.role(car)
  routes.add(route)
  for (const close of [false, true]) {
    kit.reset()
    const frame = kit.at(17, 2, 46, 1.03).grade(-.09).base.clone()
    busBody(kit, car, close)
    assert(kit.base.equals(frame) && !kit.near)
    const local = frame.invert()
    const objects = [], boards = [], doors = []
    let triangles = 0
    const v = new T.Vector3()
    for (const { kind, mat, fx } of kit.buckets.values()) {
      const shape = shapes[kind], vertices = shape.attributes.position
      for (let j = 0; j < mat.length; j += 16) {
        const mesh = new T.Mesh(shape, material)
        mesh.matrixWorld.fromArray(mat, j).premultiply(local)
        objects.push(mesh)
        triangles += (shape.index?.count ?? vertices.count) / 3
        const box = new T.Box3()
        for (let i = 0; i < vertices.count; i++) {
          v.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld)
          assert(Math.abs(v.x) <= length / 2 + .034 && Math.abs(v.z) <= width / 2 + .077)
          assert(v.y >= .24 && v.y < roof + .158)
          box.expandByPoint(v)
        }
        if (box.max.z > width / 2 && box.min.y < .28 && box.max.y > 1) doors.push(box)
        if (fx[j / 4] === 5) boards.push({ mesh, name: labels[fx[j / 4 + 1]] })
      }
    }
    assert(triangles < (close ? 1800 : 200))
    assert.equal(boards.length, car.shuttle ? 3 : close ? 1 : 0)
    for (const { mesh, name } of boards) {
      const centre = new T.Vector3().setFromMatrixPosition(mesh.matrixWorld)
      const normal = new T.Vector3(0, 0, 1).transformDirection(mesh.matrixWorld)
      const front = normal.x > .99
      assert(front || car.shuttle)
      assert.equal(name, front ? route : 'A1 空港快线')
      assert(normal.dot(centre) > 0, 'route badge faces inwards')
      for (const u of [-.45, 0, .45]) {
        const target = new T.Vector3(u, 0, 0).applyMatrix4(mesh.matrixWorld)
        const ray = new T.Raycaster(target.addScaledVector(normal, 2), normal.clone().negate())
        assert.equal(ray.intersectObjects(objects, false)[0]?.object === mesh, true, 'obscured route')
      }
    }
    if (!close) continue
    assert.equal(doors.length, car.kind === 13 ? 1 : 2)
    for (const door of doors) for (const s of [-1, 1]) {
      const axle = s * .317 * length
      assert(door.min.x > axle + .24 || door.max.x < axle - .24, 'wheel crosses door sill')
    }
    // Driver and passenger silhouettes are drawn by the common fleet code
    // at the glass surface. No divider, panel or mirror may cover their faces.
    for (const [x, s] of [[length / 2 - .47, -1], [-.38, 1]]) {
      const ray = new T.Raycaster(new T.Vector3(x, 1.07, 2 * s), new T.Vector3(0, 0, -s))
      const hit = ray.intersectObjects(objects, false)[0]
      assert(hit && s * hit.point.z < width * .496)
    }
  }
}
assert.deepEqual(routes, new Set(['海岸环线', '北郊快线', '港湾观光线', 'A1']))
console.log('PASS bus body, roof clearance, doors, passengers and routes', buses.length)
