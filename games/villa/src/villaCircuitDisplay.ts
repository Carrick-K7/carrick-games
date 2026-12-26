import * as THREE from 'three';
import { CIRCUITS, CIRCUIT_SPLITS, circuitAt, circuitPose, circuitGhostAt,
  type CircuitId, type CircuitLocation, type CircuitPose, type CircuitTrial } from './villaCircuit.js';
import { alongCircuit } from './villaCircuitLayout.js';
import type { SurveyPoint } from './villaSouth.js';
import type { P3 } from './villaVehicleSections.js';

type Frame = (u:number, v:number, depth:number)=>P3;
interface Glass { face: Frame; width:number; height:number; depth:number }
const mounts = new WeakMap<THREE.Mesh, Glass>();

/** Retain the installation datums. The in-car display has the same rake,
 * toe, physical bounds and depth test as the estate and airfield maps. */
export function registerCircuitGlass(chart:THREE.Mesh, face:Frame, width:number, height:number, depth:number) {
  mounts.set(chart, { face, width, height, depth });
}

type Point = { x:number; y:number };
const paper=new THREE.Color(0x10242a), inset=new THREE.Color(0x182f32), edge=new THREE.Color(0x496264);
const kerb=new THREE.Color(0x416062), course=new THREE.Color(0xd9eadf), past=new THREE.Color(0x7da3a1);
const own=new THREE.Color(0xffbd59), best=new THREE.Color(0x4de7ec);
const outline=new THREE.Color(0x0b181d), finish=new THREE.Color(0xfff1d2);
const localSteps=72;
const maxSegments=Math.max(CIRCUITS.shanghai.route.length,CIRCUITS.nordschleife.route.length);
const capacity=6*(maxSegments+localSteps*2+104);

function circuitChart(glass:Glass) {
  const {face,width,height,depth}=glass;
  const geometry=new THREE.BufferGeometry();
  const make=()=>new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage);
  const position=make(), color=make();
  geometry.setAttribute('position',position);geometry.setAttribute('color',color);
  const origin=face(0,0,depth),dx=face(1,0,depth)[2]-origin[2],dy=face(0,1,depth)[2]-origin[2];
  geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(...origin),Math.hypot(width,height));
  const aspect=width/height,centre=aspect*.25;
  const car={x:centre,y:-.21};
  let count=0, fixed=0;
  // Coordinates are in display heights. Positive x points to the driver's
  // left, positive y upwards. Layers are bonded at .3 mm intervals.
  function point(p:Point,c:THREE.Color,layer:number) {
    const x=p.x*height,y=p.y*height;
    position.setXYZ(count,origin[0]+x,origin[1]+y,origin[2]+dx*x+dy*y-.0003*layer);
    color.setXYZ(count++,c.r,c.g,c.b);
  }
  function triangle(a:Point,b:Point,c:Point,tint:THREE.Color,layer:number) {
    point(a,tint,layer);
    if((b.x-a.x)*(c.y-a.y)>(b.y-a.y)*(c.x-a.x)){point(c,tint,layer);point(b,tint,layer);}
    else{point(b,tint,layer);point(c,tint,layer);}
  }
  function quad(a:Point,b:Point,c:Point,d:Point,tint:THREE.Color,layer:number) {
    triangle(a,b,c,tint,layer);triangle(a,c,d,tint,layer);
  }
  function stroke(a:Point,b:Point,r:number,tint:THREE.Color,layer:number) {
    const vx=b.x-a.x,vy=b.y-a.y,d=Math.hypot(vx,vy);
    if(d<1e-7)return;
    const x=vx*r/d,y=vy*r/d;
    // Overlap adjacent strokes to avoid holes at the tight hairpins.
    quad({x:a.x-y-.45*x,y:a.y+x-.45*y},{x:a.x+y-.45*x,y:a.y-x-.45*y},
      {x:b.x+y+.45*x,y:b.y-x+.45*y},{x:b.x-y+.45*x,y:b.y+x+.45*y},tint,layer);
  }
  function dot(p:Point,r:number,tint:THREE.Color,layer:number) {
    quad({x:p.x-r,y:p.y},{x:p.x,y:p.y+r},{x:p.x+r,y:p.y},{x:p.x,y:p.y-r},tint,layer);
  }
  function marker(p:Point,s:number,c:number,r:number,tint:THREE.Color,layer:number) {
    const tip={x:p.x+r*s,y:p.y+r*c},base={x:p.x-r*s*.21,y:p.y-r*c*.21};
    for(const k of [-.72,.72])triangle(tip,base,{x:p.x+r*(k*c-.77*s),y:p.y-r*(k*s+.77*c)},tint,layer);
  }
  let track:CircuitId|undefined,ox=0,oz=0,surveyScale=1;
  const overview=(p:SurveyPoint):Point=>({x:-centre-(p.x-ox)*surveyScale,y:(oz-p.z)*surveyScale});
  function prepare(id:CircuitId){
    track=id;count=0;
    // The right half keeps north up, preserving the surveyed proportions.
    const {route}=CIRCUITS[id];
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(const p of route){
      left=Math.min(left,p.x);right=Math.max(right,p.x);
      top=Math.min(top,p.z);bottom=Math.max(bottom,p.z);
    }
    ox=(left+right)/2;oz=(top+bottom)/2;
    surveyScale=Math.min((2*centre-.22)/(right-left),.79/(bottom-top));
    const w=aspect/2-.012;
    quad({x:w,y:.49},{x:w,y:-.49},{x:-w,y:-.49},{x:-w,y:.49},paper,0);
    quad({x:0,y:.49},{x:0,y:-.49},{x:-w,y:-.49},{x:-w,y:.49},inset,1);
    stroke({x:0,y:-.475},{x:0,y:.475},.004,edge,2);
    let previous=overview(route[0]);
    for(let i=1;i<route.length;i++){
      const next=overview(route[i]);
      stroke(previous,next,.010,course,2);previous=next;
    }
    for(const s of [0,...CIRCUIT_SPLITS[id]]){
      const p=overview(circuitPose(id,s));
      dot(p,.037,outline,3);dot(p,.026,s?past:finish,4);
    }
    fixed=count;
  }
  function update(pose:CircuitPose,where:CircuitLocation,ghost:CircuitPose|null){
    const {id,s}=where,changed=id!==track;
    if(changed)prepare(id);
    count=fixed;
    const sin=Math.sin(pose.yaw),cos=Math.cos(pose.yaw);
    // Zoom out down a straight until the next bend is visible. Near a
    // corner retain a stable 180 m view of the road from the driver's seat.
    let turn=10;
    while(turn<1500&&Math.cos(circuitPose(id,s+turn).yaw-where.yaw)>.98)turn+=15;
    const range=Math.max(180,turn+120),scale=.62/range;
    function local(p:SurveyPoint):Point {
      const x=p.x-pose.x,z=p.z-pose.z;
      return {x:car.x+(cos*x-sin*z)*scale,y:car.y+(sin*x+cos*z)*scale};
    }
    const inside=(p:Point)=>Math.abs(p.x-centre)<centre-.074&&Math.abs(p.y)<.421;
    let a=local(circuitPose(id,s-.4*range));
    for(let i=1;i<=localSteps;i++){
      const distance=range*(i/45-.4),b=local(circuitPose(id,s+distance));
      if(inside(a)&&inside(b)){
        stroke(a,b,.044,kerb,2);stroke(a,b,.018,distance>0?course:past,3);
      }
      a=b;
    }
    if(ghost){
      const nearby=local(ghost), target=circuitAt(ghost);
      // A distant leg of the loop may be physically close to the car. Only
      // mark it in the local view if that leg is actually on the display.
      const gap=target?.id===id?alongCircuit(id,s,target.s):Infinity;
      if(gap>=-.4*range&&gap<=1.2*range&&inside(nearby)){
        dot(nearby,.069,outline,4);dot(nearby,.055,best,5);
      }
      const distant=overview(ghost);
      dot(distant,.069,outline,5);dot(distant,.055,best,6);
    }
    const ownMap=overview(pose);
    marker(ownMap,-sin,-cos,.072,outline,7);marker(ownMap,-sin,-cos,.054,own,8);
    marker(car,0,1,.096,outline,7);marker(car,0,1,.075,own,8);
    geometry.setDrawRange(0,count);
    const from=changed?0:fixed;
    for(const a of [position,color]){
      a.clearUpdateRanges();a.addUpdateRange(from*3,(count-from)*3);a.needsUpdate=true;
    }
  }
  return {geometry,update};
}

/** The existing mesh and material display exactly one map per draw. Only
 * entering a circuit allocates the dynamic chart. Swapping releases the
 * outgoing GPU buffers while preserving the survey and its current range. */
export function prepareCircuitDisplay(root:THREE.Object3D) {
  // Coachwork can rename meshes when it batches the cabin by material.
  const chart=root.getObjectsByProperty('isMesh',true).find(o=>o.userData.kind==='navigation-chart');
  if(!(chart instanceof THREE.Mesh))return;
  const mount=mounts.get(chart);
  if(!mount)return;
  const estate=chart.geometry, cursor=root.getObjectByName('estate-position-on-glass');
  let circuit:ReturnType<typeof circuitChart>|undefined;
  let lastX=NaN,lastZ=NaN,lastYaw=NaN,lastTime=-1;
  return (pose:CircuitPose|undefined,trial?:CircuitTrial)=>{
    const time=trial?.ghost&&trial.best&&trial.phase==='running'?trial.elapsed:-1;
    if(pose&&lastX===pose.x&&lastZ===pose.z&&lastYaw===pose.yaw&&lastTime===time)return;
    lastX=pose?.x??NaN;lastZ=pose?.z??NaN;lastYaw=pose?.yaw??NaN;lastTime=time;
    const where=pose&&circuitAt(pose);
    if(!pose||!where){
      if(chart.geometry!==estate){
        chart.geometry.dispose();chart.geometry=estate;
        if(cursor)cursor.visible=true;
      }
      return;
    }
    if(!circuit)circuit=circuitChart(mount);
    if(chart.geometry===estate){
      estate.dispose();chart.geometry=circuit.geometry;
      if(cursor)cursor.visible=false;
    }
    const ghost=time>=0&&trial?.id===where.id?circuitGhostAt(trial):null;
    circuit.update(pose,where,ghost);
  };
}
