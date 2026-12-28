import * as THREE from 'three';
import { deliverVillaPlates, villaPlate } from './villaPlates.js';
import { WARP_GRID as grid, WARP_HEIGHTS, WARP_SHADOWS } from './villaWarpPlate.js';

/** The indoor floor projection starts 52 mm above the support to avoid
 * projecting the rug onto itself. Resolve this last centimetre directly on
 * the support with 0.2 mm samples under the yarn, plus the integral for a
 * vertical edge. Each triangle follows the woven piece, never a doorway. */
export function makeWarpShadow() {
  const material = new THREE.MeshBasicMaterial({
    name: 'rug/contact', color: 0x000000, vertexColors: true, fog: false,
    depthWrite: false, transparent: true, toneMapped: false, visible: false,
  });
  material.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      #ifdef USE_COLOR_ALPHA
        vColor.a *= 1. - smoothstep(5., 12., length(mvPosition.xyz));
      #endif`);
  };
  return material;
}

export function loadWarpShadow(material: THREE.MeshBasicMaterial, resolve: (path: string) => string, redraw: () => void) {
  return deliverVillaPlates(WARP_SHADOWS, resolve, ({ shade }) => {
    if (material.alphaMap) return false;
    const plate = villaPlate(shade, 'rug/contact', true);
    plate.wrapS = plate.wrapT = THREE.ClampToEdgeWrapping;
    material.alphaMap = plate;
    material.needsUpdate = true;
    material.visible = true;
    return true;
  }, redraw);
}

export function warpShadow(material: THREE.MeshBasicMaterial, cloth: THREE.BufferGeometry, ties: THREE.InstancedMesh,
  frame: THREE.Matrix4, x: number, y: number, z: number, bed: number) {
  const { w, h, p, x0, z0 } = grid;
  const station = WARP_HEIGHTS.findIndex(height => Math.abs(height - bed) < 1e-6);
  if (station < 0) throw Error('Unmeasured rug bed ' + bed);
  const width = WARP_SHADOWS.shade.w;
  const xyz: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  const map = new THREE.Matrix4(), v = new THREE.Vector3();
  const floor = y - bed + frame.elements[13] + .00018;
  const vertex = (s: number, t: number, a: number, u: number, q: number) => {
    v.set(s, 0, t).applyMatrix4(map);
    xyz.push(v.x, floor, v.z);
    color.push(1, 1, 1, a);
    uv.push(u, q);
  };
  for (let i = 0; i < ties.count; i++) {
    ties.getMatrixAt(i, map);
    const j = xyz.length / 3;
    for (const b of [0, 1]) for (const a of [0, 1])
      vertex(x0 + w*p*a, z0 + h*p*b, .71, (station + a)*w/width, b);
    index.push(j, j+2, j+1, j+1, j+2, j+3);
  }

  const pos = cloth.getAttribute('position'), half = pos.count/2, id = cloth.index!;
  const rim: number[] = [];
  // Read the actual succession of top edges of each boxing strip.
  for (let j = 0; j < id.count; j+=3) {
    const a = id.getX(j), b = id.getX(j+1), c = id.getX(j+2);
    if (a < half && b < half && c === b + half) rim.push(a);
  }
  if (rim.length !== 32) throw Error('Unrecognised rug profile');
  const point = (i:number) => {
    const j = rim[(i + rim.length)%rim.length];
    return new THREE.Vector2(pos.getX(j), pos.getZ(j));
  };
  map.copy(frame).multiply(new THREE.Matrix4().makeTranslation(x, 0, z));
  const offsets = [-.003, 0, .002, .005, .010, .018, .032, .052, .078];
  const start = xyz.length/3, n = offsets.length;
  for (let i = 0; i < rim.length; i++) {
    const mid = point(i);
    const axis = mid.clone().sub(point(i-1)).normalize().add(point(i+1).sub(mid).normalize()).normalize();
    const height = pos.getY(rim[i]) + bed;
    for (const distance of offsets) {
      const t = Math.max(0,distance);
      const opacity = t >= .078 ? 0 : .41 * (1 - t/Math.hypot(t,height));
      vertex(mid.x + axis.y*distance,mid.y - axis.x*distance,opacity,1-.5*w/width,.5);
    }
    for (let j=0; j<n-1; j++) {
      const a=start+i*n+j, b=start+((i+1)%rim.length)*n+j;
      index.push(a,b,a+1,a+1,b,b+1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(color,4));
  const shadow = new THREE.Mesh(g,material);
  shadow.name = 'rug/shade/'+ties.name.split('/').pop();
  shadow.renderOrder = -20;
  shadow.raycast = () => {};
  return shadow;
}
