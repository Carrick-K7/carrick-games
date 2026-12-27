import * as THREE from 'three';

// The hand is authored around the bowl in millimetres. Each section follows
// the bones of one finger, with extra volume at the joints and a soft tip.
// One vertex-coloured skin includes the folded cuff and the thumb nail.
type Section = [number,number,number,number,number,number?];
export function teaGrip(){
  const pos:number[]=[], colours:number[]=[], index:number[]=[];
  const skin = new THREE.Color(0xddaa90), pink=new THREE.Color(0xe6b799), nail=new THREE.Color(0xf2cdb4);
  const moss = new THREE.Color(0x525e53);
  const up=new THREE.Vector3(0,1,0), front=new THREE.Vector3(0,0,1);
  const point=(q:Section)=>new THREE.Vector3(q[0],q[1],q[2]);
  const loft=(rows:Section[],axis:THREE.Vector3,tint:THREE.Color,ribs=false)=>{
    const n=ribs?80:24;
    for(let i=0;i<rows.length;i++){
      const at=point(rows[i]), next=point(rows[Math.min(rows.length-1,i+1)]);
      const dir=next.sub(point(rows[Math.max(0,i-1)])).normalize();
      const a=axis.clone().addScaledVector(dir,-dir.dot(axis)).normalize();
      const b=new THREE.Vector3().crossVectors(dir,a);
      const [,,,wide,deep,shade=1]=rows[i];
      const start=pos.length/3;
      for(let j=0;j<n;j++){
        const angle=j*Math.PI*2/n, x=Math.cos(angle), z=Math.sin(angle);
        const pleat=ribs?.99+.011*Math.cos(40*angle):1;
        const v=at.clone().addScaledVector(a,x*wide*pleat).addScaledVector(b,z*deep*pleat);
        const light=shade*(ribs?.94+.06*Math.cos(40*angle):.93+.07*x);
        pos.push(v.x*.001,v.y*.001,v.z*.001);
        colours.push(tint.r*light,tint.g*light,tint.b*light);
        if(i){
          const k=start+j, h=start+(j+1)%n;
          index.push(k-n,h-n,k, h-n,h,k);
        }
      }
    }
  };
  // Wrist to the knuckles. The hollow on the palm side cups the foot.
  loft([[156,-80,99,24,22],[112,-45,69,30,23],[86,-25,43,32,24],
    [71,-9,22,35,22],[62,0,2,37,19],[55,6,-13,35,16],[51,7,-20,29,11,.91],
    [48,8,-25,22,6,.85],[46,9,-28,0,0]],up,skin);
  // The thumb lies across the near wall, clear of the glazed lip.
  loft([[87,-13,33,4,9],[73,-6,35,23,14],[64,5,36,20,15],
    [55,16,36.5,15,12.2],[47,23,37.5,12.2,11],[41,27.3,39,11.4,10.5],
    [37,29.5,41,10.6,10,.90],[34,31.5,42,10.4,10.4],
    [28,34.2,44.5,10.6,10.6],[21,36.6,46.3,10,9.7],[16,37.8,47.4,8,8],
    [13,38.3,47.9,5,5],[11,38.5,48,0,0]],up,pink);
  loft([[30.4,36.2,54.8,0,0],[29,36.4,54.98,4.5,.65],[26,37.1,55.6,6,1.1],
    [21,38.5,56.28,6.35,1.15],[17,39.4,56.3,5.55,.86],[15.4,39.7,55.97,3.8,.65],[14.6,39.9,55.2,0,0]],up,nail);
  for(let i=0;i<4;i++){
    const y=32-i*15.7,r=8.7-.42*i,f=i===3?9:0;
    loft([[53,y-2,-7,6,9],[47-i*2,y,-16,r,10],[40-i*2,y+2,-26+i*3,r*.95,8.1],
      [31-i*2,y+3,-36+i*4,r,8.7],[20,y+3,-42+i*6,r*.91,8,.95],
      [9,y+1,-46+i*6,r*.91,7.6],[f-3,y-1,-47+i*6,r*.84,7.4],
      [f-11,y-2,-46+i*6,r*.69,5.6],[f-15,y-2,-45+i*6,0,0]],up,skin);
  }
  loft([[102,-34,54,22,19,.45],[101,-33,54,33,29,.74],[104,-35,56,36,34],
    [108,-38,58,36,34],[125,-53,74,35,33],[132,-58,79,39,39,.75],
    [140,-62,84,46,45],[164,-88,105,45,47],[288,-206,202,58,55]],front,moss,true);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(index);g.computeVertexNormals();
  const hand = new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.79}));
  hand.name='visitor/tea-grip';
  return hand;
}

export function porcelainGrip() {
  const hand=teaGrip(),smooth=(v:number)=>THREE.MathUtils.smoothstep(v,0,1);
  // Close the thumb from the near side and curl the fingertips from behind.
  // Keep the sleeve and wrist at their original size, with the index below
  // the cobalt lines and the other fingers folding under the foot.
  const p=hand.geometry.getAttribute('position');
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), z=p.getZ(i);
    const flex=smooth(Math.abs(z)/.024)*(1-smooth((x-.045)/.035));
    p.setZ(i,z+(z>0?-.01455:.00875)*flex);
  }
  hand.geometry.computeVertexNormals();
  hand.position.set(-.015,-.024,0);
  return hand;
}
