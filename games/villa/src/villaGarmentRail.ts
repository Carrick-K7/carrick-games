import type * as THREE from 'three';
import {formedTube, vessel, type Section} from './villaFittingGeometry.js';
import {armoireCuts} from './villaArmoireCuts.js';
import {loft,turn,type Point} from './villaFurnitureForms.js';
import type {FittedCaseBuilder} from './villaCabinetDressings.js';

// Hanger-local Y=0 is the centre of the 24 mm rail. The top of the
// hook's inner surface bears on its crown. Hook and rail share a world
// direction, independent of the yaw of the laminated wooden shoulder.
export const railRadius=.012;

export function collarHook(fine:boolean,yaw:number){
  // Centre the crown of a facet on the rail and put the two
  // tangency vertices either side of it. A vertex on the axis would
  // push both neighbouring chords through the polished cylinder.
  const steps=fine?61:5;
  const r=.00255,arc=.0195,centre=railRadius-(arc-r)*Math.cos(.5*Math.PI/steps);
  const path:[number,number,number,number][]=[
    [0,-.065,0,r],[0,-.044,0,r],[0,-.036,-.0018,r],[0,-.031,-.0067,r],
    [0,-.026,-.0128,r],[0,-.021,-.0168,r],[0,-.016,-.0188,r],[0,-.011,-arc,r]
  ];
  if(!fine){
    path.splice(5,2);
    path.splice(2,1);
  }
  for(let k=0;k<=steps;k++){
    const theta=Math.PI*(k/steps-.5);
    path.push([0,centre+arc*Math.cos(theta),arc*Math.sin(theta),r]);
  }
  path.push([0,-.009,.0195,r],[0,-.011,.0201,.00282],[0,-.0122,.0204,.00249],
    [0,-.013,.0206,.00176],[0,-.0135,.0208,.00054]);
  if(!fine)path.splice(-4,3);
  return formedTube(path,fine?24:4,0,[1,0,0]).rotateY(-yaw);
}

/** A convex back and a flat, soft front. The ends dip to the brass
 * trouser bar and both shoulders sit inside the sleeve caps. */
export function shoulderRail(fine:boolean){
  const n=fine?36:6;
  const stations=[
    [-.153,-.114,.002,.004],[-.152,-.114,.005,.008],
    [-.149,-.114,.008,.010],[-.141,-.113,.009,.012],
    [-.111,-.104,.0087,.0125],[-.075,-.0902,.009,.012],
    [-.042,-.078,.010,.010],[-.021,-.077,.011,.0098],
    [-.013,-.076,.013,.0096],[-.009,-.075,.0138,.0096]
  ];
  if(!fine){
    stations.splice(7,3);
    stations.splice(1,1);
  }
  // Compensate the chord at the top of the six-sided section.
  // The same sleeve cap must rest on it at either viewing distance.
  const bearing=fine?0:.00026;
  const path=[...stations,[0,-.075,.0138,.0096],...stations.slice().reverse().map(([x,...v])=>[-x,...v])];
  return loft(path.map(([x,y,ry,rz])=>Array.from({length:n},(_,i):Point=>{
    const phase=2*Math.PI*i/n;
    return [x,y+ry*Math.cos(phase)+bearing,rz*Math.sin(phase)-.0038*(x/.153)**2];
  })));
}

export function hangSuit(b:FittedCaseBuilder,oak:THREE.Material,metal:THREE.Material,
  fine:boolean,yaw:number){
  b.geometry(collarHook(fine,yaw),metal,[0,1.98,0]);
  b.geometry(shoulderRail(fine),oak,[0,1.98,0]);
  if(!fine){
    // The collar merges into the pin only beyond its projected width.
    b.geometry(turn([[0,-.062],[.008,-.062],[.008,-.059],[.004,-.054],[.004,-.05],[0,-.05]],4),metal,[0,1.98,0]);
    b.beam([-.146,1.865,0],[.146,1.865,0],.0038,metal,4);
    return;
  }
  b.geometry(turn([[.0026,-.062],[.0078,-.062],[.008,-.0605],[.0078,-.059],
    [.005,-.058],[.0044,-.056],[.0044,-.051],[.0038,-.050],[.0026,-.050],[.0026,-.062]],32),metal,[0,1.98,0]);
  const x=.146;
  b.beam([-x,1.865,0],[x,1.865,0],.0038,metal,28);
  for(const s of [-1,1])b.geometry(turn([[.0038,0],[.0053,0],[.0057,.0012],[.0054,.004],
    [.0045,.0045],[.0038,.0045],[.0038,0]],24),metal,[s*(x-.012),1.865,0],[0,0,s*Math.PI/2]);
}

// The two edge lines are the finished inside faces. Paired doors share
// a 26 mm divider. Between pairs the upright is 35 mm wide, and at the
// ends of the row the entire width of the outer cheek lies inside.
export function barSeats(bay: number, width: number) {
  const face = (edge: number) => edge === 0 || edge === 10 ? .035 : edge % 2 ? .013 : .0175;
  return { left: -width / 2 + face(bay), right: width / 2 - face(bay + 1) };
}

// Turn the assembled outside profile as a single manifold. A separate
// capped tube overlapping each socket left a faceted floating ring where
// different bay widths met. The fine cut keeps the collar and recess.
export function turningBar(span: number, fine: boolean) {
  const end: Section[] = fine ?
    armoireCuts.railEnd.profile.map(([r,y]) => [r * .001,y * .001]) :
    [[0,0],[.021,0],[.0174,.0127],[railRadius,.0127]];
  const opposite: Section[] = end.map(([r,y]) => [r,span - y]);
  const g = vessel([...end,...opposite.reverse()], fine ? 56 : 10);
  g.rotateZ(-Math.PI / 2);
  return g;
}
