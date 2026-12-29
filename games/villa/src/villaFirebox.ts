import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HOUSE_PRINT, inkUV } from './villaDomesticArt.js';
import { unit, rect } from './villaInteriorHearth.js';
import { grateStock, fettleIron } from './villaIronHearth.js';
import { stamp, stampLining } from './villaKilnChart.js';
import { seasonedSplit, logBasket, storedCount } from './villaFireStore.js';
import { billets, firewood } from './villaFirewood.js';

/** The first chart always lands on the illustrated tile (including startup).
 * The second walks the relief at physical scale on each individual return.
 * Choose the dominant axis per triangle, so there are no collapsed tangents
 * down the narrow joints or on the underside of the arch. */
function clay(g:THREE.BufferGeometry,seed:number,tone:number){
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),uv=g.getAttribute('uv');
  const q:number[]=[],color:number[]=[];
  const grain=(seed*.63137)%1;
  const x0=(seed*.28771)%1,z0=(seed*.42771)%1;
  const tint=new THREE.Color().setRGB(1.05+.16*grain,.973+.125*grain,.794+.155*grain);
  for(let i=0;i<p.count;i+=3){
    const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
    const side=nx>ny&&nx>nz,top=ny>nx&&ny>nz;
    const axis=(i:number)=>side?p.getZ(i):p.getX(i);
    const up=(i:number)=>top?p.getZ(i):p.getY(i);
    for(let j=i;j<i+3;j++){
      const u=axis(j),v=up(j);
      const x=.5+.45*Math.sin(u*6.08+seed*.83);
      const y=.5+.464*Math.sin(v*8.14+seed*1.38);
      uv.setXY(j,...inkUV(HOUSE_PRINT.brick,x,y));
      q.push(x0+u/.427,13.51+.275*z0+v/.792);
      const edge=1+.096*(1-Math.max(nx,ny,nz));
      const t=tone*edge;
      color.push(tint.r*t,tint.g*t,tint.b*t);
    }
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  g.setAttribute('uv1',new THREE.Float32BufferAttribute(q,2));
  return g;
}

function lining(parts:THREE.BufferGeometry[],backZ:number){
  let seed=0;
  const course=(x:number,y:number,z:number,w:number,h:number,d:number,yaw:number)=>{
    const g=unit(rect(w,h,.005+(seed+5)%4*.0013),d,.0035,false);
    const soot=.95-.31*Math.exp(-(((y-1.15)/.31)**2+(x/.48)**2));
    const fired=clay(g,++seed,soot);
    parts.push(stampLining(fired.rotateY(yaw).translate(x,y,z),yaw===0?12:x<0?10:11));
  };
  const from=-.924,to=.924,rh=.160,pitch=.318;
  for(let row=0;row<7;row++)for(let col=-1;col<7;col++){
    const x0=Math.max(from,from+(col+(row%2)*.5)*pitch),x1=Math.min(to,from+(col+1+(row%2)*.5)*pitch);
    if(x1-x0<.04)continue;
    course((x0+x1)/2,.286+row*rh,backZ+.083,x1-x0-.005,rh-.005,.047,0);
  }
  for(const side of [-1,1])for(let r=0;r<5;r++)for(let c=-1;c<3;c++){
    const z0=Math.max(-.216,-.216+(c+.5*(r%2))*.339),z1=Math.min(.624,-.216+(c+1+.5*(r%2))*.339);
    if(z1-z0<.04)continue;
    const low=.206+r*rh,high=Math.min(.941,low+rh);
    course(side*.912,(low+high)/2,(z0+z1)/2,z1-z0-.005,high-low-.005,.044,-side*Math.PI/2);
  }
  // Refractory voussoirs under the 13 ashlar blocks. The former white
  // reveal is covered all the way from the back bond to the outer arris.
  // A second dark barrel backs the actual 4 mm lime joints.
  const arc=(angle:number,outer:number)=>[(.890+outer)*Math.cos(angle),.941+(.347+outer)*Math.sin(angle)];
  const wedge=(a:number,b:number,inner:number,outer:number)=>{
    const m=(a+b)*.5;
    return [arc(a,inner),arc(m,inner),arc(b,inner),arc(b,outer),arc(m,outer),arc(a,outer)];
  };
  const pi=Math.PI;
  for(let i=0;i<26;i++){
    const a=i*pi/26,b=(i+1)*pi/26;
    const shell=unit(wedge(a,b,.023,.048),.824,.0006);
    parts.push(stampLining(clay(shell,++seed,.139).translate(0,0,.204),13));
  }
  for(let row=0;row<3;row++){
    const z0=-.208+row*.28, z1=z0+.2755;
    const offset=row===1?.5:0;
    for(let j=-1;j<17;j++){
      const a=Math.max(0,(j+offset)/17), b=Math.min(1,(j+1+offset)/17);
      if(b<=a)continue;
      const gap=.0022/Math.hypot(.89*Math.sin(a*pi),.347*Math.cos(a*pi));
      const block=unit(wedge(a*pi+gap,b*pi-gap,0,.030),z1-z0,.0028);
      const soot=.88-.45*Math.sin(.5*(a+b)*pi)**3+.06*row;
      parts.push(stampLining(clay(block,++seed,soot).translate(0,0,(z0+z1)/2),13));
    }
  }
}

function charred(id:number){
  const stock=billets[id],wood=firewood(id),q=wood.getAttribute('uv');
  const uv:number[]=[],chart:number[]=[];
  const p=wood.getAttribute('position');
  for(let i=0;i<q.count;i++){
    const x=q.getX(i),y=q.getY(i);
    if(y>=4){
      uv.push(...inkUV(HOUSE_PRINT.endGrain,x,y-4));
      stamp(chart,3+id*2+Number(p.getX(i)>stock.x),x,y-4);
    }
    else {
      const circum=y-.122*stock.seed,axial=(x-.21*stock.seed)*stock.radius*Math.PI*2;
      stamp(chart,id,.5+axial/(stock.length*1.025),circum);
      uv.push(...inkUV(HOUSE_PRINT.char,circum,.5+.947*axial/stock.length));
    }
  }
  wood.setAttribute('uv2',new THREE.Float32BufferAttribute(chart,2));
  wood.setAttribute('uv1',q);
  wood.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const out=wood.toNonIndexed();wood.dispose();
  return out;
}

const tau=Math.PI*2;
function dust(v:number){const f=Math.sin(1.729*v+18.73)*118.223;return f-Math.floor(f);}

function bank(){
  const p:number[]=[],uv:number[]=[],q:number[]=[],rgb:number[]=[],idx:number[]=[];
  const chart:number[]=[];
  let isGrain=false;
  const emit=(x:number,y:number,z:number,scale:number)=>{
    const id=p.length/3;
    p.push(x,y,z);
    if(!isGrain)stamp(chart,9,.5+x/1.79,.5+(z-.344)/.666);
    uv.push(...inkUV(HOUSE_PRINT.ash,.5+x/1.83,.5+(z-.344)/.70));
    q.push(x/.411,8.151+z/.393);
    rgb.push(scale*1.067,scale*1.021,scale*.96);
    return id;
  };
  const count=128,bands=29;
  const centre=emit(0,.2595,.344,.648);
  for(let j=1;j<=bands;j++)for(let i=0;i<count;i++){
    const u=j/bands,a=i/count*tau,b=u+.041*u*u*Math.sin(a*11+4.611)+.024*u*Math.sin(a*19);
    const x=.798*b*Math.cos(a),z=.344+.284*b*Math.sin(a);
    const h=.039-.028*u*u+.0068*Math.sin(a*3+1)*u+.0065*Math.sin(u*22+a)*u;
    const speck=dust(i+j*12)-.5;
    const rim=THREE.MathUtils.smoothstep(1-u,0,.126);
    const y=.2205+rim*(h+.0062*speck*Math.min(1,u*1.47));
    const k=emit(x,y,z,.54+.41*u+.48*speck);
    const next=i===count-1?k+1-count:k+1;
    if(j===1)idx.push(centre,next,k);
    else idx.push(k-count,next-count,next,k-count,next,k);
  }
  // Seat every clinker on a real measured crown sample, burying its lower
  // edge in the mound. Avoid the two cast cheek plates and their feet.
  isGrain=true;
  for(let n=0;n<76;n++){
    const a=n*2.3999632,j=4+Math.floor(dust(3*n+1)*23),i=Math.floor((a%tau)*count/tau);
    const at=3*(1+(j-1)*count+i);
    const x=p[at],y=p[at+1],z=p[at+2];
    if(Math.abs(Math.abs(x)-.616)<.060)continue;
    const r=.007+.022*dust(9*n+3),h=r*(.43+.65*dust(n+59));
    const sides=7, start=p.length/3,shade=n%6===0?.79:.144+.279*dust(7*n+6);
    for(let row=0;row<3;row++)for(let k=0;k<sides;k++){
      const u=a+k*tau/sides;
      const w=r*(.83+.267*dust(n+k))*(row===2?.528:row===0?1.23:1);
      const band=[.48,.342,.209][row];
      stamp(chart,14+n,.5+band*Math.cos(u),.5+band*Math.sin(u));
      emit(x+Math.cos(u)*w,y+h*[-.45,.46,.86][row]+.002*(dust(n+5*k)-.5),z+.676*w*Math.sin(u),
        shade*(.57+.337*row+.34*dust(k+n)));
      if(row){
        const l=start+(row-1)*sides+k,b=start+(row-1)*sides+(k+1)%sides;
        idx.push(l,l+sides,b,l+sides,b+sides,b);
      }
    }
    stamp(chart,14+n,.5,.5);
    const c=emit(x,y+h,z,shade*1.13);
    for(let k=0;k<sides;k++)idx.push(c,start+2*sides+(k+1)%sides,start+2*sides+k);
  }
  const g=new THREE.BufferGeometry();g.setIndex(idx);
  for(const [key,data,width]of [['position',p,3],['uv',uv,2],['uv1',q,2],['uv2',chart,2],['color',rgb,3]] as const)
    g.setAttribute(key,new THREE.Float32BufferAttribute(data,width));
  g.computeVertexNormals();
  const out=g.toNonIndexed();g.dispose();
  return out;
}

export function kilnStock(backZ:number){
  const pieces=[charred(0),charred(1),charred(2),bank()];
  lining(pieces,backZ);
  const g=mergeGeometries(pieces,false);
  for(const p of pieces)p.dispose();
  g.computeBoundingBox();
  return g;
}

export function fitFirebox(root:THREE.Object3D, x:number, backZ:number, map:THREE.Texture){
  const lining=new THREE.MeshStandardMaterial({name:'hearth/kinetic-embers',map,
    roughness:.91,vertexColors:true});
  const iron=new THREE.MeshStandardMaterial({name:'hearth/blackened-iron',
    roughness:.435,metalness:.695,vertexColors:true});
  fettleIron(iron);
  // The stored fuel and its carrier stay in the two existing batches.
  // Separate surveys exclude these unlit surfaces from the flame transfer.
  const wood=[kilnStock(backZ),...Array.from({length:storedCount},(_,i)=>seasonedSplit(i))];
  const hardware=[grateStock(),logBasket()];
  const wear=new THREE.Mesh(mergeGeometries(wood,false),lining);
  const grate=new THREE.Mesh(mergeGeometries(hardware,false),iron);
  for(const part of [...wood,...hardware])part.dispose();
  wear.name='hearth/fired-surfaces';grate.name='hearth/cast-grate';
  for(const mesh of [wear,grate]){
    mesh.position.x=x;
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.userData.villaRigidBatch=true;
    root.add(mesh);
  }
  return lining;
}
