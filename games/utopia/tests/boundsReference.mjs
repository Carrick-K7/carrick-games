import { Box3, Matrix4 } from 'three'

// Independent reference. Transform all eight corners through Three rather
// than projecting the individual half-axes, including all distance variants.
export function referenceBounds(b) {
  const local = new Box3(), box = new Box3(), transform = new Matrix4()
  for (const g of [b.full,b.reduced,b.skyline,b.overview]) {
    if (g) local.union(new Box3().setFromBufferAttribute(g.attributes.position))
  }
  for(let i=0;i<b.mat.length/16;i++) {
    b.mesh.getMatrixAt(i,transform)
    box.union(local.clone().applyMatrix4(transform))
  }
  return box.expandByScalar(.002)
}
