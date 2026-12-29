import * as THREE from 'three';

/** Three exposed sides of the book block in the binder's axes. X is
 * through the volume, Y head to tail, the negative Z edge opens. The
 * fold left by a gathering continues around both corners of the sheets. */
export function gatherings(half:number,head:number,fore:number,rear:number,edition:number){
  const paper:number[]=[],dye:number[]=[],ids:number[]=[];
  const count=Math.max(5,Math.round(2*half/.0032));
  const tint=(j:number)=>.976+.046*Math.sin(1.38*edition+j*2.76);
  const pattern=[[0,.00048,.67],[.19,0,.97],[.54,-.00014,1.02],[.87,.00003,1]];
  const rows=pattern.length*count;
  const silk=edition===0||edition===9||edition===11;
  const color=new THREE.Color(0xede6d4);
  for(let i=0;i<=rows;i++){
    const leaf=Math.floor(i/pattern.length),[part,crease,change]=pattern[i%pattern.length];
    const t=(leaf+part)/count,x=half*(2*t-1);
    const edge=crease+.000082*Math.sin(8.732*i+edition);
    const inset=head-edge;
    const scoop=.00492*(1-(2*t-1)**2);
    const z=fore+scoop+edge;
    const tone=change*tint(leaf)*(.86+.14*Math.sin(Math.PI*t)**.49);
    const base=paper.length/3;
    for(const [y,b] of [[-inset,z],[-inset,rear],[inset,rear],[inset,z],[inset,z],[-inset,z]]){
      paper.push(x,y,b);
      dye.push(tone*1.07,tone,tone*.899);
    }
    if(!i)continue;
    for(const a of [base,base+2,base+4])ids.push(a-6,a,a+1,a-6,a+1,a-5);
  }

  // One bookmark per selected stack. A folded edge follows the dipping
  // centre. The final cut is fishtailed and has a selvage on both sides.
  if(silk){
    const width=.016,base=paper.length/3;
    const folds=[[-1,.54],[-.86,.98],[-.67,0],[.67,0],[.86,.98],[1,.54]];
    const ground=new THREE.Color(edition===0?0xa3452d:0x284343),line=new THREE.Color(0xc5964b);
    const n=18;
    for(const sign of [1,-1])for(let j=0;j<=n;j++)for(const [i,[u,dyed]]of folds.entries()){
      const t=j/n, x=-.0186*t*t+.00024*sign+.00039*(u*u-.51);
      const z=fore+.007-.054*t-.006*Math.abs(u)*t**5;
      const y=.37*head+u*width/2+.006*Math.sin(3.78*t)*t;
      const c=ground.clone().lerp(line,dyed).multiplyScalar(.80+.19*Math.cos(10*t));
      const b=paper.length/3;
      paper.push(x,y,z);
      dye.push(c.r/color.r,c.g/color.g,c.b/color.b);
      if(i&&j){
        const a=b-folds.length-1;
        if(sign>0)ids.push(a,b-1,a+1,b-1,b,a+1);
        else ids.push(a,a+1,b-1,b-1,a+1,b);
      }
    }
    const step=(n+1)*folds.length;
    for(let j=0;j<n;j++)for(const i of [0,folds.length-1]){
      const a=base+j*folds.length+i,b=a+folds.length;
      if(i)ids.push(a,b,a+step,a+step,b,b+step);
      else ids.push(a,a+step,b,a+step,b+step,b);
    }
    for(let i=1;i<folds.length;i++){
      const a=base+step-folds.length+i;
      ids.push(a,a-1,a+step,a+step,a-1,a+step-1);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(paper,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(dye,3));
  g.setIndex(ids);
  g.computeVertexNormals();
  return g;
}
