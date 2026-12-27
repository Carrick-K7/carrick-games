import * as THREE from 'three';
import { coachSheet, coachLine, type coachHull } from './villaCoachwork.js';
import type { VillaModelBuilder } from './villaModel.js';
import { mix, ovalLoop, roundedLoop, sectionLoft, type P3 } from './villaVehicleSections.js';
import type { VillaRoadVehicle } from './villaFleet.js';

type Hull = ReturnType<typeof coachHull>;
type Surface = THREE.Material;
type Form = 'car' | 'suv' | 'cabriolet' | 'roadster';

/** Black return inside a rolled titanium rim. The sleeve is let into a
 * stamped heat shield, with the inner wall receding away from the viewer. */
function outlet(b: VillaModelBuilder, x: number, y: number, z: number, width: number, height: number,
  metal: Surface, dark: Surface, square: boolean) {
  const bore=(s:number,d:number):P3[] => ovalLoop(s*width/2,s*height/2,22,square?.66:1)
    .map(([a,h])=>[x+a,y+h,z+d-.21*h]);
  b.geometry(sectionLoft([bore(1,.091),bore(1,0),bore(.97,-.004),bore(.861,-.003)],false,false,[0,0,-1]),metal);
  b.geometry(sectionLoft([bore(.861,-.003),bore(.845,.015),bore(.67,.100)],false,true,[0,0,1]),dark);
}

/** Return the valance to the undertray instead of terminating the exhaust
 * tips in open air. Each tail has its own sill, strakes and corner lamps. */
export function rearValance(b:VillaModelBuilder,hull:Hull,z:number,id:Form,dark:Surface,metal:Surface,red:Surface) {
  const suv=id==='suv', air=id==='roadster', turbo=id==='cabriolet', electric=id==='car'||air;
  const sill=suv?.259:turbo?.166:air?.161:.207, wide=suv?.985:turbo?.981:.95;
  const line=(u:number,v:number,lift=0):P3=>{
    const t=2*u-1, s=Math.abs(t);
    const yTop=suv?.28+.043*s:turbo?.251+.134*s*s:air?.15+.228*s*s:.205+.079*s**2;
    const lip=hull.fascia(z,t*wide,yTop,.01);
    const p=hull.fascia(z,t*wide,yTop*v,.014+.011*Math.sin(v*Math.PI));
    const trough=(suv?.043:.024)*s**3;
    // Keep the diffuser against the actual pressed bumper on its whole turn.
    return [p[0]*(.985+.015*v),mix(sill+trough,lip[1],v),p[2]-lift];
  };
  b.geometry(coachSheet(26,5,line,[0,0,-1]),dark);
  b.geometry(coachSheet(26,1,(u,v)=>{const p=line(u,0); p[2]+=.346*v; return p;},[0,-1,0]),dark);
  b.geometry(coachSheet(26,2,(u,v)=>line(u,.94+.059*v,.001+.003*Math.sin(v*Math.PI)),[0,0,-1]),electric?metal:dark);
  for (const end of [0,1]) b.geometry(coachSheet(5,1,(v,f)=>{
    const p=line(end,v); p[2]+=.086*f;return p;
  },[2*end-1,0,0]),dark);
  for(const t of (suv?[-.7,-.47,.47,.7]:turbo?[-.49,-.21,.21,.49]:[-.72,-.46,-.22,.22,.46,.72])) {
    const point=(v:number,a:number):P3=>{
      const p=line(.5+t*.5,0);
      return [p[0]+v*t*.021+a*.006,p[1]-.031*(1-v)+.005*a*a,p[2]-.035+.346*v];
    };
    b.geometry(sectionLoft([0,.21,1].map(v=>{
      const a=point(v,-1),b=point(v,1);
      return [a,b,[b[0],b[1]+.074,b[2]],[a[0],a[1]+.074,a[2]]];
    })),dark);
  }
  for(const side of [-1,1]) {
    b.geometry(coachSheet(9,2,(u,v)=>hull.fascia(z,side*(.674+.271*u),.421+.063*u+.031*v,.007+.003*Math.sin(v*Math.PI)),[0,0,-1]),red);
    if (!electric) {
      const x=side*(suv?.113:.535),h=suv?.342:.259;
      const back=line(.5+x/(suv?1.55:1.38),.42,suv?-.003:.018)[2];
      const width=suv?.165:.212, height=suv?.113:.099;
      const lip=(f:number,d:number):P3[]=>roundedLoop(width*f,height*f,height*.34,3)
        .map(([a,j])=>[x+a,h+j,back+d-.25*j]);
      b.geometry(sectionLoft([lip(1.23,.071),lip(1.22,-.008),lip(.93,-.014)],false,true,[0,0,-1]),dark);
      outlet(b,x,h,back-(suv?.020:.032),width,height,metal,dark,turbo);
    }
    if (air||turbo) {
      // Sloped outboard cooling louvres beneath the tail lights.
      const vent=(u:number,v:number,d=0)=>hull.fascia(z,side*(.661+.278*u+.034*v),.51+.048*u+.152*v,d);
      b.geometry(coachSheet(7,2,(u,v)=>vent(u,v,.006),[0,0,-1]),dark);
      for (const f of [.24,.54,.84]) b.geometry(coachSheet(6,1,(u,v)=>vent(u,f+.06*v,.009+.006*v),[0,0,-1]),metal);
    }
  }
}

/** Each Cabriolet lamp nest is turned about a single inclined axis.
 * Black pocket, silver bezel, four small optical stacks and an outer halo. */
export function roundHeadlamp(b: VillaModelBuilder, x: number, paint: Surface, dark: Surface, metal: Surface, light: Surface) {
  const at = (a: number, v: number, d: number): P3 => [x+a, .665+.821*v+.571*d, 2.095-.571*v+.821*d];
  const ring = (r: number, d: number, ox = 0, oy = 0, n = 36) =>
    ovalLoop(r,r,n).map(([a,v])=>at(ox+a,oy+v,d));
  const axis: P3 = [0,.571,.821];
  b.geometry(sectionLoft([ring(.174,-.151),ring(.151,-.008),ring(.14,.003)],true,true,axis),paint);
  b.geometry(sectionLoft([ring(.142,.005),ring(.139,.017),ring(.105,.012)],false,true,axis),dark);
  b.geometry(sectionLoft([ring(.132,.018),ring(.127,.022),ring(.119,.018)],false,false,axis),metal);
  b.geometry(sectionLoft([ring(.12,.019),ring(.115,.025),ring(.107,.019)],false,false,axis),light);
  for (const dx of [-.044,.044]) for (const dy of [-.041,.041]) {
    const lamp = (r: number, d: number) => ring(r,d,dx,dy,14);
    b.geometry(sectionLoft([lamp(.037,.014),lamp(.033,.022),lamp(.021,.016)],false,false,axis),metal);
    b.geometry(sectionLoft([lamp(.022,.017),lamp(.017,.023),lamp(.009,.026)],false,true,axis),light);
  }
}

/** Pressed side inlet ahead of the 911's rear haunch. The door cut at
 * z = -0.68 and the quarter panel stay clear of each other throughout travel. */
export function turboShoulder(b:VillaModelBuilder,hull:Hull,side:number,dark:Surface,metal:Surface) {
  const sample=(u:number,v:number,d:number):P3=>{
    const p=hull.side(side,-.704-.213*u,.31+.34*u+(.524-.333*u)*v);
    p[0]+=side*d;
    return p;
  };
  const cut=(u:number,v:number,d:number)=>sample(.06+.87*u, .05+.9*v, d);
  b.geometry(coachSheet(14,9,(u,v)=>cut(u,v,.018),[side,0,0]),dark);
  for (const f of [0,1]) {
    b.geometry(coachSheet(10,2,(v,d)=>cut(f,v,.018-.027*d),[0,0,1-2*f]),dark);
    b.geometry(coachSheet(12,2,(u,d)=>cut(u,f,.018-.027*d),[0,2*f-1,0]),dark);
  }
  for (const f of [.025,.937]) {
    b.geometry(coachSheet(9,3,(u,v)=>cut(u,f+.038*v,.022+.003*v),[side,0,0]),metal);
  }
  b.geometry(coachSheet(9,3,(u,v)=>cut(u,.42+.091*v,.029+Math.sin(v*Math.PI)*.011),[side,0,0]),dark);
}

/** The spoiler is authored in the lid's own part frame, including its
 * supports and end plates. Opening either trunk carries the whole profile. */
export function deckLip(lid:VillaModelBuilder,hull:Hull,id:VillaRoadVehicle,dark:Surface,paint:Surface) {
  const low=id==='roadster', suv=id==='suv', sedan=id==='car';
  const last=hull.startZ+(suv?.082:sedan?.059:.108);
  const section=(t:number):P3[]=>{
    const s=Math.abs(t), end=last+.066*s**3;
    const anchor=hull.deck(t*.912,end);
    const upper=(low?.081:sedan?.046:.061)*(1-.35*s**4);
    return [[-.018,.16],[-.021,.87],[-.012,1],[.026,.84],[.111,.12],[.098,-.04],[.021,.18]].map(([z,h])=>
      [anchor[0],anchor[1]+upper*h+.004,end+z]);
  };
  lid.geometry(sectionLoft(Array.from({length:19},(_,i)=>section(i/9-1))),low?paint:dark);
}

/** The extra satin lands sit inside the pickup's existing deep grille. */
export function platinumBars(b: VillaModelBuilder, face: (u:number,v:number,d?:number)=>P3, metal:Surface, dark:Surface) {
  for(const y of [.305,.509,.692]){
    b.geometry(coachSheet(22,3,(u,v)=>face(.041+.918*u,y+.023*v,.032+.007*Math.sin(v*Math.PI)),[0,0,1]),metal);
  }
  for(let i=0;i<11;i++){
    const x=.097+i*.08;
    b.geometry(coachSheet(1,6,(u,v)=>face(x+.014*u,.084+.832*v,.011+.006*u),[0,0,1]),dark);
  }
}

export function sideDuct(b: VillaModelBuilder,hull: Hull,end:number,side:number,dark: Surface,metal:Surface) {
  const sample=(u:number,v:number,lift:number)=>hull.fascia(end,side*(.821+.141*u-.038*v),.278+.176*v+.077*u,lift);
  b.geometry(coachSheet(7,4,(u,v)=>sample(u,v,.007),[0,0,1]),dark);
  coachLine(b,t=>sample(t,.949,.011),metal,.0027,8);
}
