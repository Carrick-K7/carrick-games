import { sampleAt } from './curves.ts'
import { grate, manhole } from './ironwork.ts'
import type { Kit } from './kit.ts'
import type { Edge } from './map.ts'
import { garageAt } from './parking.ts'

// Castings only belong on level carriageways. Alternate sides on long
// streets, leaving crossings, bridge decks and both garage lips clear.
export function accessCovers(k: Kit, e: Edge, from: number, to: number) {
  const usable = to - from
  if (usable < 5 || e.bridge || e.raised || e.walkOnly) return
  const garage = garageAt(e)
  const count = Math.max(1, Math.round(usable / 24))
  const frame = k.base.clone()
  for (let i = 0; i < count; i++) {
    const d = from + usable * (i + .5) / count
    const p = sampleAt(e, d)
    const side = garage ? (garage.reverse ? 1 : -1) : (e.a.id + i) % 2 ? -1 : 1
    const left = sampleAt(e, d - .45), right = sampleAt(e, d + .45)
    if (Math.max(Math.abs(left.y - p.y), Math.abs(right.y - p.y)) > .002 ||
        Math.cos(left.a - right.a) < .998) continue
    k.at(p.x, p.y, p.z, p.a)
    manhole(k, side)
    grate(k, side)
  }
  k.base.copy(frame)
}

// The original streets interpolate centreline distance and signed lateral
// offset. Drawn district streets use the same units on a scaled box.
// Keep the pattern fixed to the street as the player turns or zooms.
export const pavingShader = `
vec3 pavingStone(vec3 a,vec2 p,bool curb,inout vec3 n){
 float fade=1.-smoothstep(14.,38.,distance(P,cameraPosition));
 if(fade<=0.)return a;
 float along=p.x;
 float across=abs(p.y);
 float row=floor((across-3.2)/.51);
 vec2 st=curb?vec2(along/.86,.5):vec2(along/.773+mod(row,2.)*.5,(across-3.2)/.51);
 vec2 edge=(.5-abs(fract(st)-.5))*(curb?vec2(.86,1.):vec2(.773,.51));
 // Derivatives come from the continuous coordinates, not the alternating
 // half-brick offset, so every other row has the same joint width.
 vec2 aa=min(vec2(.045),fwidth(p))+.001;
 vec2 gap=1.-smoothstep(vec2(.005)-aa,vec2(.008)+aa,edge);
 vec2 lip=1.-smoothstep(vec2(.012)-aa,vec2(.019)+aa,edge);
 // Slope the stone shoulder into each joint. Follow the real tangent
 // of curved ribbons as well as the local basis of drawn street boxes.
 vec2 slope=-.149*sign(.5-fract(st))*max(lip-gap,vec2(0.));
 slope.y*=sign(p.y);
 slope*=fade*(1.-smoothstep(.006,.029,max(aa.x,aa.y)));
 if(n.y>.95)n=fibreNormal(P,p,n,slope);
 float seam=max(gap.x,gap.y);
 float fleck=noise(P.xz*.263);
 float batch=hash(floor(st));
 vec3 stone=a*(.858+.121*batch+.076*(fleck-.5));
 if(curb){
   stone*=vec3(.98,1.,1.04);
   stone*=1.-.23*(1.-smoothstep(3.04,3.065,across));
 }else{
   stone*=mix(vec3(.88,.91,.94),vec3(1.,1.,1.),smoothstep(3.2,3.25,across));
   stone*=mix(vec3(1.,.975,.946),vec3(.96,.985,1.),batch);
 }
 stone+=.065*max(lip.x,lip.y);
 stone=mix(stone,stone*vec3(.54,.575,.61),seam);
 return mix(a,stone,fade);
}
vec3 laneFinish(vec3 a,float lateral){
 float fade=1.-smoothstep(16.,46.,distance(P,cameraPosition));
 if(fade<=0.)return a;
 float u=abs(lateral);
 float aggregate=noise(P.xz*.233);
 float band=noise(P.xz*.007);
 float track=1.-smoothstep(.055,.32,abs(abs(u-1.51)-.5));
 float channel=smoothstep(2.79,2.855,u);
 float seam=1.-smoothstep(.002,.017+min(fwidth(u),.035),abs(u-2.823));
 float runoff=smoothstep(2.933,3.052,u);
 vec3 base=a*(1.+.21*(aggregate-.5)+.085*(band-.5)-.066*track);
 base=mix(base,vec3(.52,.566,.595)*(.89+.2*aggregate),channel);
 base*=1.-.31*runoff-.19*seam;
 return mix(a,base,fade);
}
`
