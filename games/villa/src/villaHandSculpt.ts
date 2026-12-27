import * as THREE from 'three';

// Millimetres. The last two radii are the breadth and depth across the
// plane normal to the tendon. Colours below are converted to linear RGB.
export type Section = [number, number, number, number, number, number?];
type Finish = 'knit' | 'skin' | 'nail' | 'leather' | 'piping' | 'drape';

const up = new THREE.Vector3(0, 1, 0);
const front = new THREE.Vector3(0, 0, 1);
const side = new THREE.Vector3(1, 0, 0);

export class HandSculpt {
  readonly positions: number[] = [];
  readonly rgb: number[] = [];
  private readonly indices: number[] = [];
  private readonly thread: number[] = [];

  sweep(rows: Section[], colour: number, axis: 'x' | 'y' | 'z' = 'y', finish: Finish = 'skin', steps = 16) {
    const tint = new THREE.Color(colour);
    const main = axis === 'x' ? side : axis === 'y' ? up : front;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), tangent = new THREE.Vector3();
    const prev = new THREE.Vector3();
    const n = finish === 'knit' ? 72 : steps;
    for (let i = 0; i < rows.length; ++i) {
      const [x,y,z,w,d,shade=1] = rows[i];
      const p = rows[Math.max(i-1,0)], q = rows[Math.min(i+1,rows.length-1)];
      tangent.set(q[0]-p[0], q[1]-p[1], q[2]-p[2]).normalize();
      a.copy(main).addScaledVector(tangent,-main.dot(tangent));
      if (a.lengthSq() < .02) {
        a.copy(i ? prev : main === up ? side : up);
        a.addScaledVector(tangent,-a.dot(tangent));
      }
      a.normalize(); if (i && a.dot(prev) < 0) a.negate();
      b.crossVectors(tangent,a); prev.copy(a);
      const start = this.positions.length / 3;
      for (let j = 0; j < n; ++j) {
        const angle = j * Math.PI * 2 / n;
        const wool=finish==='drape';
        const fold=wool ? Math.sin(3*angle+i*.65)+.45*Math.sin(5*angle-i*.42) : 0;
        const rib = finish === 'knit' && j % 2 ? .974 : 1+.055*fold;
        const gather=wool && i>1 ? Math.sin(2*angle+i*.47)*Math.min(5,i-1) : 0;
        if(wool||finish==='knit'){
          while(this.thread.length<start*2)this.thread.push(0,0);
          // Four courses round the sleeve. The seam sits inside the arm.
          this.thread.push(j/n*.60,(z+gather)*.002);
        }
        const u = Math.cos(angle)*w*rib, v = Math.sin(angle)*d*rib;
        this.positions.push((x+a.x*u+b.x*v)*.001, (y+a.y*u+b.y*v)*.001, (z+gather+a.z*u+b.z*v)*.001);
        const l = shade * (1+.069*fold) * (finish === 'knit' ? (rib < 1 ? .82 : 1) : finish === 'nail' ? .99 : .95+.05*Math.cos(angle));
        this.rgb.push(tint.r*l, tint.g*l, tint.b*l);
        if (i) {
          const h=start+j, k=start+(j+1)%n;
          this.indices.push(h-n,k-n,h, k-n,k,h);
        }
      }
    }
  }

  mesh(name: string, roughness=.72, cloth?: THREE.MeshStandardMaterial) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    const material=cloth ?? new THREE.MeshStandardMaterial({ roughness });
    if(cloth)g.setAttribute('uv',new THREE.Float32BufferAttribute(this.thread,2));
    material.vertexColors=true;
    const mesh = new THREE.Mesh(g,material);
    mesh.name = name;
    mesh.receiveShadow = true;
    return mesh;
  }
}
