import { installSurfaceFinish } from './villaSurfaceBounds.js';
import * as THREE from 'three';
import { VillaCloseStock } from './villaCloseStock.js';
import { opalMeridians } from './villaOpalData.js';
import { turn } from './villaFurnitureForms.js';
import { millSection } from './villaArchitecturalStock.js';
import type { VillaModelBuilder } from './villaModel.js';

export const ceilingStock=()=>new VillaCloseStock([new THREE.Box3(
  new THREE.Vector3(-24.2,2.9,-18.2),new THREE.Vector3(62,7.46,9.0),
)]);

type Coats=Record<'satin'|'metal'|'enamel'|'opal',THREE.Material>;
type Arc=readonly (readonly [number,number])[];

// The art glass has a convex face and a seated shoulder against the collar.
// Absorption rises outwards into the bed. Only the two opal faces carry
// this chart. Leave the room's emission and photometric centre untouched.
export function turnDiffuser(b:VillaModelBuilder,s:number,height:number,m:Coats){
  function spin(points:Arc,mat:THREE.Material,sides=144){
    const g=turn(points.map(([x,y])=>[x*s,y]),sides);
    if(mat===m.opal){
      const uv=g.getAttribute('uv'),p=g.getAttribute('position');
      // Mark the two lenses in a separate UV strip. Interpolate in physical
      // height rather than counting the adaptive meridian's sample rows.
      const outer=points[0]![0]>.15;
      for(let i=0;i<p.count;i++){
        const v=outer?(p.getY(i)+.073)/.078:Math.hypot(p.getX(i),p.getZ(i))/(.166*s);
        uv.setXY(i,-11.-uv.getX(i),(outer?5:3)+Math.max(0,Math.min(1,v)));
      }
    }
    b.geometry(g,mat);
  }
  for(const [id,profile] of opalMeridians)spin(profile,m[id]);
  // A narrow rolled bead underneath the rim. The flange continues into
  // the spun brass at both edges; neither end of the torus floats.
  spin([[.313,-.024],[.314,-.0265],[.315,-.0276],[.3165,-.02796],
        [.318,-.02753],[.3192,-.0262],[.3199,-.023]],m.satin);
  spin([[.047,.098],[.053,.101],[.057,.104],[.058,.107],[.057,.111],[.054,.115],[.046,.120],
        [.030,.126],[.026,.127],[.025,.129],[.023,.131],[.015,.132],[.014,.133],
        [.013,.138],[.012,.14],[.010,.1405],[.0055,.141]],m.metal,56);
  // The miniaturised bedroom ferrule still contains the 14 mm stem.
  b.geometry(new THREE.CylinderGeometry(.007,.007,height-.174,32,1,true),m.satin,[0,(height+.104)/2,0]);
  spin([[.0055,height-.038],[.032,height-.035],[.038,height-.034],[.041,height-.031],
    [.042,height-.029],[.053,height-.028],[.056,height-.027],[.073,height-.023],
    [.087,height-.021],[.090,height-.019],[.091,height-.014],[.089,height-.009],
    [.086,height-.007],[.079,height]],m.enamel,72);
}

// The plaster ring is part of the mounting plate, below the dropped ceiling.
// It extends past the two bowls. The clear field beyond it stays continuous.
export function plateCeiling(b:VillaModelBuilder,s:number,h:number,m:Coats){
  const roll=(profile:Arc,mat:THREE.Material)=>b.geometry(turn(
    profile.map(([r,d])=>[r*s,h-d]),144),mat);
  roll([[.079,-.002],[.079,.011],[.083,.014],[.099,.016],[.125,.015],[.178,.013],
    [.225,.012],[.346,.012],[.394,.013],[.424,.016],[.445,.021],[.453,.0217],[.461,.021],
    [.467,.0195],[.474,.016],[.480,.013],[.491,.011],[.517,.009],[.526,.0065],
    [.530,.004],[.532,-.002]],m.enamel);
  roll([[.396,.011],[.397,.015],[.398,.016],[.4,.0166],[.402,.0164],
    [.404,.015],[.405,.011]],m.satin);
}

// Deep-set paired lenses, a brushed lip around the shade and stepped
// concentric glare vanes which lie outside the central clear aperture.
export function glareShield(b:VillaModelBuilder,h:number,m:Coats){
  b.geometry(millSection('x',.570,[[-.087,.018],[-.091,.020],[-.092,.024],[-.081,.065],[-.076,.070],
    [.076,.070],[.081,.065],[.092,.024],[.091,.020],[.087,.018]]),m.satin);
  for(const x of [-.148,.148]){
    const fit=(a:Arc,mat:THREE.Material)=>b.geometry(turn(a.map(([r,y])=>[r,y]),72),mat,[x,0,0]);
    fit([[.047,.019],[.05,.015],[.052,.013],[.057,.011],[.057,.008],[.061,.006],[.061,.003],
      [.064,-.001],[.064,-.005],[.066,-.009],[.071,-.012],[.071,-.016],[.074,-.020],[.078,-.022],
      [.078,-.027],[.081,-.031],[.081,-.035],[.083,-.044],[.087,-.052],[.091,-.055],[.102,-.055],
      [.106,-.053],[.109,-.046],[.101,-.024],[.099,.019]],m.metal);
    fit([[.101,-.052],[.103,-.055],[.104,-.0555],[.106,-.054],[.1075,-.051],[.106,-.046]],m.satin);
    fit([[0,.004],[.012,.0044],[.025,.0056],[.036,.007],[.045,.009],[.049,.011],[.051,.013],[.051,.017]],m.opal);
    b.geometry(new THREE.CylinderGeometry(.009,.009,h-.089,20,1,true),m.satin,[x,(h+.049)/2,0]);
    fit([[.0085,h-.024],[.025,h-.021],[.041,h-.017],[.048,h-.015],[.051,h-.012],[.051,h-.003],[.049,h]],m.enamel);
  }
}
/** Only the glass lenses have coordinates in the negative UV strips.
 * The radial flutes blur to their mean before they would resolve
 * to one pixel. The circuit still goes fully dark at level zero. */
const installed=new WeakSet<THREE.Material>();
export function opaline(m:THREE.Material){
  if(installed.has(m))return;
  installed.add(m);
  const key=m.customProgramCacheKey(),prior=m.onBeforeCompile.bind(m);
  installSurfaceFinish(m, (s,r)=>{
    prior(s,r);
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
      varying vec2 vLensCut;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      vLensCut=uv;`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 vLensCut;`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        float flute=vLensCut.x*72.;
        float size=fwidth(flute);
        float facet=fwidth(vLensCut.y);
        if(vLensCut.x< -13.49&&vLensCut.x> -13.51){
          float rib=cos(vLensCut.y*.5983986)*(1.-smoothstep(2.,6.1,facet));
          float shade=smoothstep(73.,106.,abs(vLensCut.y));
          totalEmissiveRadiance*=1.035-.4*shade-.055*rib;
          diffuseColor.rgb*=1.-.16*shade-.04*rib;
        }else if(vLensCut.x<=-10.99&&vLensCut.x>=-12.01&&vLensCut.y>2.99&&vLensCut.y<6.01){
          bool upperGlass=vLensCut.y>4.5;
          float distanceOnBowl=clamp(vLensCut.y-(upperGlass?5.:3.),0.,1.);
          float skirt=upperGlass ? abs(distanceOnBowl*2.-1.) : distanceOnBowl;
          float grain=cos(flute*6.2831853)*(1.-smoothstep(.19,.61,size))*
            (upperGlass?.041:.024*smoothstep(.34,.85,skirt));
          float edge=smoothstep(.71,1.,skirt);
          diffuseColor.rgb*=1.+grain-.25*edge;
          totalEmissiveRadiance*=vec3(1.,.993,.975)*(1.17+grain-.54*edge-.25*skirt*skirt);
        }`);
  });
  m.customProgramCacheKey=()=>key+'|opal-rib-1';
}

// Roll a continuous opal trough. End cheeks close over the last 5 mm
// of each flute and the long return keys behind the enamel flange.
export function prismaticBatten(b:VillaModelBuilder,w:number,h:number,m:Coats,garage:boolean){
  const shell:Arc=[[-.124,-.018],[-.13,-.016],[-.133,-.012],[-.134,-.007],[-.131,.008],
    [-.126,.031],[-.124,.035],[-.113,.044],[-.102,.054],[-.095,.056],[.095,.056],
    [.102,.054],[.113,.044],[.124,.035],[.126,.031],[.131,.008],[.134,-.007],[.133,-.012],
    [.13,-.016],[.124,-.018],[.103,-.018],[.100,-.016],[.100,-.013],[.103,-.008],[.106,-.005],
    [.106,.006],[-.106,.006],[-.106,-.005],[-.103,-.008],[-.100,-.013],[-.100,-.016],[-.103,-.018]];
  b.geometry(millSection('x',w,shell),m.enamel);
  const shoulder:Arc=[[-.109,-.003],[-.108,-.016],[-.106,-.022],[-.099,-.032],[-.093,-.038],[-.087,-.041]];
  const trough:[number,number][]=[];
  for(let j=0;j<=16*10;j++){
    const t=j/10,x=(t-8)*.0105,v=x/.084;
    trough.push([x,-.0505+.0085*v*v+.0016*Math.cos(2*Math.PI*t)]);
  }
  const lens=millSection('x',w-.028,[...shoulder,...trough,...[...shoulder].reverse().map(([d,y])=>[-d,y] as const)],'socketed');
  const p=lens.getAttribute('position'),uv=lens.getAttribute('uv');
  for(let i=0;i<p.count;i++)uv.setXY(i,-13.5,p.getZ(i)*1000);
  b.geometry(lens,m.opal);
  const flange:Arc=[[.108,-.012],[.108,-.018],[.109,-.0195],[.111,-.020],[.116,-.020],
    [.117,-.019],[.117,-.017],[.116,-.016],[.110,-.016]];
  const ends:Arc=[[-.122,-.006],[-.119,-.016],[-.113,-.026],[-.105,-.036],[-.098,-.041],[-.082,-.047],
    [-.049,-.051],[-.025,-.053],[0,-.054],[.025,-.053],[.049,-.051],[.082,-.047],[.098,-.041],
    [.105,-.036],[.113,-.026],[.119,-.016],[.122,-.006],[.123,.006],[.119,.019],[.114,.029],[.103,.034],
    [-.103,.034],[-.114,.029],[-.119,.019],[-.123,.006]];
  for(const side of [-1,1]){
    b.geometry(millSection('x',w-.036,flange.map(([a,y])=>[side*a,y])),m.satin);
    b.geometry(millSection('x',.021,ends),m.satin,[side*(w/2-.007),0,0]);
    for(const z of [-.074,.074]){
      const button=turn([[.0073,-.0006],[.0072,.0019],[.0067,.0028],[.006,.0031],[.0043,.0031],
        [.0032,.0028],[.0025,.002],[0,.002]],32);
      button.rotateZ(-side*Math.PI/2);
      b.geometry(button,m.metal,[side*(w/2+.0035),-.009,z]);
    }
    const x=side*w*.31;
    b.geometry(new THREE.CylinderGeometry(.008,.008,h-.075,24,1,true),m.metal,[x,(h+.033)/2,0]);
    b.geometry(turn([[.021,.053],[.018,.054],[.016,.055],[.016,.060],[.015,.061],[.011,.0615],[.007,.060]],48),m.satin,[x,0,0]);
    const support=turn([[.0075,h-.027],[.015,h-.024],[.03,h-.022],[.048,h-.019],[.052,h-.016],
      [.054,h-.010],[.054,h-.006],[.053,h-.004],[.052,h]],56);
    // At z=-2.60 the motor gallery has a 145 mm reveal between slats.
    // Socket centres stay inside that gap, clear of the folded girders.
    if(garage)support.scale(.555,1,.555);
    b.geometry(support,m.satin,[x,0,0]);
  }
}
