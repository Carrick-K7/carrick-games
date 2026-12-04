import * as THREE from 'three';
import { Surface, tint } from './villaCoatSurface.js';
import { VillaModelBuilder } from './villaModel.js';
import { NatureMesh, type Collar, type P3 } from './villaNatureGeometry.js';
import { VILLA_PET_REST_BOXES, VILLA_PET_REST_SPOTS, type VillaPetRestSpot } from './villaPetRoutine.js';

const stripe=(a:number,b:number,x:number)=>tint(a,b,.5+.5*Math.sin(x));
function quilt(c:Surface,width:number,depth:number,base:number,top:number,cat:boolean) {
  const m=new NatureMesh(), n=28, clay=cat?0xb28d75:0x647c76, cream=cat?0xdac4a6:0xa9b6a5;
  const ring=(r:number,y:number):P3[]=>Array.from({length:n},(_,i)=>{
    const a=-i*2*Math.PI/n, xx=Math.cos(a),zz=Math.sin(a);
    return [width*r*Math.sign(xx)*Math.pow(Math.abs(xx),.54),y,depth*r*Math.sign(zz)*Math.pow(Math.abs(zz),.54)]; });
  m.skin([[[0,base,0]],ring(.94,base),ring(1,base+(top-base)*.40),ring(.97,top-.004),ring(.77,top+.002),ring(.38,top-.001),[[0,top,0]]]);
  c.put(m.geometry(),(x,y,z)=>y<base+(top-base)*.35?clay:stripe(clay,cream, (x+z)*14));
  const edge=ring(.94,top-.001); c.cord(cream,[...edge,edge[0]].map(p=>[...p,.006] as Collar),5);
  // Sewn darts are on the cushion, never floating labels or white emissive strokes.
  for(const x of [-.19,0,.19])for(const z of [-.16,.05,.18])c.cord(clay,[[x-.021,top+.003,z-.012,.0025],[x,top+.003,z,.0025],[x+.021,top+.003,z+.012,.0018]],4);
}
function bed(c:Surface,s:VillaPetRestSpot) {
  if(s.type==='mat') {
    quilt(c,.46,.48,.002,s.y,false);
    const path:Collar[]=[[-.45,.049,.44,.037],[-.33,.060,.468,.061],[0,.066,.472,.067],[.34,.061,.466,.061],[.45,.048,.44,.037]];
    c.cord((x,y)=>stripe(0x728575,0xaab49b,x*46+y*12),path,9);
  } else {
    for(const l of [-1,1])for(const f of [-1,1])c.cord(0x825b41,[[l*.32,.003,f*.28,.035],[l*.30,.094,f*.254,.032],[l*.28,.25,f*.23,.042]],7);
    const rim=new THREE.CylinderGeometry(1,1,.033,24,1);rim.scale(.385,1,.345); c.put(rim,0xa1805e,undefined,[0,.246,0]);
    quilt(c,.394,.355,.259,s.y,true);
  }
}
function perch(c:Surface,s:VillaPetRestSpot,blue:boolean) {
  const y=s.y,hand=blue?-1:1, oak=blue?0x82705b:0x80654e, sap=0xb69874;
  // Flat, weighted foot and a fork with a visible load path down to it. The central section is
  // horizontal under both claws, with bark collars and taper OUTSIDE their grip, not a floating stick.
  const foot=new NatureMesh(); foot.round([[.003,0],[.003,.92],[.023,1],[.059,.86],[.065,0]],16,(x,h,z)=>[x*.32,h,.22+z*.24]); c.put(foot.geometry(),0x938677);
  c.cord((_x,h,z)=>stripe(oak,sap,h*13.6+7*z),[[.20*hand,.043,.27,.066],[.13*hand,.22,.28,.059],[.18*hand,y*.56,.23,.048],[.215*hand,y*.78,.17,.041],[.252*hand,y-.007,.032,.034]],9);
  c.cord(oak,[[.16*hand,y*.55,.23,.043],[-.03*hand,y*.69,.19,.035],[-.21*hand,y*.91,.087,.032],[-.272*hand,y-.011,.035,.030]],8);
  c.cord((x,h)=>stripe(oak,sap,x*29+h*24),[[-.423,y+.018,.055,.016],[-.30,y-.004,.038,.029],[-.13,y-.006,.020,.027],[0,y-.006,.020,.025],[.13,y-.006,.020,.026],[.293,y+.004,.036,.031],[.422,y+.024,.049,.020]],10);
  for(const l of [-1,1])for(const off of [-.019,.015]) {
    const ring=new NatureMesh(); ring.round([[-.005,0],[-.005,.032],[.004,.032],[.004,0]],9);
    c.put(ring.geometry(),0x806c55,undefined,[l*.274+off,y-.003,.037],[0,0,Math.PI/2]);
  }
}
function hide(c:Surface,reed:boolean) {
  const w=.466,h=.635,d=.474, wood=reed?0xb7976e:0x8b7054, reedColor=reed?0xd1b792:0xb69b77;
  const arch=(a:number,z:number,r=0):P3=>[(w+r)*Math.cos(a),(h+r)*Math.sin(a)+.007,z];
  // Continuous slats curve around a genuinely empty 2-ended tunnel. Cap just the thickness of
  // each lath, NOT the entrance. Short gaps let the silhouette and the tucked ears read in daylight.
  for(let i=0;i<13;i++) {
    const a=Math.PI*(i+.025)/13, b=Math.PI*(i+.975)/13;
    const plank=new NatureMesh(); const ring=(z:number):P3[]=>[arch(b,z,-.021),arch(a,z,-.021),arch(a,z),arch((a+b)/2,z,.002),arch(b,z)];
    const end=(z:number):P3=>arch((a+b)/2,z,-.010);
    plank.skin([[end(-d)],ring(-d),ring(d),[end(d)]]);
    c.put(plank.geometry(),(_,y,z)=>stripe(wood,reedColor,i*.9+.48*z+1.2*y));
  }
  for(const z of [-.448,-.15,.15,.448]) {
    const p:Collar[]=Array.from({length:18},(_,i)=>[...arch(Math.PI*i/17,z,.006),.011]); c.cord(0x91744f,p,5);
  }
  for(const f of [-1,1])c.cord(0xaa916c,[[f*.467,.018,-d,.017],[f*.467,.018,0,.017],[f*.467,.018,d,.017]],5);
}
/** One opaque vertex-colour batch per location, using the rig's existing diffuse material and normal
 * room/garden lights on every quality tier. These fixed meshes cast when the existing sun map is
 * drawn; no pet pose invalidates it. Casting belongs to the mesh, not the shared coat material. */
export function addVillaPetRestPlaces(parent:THREE.Object3D,material:THREE.Material) {
  for(const area of ['living','garden','garage'] as const) {
    const b=new VillaModelBuilder(parent,`Villa pet rest furniture/${area}`), c=new Surface(b,material);
    for(const [id,s] of Object.entries(VILLA_PET_REST_SPOTS)) {
      if(s.area!==area)continue;
      b.at(s.x,0,s.z,s.yaw,()=> {
        if(s.type==='perch')perch(c,s,id.includes('blue')); else if(s.type==='hide')hide(c,id.includes('reed')); else bed(c,s);
      });
    }
    b.finish(); // Standard opaque fixed batches cast and receive; moving rigs set their own mesh flags.
  }
  return Object.values(VILLA_PET_REST_BOXES);
}
