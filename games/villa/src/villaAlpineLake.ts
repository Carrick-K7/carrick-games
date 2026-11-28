import { AlpineMesh, between, clamp, mix, multiply, pigment, smooth, type P3 } from './villaAlpineMesh.js';
import { villaWestDivide } from './villaDistantRidges.js';

export const ALPINE_LAKE_Y = -.84;
// [z, east shore, west shore]. A scoured, asymmetric overdeepening, not a scaled copy of the pond.
// Keep the low gravel spit opposite the pool, two wider reaches and the hooked southern inlet.
const coves: readonly P3[] = [
  [-49,-70,-70],[-45,-59,-80],[-38,-54,-84],[-28,-51,-90],[-21,-48,-94],[-14,-48.6,-92],
  [-8,-45.7,-94],[-2,-44.1,-97],[7,-44.4,-101],[14,-48.1,-101.3],[20,-50.1,-104.1],
  [27,-47.7,-106.8],[39,-49,-105.2],[46,-53.2,-103.4],[55,-52.3,-106.6],
  [62,-48.8,-108.2],[70,-48.2,-105.5],[79,-52.8,-99.7],[85,-58,-93.4],[91,-60.3,-83],
  [96,-63.7,-73],[99,-66,-66],
];
export interface LakeSection { z: number; near: number; far: number }
export function villaLakeSections(): LakeSection[] {
  const sections: LakeSection[] = [];
  for (let i=1; i<coves.length; i++) {
    const a = coves[i-1], b = coves[i], n = Math.ceil((b[0]-a[0])/2.9);
    for (let j=0; j<n; j++) {
      const t=j/n, z=mix(a[0],b[0],t), bend=Math.sin(Math.PI*t);
      sections.push({z,near:mix(a[1],b[1],t)+bend*.38*Math.sin(z*.41),far:mix(a[2],b[2],t)+bend*.62*Math.sin(z*.36+.4)});
    }
  }
  const [z,near,far] = coves[coves.length-1]; sections.push({z,near,far}); return sections;
}
const gravel = pigment(0xb6ae99), wet = pigment(0x8b9792), chalk = pigment(0xc2ba9e), moor = pigment(0x899773);
const waterSky = pigment(0x84b3c1), waterRock = pigment(0x477887), waterSnow = pigment(0x95b9c3);
const deep = pigment(0x347787), sand = pigment(0x78b7ac), reef = pigment(0x639c9b);
const waterColor = (x: number, z: number, shore: LakeSection): P3 => {
  const shoal = Math.min(shore.near-x,x-shore.far), d = smooth(.18,6.7+.9*Math.sin(z*.37),shoal);
  // Broad, broken return from the real west divide seen from the occupied bank. A diffuse
  // colour study, not a silver mirror or a renderer pass: the shallow lip is transmissive
  // green and the darker lee beneath the cliffs keeps its colour at the far shore.
  const dz = 1.8*Math.sin(x*.61 + .1*z) + .65*Math.sin(z*.76-x*.88);
  const crest = villaWestDivide(z + dz + (z-7)*.10), eyeX = -30.8, height = 8.4;
  const y = ALPINE_LAKE_Y + (height-ALPINE_LAKE_Y) * ((eyeX-crest.x)/(eyeX-x)-1) + dz*.89;
  const ice = smooth(29,44,y+4*Math.sin(.21*z)), sky = smooth(crest.y-2.8,crest.y+2.8,y);
  const reflected = between(between(waterRock,waterSnow,ice),waterSky,sky);
  const breeze = .5 + .5*Math.cos(.13*z+.62*x+.8*Math.sin(.14*x-.19*z));
  const basin = between(deep,reflected,.49 + .35*breeze);
  return multiply(between(between(sand,reef,.5+.37*Math.sin(.16*z+.38*x)),basin,d),.95+.060*breeze);
};

/** The water and shore start on the very same 3-D polyline. Their different normals keep
 * the water level at the lip; the shingle, pasture and underlying grass actually meet. */
export function addVillaAlpineLake(m: AlpineMesh) {
  const rows = villaLakeSections(), water = ALPINE_LAKE_Y, levels = 18;
  let previous: number[] = [];
  for (const [i,r] of rows.entries()) {
    const row: number[] = [], pole = r.near===r.far;
    for (let j=0;j<=levels;j++) {
      if (pole && j) { row.push(row[0]); continue; }
      const t=j/levels, across=t+.16*Math.sin(t*Math.PI*2)/(2*Math.PI)+.006*Math.sin(t*Math.PI)*Math.sin(.27*r.z+j*.82);
      const x=mix(r.near,r.far,across);
      row.push(m.point([x,water,r.z],waterColor(x,r.z,r),'water'));
    }
    if (i) m.join(previous,row,!!(i%2)); previous=row;
  }

  const outline = [...rows.map(r=>[r.near,water,r.z] as P3), ...rows.slice(1,-1).reverse().map(r=>[r.far,water,r.z] as P3)];
  const shore = outline.map((p,i) => {
    const a=outline[(i-1+outline.length)%outline.length], b=outline[(i+1)%outline.length];
    const dx=b[0]-a[0], dz=b[2]-a[2], l=Math.hypot(dx,dz), nx=dz/l, nz=-dx/l;
    const around = i<rows.length ? 0 : 1, promontory = .48+.33*Math.sin(.108*p[2]-.46)+.17*Math.cos(.29*p[2]);
    // The estate's turf shoulder already rolls down to x=-42.22. Do NOT mound up a rim
    // in front of a standing eye, and leave the existing stream opening at (-44,-38) alone.
    const spread = Math.min(around ? 9.6+6*promontory : 5.1+3.0*promontory,nx>0 ? (-42.31-p[0])/nx : Infinity);
    const rise = (around ? 1.6+1.45*promontory : .70+.22*promontory);
    const sites: [number,number,P3][] = [[0,water,wet],[.052,water+.065,gravel],[.17,water+.14*rise,chalk],
      [.31,water+.43*rise,between(gravel,moor,.39)],[.62,water+rise,moor],[.82,water+.75*rise,moor],[1,-1.42,moor]];
    return sites.map(([t,y,c])=>m.point([p[0]+nx*t*spread,y,p[2]+nz*t*spread],multiply(c,.92+.11*promontory)));
  });
  for (let i=0;i<shore.length;i++) m.join(shore[i],shore[(i+1)%shore.length],!!(i%2));

  // Small fixed facets of light aligned with the fetch. In loose packets, not stippled
  // over the whole lake. Ends taper into the ordinary water; no emissive night glitter.
  const light = pigment(0x9bc2c4), dark = pigment(0x5b919c);
  for (let k=0;k<71;k++) {
    const i = 4 + (k*27 % (rows.length-8)), r=rows[i], t = .16+.63*(Math.sin(5.27*k+Math.sin(k*.47))*.5+.5);
    const x=mix(r.near,r.far,t), z=r.z+(k%3-1)*.41, len=Math.min(2.7+.97*Math.sin(k*2.07),(r.near-r.far)*.10);
    const v=.13+.14*(.5+.5*Math.sin(k*1.93)), h=water+.014;
    const c=between(waterColor(x,z,r),k%4 ? light : dark,.28+.16*Math.cos(k*.87));
    const a=m.point([x+.19,h,z-len],c,'water'), b=m.point([x+v,h,z],c,'water'), d=m.point([x-.14,h,z+len*.87],c,'water'), e=m.point([x-v,h,z+.19],c,'water');
    m.top(a,b,e); m.top(e,b,d);
  }
}
