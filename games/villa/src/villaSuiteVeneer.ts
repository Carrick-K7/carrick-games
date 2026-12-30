import * as THREE from 'three';

/** Four consecutively sliced leaves, turned about the two centrelines
 * and sanded flush. The matched grain crosses both joints without a
 * step beneath a cup. Measure the radius from the final routed edge. */
export function fourWayPanel(w:number,d:number,y:number,r:number,steps:number,seed:number){
  const xyz:number[]=[],uv:number[]=[],idx:number[]=[];
  const a=w/2,b=d/2;
  const angle=w>d?.486:1.067;
  const c=Math.cos(angle),s=Math.sin(angle);
  for(const sx of [-1,1])for(const sz of [-1,1]){
    function add(x:number,z:number){
      xyz.push(sx*x,y,sz*z);
      uv.push(seed+(c*x+s*z)/1.8,.61*seed+(s*x-c*z)/.18);
      return xyz.length/3-1;
    }
    const centre=add(0,0),rim=[add(0,b)];
    for(let i=0;i<=steps;i++){
      const t=i*Math.PI*.5/steps;
      rim.push(add(a-r+r*Math.sin(t),b-r+r*Math.cos(t)));
    }
    rim.push(add(a,0));
    for(let j=1;j<rim.length;j++){
      if(sx*sz>0)idx.push(centre,rim[j-1],rim[j]);
      else idx.push(centre,rim[j],rim[j-1]);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}
