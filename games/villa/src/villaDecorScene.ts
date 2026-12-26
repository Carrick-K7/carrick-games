import * as THREE from 'three';
import { createDecorArt, DECOR_ART, type DecorArtId } from './villaDecorArt.js';
import { decorFootprint, selectedDecor, type VillaDecor } from './villaDecor.js';
import { decorSupport, decorWorldPoint, type DecorSupport } from './villaDecorLayout.js';
import { decorSilver } from './villaDecorSilver.js';
import type { VillaPosition } from './villaWorld.js';
import type { VillaView } from './villaScene.js';

const wall=(s:DecorSupport)=>s.mount==='wall';
const pt=(s:DecorSupport,u:number,v:number,h:number)=>
  wall(s)?decorWorldPoint(s,u,h,v):decorWorldPoint(s,u,v,h);

/** The viewing pose is independent of the walker. Shifting the eye never
 * changes their saved floor, seat or look direction. */
export function decorView(s:DecorSupport,width:number,height:number):VillaView{
  const eye=pt(s,s.eye[0],s.eye[2],s.eye[1]), target=pt(s,0,0,wall(s)?0:.135);
  const dx=eye.x-target.x,dz=eye.z-target.z,dy=target.y-eye.y;
  const distance=Math.hypot(dx,dz,dy), aspect=width/Math.max(1,height);
  const fieldW=(s.width+(wall(s)?.42:.36))/Math.max(.28,aspect);
  const fieldH=(wall(s)?2.28:Math.max(.72,.64+s.span*.6))*(height<460?1.36:1);
  const tangent=Math.max(fieldW,fieldH)/(2*distance);
  const floor=Math.floor(s.y/3.6)*3.6;
  return {x:eye.x,y:floor,z:eye.z,eyeHeight:eye.y-floor,yaw:Math.atan2(dx,dz),
    pitch:Math.atan2(dy,Math.hypot(dx,dz))+.054*Math.atan(tangent),
    fov:THREE.MathUtils.clamp(2*Math.atan(tangent)*180/Math.PI,32,108)};
}

function sightline(s:DecorSupport,width:number,height:number,x:number,y:number){
  const pose=decorView(s,width,height), slope=Math.tan(pose.fov!*Math.PI/360);
  const dir=new THREE.Vector3((x*2-width)/height*slope,(1-y*2/height)*slope,-1);
  dir.applyEuler(new THREE.Euler(pose.pitch,pose.yaw,0,'YXZ'));
  const origin=new THREE.Vector3(pose.x,pose.y+pose.eyeHeight!,pose.z);
  return {origin,dir,pose,slope};
}

/** Test the piece's oriented envelope so that a thin stem, the inside of a
 * bronze loop or the glass in front of a print is also easy to grab on a phone.
 * Anchor the gesture at its foot. Even above the horizon the foot is visible. */
export function pickDecor(d:VillaDecor,width:number,height:number,x:number,y:number){
  if(!d.edit)return;
  const s=decorSupport(d.edit.site)!;
  const {origin,dir,pose,slope}=sightline(s,width,height,x,y);
  const ray=new THREE.Ray(),box=new THREE.Box3(),hit=new THREE.Vector3();
  const right=new THREE.Vector3(0,1,0);
  let best=Infinity,result:{index:number;dx:number;dy:number}|undefined;
  d.items.forEach((p,index)=>{
    if(p.site!==s.id)return;
    const art=DECOR_ART.find(a=>a.id===p.art)!;
    const at=decorWorldPoint(s,p.u,p.v,.0007);
    const base=new THREE.Vector3(at.x,at.y,at.z);
    const angle=-s.yaw+p.turn*Math.PI/180;
    ray.origin.copy(origin).sub(base).applyAxisAngle(right,angle);
    ray.direction.copy(dir).applyAxisAngle(right,angle).normalize();
    const y0=wall(s)?-art.height/2:0,z0=wall(s)?0:-art.depth/2;
    box.min.set(-art.width/2,y0,z0);box.max.set(art.width/2,y0+art.height,z0+art.depth);
    if(!ray.intersectBox(box,hit))return;
    const distance=hit.distanceTo(ray.origin);
    if(distance>=best)return;
    best=distance;
    const foot=decorWorldPoint(s,p.u,p.v);
    const v=new THREE.Vector3(foot.x,foot.y,foot.z).sub(origin);
    v.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.pitch,pose.yaw,0,'YXZ')).invert());
    const scale=-height/(2*v.z*slope);
    result={index,dx:width/2+v.x*scale-x,dy:height/2-v.y*scale-y};
  });
  return result;
}

/** Inverse perspective of the actual canvas in CSS pixels. */
export function decorPointAt(s:DecorSupport,width:number,height:number,x:number,y:number,offset=0){
  const {origin,dir}=sightline(s,width,height,x,y);
  const u=new THREE.Vector3(Math.cos(s.yaw),0,-Math.sin(s.yaw)),front=new THREE.Vector3(-u.z,0,u.x);
  const vertical=new THREE.Vector3(0,1,0), normal=wall(s)?front:vertical;
  const ray=origin.sub(new THREE.Vector3(s.x,s.y,s.z));
  const denom=normal.dot(dir);
  if(denom>=-.005)return;
  const d=(offset-normal.dot(ray))/denom;
  if(!(d>0&&d<12))return;
  ray.addScaledVector(dir,d);
  return {u:ray.dot(u),v:ray.dot(wall(s)?vertical:front)};
}

function outline(parent:THREE.Group,colour:number){
  const buffer=new THREE.BufferAttribute(new Float32Array(16*3),3);
  buffer.setUsage(THREE.DynamicDrawUsage);
  const g=new THREE.BufferGeometry();g.setAttribute('position',buffer);
  const marker=new THREE.LineSegments(g,new THREE.LineBasicMaterial({
    color:colour,transparent:true,opacity:.96,depthWrite:false,toneMapped:false
  }));
  marker.name='collection/inlay';marker.visible=false;
  marker.frustumCulled=false;parent.add(marker);
  return (s?:DecorSupport,u=0,v=0,w=0,h=0,offset=0)=>{
    marker.visible=!!s;
    if(!s)return;
    let i=0;
    const length=Math.min(.09,w*.195,h*.195);
    for(const a of [1,-1])for(const b of [1,-1]){
      const x=u+a*w/2,y=v+b*h/2;
      for(const [l,m] of [[x-a*length,y],[x,y],[x,y],[x,y-b*length]]){
        const p=decorWorldPoint(s,l,m,offset);
        buffer.setXYZ(i++,p.x,p.y,p.z);
      }
    }
    buffer.needsUpdate=true;
  };
}

/** Only create a texture when the corresponding collectible first appears.
 * Idle clones stay in the scene, hidden, so the normal scene disposer owns
 * every shared buffer, map and material even after the last item is returned. */
export function createVillaDecorScene(scene:THREE.Scene,wire:(mat:THREE.Material)=>void){
  const layer=new THREE.Group();layer.name='villa/collection';scene.add(layer);
  const pieces=new Map<DecorArtId,THREE.Group[]>();
  const surface=outline(layer,0xfbe2ae),item=outline(layer,0xfffcf6);
  let previous:VillaDecor|undefined,last=-1,lastFocus='';
  const silver=decorSilver(layer);
  return (d?:VillaDecor,eye?:VillaPosition)=>{
    if(previous===d&&last===(d?.revision??-1)){silver.look(eye);return false;}
    silver.reset();
    previous=d;last=d?.revision??-1;
    for(const pool of pieces.values())for(const m of pool)m.visible=false;
    surface();item();
    if(!d)return true;
    for(const p of d.items){
      const s=decorSupport(p.site)!;
      let pool=pieces.get(p.art);
      if(!pool){
        const model=createDecorArt(p.art);
        model.traverse(obj=>{
          if(obj instanceof THREE.Mesh)for(const mat of Array.isArray(obj.material)?obj.material:[obj.material])wire(mat);
        });
        pool=[model];pieces.set(p.art,pool);
        model.visible=false;layer.add(model);
      }
      let copy=pool.find(m=>!m.visible&&m.userData.site===p.site)??pool.find(m=>!m.visible&&!m.userData.site);
      if(!copy){copy=pool[0].clone();pool.push(copy);layer.add(copy);}
      const pos=decorWorldPoint(s,p.u,p.v,.0007);
      copy.position.set(pos.x,pos.y,pos.z);
      copy.rotation.set(0,s.yaw-p.turn*Math.PI/180,0);
      copy.userData.site=p.site;
      copy.visible=true;
      silver.place(p.site,copy);
    }
    silver.look(eye);
    if(!d.edit){lastFocus='';return true;}
    const s=decorSupport(d.edit.site)!, target=selectedDecor(d);
    const focus=s.id+'/'+d.edit.index+'/'+d.items.length+'/'+(target?.art??'');
    const focusChanged=focus!==lastFocus;lastFocus=focus;
    surface(s,0,0,s.width,s.span,.003);
    if(target){
      const b=decorFootprint(s,target.art,target.turn)!;
      item(s,target.u,target.v,b.w+.003,b.h+.003,wall(s)?.049:.004);
    }
    return focusChanged; // avoid a full shadow pass for every drag event
  };
}
