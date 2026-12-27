import { teaGrip } from './villaTeaGrip.js';
import * as THREE from 'three';
import { teaLeaf } from './villaTeaCollection.js';
import { teaCupShell, teaFreeSurface } from './villaTeaWare.js';
import { kilnFinish } from './villaKilnFinish.js';
import type { VillaTeaState } from './villaTea.js';
import { finishRoomCup, LARGE_CUP_RATIO, type TeaRoomState } from './villaTeaRoom.js';
import { createGongfuCup, GONGFU_CUP_SIDES, GONGFU_WARE } from './villaGongfuWare.js';
import { teaLiquorFinish } from './villaTeaLiquorSurface.js';

export type TeaSource = 'bar' | 'room';
export interface CarriedTea {
  source: TeaSource | null;
  porcelain?: boolean;
  largePot?: boolean;
  colour: number;
  cupsLeft: number;
  lift: number;
  sip: number;
  fill: number;
}
const duration = 1.85;
const smooth = (x:number) => THREE.MathUtils.smoothstep(x,0,1);
export function createCarriedTea():CarriedTea {
  return { source:null, colour:0x905023, cupsLeft:0, lift:0, sip:0, fill:0 };
}

export function takeTea(c:CarriedTea, bar:VillaTeaState, room:TeaRoomState, source:TeaSource) {
  if (c.source || (source==='bar' ? bar.phase!=='ready' || bar.carried : room.phase!=='served' || room.carried)) return false;
  c.source=source;
  c.colour=source==='room' ? teaLeaf(room.leaf)?.colour ?? 0xb86424 : 0x92542b;
  c.fill=1;
  c.cupsLeft=3;
  c.lift=c.sip=0;
  if (source==='bar') bar.carried=true;
  else {
    room.carried=true;
    if (room.gongfu !== undefined) c.porcelain=true;
    if (room.largePot) { c.largePot=true; c.fill=LARGE_CUP_RATIO; }
  }
  return true;
}

export function sipTea(c:CarriedTea) {
  if (!c.source || c.sip>0 || c.lift<1 || c.cupsLeft===0) return false;
  c.sip=duration;
  return true;
}

export function putAwayTea(c:CarriedTea,bar:VillaTeaState,room:TeaRoomState) {
  if (c.source==='bar') {
    delete bar.carried;
    bar.phase='empty'; bar.elapsed=bar.fill=0;
  } else if(c.source==='room'){
    finishRoomCup(room);
  }
  delete c.porcelain;
  delete c.largePot;
  Object.assign(c,createCarriedTea());
}

export function advanceCarriedTea(c:CarriedTea,dt:number) {
  if (!c.source || !Number.isFinite(dt) || dt<=0) return false;
  c.lift=Math.min(1,c.lift+dt/.55);
  if(c.sip<=0) return false;
  c.sip=Math.max(0,c.sip-dt);
  c.fill=(c.cupsLeft-smooth((1-c.sip/duration-.36)/.31))/3*(c.largePot?LARGE_CUP_RATIO:1);
  if(c.sip===0) return --c.cupsLeft===0;
  return false;
}

// When the bowl tips, the water line in bowl coordinates is y = h + z tan(tip).
// Integrate the wet part of each circular section to keep the same volume until
// the low lip reaches the tea. Upright sections are exact truncated cones.
function wetVolume(h:number, slope:number) {
  const p=GONGFU_WARE.cupProfile;
  let volume=0;
  for(let i=1;i<p.length;i++){
    const [y,r]=p[i-1], [end,outer]=p[i], dy=end-y,dr=outer-r;
    const full=THREE.MathUtils.clamp((h-y-r*slope)/(dy+dr*slope),0,1), b=r+dr*full;
    volume+=Math.PI*dy*full*(r*r+r*b+b*b)/3;
    if(!slope || full===1)continue;
    // Integrate only from one tangent to the other, even for a minute tilt.
    let start=full,stop=1;
    const rise=dy-dr*slope,head=h-y+r*slope;
    if(rise>0)stop=Math.min(1,head/rise);
    else if(rise<0)start=Math.max(full,head/rise);
    else if(head<0)continue;
    if(stop<=start)continue;
    const step=(stop-start)/6;
    for(let k=0;k<6;k++){
      const t=start+(k+.5)*step, radius=r+dr*t;
      const u=THREE.MathUtils.clamp((y+dy*t-h)/(radius*slope),-1,1);
      volume+=dy*step*radius*radius*(Math.acos(u)-u*Math.sqrt(1-u*u));
    }
  }
  return volume;
}

/** Clip against the actual inside edges, including the flat bottom. The tray
 * and the hand use identical fill fractions and the same rolling contact line. */
export function createGongfuSurface(material:THREE.Material) {
  const {cupFloor,cupFill,cupHeight,cupProfile}=GONGFU_WARE, sides=GONGFU_CUP_SIDES;
  const capacity=wetVolume(cupFill,0), lip=cupProfile[cupProfile.length-1][1];
  const rings=cupProfile.map(([y,r])=>Array.from({length:sides},(_,i)=>{
    const a=i*Math.PI*2/sides;
    return new THREE.Vector3(r*Math.cos(a),y,r*Math.sin(a));
  }));
  // A tilted plane meets each ring in at most two points, and each curved
  // meridian up to three times. Store a single fan for all sip positions.
  const max=3*sides+2*rings.length, g=new THREE.BufferGeometry();
  const attribute=()=>new THREE.BufferAttribute(new Float32Array((max+2)*3),3).setUsage(THREE.DynamicDrawUsage);
  const pos=attribute(), normal=attribute();
  const depth=new THREE.BufferAttribute(new Float32Array(max+2).fill(.0016),1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('teaDepth',depth);
  g.setAttribute('position',pos);g.setAttribute('normal',normal);
  g.setIndex(Array.from({length:max},(_,i)=>[0,i+1,i+2]).flat());
  g.setDrawRange(0,0);g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),.04);
  const mesh=new THREE.Mesh(g,material);
  mesh.visible=false;
  const cuts=Array.from({length:max},()=>new THREE.Vector3()),order:number[]=[];
  let level:number=cupFloor, lastFill=-1, lastTilt=0;
  function update(fill:number,tilt=0) {
    if (fill===lastFill && tilt===lastTilt) return;
    lastFill=fill; lastTilt=tilt;
    mesh.visible=fill>0 && Math.abs(tilt)<Math.PI/2;
    if (!mesh.visible) { level=cupFloor;g.setDrawRange(0,0);return; }
    const slope=Math.tan(tilt), t=Math.abs(slope);
    if (fill>=1 && !t) level=cupFill;
    else {
      let low:number=cupFloor, high=cupHeight-lip*t;
      for(const [y,r] of cupProfile)low=Math.min(low,y-r*t);
      for(let i=0;i<15;i++){
        const mid=(low+high)*.5;
        if(wetVolume(mid,t)<capacity*fill)low=mid;else high=mid;
      }
      level=(low+high)*.5;
    }
    let n=0, x=0, z=0;
    function cut(a:THREE.Vector3,b:THREE.Vector3) {
      const u=a.y-a.z*slope-level,v=b.y-b.z*slope-level;
      if ((u<0)===(v<0)) return;
      const p=cuts[n].lerpVectors(a,b,u/(u-v));
      x+=p.x;z+=p.z;order[n]=n;n++;
    }
    for(let j=0;j<rings.length;j++)for(let i=0;i<sides;i++){
      if(j)cut(rings[j-1][i],rings[j][i]);
      if(t)cut(rings[j][i],rings[j][(i+1)%sides]);
    }
    if (n<3) { mesh.visible=false;g.setDrawRange(0,0);return; }
    x/=n;z/=n;order.length=n;
    const angle=(p:THREE.Vector3)=>Math.atan2(p.z-z,p.x-x);
    order.sort((a,b)=>angle(cuts[b])-angle(cuts[a]));
    const c=Math.cos(tilt),s=-Math.sin(tilt);
    const centre=level+z*slope;
    pos.setXYZ(0,x,centre,z);normal.setXYZ(0,0,c,s);
    // Short optical path against the white porcelain, deeper dye over the well.
    depth.setX(0,Math.max(0,centre-cupFloor));
    for(let j=0;j<=n;j++) {
      const p=cuts[order[j%n]];
      pos.setXYZ(j+1,p.x,p.y,p.z);normal.setXYZ(j+1,0,c,s);
    }
    pos.needsUpdate=normal.needsUpdate=depth.needsUpdate=true;
    g.setDrawRange(0,3*n);
  }
  return {mesh,update,height:()=>level};
}

function buildGongfuGrip(parent:THREE.Group) {
  const liquor=teaLiquorFinish('visitor/gongfu-liquor',false,true);
  const group=new THREE.Group(), hand=teaGrip(), surface=createGongfuSurface(liquor);
  group.name='visitor/gongfu';
  hand.name='visitor/gongfu-grip';
  surface.mesh.name='visitor/gongfu-infusion';
  // Close the thumb from the near side and curl the fingertips from behind.
  // Keep the sleeve and wrist at their original size, with the index below
  // the cobalt lines and the other fingers folding under the foot.
  const p=hand.geometry.getAttribute('position');
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), z=p.getZ(i);
    const flex=smooth(Math.abs(z)/.024)*(1-smooth((x-.045)/.035));
    p.setZ(i,z+(z>0?-.01455:.00875)*flex);
  }
  hand.geometry.computeVertexNormals();
  hand.position.set(-.015,-.024,0);
  group.add(createGongfuCup(),surface.mesh,hand);
  parent.add(group);
  return {group,surface,liquor};
}

export function buildCarriedTea(parent:THREE.Object3D) {
  const cup=new THREE.Group();
  cup.name='visitor/tea';
  cup.visible=false;
  parent.add(cup);
  const celadon=new THREE.MeshStandardMaterial({color:0xbed0b9,roughness:.29,emissive:0x191712});
  const ceramic=new THREE.Mesh(kilnFinish(teaCupShell(),'ash'),celadon);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.0453,.00072,6,64),
    new THREE.MeshStandardMaterial({color:0xc49b56,roughness:.31,metalness:.57}));
  rim.rotation.x=Math.PI/2;
  rim.position.y=.057;
  const liquor=new THREE.MeshStandardMaterial({roughness:.19});
  const surface=teaFreeSurface(liquor);
  surface.mesh.name='visitor/infusion';
  const bowl=new THREE.Group();
  bowl.add(ceramic,surface.mesh,rim,teaGrip());
  cup.add(bowl);
  let small:ReturnType<typeof buildGongfuGrip>|undefined;
  const local=new THREE.Vector3(), face=new THREE.Euler(0,0,0,'YXZ');
  return (c:CarriedTea|undefined,camera:THREE.PerspectiveCamera,time:number) => {
    if (!c?.source) { cup.visible=false;return; }
    cup.visible=true;
    const f=1-c.sip/duration;
    const drink=c.sip>0?smooth(f/.34)*(1-smooth((f-.68)/.32)):0;
    const tip=drink*(c.porcelain ? .15+.665*(1-c.fill)+.21*(1-smooth(c.fill/.29)) : .34+.145*(3-c.cupsLeft));
    const fall=1-smooth(c.lift)+(c.cupsLeft===1 && c.sip>0?smooth((f-.76)/.24):0);
    // Bring the 50 mm cup closer without changing its scale or the near plane.
    const wrist=c.porcelain ? .09*Math.max(0,Math.sin(camera.rotation.x)) : 0;
    const depth=c.porcelain ? Math.max(camera.near+.095,.278-(.111-wrist)*drink) : .392-.192*drink;
    const halfView=c.porcelain ? Math.tan(camera.fov*Math.PI/360) : 0;
    const edge=c.porcelain ? Math.max(0,Math.min(.117,(depth-.037)*camera.aspect*halfView-.025)) : .176;
    const right=Math.min(edge,depth*camera.aspect*.324)*(1-.94*drink);
    const y=c.porcelain ? (-.69+.15*drink)*depth*halfView : -.21+.079*drink;
    local.set(right,y-.2*fall+Math.sin(time*2.7)*.002,-depth);
    cup.position.copy(local.applyQuaternion(camera.quaternion)).add(camera.position);
    // Looking around does not tip the liquid. Only the actual sip pitches the rim.
    face.set(tip,camera.rotation.y,0);
    cup.rotation.copy(face);
    bowl.visible=!c.porcelain;
    if (c.porcelain) {
      small??=buildGongfuGrip(cup);
      small.group.visible=true;
      small.liquor.color.setHex(c.colour);
      small.surface.update(c.fill,tip);
    } else {
      if (small) small.group.visible=false;
      celadon.color.setHex(c.source==='room'?0xede0c7:0xbed0b9);
      liquor.color.setHex(c.colour);
      surface.update(c.fill,tip);
    }
  };
}
