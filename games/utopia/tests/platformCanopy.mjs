import assert from 'node:assert/strict'
import * as T from 'three'
import { Kit, labels, shapes } from '../src/kit.ts'
import { stations, rail } from '../src/map.ts'
import { platformCanopy } from '../src/platformCanopy.ts'

const material = new T.MeshBasicMaterial({ side: T.DoubleSide })
const box = (min, max) => new T.Box3(new T.Vector3(...min), new T.Vector3(...max))
for (const [index, station] of stations.entries()) {
  const pose = rail(station.d)
  const k = new Kit(null).at(pose.x, 5.26, pose.z, pose.a)
  const local = k.base.clone().invert()
  platformCanopy(k, index)
  assert(!k.near)
  const meshes = [], faces = new Map()
  // Train body and roof equipment, plus the two transfer routes in journey.ts.
  const clear = [box([-12, 0, -1.34], [12, 2.38, 1.34])]
  if (index === 1) clear.push(
    box([9.5, 0, -4.6], [11.3, 1.78, -2.38]),
    box([1.02, 0.45, -3.12], [10.8, 1.78, -2.38]),
  )
  if (index === 2) clear.push(
    box([-1.9, 0.45, 3.83], [1.9, 1.78, 4.32]),
    box([-1.12, 0.45, 2.14], [-0.36, 1.78, 4.32]),
    box([-1.9, 1.55, 4.1], [1.9, 1.845, 6]),
  )
  for (const b of k.buckets.values()) {
    const geometry = shapes[b.kind], { position } = geometry.attributes
    for (let i = 0; i < b.mat.length; i += 16) {
      const m = new T.Matrix4().fromArray(b.mat, i).premultiply(local)
      const mesh = new T.Mesh(geometry, material)
      mesh.matrixWorld.copy(m)
      meshes.push(mesh)
      if (b.fx[i / 4] === 5) {
        assert.equal(labels[b.fx[i / 4 + 1]], station.name)
        if (!b.near) {
          const side = Math.sign(m.elements[14])
          assert(m.elements[10] * side > 0.99, 'station name facing inwards')
          faces.set(side, mesh)
        }
      }
      // Probe the curved parts using their triangles. A single bounding box
      // around a flared column would also occupy the path below the haunch.
      const tri = new T.Triangle()
      const point = (v, j) => v.fromBufferAttribute(position, geometry.index?.getX(j) ?? j).applyMatrix4(m)
      for (let j = 0; j < (geometry.index?.count ?? position.count); j += 3) {
        point(tri.a, j)
        point(tri.b, j + 1)
        point(tri.c, j + 2)
        for (const volume of clear) assert(!volume.intersectsTriangle(tri), station.name + ' clearance')
      }
    }
  }
  assert.equal(faces.size, 2)
  // The upper strokes must stay below the eave from the elevated camera.
  for (const [side, face] of faces) {
    const eye = new T.Vector3(11, 16 - 5.26, side * 21)
    for (const x of [-0.36, 0, 0.36]) {
      const aim = new T.Vector3(x, 0.31, 0).applyMatrix4(face.matrixWorld)
      const ray = new T.Raycaster(eye, aim.sub(eye).normalize())
      assert(ray.intersectObjects(meshes, false)[0]?.object === face, 'station name occluded')
    }
  }
  // Each platform should stay covered to the ends. The crown rises above
  // the side sheets but leaves the west bridge stays outside the roof.
  const down = (x, z) => new T.Raycaster(new T.Vector3(x, 6, z), new T.Vector3(0, -1, 0))
    .intersectObjects(meshes, false)[0]?.point.y
  for (const side of [-1, 1]) {
    for (const x of [-11, -5, 0, 5, 11]) assert(down(x, side * 2.78) > 3)
    assert(down(1, 0) - down(1, side * 4.2) > 0.75)
    if (index === 1) {
      for (const dz of [-0.054, 0, 0.054]) {
        const start = new T.Vector3(55 - pose.x, 20.37 - 5.26, side * 2.06 + dz)
        const delta = new T.Vector3(78.2 - pose.x, 0.14, side * 1.43 + dz).sub(start)
        const ray = new T.Raycaster(start, delta.clone().normalize(), 0, delta.length())
        assert.equal(ray.intersectObjects(meshes, false).length, 0, 'bridge cable through roof')
      }
    }
  }
}
console.log('PASS loop station names, platform cover, bridge stays, train and airport transfers')
