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
// Cast saddle and bronze mooring ring. Dimensions in the CAD frame,
// millimetres from the wall for the saddle, from the torus for the hoop.
vec3 quayHardware(inout vec3 base,vec3 q,vec3 localN,vec3 n,vec3 eye,bool hoop){
 vec3 p=q*(hoop?vec3(298.):vec3(336.,336.,137.));
 float pixel=length(fwidth(p));
 float detail=1.-smoothstep(.96,6.7,pixel);
 vec2 uv=p.xy+p.z*vec2(.687,-.516);
 float grain=noise(uv*.00291)-.5;
 float fleck=noise(uv*.00027)+.367*grain;
 float occ=1.,polish=0.,rim=0.;
 vec3 metal=vec3(.838,.918,.956);
 if(hoop){
   // The crown passes through the bearing. A rope pulls at the opposite
   // inner surface, polishing the patina where the load is transferred.
   float inner=1.-smoothstep(116.,132.,length(p.xy));
   float seat=smoothstep(96.,124.,p.y);
   float contact=max(seat,inner*smoothstep(84.,109.,-p.y));
   float patina=smoothstep(.403,.885,fleck+.074*inner)*(1.-contact);
   base=mix(vec3(.622,.43,.272),vec3(.263,.442,.387),.583*patina);
   base=mix(base,vec3(.817,.64,.376),.83*contact);
   base*=.92+grain*.23*detail;
   metal=mix(vec3(.94,.743,.507),vec3(.683,.797,.751),patina);
   polish=clamp(.63+.31*contact-.39*patina,0.,1.);
   occ*=1.-.56*seat*(1.-smoothstep(29.,66.,abs(p.x)));
 }else{
   vec2 bolt=abs(p.xy)-vec2(122.,69.);
   float dist=length(bolt);
   float boltHead=(1.-step(17.,dist))*step(25.95,p.z);
   float washer=(1.-step(20.,dist))*step(22.98,p.z);
   float zinc=max(boltHead,washer);
   vec2 root=abs(p.xy)-vec2(38.,51.);
   float recess=1.-smoothstep(21.5,26.5+pixel,dist);
   float neck=1.-smoothstep(1.,24.,length(max(vec2(0.),root)));
   float bore=1.-smoothstep(30.5,34.+pixel,length(p.yz-vec2(0.,86.)));
   float bevel=smoothstep(.02,.54,1.-abs(localN.z))*smoothstep(24.,29.,p.z);
   rim=bevel*(1.-smoothstep(30.,32.,p.z))*(1.-recess);
   // The root and the counterbores are sheltered from the open sky.
   occ=1.-.494*neck*(1.-smoothstep(30.,49.,p.z));
   occ*=1.-.563*recess*(1.-zinc);
   occ*=1.-.56*bore*(1.-smoothstep(26.,39.,abs(p.x)));
   occ*=1.-.36*(washer-boltHead);
   vec3 steel=base*vec3(.934,1.037,1.077);
   steel*=.93+detail*(.162*grain+.083*(fleck-.5));
   base=mix(steel,vec3(.737,.775,.767)*(.92+.248*grain*detail),zinc);
   base+=vec3(.214,.247,.258)*rim;
   polish=.214+.487*zinc+.21*rim;
 }
 vec3 ray=reflect(-eye,n);
 float facing=clamp(dot(n,eye),0.,1.);
 float sky=smoothstep(-.187,.539,ray.y);
 float band=exp(-abs(ray.y-.123)*mix(4.,11.,polish));
 vec3 reflected=mix(vec3(.054,.163,.168)*(.35+.65*day),skyColor(ray),sky);
 float edge=.165+.835*pow(1.-facing,4.);
 float gloss=clamp(polish+.169*wet+.113*detail*grain,0.,1.);
 float highlight=pow(max(0.,dot(ray,sun)),mix(19.,141.,gloss));
 vec3 env=reflected*(.18+.54*gloss+.41*edge)+vec3(.88,.942,1.)*band*(.081+.379*gloss)*day;
 base*=occ*(1.-.126*wet);
 return occ*metal*(env+highlight*(.37+.39*gloss)*day*(1.-.86*rain));
}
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
// Two rows of truncated domes on the platform. The sheet coordinates
// belong to the platform itself, so oblique stations keep parallel bands.
vec3 tactileStrip(vec3 a, vec2 uv, vec2 metres, inout vec3 n){
 if(n.y<.95)return a*.84;
 bool north=metres.y>metres.x;
 vec2 st=north?uv.yx:uv;
 vec2 size=north?metres.yx:metres;
 float columns=floor(size.x/.072);
 vec2 cell=(st+.5)*vec2(columns,2.);
 vec2 aa=fwidth(cell);
 vec2 d=(fract(cell)-.5)*vec2(size.x/columns,size.y*.5);
 float r=length(d);
 float vis=1.-smoothstep(.16,.86,max(aa.x,aa.y));
 float shoulder=smoothstep(.009,.014,r)*(1.-smoothstep(.015,.02,r));
 n=fibreNormal(P,st*size,n,-d/max(.001,r)*(.62*vis*shoulder));
 float button=1.-smoothstep(.011,.018,r);
 float seat=smoothstep(.014,.018,r)*(1.-smoothstep(.019,.023,r));
 float joint=abs(fract(cell.x/7.)-.5);
 float seam=smoothstep(.479,.499,joint)*(1.-smoothstep(.18,.55,aa.x/7.));
 return a*(.944+vis*(.171*button-.295*seat)-.292*seam);
}
// The waterfront uses a continuous distance coordinate through all eight
// mitres. Its limestone face takes the same pores as the adjoining city,
// with a salt fringe and damp stone following world height, even at bends.
vec3 tideFinish(sampler2D stoneMap,vec3 base,vec2 uv,vec3 world,float layer,inout vec3 n) {
 if(layer==0.)return pavingStone(base,vec2(uv.x,uv.y+3.2),false,n);
 bool side=abs(n.y)<.6;
 vec2 xy=vec2(uv.x,side?world.y:uv.y);
 vec2 metric=side?vec2(1.18,.284):vec2(1.07,.814);
 vec2 unit=xy/metric;
 unit.x+=side?.5*mod(floor(unit.y),2.):0.;
 vec2 edge=(.5-abs(fract(unit)-.5))*metric;
 vec2 footprint=min(fwidth(xy),vec2(.048))+.0001;
 vec2 seams=1.-smoothstep(.003-footprint,.007+footprint,edge);
 float detail=1.-smoothstep(.009,.068,max(footprint.x,footprint.y));
 float joint=side?max(seams.x,seams.y):seams.x;
 vec3 grain=texture2D(stoneMap,xy/vec2(1.6,.8)).rgb;
 if(grain.x<.001)grain=vec3(.50196);
 base*=1.+(.49*(grain.x-.502)+.085*(hash(floor(unit))-.5)-.236*joint)*detail;
 n=fibreNormal(world,xy,n,(grain.yz-.502)*(.375*detail));
 if(layer==1.){
   float tide=world.y+.87-elevation(world.xz);
   float cloud=noise(vec2(uv.x*.0083,world.y*.011));
   float streak=noise(vec2(uv.x*.045,world.y*.027)+.009*cloud);
   float seep=.46*cloud+.34*streak+.2*noise(xy*.128);
   float line=tide+.052*(seep-.5)+.038*(grain.x-.502);
   float sub=1.-smoothstep(.016,.158,line);
   float damp=1.-smoothstep(.072,.492,line);
   float salt=1.-smoothstep(.011,.072,abs(world.y+.359+.097*(seep-.5)));
   float algae=smoothstep(.287,.758,.39*grain.x+.61*seep)*damp;
   base*=mix(vec3(1.),vec3(.611,.705,.749),damp);
   base=mix(base,base*vec3(.476,.688,.487),algae);
   base+=vec3(.157,.133,.102)*salt*detail*(.44+.56*seep);
   base*=1.-.227*sub;
 }
 return base;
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
