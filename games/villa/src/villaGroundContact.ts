import * as THREE from 'three';

type Patch = readonly [x: number, z: number, radiusX: number, radiusZ: number, alpha: number];

/** Body and tyre shading in a single transparent draw. These owner-local
 * footprints remain visible on the apron and tees outside the sun atlas. */
export function groundContact(parent: THREE.Object3D, name: string, patches: readonly Patch[]) {
  const positions:number[]=[],rgba:number[]=[],indices:number[]=[];
  const patch=(x:number,z:number,rx:number,rz:number,strength:number)=>{
    const offset=positions.length/3,steps=20;
    const vertex=(x:number,z:number,a:number)=>{positions.push(x,0,z);rgba.push(1,1,1,a);};
    vertex(x,z,strength);
    for(const [ring,alpha] of [[.38,.86],[.72,.37],[1,0]])for(let i=0;i<steps;i++){
      const a=i/steps*Math.PI*2;vertex(x+rx*ring*Math.cos(a),z+rz*ring*Math.sin(a),strength*alpha);}
    for(let i=0;i<steps;i++){
      const f=offset+1+i,n=offset+1+(i+1)%steps;indices.push(offset,n,f);
      for(let j=0;j<2;j++){const a=f+j*steps,b=n+j*steps;indices.push(a,b,b+steps,a,b+steps,a+steps);}};
  };
  for (const p of patches) patch(...p);
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgba,4));geo.setIndex(indices);geo.computeBoundingSphere();
  const mat=new THREE.MeshBasicMaterial({color:0x353832,vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const mesh=new THREE.Mesh(geo,mat);mesh.name=name;parent.add(mesh);
  return mesh;
}
