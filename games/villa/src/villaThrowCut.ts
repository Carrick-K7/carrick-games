import * as THREE from 'three';
import { sheet,type Point } from './villaFurnitureForms.js';

const div=6, crown=3*div, bend=9;
const fall=[0,.061,.139,.227,.314,.426,.533,.642,.734,.816,.864,.893,.919,.941,.963,.986,1];
const toe=bend+fall.length-1;
export const WOOL_LOOM={across:10*div+1,along:toe+crown+1,div,toe,bend};
const bell=(x:number,w:number)=>Math.exp(-x*x/(w*w));
const ramp=(x:number,l:number,h:number)=>THREE.MathUtils.smoothstep(x,l,h);

/** Carry the actual triangles into the reverse of the wool. Each split of
 * a pad cell is retained, including the diagonal underneath a long roll.
 * Heights below are rises over the pad in metres, not displacements from
 * a flat rectangle. The leading shoulder has to clear both raised cords. */
export function woolOverCrown(cut:number[],pad:THREE.BufferGeometry){
  if(cut.length!==11)throw Error('Chaise support changed');
  const p=pad.getAttribute('position');
  const {across:n,along:m}=WOOL_LOOM;
  const xs=Array.from({length:n},(_,i)=>i), ys=Array.from({length:m},(_,j)=>j);
  const rising:Point[]=[], base:Point[]=[], shades:number[]=[];
  function support(i:number,j:number):Point{
    const a=Math.min(9,Math.floor(i/div)),b=Math.min(2,Math.floor(j/div));
    const u=i/div-a,v=j/div-b;
    const row=b*11+a;
    const f=(k:number)=>{
      const r=(s:number)=>p.getComponent(row+s,k);
      return u+v<=1?(1-u-v)*r(0)+u*r(1)+v*r(11):(u+v-1)*r(12)+(1-v)*r(1)+(1-u)*r(11);
    };
    return [f(0),f(1),f(2)];
  }
  function set(i:number,j:number,x:number,y:number,z:number,thickness:number,
               sy:number,sz:number,shade:number,band:number){
    const l=j*n+i;
    base[l]=[x,y,z];
    rising[l]=[x,y+thickness*sy,z-thickness*sz];
    shades[3*l]=shade+1.15*band;
    shades[3*l+1]=shade+.78*band;
    shades[3*l+2]=shade+.36*band;
  }
  for(const i of xs){
    const col=Math.min(9,Math.floor(i/div)),u=THREE.MathUtils.lerp(cut[col],cut[col+1],i/div-col);
    const [x,high,z]=support(i,0),side=Math.abs(u),atEdge=ramp(side,.731,1);
    const curl=.0165+.005*side**3;
    const edge=.0015*bell(side-.987,.019)-.0012*bell(side-.94,.025);
    const border=1-.16*bell(side-.935,.016)-.12*side**8;
    const grain=.0092+edge+.00061*Math.sin(23*u+.2);
    // One broad picked-up fold, a smaller diagonal fold and two local
    // pinches. The middle opens between two loaded lines of stitching.
    function flutes(s:number){
      const left=u+.448-.237*s+.043*Math.sin(5*s+.82);
      const right=u-.312+.149*s-.045*Math.cos(7*s);
      const lift=.034*bell(left,.186)+.017*bell(right,.12);
      const tucks=.008*bell(left-.207,.08)+.009*bell(right+.19,.081);
      return {lift,tucks,shadow:1-.20*bell(left-.166,.06)-.16*bell(right+.137,.067)};
    }
    for(let j=0;j<=crown;j++){
      const [a,b,c]=support(i,j),s=j/crown;
      const {lift,tucks,shadow}=flutes(s);
      const end=ramp(j,2*div,3*div),release=Math.sin(Math.PI*end)**1.25;
      // The end doubled back on the seat has a soft loft. The hollow
      // underside is pinned down along each rail of the supported cut.
      const loft=release*(lift+tucks+.006*atEdge*(1+.6*Math.sin(11*u+3.5*end)));
      const under=loft*ramp(end,.5,.95)
        +.0031*Math.sin(j*Math.PI/div)**2*bell(u+.21-.1*s,.29);
      const layer=(.011+.007*bell(u+.42,.27))*end;
      const ridge=.008*(lift/.034)*Math.sin(Math.PI*s)**2;
      const ruck=.0021*atEdge*Math.sin(19*s-14*u)*Math.sin(Math.PI*s)**2;
      set(i,toe+j,a,b+.002+under,c,grain+layer+ridge+ruck+loft*(1-ramp(end,.5,.95))*.76,1,0,
        border*(1-(1-shadow)*Math.sin(Math.PI*s))*(1-.104*end),.43*bell(side-.976,.018));
    }
    // Work down around the bullnose. Its arc is tangent to both the
    // upper blanket and the hanging length, with a little fan at each end.
    const fan=side**6;
    for(let j=1;j<=bend;j++){
      const theta=Math.PI*.5*j/bend,sin=Math.sin(theta),cos=Math.cos(theta);
      set(i,toe-j,x+.012*u*fan*sin,high+.002-curl*(1-cos),z-(curl+.006*fan)*sin,
          grain,cos,sin,border,.43*bell(side-.976,.018));
    }
    let prevX=x+.012*u*fan,prevZ=z-curl-.006*fan,prevY=high+.002-curl;
    // Ease back each loose corner above the wider upholstered foot.
    const free=.141-.034*atEdge+.005*u-.009*Math.sin(4.5*u+.67)+.0052*Math.cos(11*u-.47)+.0028*Math.sin(24*u);
    // Solve the vertical drop for each paid length. Pushing a fold
    // forwards raises the hem instead of stretching the fabric locally.
    for(let j=1;j<fall.length;j++){
      const s=fall[j],pay=free*(s-fall[j-1]),turn=ramp(s,0,1);
      const {lift,tucks,shadow}=flutes(-s*.37);
      const roll=bell(s-.984,.032),press=bell(s-.903,.026);
      const wrinkle=.0038*bell(s-.875,.234)*(1+Math.sin(29*u-3.3*s));
      const wave=turn*(.002+.011*atEdge+.004*(1+Math.sin(15*u-.56))+lift+tucks+wrinkle);
      const a=x+.012*u*fan+turn*(.005*Math.sin(8*u+.45)-.004*u);
      const c=z-curl-.006*fan-wave-.0024*roll+.0014*press;
      const dy=pay*pay-(a-prevX)**2-(c-prevZ)**2;
      if(dy<=0)throw Error('Not enough cloth for the return at '+i+' / '+j);
      prevY-=Math.sqrt(dy);
      const selvedge=.49*bell(s-.945,.020)+.91*bell(s-.835,.038)+.46*bell(side-.976,.018);
      set(i,toe-bend-j,a,prevY,c,grain+.0018*roll-.0016*press,0,1,
        border*(1-(1-shadow)*turn)*(1-.16*press),selvedge);
      prevX=a;prevZ=c;
    }
  }
  const g=sheet(xs,ys,(i,j,reverse)=>(reverse?base:rising)[j*n+i]);
  g.setAttribute('color',new THREE.Float32BufferAttribute([...shades,...shades],3));
  const points=g.getAttribute('position'),uv=g.getAttribute('uv');
  function lengths(rows:number,cols:number,step:number,stride:number){
    const run=[0];
    for(let j=1;j<rows;j++){
      let total=0;
      for(let i=0;i<cols;i++){
        const b=j*step+i*stride,a=b-step;
        total+=Math.hypot(points.getX(a)-points.getX(b),points.getY(a)-points.getY(b),points.getZ(a)-points.getZ(b));
      }
      run.push(run[j-1]+total/cols);
    }
    return run;
  }
  const warp=lengths(m,n,n,1),weft=lengths(n,m,1,n);
  for(let i=0;i<points.count;i++)uv.setXY(i,weft[i%n]/weft[n-1],warp[Math.floor(i/n)%m]/warp[m-1]);
  turnEdge(g,n,m);
  return {g,width:weft[n-1],length:warp[m-1]};
}

/** A rolled edge closes the two faces without a hard extrusion. The
 * tangent follows the bent hem and each of the four stitches through the
 * thickness inherits the two dyes meeting there. */
function turnEdge(g:THREE.BufferGeometry,n:number,m:number){
  const count=n*m,side=4,loop:number[]=[];
  for(let i=0;i<n;i++)loop.push(i);
  for(let j=1;j<m;j++)loop.push(j*n+n-1);
  for(let i=n-2;i>=0;i--)loop.push((m-1)*n+i);
  for(let j=m-2;j>0;j--)loop.push(j*n);
  const len=loop.length,index=Array.from(g.index!.array.slice(0,12*(m-1)*(n-1)));
  const p=g.getAttribute('position'),uv=g.getAttribute('uv'),ink=g.getAttribute('color');
  const xyz=Array.from(p.array),rgb=Array.from(ink.array),st=Array.from(uv.array);
  const centre=(k:number)=>{
    const i=loop[(k+len)%len];
    return new THREE.Vector3().fromBufferAttribute(p,i).lerp(new THREE.Vector3().fromBufferAttribute(p,count+i),.5);
  };
  let prev=loop;
  for(let step=1;step<=side;step++){
    const angle=step*Math.PI/side,t=(1-Math.cos(angle))*.5;
    const next=loop.map((i,k)=>{
      if(step===side)return count+i;
      const a=new THREE.Vector3().fromBufferAttribute(p,i),b=new THREE.Vector3().fromBufferAttribute(p,i+count);
      const origin=centre(k),left=origin.clone().sub(centre(k-1)).normalize(),right=centre(k+1).sub(origin).normalize();
      const out=a.clone().sub(b).cross(left.add(right)).normalize();
      const offset=.0021*Math.sin(angle);
      const v=a.lerp(b,t).addScaledVector(out,offset);
      const tint=1-.117*Math.sin(angle);
      rgb.push(ink.getX(i)*tint,ink.getY(i)*tint,ink.getZ(i)*tint);
      st.push(uv.getX(i),uv.getY(i));xyz.push(v.x,v.y,v.z);
      return xyz.length/3-1;
    });
    for(let k=0;k<len;k++){
      const j=(k+1)%len;
      index.push(prev[k],prev[j],next[j],prev[k],next[j],next[k]);
    }
    prev=next;
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(st,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.userData.villaRolledEdge={bands:side,edges:len};
  g.setIndex(index);smooth(g,index);
}

/** Angle weighting keeps long support triangles from overpowering
 * neighbouring short stitches at the two curled corners. */
function smooth(g:THREE.BufferGeometry,index:number[]){
  const p=g.getAttribute('position');
  const q=new Float32Array(p.count*3);
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone(),n=a.clone();
  for(let i=0;i<index.length;i+=3){
    for(let j=0;j<3;j++){
      const k=index[i+j];
      a.fromBufferAttribute(p,k);
      b.fromBufferAttribute(p,index[i+(j+1)%3]).sub(a);
      c.fromBufferAttribute(p,index[i+(j+2)%3]).sub(a);
      n.crossVectors(b,c);
      const angle=Math.atan2(n.length(),b.dot(c));
      n.normalize().multiplyScalar(angle);
      q[k*3]+=n.x;q[k*3+1]+=n.y;q[k*3+2]+=n.z;
    }
  }
  g.setAttribute('normal',new THREE.BufferAttribute(q,3));
  g.normalizeNormals();
}
