import * as THREE from 'three';
import type { VillaModelBuilder } from './villaModel.js';
import { coachPanel, coachSheet, type coachHull } from './villaCoachwork.js';
import { mix, ovalLoop, roundedLoop, sectionLoft, type P3 } from './villaVehicleSections.js';
import type { TrimCut } from './villaCockpitArchitecture.js';

type Stock = THREE.MeshStandardMaterial;
const pi=Math.PI;

/** Cut covers wrap the fitted seats, including the usually unseen back and
 * underside. A central cloth/leather field shares its seam with the raised
 * cheek, not a rectangle laid over the face of a solid shell. */
export function trimmedSeat(b:VillaModelBuilder,cut:TrimCut,x:number,y:number,z:number,w:number,h:number,
  skin:Stock,field:Stock,base:Stock,welt:Stock,rear=false) {
  const pearl=cut==='pearl',ute=cut==='utility';
  b.box(x,y-.111,z,w*.79,.080,.46,base,.016);
  const ring=(a:number,c:number,top:number,lip:number)=>ovalLoop(1,1,24,ute?.44:.60).map(([u,v]):P3=>
    [x+u*w*a*(1-.045*v),y+top+lip*u**4+.011*v,z+v*c]);
  const seatEdge=ring(.343,.213,.069,.013);
  b.geometry(sectionLoft([ring(.433,.245,-.090,0),ring(.49,.278,-.048,.004),ring(.503,.282,.022,.059),
    ring(.455,.255,.060,.071),seatEdge],true,false),skin);
  const crown=ring(.333,.206,.070,.012);
  b.geometry(sectionLoft([seatEdge,crown],false,false,[0,1,0]),welt);
  b.geometry(sectionLoft([crown,ring(.24,.158,.071,.005),ring(.118,.077,.068,0)],false,true,[0,1,0]),field);
  // A double-lobed upper shoulder narrows at the neck. Articulation of the
  // lumbar and thigh bolsters remains legible from the passenger's side.
  const width=(v:number)=>w*(.431+.060*Math.sin(v*pi)+.067*Math.sin(v*v*pi)-(ute?.009:.047)*v**5);
  const front=(a:number,v:number):P3=>{
    const side=Math.abs(a),lumbar=Math.sin(pi*v),roll=Math.exp(-(((side-.82)/.15)**2));
    const yc=y+.028+h*v-(ute?.022:.040)*a*a*v**3;
    const inset=Math.min(1,Math.max(0,(.66-side)/.095))*Math.min(1,v*15,(1-v)*15);
    const relief=pearl?.009*Math.cos(a*11.5)**2 : ute?.007*Math.cos(v*5*pi)**2:
      .012*(Math.cos((a*2.8+v*4)*pi)**2)*(Math.cos((a*2.8-v*4)*pi)**2);
    return [x+a*width(v),yc,z-.222-.110*v+.040*lumbar+.075*roll*(.50+.50*lumbar)+relief*inset];
  };
  const backSample=(a:number,v:number):P3=>{
    const f=front(a,v);return [x+a*width(v)*.948,f[1]-.004,z-.334-.104*v-.017*(1-a*a)*Math.sin(v*pi)];
  };
  // The gently bowed reverse needs just six vertical courses. Subordinate
  // the side returns to those actual chords instead of approximating twice.
  const back=(a:number,v:number):P3=>{const row=Math.min(5,Math.floor(v*6)),p=backSample(a,row/6),q=backSample(a,(row+1)/6),t=v*6-row;
    return [mix(p[0],q[0],t),mix(p[1],q[1],t),mix(p[2],q[2],t)];};
  // Perimeter turns into the rear shell; soft goods retain their thickness in
  // open-door and aft views. The covers meet along both vertical seam lines.
  const center=ute?.64:pearl?.56:.63,nx=ute?19:pearl?14:22,nv=pearl?12:18;
  const spans: [number,number,Stock,number][]=[[-1,-center-.018,skin,5],[-center-.018,-center,welt,1],
    [-center,center,field,nx],[center,center+.018,welt,1],[center+.018,1,skin,5]];
  const cuts=spans.flatMap(([a,c,,count])=>Array.from({length:count},(_,i)=>mix(a,c,i/count)));cuts.push(1);
  const across=(u:number)=>{const row=u*(cuts.length-1),i=Math.min(cuts.length-2,Math.floor(row));return mix(cuts[i],cuts[i+1],row-i);};
  const hem=(a:number,v:number,d:number):P3=>{const p=front(a,v),q=back(a,v),s=Math.sin(pi*d);
    return [mix(p[0],q[0],d)+.011*a**5*s,mix(p[1],q[1],d)+.007*(2*v-1)**5*s,mix(p[2],q[2],d)];};
  // Sample the actual sewn edge stations again on the return: a uniform
  // 10-segment crown would cut chords across the high outer bolsters, leaving
  // triangular gaps visible through the shoulder from the passenger seat.
  b.geometry(coachSheet(cuts.length-1,6,(u,v)=>back(across(u),v),[0,0,-1]),skin);
  for(const side of [-1,1]) {
    b.geometry(coachSheet(4,nv,(u,v)=>hem(side,v,u),[side,0,0]),skin);
    b.geometry(coachSheet(cuts.length-1,4,(u,d)=>hem(across(u),side===1?1:0,d),[0,side,0]),skin);
  }
  for(const [a,c,m,n] of spans)b.geometry(coachSheet(n,nv,(u,v)=>front(mix(a,c,u),v),[0,0,1]),m);
  if(!rear){
    // A shaped map pocket stitched onto the reverse, visibly open at the top.
    const pocket=(u:number,v:number):P3=>{
      const a=(u*2-1)*(.61+.10*v),q=back(a,.18+.38*v);q[2]-=.004+(.007+.022*v)*Math.sin(pi*u);return q;
    };
    b.geometry(coachSheet(12,4,pocket,[0,0,-1]),pearl?field:skin);
    b.geometry(coachSheet(12,1,(u,v)=>{const p=pocket(u,.975+.025*v);p[2]-=.001;return p;},[0,0,-1]),welt);
  }
  const top=y+.028+h;
  for(const side of [-1,1])b.beam([x+side*w*.126,top-.025,z-.36],[x+side*w*.126,top+.071,z-.364],.008,welt,8);
  const hr=(ww:number,hh:number,cz:number,yy:number)=>roundedLoop(w*ww,hh,ute?.030:.046,3).map(([a,c]):P3=>[x+a,top+yy+c,z+cz-.13*c]);
  b.geometry(sectionLoft([hr(.43,.118,-.431,.106),hr(.51,.166,-.399,.107),hr(.52,.173,-.338,.105),
    hr(.48,.157,-.300,.103),hr(.37,.117,-.284,.104)],true,true),skin);
  if(!ute)b.geometry(sectionLoft([hr(.369,.116,-.2848,.104),hr(.335,.104,-.280,.104)],false,true,[0,0,1]),field);
}

/** Fitted inner quarter panels and wheel-house pads. A seated passenger
 * should see upholstery, not the tyre and the inside face of exterior paint. */
export function quarterTrim(b:VillaModelBuilder,hull:ReturnType<typeof coachHull>,side:number,suv:boolean,skin:Stock,insert:Stock,rail:Stock) {
  const z0=suv?-1.93:-1.64,z1=suv?-.632:-.311,bottom=suv?.380:.266;
  const at=(u:number,v:number):P3=>{
    const z=mix(z0,z1,u),s=hull.section(z),y=mix(bottom,s.belt-.023,v);
    const arch=Math.exp(-(((z+1.45)/.39)**4));
    return [side*(s.width-.083-.038*(1-v)-.060*arch*(1-.49*v)-.015*Math.sin(pi*v)),y,z];
  };
  coachPanel(b,at,skin,[-side,0,0],[side*.016,0,0],23,7);
  const band=(u:number,v:number):P3=>{const a=.016+.961*u,p=at(a,.72+.133*v+.033*Math.sin(pi*a));
    p[0]-=side*(.005+.013*Math.sin(pi*v));return p;};
  coachPanel(b,band,rail,[-side,0,0],[side*.008,0,0],19,3);
  coachPanel(b,(u,v)=>{const a=.095+.802*u,p=at(a,.487+.209*v+.031*Math.sin(pi*a));
    p[0]-=side*(.007+.026*Math.sin(pi*u)*Math.sin(pi*v));return p;},insert,[-side,0,0],[side*.011,0,0],15,4);
}

/** Colour in the existing untextured PBR slots, after the material batches
 * have been assembled. Coordinates come from closed, local construction (so
 * grain and cloth travel with an open leaf); no textures or runtime updates. */
export function finishCabinStock(root:THREE.Object3D,cut:TrimCut,wood:Stock,cloth:Stock) {
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert(),matrix=new THREE.Matrix4(),p=new THREE.Vector3();
  root.traverse(o=>{
    if(!(o instanceof THREE.Mesh)||(o.material!==wood && o.material!==cloth))return;
    const mat=o.material as Stock,attr=o.geometry.getAttribute('position'),color=new Float32Array(attr.count*3);
    matrix.multiplyMatrices(inverse,o.matrixWorld);const door=o.parent?.name.includes('door')??false;
    for(let i=0;i<attr.count;i++){
      p.fromBufferAttribute(attr,i).applyMatrix4(matrix);let r=1,g=1,b=1;
      if(mat===wood && cut!=='utility') {
        // Flame figure runs parallel to the long cut; vary its cross-grain
        // phase gently so the laminae do not look like parallel stripes.
        const along=door?p.z:p.x,across=p.y+.28*(door?Math.abs(p.x):p.z);
        const grain=Math.sin(2*pi*(across*48+.49*Math.sin(5*along)+.18*Math.cos(13*along)));
        const figure=Math.sin(2*pi*(across*14+.22*Math.sin(3.7*along)));
        const k=.89+.135*grain+.092*figure;r=k*1.085;g=k;b=k*.918;
      } else if(cut==='utility' && mat===cloth && (door ? p.y<1.125 && p.y>.862 :
        Math.abs(p.x)>.17 && p.z<.452 && p.z>-.314 && p.y>.75 && p.y<1.59)) {
        // Wide warp bands and a cross pick on khaki drill (not one texture
        // stretched over the seat). Sample in material metres on either cut.
        const u=door?p.z:p.x,v=door?p.y:p.y+.83*p.z;
        const stripe=Math.cos(2*pi*u/.096)>.39, cross=Math.cos(2*pi*v/.085)>.51;
        const k=(stripe?.70:1)*(cross?.78:1);r=k*(stripe?.86:1.04);g=k*(stripe?1.03:.99);b=k*(stripe?1.06:.94);
      } else if(cut==='saddle'){
        const tuck=.94+.075*Math.cos(p.x*73+p.y*70)*Math.cos(p.x*73-p.y*70);r=tuck*1.05;g=tuck;b=tuck*.94;
      } else {const broad=.96+.045*Math.sin(p.x*29+p.y*4);r=broad;g=broad;b=broad*.984;}
      color[i*3]=r;color[i*3+1]=g;color[i*3+2]=b;
    }
    o.geometry.setAttribute('color',new THREE.BufferAttribute(color,3));mat.vertexColors=true;
  });
}
