import { cutFaces } from './villaGeometryAssembly.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FittingSkin } from './villaFittingGeometry.js';

const hems=new WeakMap<THREE.BufferGeometry,Float32Array>();

/** Keep each tuft closed while measuring it. Separate the corners of
 * the yarn chart only when dyeing the assembled, measured pattern. */
export function cutTufts(source:THREE.BufferGeometry){
  const edge=hems.get(source);
  if(!edge)throw Error('Missing developed tuft pattern');
  const g=cutFaces(source),q=g.getAttribute('uv');
  q.array.set(edge,q.count*2-edge.length);
  hems.delete(source);
  source.dispose();
  return g;
}

const ease=THREE.MathUtils.smoothstep;
const mix=THREE.MathUtils.lerp;
const tau=Math.PI*2;

/** Each loop starts inside the real hem and breaks into two plied ends.
 * Split the lower ring along a diameter shared by both daughter loops.
 * No open tips or single point joining otherwise disconnected bunches. */
export function knottedFringe(g:THREE.BufferGeometry,w:number,guest:boolean,
                              columns:number[],scarf:number[]){
  const skin=new FittingSkin(),uv:number[]=[],rgb:number[]=[];
  // Follow the same ring order as the skin, unwinding each circumference
  // to the inside of the knot. Both branches start on a half of the cinch
  // and each has its own opening along the return. A planar x/z or y/z
  // projection collapses one pair of fibres at the split.
  const xyz:THREE.Vector3[]=[],ends:number[]=[];
  function course(a:number[],b:number[]){
    skin.join(a,b);
    const sides=Math.max(a.length,b.length);
    const around=(ring:number[])=>{
      const developed=[0];
      for(let j=0;j<ring.length;j++){
        developed.push(developed[j]+xyz[ring[j]].distanceTo(xyz[ring[(j+1)%ring.length]]));
      }
      return developed;
    };
    const u=around(a),v=around(b);
    for(let j=0;j<sides;j++){
      const ay=xyz[a[0]].y,by=xyz[b[0]].y;
      if(b.length>1)ends.push(ay,a.length===1?(v[j]+v[j+1])*.5:u[j],by,v[j],by,v[j+1]);
      if(a.length>1)ends.push(ay,u[j],by,b.length===1?(u[j]+u[j+1])*.5:v[j+1],ay,u[j+1]);
    }
  }
  const pos=g.getAttribute('position'),nx=columns.length,count=guest?19:21;
  const facets=12;
  for(const side of [-1,1])for(let i=0;i<count;i++){
    const phase=i*2.369+side*.91+(guest?.676:.24);
    const t=(i+.5+.065*Math.sin(phase))/count;
    const v=mix(scarf[0],scarf[scarf.length-1],t);
    const row=scarf.findIndex(stop=>stop>=v)-1;
    const a=row*nx+(side===1?nx-1:0);
    const stitch=new THREE.Vector3().fromBufferAttribute(pos,a)
      .lerp(new THREE.Vector3().fromBufferAttribute(pos,a+nx),(v-scarf[row])/(scarf[row+1]-scarf[row]));
    const x=Math.abs(stitch.x)-.006;
    const length=(guest?.070:.089)+.006*Math.sin(phase)+.003*Math.cos(phase*3.1);
    const edge=Math.max(x+.004,w/2+.072)+.0018*Math.cos(phase);
    const flax=.96+.08*Math.sin(phase*3);
    function point(drop:number,dx:number,dz:number,tone:number){
      const reach=mix(x,edge,ease(drop,0,.026));
      const drift=.0058*Math.sin(phase)*Math.max(0,drop/length)**2;
      uv.push((side+1)/2-side*(drop+.005)/(w+.38),t+(dz+drift)/.58);
      rgb.push(tone*flax,tone*(guest?1.11:1.39)*flax,tone*(guest?1.16:1.72)*flax);
      const p=new THREE.Vector3(side*reach+dx,stitch.y-drop,stitch.z+drift+dz);
      xyz.push(p);
      return skin.point(p.x,p.y,p.z);
    }
    function braid(drop:number,rx:number,rz:number,shade:number){
      if(!rx)return [point(drop,0,0,shade)];
      return Array.from({length:facets},(_,k)=>{
        const th=tau*k/facets;
        const thread=1+.112*Math.cos(3*th+phase+drop*417);
        return point(drop,rx*Math.cos(th)*thread,rz*Math.sin(th)*thread,shade*(thread+.052));
      });
    }
    const shank=[braid(-.005,0,0,.94),braid(-.004,.0026,.0053,1.32),
      braid(.004,.0034,.0047,.95),braid(.009,.0041,.0051,.87),
      braid(.012,.0063,.0076,1.56),braid(.0145,.0066,.0081,1.88),
      braid(.016,.0062,.0076,.84),braid(.018,.0067,.0082,1.79),
      braid(.0205,.0062,.0074,1.63),braid(.0238,.0039,.0055,.73)];
    for(let j=1;j<shank.length;j++)course(shank[j],shank[j-1]);
    const cinch=shank[shank.length-1];
    for(const fork of [1,-1]){
      const n=facets/2+1,angle=fork<0?Math.PI:0;
      const split=Array.from({length:n},(_,k)=>cinch[(k+(fork<0?facets/2:0))%facets]);
      let last=split;
      const tip=length+.0038*fork*Math.cos(phase);
      for(const [s,rad,value] of
        [[.048,.0026,1.31],[.126,.00245,1.11],[.26,.0028,1.39],[.45,.00296,1.22],
          [.58,.0028,1.61],[.73,.0029,1.53],[.91,.00335,1.51],[.97,.00305,1.36]]){
        const drop=mix(.0238,tip,s),reach=.0031+.0015*s+.00057*Math.sin(phase+s*4);
        const bundle=Array.from({length:n},(_,k)=>{
          const theta=angle-Math.PI/2+(k+.5)*tau/n;
          const fibre=1+.102*Math.cos(phase+theta*2-s*14);
          const dx=rad*fibre*Math.cos(theta)+.0024*s*Math.sin(phase+3*s);
          const dz=fork*reach+rad*(.8+.36*s)*fibre*Math.sin(theta);
          return point(drop,dx,dz,value*flax*fibre);
        });
        course(bundle,last);
        last=bundle;
      }
      course([point(tip,.0024*Math.sin(phase+3),fork*.0046,1.14)],last);
    }
  }
  const fringe=skin.geometry();
  fringe.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  fringe.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  const joined=mergeGeometries([g,fringe])!;
  if(ends.length!==fringe.index!.count*2)throw Error('Uncharted yarn at a fork');
  hems.set(joined,new Float32Array(ends));
  g.dispose();fringe.dispose();
  return joined;
}
