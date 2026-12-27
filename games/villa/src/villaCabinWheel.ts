import * as THREE from 'three';
import type { VillaModelBuilder } from './villaModel.js';
import { ovalLoop, roundedLoop, sectionLoft, type P3 } from './villaVehicleSections.js';
import { wheelThumbPod } from './villaVehicleTrim.js';

type Wheel = 'fastback' | 'utility' | 'touring';
export function steeringLeather(color: THREE.ColorRepresentation) {
  const leather = new THREE.MeshStandardMaterial({ color, roughness: .49, vertexColors: true, bumpScale: .00038 });
  // An interior dye supplied by reference follows the owner's trim selection.
  if (color instanceof THREE.Color) leather.color = color;
  leather.name = 'wheel/stitched-leather';
  return leather;
}

// Planar grain follows the horn pad and the two open grips of the yoke.
export function leatherPanel(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position');
  const uv = new Float32Array(2 * p.count), color = new Float32Array(3 * p.count).fill(.92);
  for (let i = 0; i < p.count; ++i) {
    uv[2*i] = (p.getX(i) + .47 * p.getZ(i)) / .032;
    uv[2*i+1] = p.getY(i) / .032;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return g;
}

/** The original 1,344 triangles allow 48 sweeps of a 14-point grip. Two
 * extra stations beside the driver-facing crease return the leather into a
 * recessed seam. Preserve the external radius and the pads at ten and two. */
function grip(rad: number, style: Wheel) {
  const arc = [0,30,60,90,120,150,180,210,235,240,245,270,300,330,360];
  const n = 48, k = arc.length - 1, tau = 2 * Math.PI;
  const width = style === 'utility' ? .022 : style === 'fastback' ? .019 : .021;
  const p: number[] = [], ix: number[] = [];
  const corners = [[0,0],[1,0],[0,1],[1,0],[1,1],[0,1]];
  for (let i = 0; i < n; i++) {
    const a = i * tau / n, s = Math.sin(a), c = Math.cos(a);
    const thumb = Math.exp(-(((Math.abs(c)-.94)/.18)**2)-(((s-.30)/.38)**2));
    for (let j = 0; j < k; j++) {
      const v = arc[j] * tau / 360, cv = Math.cos(v), inset = arc[j] === 240 ? .0016 : 0;
      const r = rad + (width - inset) * cv - .012 * thumb * Math.max(0, -cv) ** 2;
      p.push(c*r, s*r, (.022 + .006*thumb - inset) * Math.sin(v) - .003*thumb);
      for (const [u,w] of corners) ix.push(((i+u) % n) * k + (j+w) % k);
    }
  }
  // Smooth across the closed ring before splitting the two UV seams. Each
  // side of a cut uses the same physical vertex with its own repeat number.
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  const skin = g.toNonIndexed();
  g.dispose();
  const uv = new Float32Array(ix.length * 2), tint = new Float32Array(ix.length * 3);
  const repeats = Math.round(tau * rad / .032);
  for (let t = 0; t < ix.length; t += 6) {
    const i = Math.floor(t / (6*k)), j = (t/6) % k;
    const seam = arc[j] === 235 || arc[j] === 240;
    for (let c = 0; c < 6; c++) {
      const row = i + corners[c][0], col = j + corners[c][1], v = t + c;
      uv[2*v] = row * repeats / n;
      uv[2*v+1] = arc[col] / 90;
      const sheen = .91 + .22 * Math.cos(row * tau / n) ** 4;
      const value = seam ? (arc[col] === 240 ? .42 : 3.6) : sheen;
      tint.set([value, value * (seam ? .83 : 1), value * (seam ? .61 : 1)], 3*v);
    }
  }
  skin.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  skin.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  return skin;
}

/** Cast spoke webs, a dished two-piece airbag cover and key shelves all rotate
 * with the same boss. Different press tools, not different paint on one wheel. */
export function trimSteeringWheel(b:VillaModelBuilder,style:Wheel,rad:number,wrap:THREE.Material,cap:THREE.Material,bright:THREE.Material,topBand?:THREE.Material){
  const utility=style==='utility',touring=style==='touring';
  b.geometry(grip(rad,style),wrap);
  const axis=(side:number,length:number,mid:number,y:number,h:number,z:number,d:number):P3[]=>roundedLoop(h,d,Math.min(h,d)*.33,2).map(([a,c])=>[side*(length+.005*a/h),mid+y+a,z+c]);
  for(const side of [-1,1]){
    const web=(w:number,yy:number,h:number,z:number,d:number)=>axis(side,w,0,yy,h,z,d);
    b.geometry(sectionLoft([web(.037,-.012,.070,.004,.040),web(.065,.002,.055,.001,.040),web(.103,utility?.007:.013,.047,-.001,.040),
      web(rad-.034,.018,.037,.003,.032),web(rad-.002,.027,.053,.007,.029)],true,true,[side,0,0]),cap);
    const binding=[web(.067,-.019,.004,-.018,.007),web(.095,-.011,.006,-.022,.008),web(rad-.034,.002,.006,-.016,.007),web(rad-.015,.007,.0035,-.009,.004)];
    b.geometry(sectionLoft(binding,true,true,[side,0,0]),bright);
    wheelThumbPod(b,side,utility?.095:touring?.092:.085,utility?.009:touring?.015:.009,-.027,utility,cap,utility?cap:bright,bright);
  }
  const spoke=(y:number,x:number,w:number,z:number,d:number)=>roundedLoop(w,d,Math.min(w,d)*.32,2).map(([u,v]):P3=>[x+u,y,z+v]);
  if(utility){ // wide finger bridge, peeled metal just at its return
    b.geometry(sectionLoft([spoke(-rad+.005,0,.051,.005,.029),spoke(-.133,0,.034,.004,.027),spoke(-.093,0,.043,.002,.033),spoke(-.043,0,.084,0,.038)]),cap);
  } else for(const side of [-1,1]) {
    b.geometry(sectionLoft([spoke(-rad+.007,side*.032,.024,.004,.027),spoke(-.127,side*.030,.020,.005,.026),spoke(-.082,side*.039,.023,.005,.032),spoke(-.039,side*.057,.040,.004,.039)]),cap);
    b.geometry(sectionLoft([spoke(-rad+.010,side*.032,.012,-.008,.004),spoke(-.123,side*.031,.009,-.009,.004),spoke(-.077,side*.043,.014,-.012,.006),spoke(-.052,side*.049,.019,-.013,.009)]),bright);
  }
  const cushion=(w:number,hh:number,z:number):P3[]=>ovalLoop(w,hh,32,utility?.58:.74).map(([x,y])=>{
    const v=y/hh;return [x*(1+(utility?.11:.19)*v),-.010+y,z+.010*(x/.076)**2+.004*(1-y/.063)**2];
  });
  b.geometry(sectionLoft([cushion(.057,.046,.028),cushion(.074,.062,.014),cushion(.076,.063,-.013),cushion(.072,.062,-.021)],true,false,[0,0,-1]),cap);
  // Rolled seam, a short return and a crowned face rather than a flat cuboid.
  const pad = sectionLoft([cushion(.072,.062,-.021),cushion(.0705,.0605,-.020),cushion(.069,.059,-.023),cushion(.062,.055,-.028),cushion(.038,.037,-.040),cushion(.013,.013,-.044)],false,true,[0,0,-1]);
  b.geometry(touring ? leatherPanel(pad) : pad, touring ? wrap : cap);
  if(topBand){ // Short registration band hugs the grip instead of standing up like a keycap.
    const cuff=Array.from({length:5},(_,i)=>{const a=Math.PI/2+(i-2)*.023;return ovalLoop(.0197,.0227,12).map(([u,z]):P3=>[(rad+u)*Math.cos(a),(rad+u)*Math.sin(a),z]);});
    b.geometry(sectionLoft(cuff,false,false),topBand);
  }
}
