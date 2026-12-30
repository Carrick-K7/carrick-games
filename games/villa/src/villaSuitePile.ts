import * as THREE from 'three';

// Progress across a carved band measured in metres from the rug edge.
// Short sheared pile sits beside two narrow, warm loops. Both steps stop
// inside the tied binding. The long pile resumes beneath the furniture.
const profile=[
  [.057,0,1],[.060,-.0005,.88],[.063,-.00127,.79],[.067,-.0013,.78],
  [.070,.00038,1.064],[.079,.00041,1.071],[.081,-.00076,.82],
  [.084,-.00091,.81],[.087,.00027,1.053],[.091,.00031,1.068],
  [.094,-.00103,.81],[.099,-.00106,.79],[.102,-.00021,.94],[.107,0,1]
] as const;

/** Replace only the 12 cells behind the outer selvage. The original
 * outside loops (including the 32 edges used for yarn shadows), centre
 * and all bearings remain in place. The matching underside has no relief. */
export function carvedPile(woven:THREE.BufferGeometry,w:number,d:number){
  const input=woven.index!,p=woven.getAttribute('position'),c=woven.getAttribute('color'),t=woven.getAttribute('uv');
  if(p.count!==162||input.count!==960)throw Error('Changed rug grid');
  const frame=(step:number)=>{
    const last=8-step,loop:number[]=[];
    for(let i=step;i<last;i++)loop.push(step*9+i);
    for(let i=step;i<last;i++)loop.push(i*9+last);
    for(let i=last;i>step;i--)loop.push(last*9+i);
    for(let i=last;i>step;i--)loop.push(i*9+step);
    return loop;
  };
  const rim=frame(2);
  const inner=rim.map(i=>Math.max(3,Math.min(5,Math.floor(i/9)))*9+Math.max(3,Math.min(5,i%9)));
  const half=81+profile.length*rim.length;
  const xyz:number[]=[],uv:number[]=[],rgb:number[]=[],triangles:number[]=[];
  const vertex=(a:number,b:number,s:number,rise:number,dye:number)=>{
    const mix=(l:number,r:number)=>l+(r-l)*s;
    xyz.push(mix(p.getX(a),p.getX(b)),mix(p.getY(a),p.getY(b))+rise,mix(p.getZ(a),p.getZ(b)));
    rgb.push(mix(c.getX(a),c.getX(b))*dye,mix(c.getY(a),c.getY(b))*dye,mix(c.getZ(a),c.getZ(b))*dye);
    uv.push(mix(t.getX(a),t.getX(b)),mix(t.getY(a),t.getY(b)));
  };
  for(const side of [0,1]){
    const offset=side*81,base=side*half;
    for(let j=0;j<81;j++)vertex(offset+j,offset+j,0,0,1);
    const tri=(a:number,b:number,c:number)=>{
      if(a===b||b===c||c===a)return;
      if(!side)triangles.push(base+a,base+b,base+c);
      else triangles.push(base+a,base+c,base+b);
    };
    function link(a:number[],b:number[]){
      for(let j=0;j<a.length;j++){
        const k=(j+1)%a.length;
        tri(a[j],b[j],a[k]);tri(a[k],b[j],b[k]);
      }
    }
    let last=rim;
    for(const [distance,rise,dye] of profile){
      const row=rim.map((i,j)=>{
        const k=inner[j];
        const point=xyz.length/3-base;
        // The four mitres cross both edges. Their offsets must reach
        // the same width on two differently proportioned sides.
        const tx=t.getX(i),tz=t.getY(i);
        const z=i%9===k%9;
        const span=z?d:w,start=z?tz:tx,end=z?t.getY(k):t.getX(k);
        const f=(distance/span-Math.min(start,1-start))/Math.abs(end-start);
        vertex(i+offset,k+offset,f,side?0:rise,side?1:dye);
        if(i%9!==k%9&&Math.floor(i/9)!==Math.floor(k/9)){
          const y=t.getY(k);
          const frac=(distance/d-Math.min(tz,1-tz))/Math.abs(y-tz);
          xyz[xyz.length-1]=THREE.MathUtils.lerp(p.getZ(i),p.getZ(k),frac);
          uv[uv.length-1]=THREE.MathUtils.lerp(tz,y,frac);
        }
        return point;
      });
      link(last,row);last=row;
    }
    link(last,inner);
  }
  for(let j=0;j<input.count;j+=3){
    const i0=input.getX(j),i1=input.getX(j+1),i2=input.getX(j+2);
    const top=i0<81&&i1<81&&i2<81,bottom=i0>=81&&i1>=81&&i2>=81;
    if(top||bottom){
      const x=Math.min(i0%9,i1%9,i2%9);
      const z=Math.floor(Math.min(i0%81,i1%81,i2%81)/9);
      if(x>=2&&z>=2&&x<6&&z<6&&(x===2||x===5||z===2||z===5))continue;
    }
    for(const i of [i0,i1,i2])triangles.push(i<81?i:i+half-81);
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(triangles);
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  woven.dispose();
  return g;
}
