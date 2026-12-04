import * as THREE from 'three';
import { VillaModelBuilder } from './villaModel.js';
import { sectionLoft, type P3 } from './villaVehicleSections.js';
import { GATE_LIGHT } from './villaPathLights.js';

/** Cut limestone, rather than boxes with painted joint lines. Bed joints and
 * draft margins stay legible at a driver's distance; UVs on the soffit and the
 * two elevations are in metres, not stretched from one corner of the gate. */
export class GateStone {
  private readonly shade = new THREE.Color();
  constructor(private readonly b: VillaModelBuilder, private readonly ashlar: THREE.Material) {}
  private lay(g: THREE.BufferGeometry, seed:number, tone:number) {
    const p=g.getAttribute('position'), n=g.getAttribute('normal'), uv=new Float32Array(p.count*2), rgb=new Float32Array(p.count*3);
    const u=.361*seed, v=.739*seed, tint=this.shade.setHex(tone);
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));
      const top=ay>=ax&&ay>=az, end=!top&&ax>az;
      uv[i*2]=u+(end?z:x)/2.35;uv[i*2+1]=v+(top?z:y)/2.35;
      const k=.98+.018*Math.sin(seed*5.5)+.016*Math.sin(.91*x+y*.37+seed);
      rgb[i*3]=tint.r*k;rgb[i*3+1]=tint.g*k;rgb[i*3+2]=tint.b*k;
    }
    g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('color',new THREE.BufferAttribute(rgb,3));this.b.geometry(g,this.ashlar);
  }
  /** Bevels along all arrises. The four large planar faces retain straight
   * coursing rather than looking like a tower of soft, rounded cushions. */
  block(x:number,base:number,z:number,w:number,h:number,d:number,seed:number,tone=0xf8f2dc,bevel=.019) {
    const l=Math.min(bevel,h*.19,w*.10,d*.17),mitre=Math.min(.06,w*.10,d*.16);
    const r=(y:number,cut:number):P3[]=>{const a=w/2-cut,b=d/2-cut,c=mitre-cut*.32;return [[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]].map(([dx,dz])=>[x+dx,y,z+dz]);};
    this.lay(sectionLoft([r(base,l),r(base+l,0),r(base+h-l,0),r(base+h,l)],false,true,[0,1,0]),seed,tone);
  }
  /** One real radial stone of a shallow, circular segmental arch. The intrados
   * remains open across the whole lane, and the bed joints converge on the
   * same spring centre. A recessed backing ring closes the narrow mortar gaps. */
  voussoir(a:number,b:number,ri:number,ro:number,centre:number,z0:number,z1:number,seed:number,tone:number,bevel=.014) {
    const slice=(z:number,inset:number):P3[]=>{const u=a+inset/ri,v=b-inset/ri,m=(u+v)*.5,lo=ri+inset,hi=ro-inset;
      return [[u,lo],[m,lo],[v,lo],[v,hi],[m,hi],[u,hi]].map(([th,r])=>[r*Math.sin(th),centre+r*Math.cos(th),z]);};
    this.lay(sectionLoft([slice(z0,bevel),slice(z0+bevel,0),slice(z1-bevel,0),slice(z1,bevel)],true,true,[0,0,1]),seed,tone);
  }
}

/** Pier, swept shoulder walls and a three-course archivolt. Cast only this
 * fixed fabric into the estate's permanent sun survey; the two travelling
 * leaves are separate moving objects and never part of the bake. */
export function buildSouthLodge(b:VillaModelBuilder,stone:THREE.Material,metal:THREE.Material,bronze:THREE.Material,opal:THREE.Material,wingGrade:(x:number)=>number) {
  const s=new GateStone(b,stone), span=6.10,spring=3.18,rise=1.68;
  const radius=(span*span+rise*rise)/(2*rise),origin=spring+rise-radius,angle=Math.asin(span/radius);
  for(const side of [-1,1]){
    const x=side*GATE_LIGHT.offset;
    // The gate slides THROUGH the doubled pier, in a clear longitudinal slot.
    // Caps cross the slot only above the upper bronze crest of either leaf.
    for(const face of [-1,1]){
      const z=face*.515;const pad=(base:number,w:number,h:number,d:number,seed:number,tone?:number,bevel?:number)=>s.block(x,base,z,w,h,d,seed,tone,bevel);
      pad(-.44,1.50,.66,.70,1,0xc4baa0,.027);pad(.208,1.46,.21,.66,3,0xe3d7be);pad(.408,1.415,.17,.619,2,0xf7e7cb);
      for(let j=0;j<5;j++)pad(.572+j*.465,1.338-(j%2)*.009,.459,.576,4+j+side, j%3===1?0xeee1cb:0xf6eed8);
      pad(2.884,1.376,.143,.595,15);pad(3.019,1.466,.15,.650,17,0xdbd1b9);
      // Sized projecting drip above the shaft, not a joint drawn on its face.
      pad(3.164,1.528,.124,.676,18,0xf4e9d4,.012);
    }
    s.block(x,3.282,0,1.53,.22,1.71,19,0xf6edda);s.block(x,3.486,0,1.31,.36,1.48,20,0xd8ccb6);
    s.block(x,3.836,0,1.47,.13,1.62,21,0xf4ebd8);s.block(x,3.960,0,1.53,.103,1.68,22,0xe6dfce,.011);
    // Stepped landing, ground ends of the wall and actual sloped coping
    // finish at the extant timber fence, not short of it.
    for(const face of [-1,1]){
      const z=face*.47;for(let j=0;j<7;j++){
        const pitch=6.21/7,a=7.39+j*pitch,c=a+pitch/2,u=j/6,top=1.63-.58*(u*u*(3-2*u)),floor=wingGrade(side*c);
        s.block(side*c,Math.min(floor-.373,-.15),z,pitch+.003,top-Math.min(floor-.373,-.15)-.175,.482,j+27,0xdcd2b8);
        s.block(side*c,top-.183,z,pitch+.014,.17,.53,j+31,0xe4d8bf);s.block(side*c,top-.015,z,pitch+.016,.108,.566,j+19,0xf4eada,.012);
      }
      for(const q of [8.15,10.60,13.77]){const outer=q>13,fy=outer?wingGrade(side*q):0,top=outer?1.53:q>10?1.94:2.11;
        s.block(side*q,Math.min(fy-.44,-.24),z,outer?.62:.46,top-Math.min(fy-.44,-.24),.57,Math.round(q),0xe7d9bd);
        s.block(side*q,top-.03,z,outer?.73:.55,.15,.70,50,0xf4e9d4);}
    }
    // Seeded glass lantern on a machined foot. A frosted inner volume is
    // bounded by eight visible stiles and a folded cap, not a new PointLight.
    const lampY=GATE_LIGHT.foot;
    b.cylinder(x,lampY+.063,0,.28,.335,.126,bronze,[0,0,0],12);
    b.cylinder(x,lampY+.184,0,.225,.175,.133,metal,[0,0,0],8);
    b.cylinder(x,lampY+.265,0,.324,.236,.102,bronze,[0,0,0],8);
    b.cylinder(x,lampY+GATE_LIGHT.core,0,.312,.253,.49,opal,[0,0,0],8);
    for(let k=0;k<8;k++){const a=k*Math.PI/4;b.beam([x+.26*Math.sin(a),lampY+.30,.26*Math.cos(a)],[x+.321*Math.sin(a),lampY+.80,.321*Math.cos(a)],.018,metal,5);}
    b.cylinder(x,lampY+.81,0,.374,.35,.08,metal,[0,0,0],8);b.cylinder(x,lampY+.945,0,.104,.368,.197,bronze,[0,0,0],8);
    b.cylinder(x,lampY+1.079,0,.041,.082,.099,metal,[0,0,0],8);
  }
  const n=21;
  for(let j=0;j<n;j++){
    const a=-angle+j*2*angle/n,c=-angle+(j+1)*2*angle/n,key=j===(n-1)/2;
    s.voussoir(a-.00034,c+.00034,radius+.031,radius+.50,origin,-.487,.487,70+j,0xb5ac96);
    s.voussoir(a+.0014,c-.0014,radius-(key?.065:0),radius+(key?.62:.466),origin,key?-.654:-.596,key?.654:.596,j+56,j%4===1?0xf6e7cd:0xfff7df);
    if(!key)for(const face of [-1,1]){
      const z=face*.593;s.voussoir(a+.0017,c-.0017,radius+.32,radius+.424,origin,z-.043,z+.043,j+36,0xe4dac5,.006);
    }
    s.voussoir(a+.0013,c-.0013,radius+(key?.614:.457),radius+(key?.722:.59),origin,-.659,.659,j+80,0xfcf1d9,.012);
  }
}
