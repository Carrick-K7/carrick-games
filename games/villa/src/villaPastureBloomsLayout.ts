import { drift, mix, riparianSeed } from './villaRiparianGround.js';

export type PastureForm = 'meadowsweet' | 'clary' | 'oat';
export const VILLA_PASTURE_FORMS = ['meadowsweet','clary','oat'] as const;
/** Distinct, irregular colonies, NOT the two outer bounding rectangles painted
 * onto the land. +Z south; angles turn from +X towards +Z in the map plane. */
const driftSite = (patch:'west'|'north'|'east',x:number,z:number,rx:number,rz:number,angle:number,n:number,dry:number,form:PastureForm) =>
  ({patch,x,z,rx,rz,angle,n,dry,form});
export const VILLA_PASTURE_BLOOM_DRIFTS = [
  // The first trial all sat level with the pine belt. These lower combe,
  // upper north-facing fold (seen from its sunny south face), and east field
  // occupy real sloping surfaces on BOTH sides of the intervening trees.
  driftSite('west',-84,-78.5,12,5.4,-.32,185,.32,'meadowsweet'),
  driftSite('west',-75.0,-81.6,9.2,5.7,.49,168,.38,'clary'),
  driftSite('west',-93.8,-72.3,9.0,3.7,.24,116,.54,'meadowsweet'),
  driftSite('west',-68.8,-87.3,6.5,3.6,-.61,86,.58,'oat'),
  driftSite('north',-10.2,-96.1,9.1,5.8,-.39,185,.22,'clary'),
  driftSite('north',1.2,-101.2,10.9,5.1,.49,213,.17,'meadowsweet'),
  driftSite('north',8.2,-124.1,9.0,4.8,-.57,131,.55,'oat'),
  driftSite('north',-8.4,-134.1,10.1,6.3,.36,210,.36,'meadowsweet'),
  driftSite('north',2.1,-141.5,11.7,5.3,-.33,203,.45,'clary'),
  driftSite('east',79.2,-137.1,11.0,5.7,-.43,187,.31,'meadowsweet'),
  driftSite('east',92.1,-144.8,8.4,4.8,.48,157,.53,'clary'),
  driftSite('east',118.1,-125.6,10.3,5.2,-.35,178,.48,'meadowsweet'),
  driftSite('east',138.4,-136.3,13.0,5.6,-.43,184,.59,'clary'),
  driftSite('east',157.1,-121.9,9.7,4.3,-.61,116,.65,'oat'),
] as const;
export interface PasturePlant {x:number;z:number;form:PastureForm;dry:number;scale:number;breadth:number;yaw:number}
/** Feet live in clearings between swales. Density, composition and the edge
 * vary at different scales; no repeated rows or abrupt one-colour bands. */
export function pastureDriftPlants(id:number):PasturePlant[] {
  const p=VILLA_PASTURE_BLOOM_DRIFTS[id]!,rand=riparianSeed(202918+id*15901),c=Math.cos(p.angle),s=Math.sin(p.angle),plants:PasturePlant[]=[];
  const phase=rand()*2*Math.PI;
  for(let k=0;k<p.n;k++){
    const a=rand()*2*Math.PI,r=rand()**.61;
    const edge=.88+.15*Math.sin(3*a+phase)+.11*Math.sin(5*a-phase),u=Math.cos(a)*r*edge,v=Math.sin(a)*r*edge;
    const along=p.rx*u,cross=p.rz*(v+.24*Math.sin(u*4.7+phase)-.11*Math.cos(u*7.1-phase));
    const x=p.x+c*along-s*cross,z=p.z+s*along+c*cross;
    const soil=drift(x/4.7-z/17,z/4.1+x/22), dry=Math.max(0,Math.min(1,p.dry+.61*(soil-.5)+.13*(rand()-.5)));
    // An occasional local hollow has virtually no flowering tillers. On the
    // perimeter leave isolated vanguards instead of clipping a hard ellipse.
    if(rand()<.61*Math.max(0,(.42-soil)/.42)+.28*r**4)continue;
    const selector=rand();let form:PastureForm=p.form;
    if(selector<.16+.20*dry)form='oat';else if(selector>.78)form=soil>.57?'clary':'meadowsweet';
    plants.push({x,z,dry,form,scale:mix(.67,1.20,rand())*(.96+.11*soil),breadth:mix(.79,1.26,rand()),yaw:rand()*2*Math.PI});
  }
  return plants;
}
