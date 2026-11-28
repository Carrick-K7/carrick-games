import * as THREE from 'three';
import { villaLakeSections } from './villaAlpineLake.js';
import { AlpineMesh, between, clamp, mix, multiply, pigment, type P3 } from './villaAlpineMesh.js';

/** County road, not the playable estate drive. Metre-scale 3.25 m lanes. It comes out of
 * the NW pass, follows the opposite shore, crosses the lake's narrow southern arm on a
 * five-span viaduct and turns back down the valley. Coordinates are [x, road crown y, z]. */
const alignment: P3[] = [
  [-134,3.8,-123],[-115,2.65,-85],[-97,2.1,-62],[-96,1.85,-47],[-106.5,2.15,-29],
  [-111.8,2.42,-3],[-114.8,2.2,19],[-115.3,2.65,39],[-112.6,3.56,56],[-102,4.01,68],
  [-84.2,4.26,78],[-68.1,3.88,88],[-57.3,3.36,99],[-52.4,2.55,112],[-50.2,1.71,125],
  [-51.8,1.10,139],[-56.6,.72,152],[-52.5,.65,165],[-36,1.02,178],[-17,1.13,181],
  [5,.91,175.8],[26,.68,172.4],[47,.60,176.3],[72,1.05,188.2],[100,1.74,192.5],
  [124,2.0,190.4],[148,2.78,200],[177,3.42,217],[206,3.58,233],
];
interface Station { x: number; y: number; z: number; s: number; nx: number; nz: number }
export const ALPINE_ROAD = { halfAsphalt: 3.50, shoulder: 4.36, edgeLine: 3.23, edgeWidth: .16, centerWidth: .22, dash: 3.8, pitch: 9 } as const;
const crossfall = (v: number) => -.018*Math.min(3.5, Math.abs(v)) - .055*Math.max(0,Math.abs(v)-3.5);
export class VillaAlpineRoad {
  readonly stations: Station[] = [];
  readonly bridgeStart: number; readonly bridgeEnd: number; readonly southTurn: number; readonly length: number;
  constructor() {
    const curve = new THREE.CatmullRomCurve3(alignment.map(p => new THREE.Vector3(...p)));
    const controls: number[] = [];
    let s = 0;
    for (let i = 0; i < alignment.length; i++) {
      const last = i+1 === alignment.length, a = curve.points[i], count = last ? 1 : Math.ceil(a.distanceTo(curve.points[i+1])/4.4);
      for (let j = 0; j < count; j++) {
        const q = curve.getPoint((i+j/count)/(alignment.length-1)), prev = this.stations[this.stations.length-1];
        if (prev) s += Math.hypot(q.x-prev.x,q.z-prev.z);
        if (!j) controls.push(s);
        this.stations.push({ x:q.x, y:q.y, z:q.z, s, nx:0, nz:0 });
      }
    }
    for (const [i,p] of this.stations.entries()) {
      const a = this.stations[Math.max(i-1,0)], b = this.stations[Math.min(this.stations.length-1,i+1)], l = Math.hypot(b.x-a.x,b.z-a.z);
      p.nx = (b.z-a.z)/l; p.nz = (a.x-b.x)/l;
    }
    this.bridgeStart = controls[8]; this.bridgeEnd = controls[12]; this.southTurn = controls[17]; this.length = s;
  }
  at(s: number): Station {
    let lo = 0, hi = this.stations.length - 1;
    while (hi-lo>1) { const j = (hi+lo)>>1; if (this.stations[j].s < s) lo = j; else hi = j; }
    const a = this.stations[lo], b = this.stations[hi], t = clamp((s-a.s)/(b.s-a.s));
    const nx = mix(a.nx,b.nx,t), nz = mix(a.nz,b.nz,t), norm = Math.hypot(nx,nz);
    return { x:mix(a.x,b.x,t), y:mix(a.y,b.y,t), z:mix(a.z,b.z,t), nx:nx/norm, nz:nz/norm, s };
  }
  point(s: number, lateral: number, dy = 0): P3 { return offset(this.at(s),lateral,dy); }
}
function offset(p: Station, v: number, dy = 0): P3 { return [p.x+p.nx*v,p.y+crossfall(v)+dy,p.z+p.nz*v]; }

const asphalt = pigment(0x515762), wheelway = pigment(0x4c535b), aggregate = pigment(0xa99e8d);
const edge = pigment(0xe4e1cd), divider = pigment(0xe1c676), sedge = pigment(0x8b9b70), bank = pigment(0x9c9b77);
const limestone = pigment(0xb2a998), voussoir = pigment(0xc5bbaa), cut = pigment(0x847f79), cap = pigment(0xd1c8b6);

/** Closed transverse section. The winding assumes the right normal (dz, -dx). */
function prism(m: AlpineMesh, road: VillaAlpineRoad, a: number, b: number, l: number, r: number, base: number, height: number, stone: P3 = limestone) {
  const al = road.point(a,l,base), ar = road.point(a,r,base), bl = road.point(b,l,base), br = road.point(b,r,base);
  const tl = road.point(a,l,height), tr = road.point(a,r,height), ul = road.point(b,l,height), ur = road.point(b,r,height);
  m.face(tl,ul,ur,tr,stone); m.face(ar,al,tl,tr,stone); m.face(bl,br,ur,ul,stone);
  m.face(al,bl,ul,tl,stone); m.face(br,ar,tr,ur,stone); m.face(al,ar,br,bl,stone);
}
function masonry(m: AlpineMesh, road: VillaAlpineRoad) {
  const start = road.bridgeStart, span = (road.bridgeEnd - start)/5, side = 4.01;
  for (let i = 0; i <= 5; i++) {
    const s = start + i*span;
    prism(m,road,s-.70,s+.70,-side,side,-5.96,-2.19);
    prism(m,road,s-.83,s+.83,-side-.09,side+.09,-2.45,-2.22,voussoir);
    // Coursed parapet cheek over each pier; glimpses through to water between the rails.
    for (const sign of [-1,1]) {
      const c = sign*4.00;
      prism(m,road,s-.39,s+.39,c-.21,c+.21,-.13,.71);
      prism(m,road,s-.45,s+.45,c-.25,c+.25,.71,.80,cap);
    }
    if (i===5) break;
    const spring = (u: number) => -2.65 + 1.97*Math.sqrt(Math.max(0,1-(2*u-1)**2));
    for (let k = 0; k < 12; k++) {
      const u = k/12, v = (k+1)/12, a = s+span*u, b = s+span*v, h = spring(u), j = spring(v);
      for (const sign of [-1,1]) {
        const e = sign*side, lip = e+sign*.085;
        const sideFace = (p: P3,q: P3,r: P3,w: P3,c: P3) => sign>0 ? m.face(p,q,r,w,c) : m.face(w,r,q,p,c);
        sideFace(road.point(b,e,j+.21),road.point(a,e,h+.21),road.point(a,e,-.12),road.point(b,e,-.12),limestone);
        sideFace(road.point(b,lip,j),road.point(a,lip,h),road.point(a,lip,h+.28),road.point(b,lip,j+.28),multiply(voussoir,k%3===1?.90:1));
      }
      // Intrados is real, including its far lip: from the pool one sees water/sky through
      // the rest of the opening instead of a black arch shape painted on a concrete box.
      m.face(road.point(a,-side-.085,h),road.point(a,side+.085,h),road.point(b,side+.085,j),road.point(b,-side-.085,j),cut);
      if (k%4 === 0) for (const sign of [-1,1]) {
        const e = sign*3.99, end = s + span*(k+4)/12;
        prism(m,road,a,end,e-.15,e+.15,-.13,.13,limestone);
        prism(m,road,a,end,e-.072,e+.072,.54,.67,cut);
      }
    }
    for (const t of [.26,.52,.78]) for (const sign of [-1,1]) {
      const q = s+t*span, v = sign*3.99; prism(m,road,q-.052,q+.052,v-.060,v+.060,.13,.55,cut);
    }
  }
}

export function addVillaAlpineRoad(west: AlpineMesh, south: AlpineMesh) {
  const road = new VillaAlpineRoad(), r = ALPINE_ROAD, shoreline = villaLakeSections();
  const footOfFill = (x: number,z: number) => {
    if (z<=shoreline[0].z || z>=shoreline[shoreline.length-1].z) return x;
    let i=1; while(shoreline[i].z<z)i++;
    const a=shoreline[i-1],b=shoreline[i]; return Math.min(x,mix(a.far,b.far,(z-a.z)/(b.z-a.z))-.78);
  };
  const shifts = [-r.shoulder,-r.halfAsphalt,-r.edgeLine-r.edgeWidth/2,-r.edgeLine+r.edgeWidth/2,-r.centerWidth/2,r.centerWidth/2,r.edgeLine-r.edgeWidth/2,r.edgeLine+r.edgeWidth/2,r.halfAsphalt,r.shoulder];
  for (let i=1; i<road.stations.length; i++) {
    const a = road.stations[i-1], b = road.stations[i], mid = (a.s+b.s)/2, m = mid<road.southTurn ? west : south;
    const bridge = mid>road.bridgeStart && mid<road.bridgeEnd;
    for (let k=1;k<shifts.length;k++) {
      const l = shifts[k-1], h = shifts[k], v = Math.abs((l+h)/2);
      if (v<r.centerWidth/2) {
        // Split ONLY the painted centre ribbon, at the same affine point on each bordering
        // asphalt chord. The two lanes and both embankments need no extra dash-end triangles.
        const stations=[a.s,b.s];
        for(let n=Math.floor(a.s/r.pitch);n<=Math.ceil(b.s/r.pitch);n++)for(const s of [n*r.pitch,n*r.pitch+r.dash])if(s>a.s+1e-8 && s<b.s-1e-8)stations.push(s);
        stations.sort((a,b)=>a-b);
        const al=offset(a,l),ar=offset(a,h),bl=offset(b,l),br=offset(b,h);
        for(let j=1;j<stations.length;j++){
          const x=stations[j-1],y=stations[j],t=(x-a.s)/(b.s-a.s),u=(y-a.s)/(b.s-a.s);
          m.face(between(al,bl,t),between(al,bl,u),between(ar,br,u),between(ar,br,t),((x+y)/2)%r.pitch<r.dash?divider:wheelway);
        }
        continue;
      }
      const c = v>r.halfAsphalt ? (bridge?limestone:aggregate) : Math.abs(v-r.edgeLine)<.04 ? edge : asphalt;
      const shade = (v: number) => c===asphalt && Math.abs(v)<=r.centerWidth/2 ? wheelway : c;
      const p=m.point(offset(a,l),shade(l)), q=m.point(offset(b,l),shade(l)), t=m.point(offset(b,h),shade(h)), u=m.point(offset(a,h),shade(h));
      m.quad(p,q,t,u);
    }
    for (const sign of [-1,1]) {
      const edge = r.shoulder*sign, ta = offset(a,edge), tb = offset(b,edge);
      const shoulder = (p: Station): P3 => {
        const v = r.shoulder+2.3+(p.y+1.14)*1.24 + .88*Math.sin(.056*p.s+sign);
        let x = p.x+p.nx*v*sign, z = p.z+p.nz*v*sign;
        if (sign>0 && p.s<=road.bridgeStart) x=footOfFill(x,z);
        // A chord between two legal toes on opposite sides of the SW corner can still clip
        // the fence shoulder. Bring the below-ground toe onto the south side before it turns.
        if(p.s>=road.southTurn && x> -47.5 && x<65 && z<164.70)z=164.70;
        if (x> -42.55 && x<64.55 && z> -60.55 && z<164.55) { if (p.s<road.southTurn) x=-42.55; else z=164.55; }
        return [x,-1.43,z];
      };
      const la = bridge ? offset(a,edge,-.27) : shoulder(a), lb = bridge ? offset(b,edge,-.27) : shoulder(b);
      const tint = bridge ? cut : between(sedge,bank,.4+.25*Math.sin(.052*mid+sign));
      if (sign>0) m.face(ta,tb,lb,la,tint); else m.face(la,lb,tb,ta,tint);
    }
  }
  masonry(west,road);
  // Discrete white/charcoal edge guides along the land approach. Nothing sits in either lane.
  for (let s=13.7;s<road.length-6;s+=16.4) if (s<road.bridgeStart-2 || s>road.bridgeEnd+2) {
    const m = s<road.southTurn ? west : south;
    for (const sign of [-1,1]) {
      const c = sign*4.13; prism(m,road,s-.09,s+.09,c-.085,c+.085,-.09,.74,edge);
      prism(m,road,s-.095,s+.095,c-.091,c+.091,.52,.68,cut);
    }
  }
}
