import * as THREE from 'three';
import { BadmintonStock } from './villaBadmintonStock.js';
import { VILLA_BADMINTON as B, villaBadmintonNetTop } from './villaBadmintonLayout.js';

const brass=0xaa9264, graphite=0x354948, string=0xdad8bc, cord=0x61594c, white=0xece6d2;
type P=[number,number,number];
/** A composite rim with a grommet channel and a tensioned, see-through string bed. XY is the striking face. */
function strungHead(b:BadmintonStock,y:number,rx:number,ry:number,gauge:number,ink:number) {
  const sides=28, fieldX=rx-gauge, fieldY=ry-gauge;
  const ring=(j:number,inset:number,z:number):P=>{const t=2*Math.PI*j/sides; return [(rx-inset)*Math.cos(t),y+(ry-inset)*Math.sin(t),z];};
  for(let j=0;j<sides;j++) {
    const k=j+1, h=gauge*.63, a=ring(j,0,h), q=ring(k,0,h), ai=ring(j,gauge,h), qi=ring(k,gauge,h);
    const r=ring(j,0,-h), s=ring(k,0,-h), ri=ring(j,gauge,-h), si=ring(k,gauge,-h), tone=j===0 || j===13 || j===14 || j===27 ? brass : ink;
    b.quad(ai,a,q,qi,tone); b.quad(ri,si,s,r,tone); b.quad(r,s,q,a,ink); b.quad(ai,qi,si,ri,graphite);
  }
  const pitch=rx>.16 ? .020 : .0122, width=rx>.16 ? .0015 : .00085;
  // Flat, two-faced filament sections; leave real holes between opposing strings even at close range.
  const filament=(a:P,q:P,c:P,d:P)=>{b.quad(a,q,c,d,string); b.quad(d,c,q,a,string);};
  for(let i=-Math.floor(fieldX/pitch);i<=Math.floor(fieldX/pitch);i++) {
    const x=i*pitch, h=fieldY*Math.sqrt(1-(x/fieldX)**2);
    filament([x-width/2,y-h,0],[x+width/2,y-h,0],[x+width/2,y+h,0],[x-width/2,y+h,0]);
  }
  for(let i=-Math.floor(fieldY/pitch);i<=Math.floor(fieldY/pitch);i++) {
    const yy=i*pitch,w=fieldX*Math.sqrt(1-(yy/fieldY)**2);
    filament([-w,y+yy-width/2,.0006],[w,y+yy-width/2,.0006],[w,y+yy+width/2,.0006],[-w,y+yy+width/2,.0006]);
  }
}
export function badmintonRacquet() {
  const b=new BadmintonStock();
  b.rod([0,0,0],[0,.013,0],.0158,.0168,graphite,8);
  for(let j=0;j<8;j++) b.rod([0,.013+j*.019,0],[0,.032+j*.019,0],.0156-j*.00025,.0146-j*.00025,j%3===0?0x876649:0x957456,8);
  b.rod([0,.165,0],[0,.193,0],.0142,.0049,graphite,10); b.rod([0,.193,0],[0,.383,0],.004,.0034,graphite,8);
  b.rod([0,.352,0],[0,.382,0],.0042,.0049,brass,8); strungHead(b,.523,.111,.145,.0062,graphite); return b.geometry();
}
export function badmintonTrainerHead() {
  const b=new BadmintonStock(); strungHead(b,0,.232,.294,.0125,0x5b6c5d);
  b.box(0,-.12,-.155,.24,.19,.125,graphite);
  for(const side of [-1,1]) b.rod([side*.09,-.08,-.16],[side*.13,-.238,-.007],.018,.012,brass);
  b.rod([0,-.20,-.17],[0,-.20,-.10],.036,.036,graphite,12); return b.geometry();
}
/** Sixteen separate folded feather vanes and their quills, stitching and a rounded cork nose. Shaft axis +Y trails the cork. */
export function badmintonShuttle() {
  const b=new BadmintonStock();
  b.rod([0,-.014,0],[0,-.011,0],.003,.0105,0xcfb18a,12); b.rod([0,-.011,0],[0,-.006,0],.0105,.013,0xe1c49b,12);
  b.rod([0,-.006,0],[0,.010,0],.013,.0123,0xeee6d3,12); b.rod([0,.007,0],[0,.011,0],.01265,.0124,0x537466,12);
  const at=(a:number,y:number,r:number):P=>[r*Math.cos(a),y,r*Math.sin(a)];
  for(let j=0;j<16;j++) {
    const a=j*Math.PI/8, tone=j%3 ? 0xfaf7e5 : 0xe5e7d2, foot=at(a,.010,.0094), throat=at(a+.10,.035,.019), tip=at(a+.19,.070,.033);
    const l=at(a-.04,.059,.0295), r=at(a+.44,.059,.0295), spine=at(a+.17,.055,.0294);
    b.rod(foot,throat,.00093,.0006,white,4);
    for(const [a0,a1,a2] of [[throat,l,spine],[spine,l,tip],[throat,spine,r],[spine,tip,r]]) { b.tri(a0,a1,a2,tone); b.tri(a2,a1,a0,tone); }
    for(const [y,rad] of [[.026,.0165],[.033,.0188]]) b.rod(at(a+.1,y,rad),at(a+Math.PI/8+.1,y,rad),.0006,.0006,white,4);
  }
  return b.geometry();
}
export function badmintonGuide() {
  const b=new BadmintonStock();
  for(let j=0;j<16;j++) {
    const angle=j*Math.PI/8, at=(r:number,t:number):P=>[Math.cos(t)*r,0,Math.sin(t)*r];
    b.quad(at(.278,angle),at(.278,angle+.235),at(.306,angle+.235),at(.306,angle),0xe6c283);
  }
  return b.geometry();
}

/** Seventy-five mm folded tape, threaded upper cable, post shoes/tensioners and the actual sagged nineteen-mm open mesh. */
export function badmintonNet(b:BadmintonStock) {
  const half=B.courtWidth/2, d=B.netDepth, p:number[]=[], uv:number[]=[], ids:number[]=[], steps=20;
  for(const side of [-1,1]) {
    const z=side*half;
    b.rod([0,0,z],[0,.012,z],.080,.078,graphite,14); b.rod([0,.012,z],[0,.046,z],.047,.041,brass,12);
    b.rod([0,.046,z],[0,B.netPostHeight,z],.027,.024,graphite,12);
    b.rod([0,1.48,z],[0,1.545,z],.026,.027,brass,12);
    b.rod([0,.78,z],[0,.78,z+side*.048],.018,.019,brass,8);
    b.rod([0,1.28,z],[0,1.28,z+side*.058],.021,.021,brass,8);
    b.member([0,1.28,z+side*.058],[0,1.20,z+side*.049],.012,.013,graphite,.0015);
  }
  for(let i=0;i<=steps;i++) {
    const z=-half+B.courtWidth*i/steps, top=villaBadmintonNetTop(B.centre.z+z), bottom=top-d;
    p.push(0,bottom,z,0,top-.0375,z); uv.push((z+half)/.019,0,(z+half)/.019,(d-.0375)/.019);
    if(i) {
      const a=(i-1)*2; ids.push(a,a+2,a+1,a+1,a+2,a+3);
      const before=z-B.courtWidth/steps,t=villaBadmintonNetTop(B.centre.z+before);
      b.member([0,t-.01875,before],[0,top-.01875,z],.011,.0375,white,0);
      b.member([0,t-d+.003,before],[0,bottom+.003,z],.005,.006,cord,0);
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ids);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  // Actual alpha coverage mipmaps: the cord has a 1.4 mm diameter at full scale.
  // A hard alphaTest makes every strand disappear when the player backs up to serve.
  const size=16,texels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4;texels[i]=texels[i+1]=texels[i+2]=255;texels[i+3]=x===0||y===0?255:x===1||y===1?44:0;}
  const map=new THREE.DataTexture(texels,size,size);map.name='badminton/19mm-net-weave';map.wrapS=map.wrapT=THREE.RepeatWrapping;map.generateMipmaps=true;map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;map.needsUpdate=true;
  const m=new THREE.MeshStandardMaterial({color:0x3c4542,map,roughness:.95,transparent:true,depthWrite:false,side:THREE.DoubleSide});m.forceSinglePass=true;m.name='badminton/knotted-cord';
  const mesh=new THREE.Mesh(g,m);mesh.name='badminton/netting';return mesh;
}
