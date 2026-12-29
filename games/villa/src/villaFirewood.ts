import * as THREE from 'three';

// Coordinates inside the firebox. Positions and slopes are determined by
// the two contact envelopes in assets-sources/bed-the-logs.mjs.
export const billets = [
  {x:-.165,z:.287, length:1.046,radius:.088,yaw:1.61,roll:.014,seed:1,y:.42298537,tilt:-.00957703},
  {x: .103,z:.476,length:1.175,radius:.077,yaw:1.572,roll:-.032,seed:3,y:.40915676,tilt:.00429993},
  {x: .124,z:.37, length:.859,radius:.070,yaw:1.10,roll:-.065,seed:5,y:.54837682,tilt:.05395691},
] as const;
type Timber=(typeof billets)[number];

const tau=Math.PI*2;
const samples=80, runs=54;
function rough(x:number) {
  const p=Math.sin(x*4.735+10.731)*43911.983;
  return p-Math.floor(p)-.5;
}
function fissure(t:number,centre:number,width:number) {
  const k=Math.abs(t-centre);
  return Math.max(0,1-Math.min(k,tau-k)/width);
}

function profile(stock:Timber, i:number, j:number) {
  const {length:L,radius:r,seed:s}=stock;
  const index=i%samples, a=tau*index/samples, u=j/runs;
  const d=a+.051*Math.sin(4.5*u+s+a)+.015*Math.sin(22*u-s+6*a);
  // Split face and the flattened bearing surface of a billet.
  const x=Math.cos(d), y=Math.sin(d);
  const ray=Math.min(.985,.723/Math.max(.1,y),.803/Math.max(.1,-y),.786/Math.max(.1,x));
  const check=Math.max(fissure(a,1.335+.046*s,.089)*(.55+.45*Math.sin(6*u+s)),
    fissure(a,3.616-.08*s,.103)*(.52+.48*Math.cos(13*u-s)),
    fissure(a,5.28+.127*s,.118)*(.73+.27*Math.sin(7*u)));
  const rind= .031*Math.sin(15*a+2.7*u+s)+.028*Math.sin(4*a+13*u-s)+
    .019*Math.sin(33*a+u+s)+.035*rough(index+137*s)+.017*rough(index+113*j+s);
  const split=(j===0||j===runs)?.035:j===1||j===runs-1?.016:0;
  const radius=r*(ray+rind-.184*check-split);
  const run=(u-.5)*L;
  const end=(j===0||j===runs)?.008*rough(index+79*j+s)+.002*Math.sin(4*a+s):0;
  const X=x*radius+.007*Math.sin(u*4.2+s);
  const Y=y*radius+.005*Math.sin(u*6.8-s);
  return {X,Y,Z:run+end,shade:.84+.11*y-.36*check+.081*rough(index+s)+.067*rough(j+s),a};
}

/** Bark has a full-period seam and world-scale longitudinal UVs. Cast
 * end grain as a distinct chart so its normals don't round onto the trunk.
 * The split depth of each end is taken from that same outside contour. */
export function firewood(id:number, height=billets[id].y as number, tilt=billets[id].tilt as number) {
  const stock=billets[id],{length:L,radius:r,seed:s}=stock;
  const pos:number[]=[], chart:number[]=[], tint:number[]=[], ids:number[]=[];
  const put=(x:number,y:number,z:number,u:number,v:number,c:number)=>{
    pos.push(x,y,z);chart.push(u,v);tint.push(c,c,c);
    return pos.length/3-1;
  };
  const stride=samples+1;
  for(let j=0;j<=runs;j++) for(let i=0;i<=samples;i++){
    const {X,Y,Z,shade}=profile(stock,i,j);
    const k=put(X,Y,Z,Z/(r*tau)+.21*s,i/samples+.122*s,shade);
    if(j&&i)ids.push(k-stride-1,k-stride,k, k-stride-1,k,k-1);
  }
  for(const end of [-1,1]){
    const j=end===1?runs:0;
    const centre=put(.007*Math.sin(j/runs*4.2+s),.005*Math.sin(j/runs*6.8-s),end*(L/2-.005),
      .5,4.5,.973);
    for(let i=0;i<samples;i++){
      const {X,Y,Z}=profile(stock,i,j);
      const dx=X-.007*Math.sin(j/runs*4.2+s),dy=Y-.005*Math.sin(j/runs*6.8-s);
      put(X,Y,Z,.5+dx/(r*2.33),4.5+dy/(r*2.33),.79+.064*rough(i));
      const a=centre+1+i,b=centre+1+(i+1)%samples;
      if(end>0)ids.push(centre,a,b);else ids.push(centre,b,a);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(chart,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
  g.setIndex(ids);
  g.computeVertexNormals();
  const n=g.getAttribute('normal'),v=new THREE.Vector3();
  for(let j=0;j<=runs;j++) {
    const a=j*stride,b=a+samples;
    v.fromBufferAttribute(n,a).add(new THREE.Vector3().fromBufferAttribute(n,b)).normalize();
    for(const k of [a,b])n.setXYZ(k,v.x,v.y,v.z);
  }
  const matrix=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt,stock.yaw,stock.roll,'YXZ'));
  g.applyMatrix4(matrix.setPosition(stock.x,height,stock.z));
  g.computeBoundingBox();
  return g;
}
