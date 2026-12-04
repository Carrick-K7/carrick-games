import * as THREE from 'three';
import { TEA_DROP_M3, TEA_GAIWAN_OUTLET, TEA_GRAVITY, teaDropGrowth, teaDropTime, teaFlux, type TeaPulse } from './villaTeaLiquorPhysics.js';
import { CUP_SIDES } from './villaTeaWare.js';
import { teaBuffer } from './villaTeaLiquorSurface.js';

const sides=12, stations=18, latitudes=7;
const cos=Array.from({length:sides},(_,j)=>Math.cos(2*Math.PI*j/sides)), sin=Array.from({length:sides},(_,j)=>Math.sin(2*Math.PI*j/sides));
const facet=Math.tan(Math.PI/CUP_SIDES), maxRings=3+stations+1+3*(latitudes+1);
/** One forward draw for the wet lip, the connected jet and up to three
 * detached pearls. A ring represents a parcel emitted t−age seconds ago, not
 * a cosmetic radius sampled at the current flow everywhere at once. */
export function teaLiquorJet(root: THREE.Object3D, bowl: THREE.Object3D, material: THREE.MeshStandardMaterial) {
  const g=new THREE.BufferGeometry(), p=teaBuffer(new Float32Array(maxRings*sides*3),3), n=teaBuffer(new Float32Array(maxRings*sides*3),3);
  const depth=teaBuffer(new Float32Array(maxRings*sides),1), ix=teaBuffer(new Uint16Array(maxRings*sides*6),1);
  g.setAttribute('position',p.attr);g.setAttribute('normal',n.attr);g.setAttribute('teaDepth',depth.attr);g.setIndex(ix.attr);g.setDrawRange(0,0);
  g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),.55);
  const mesh=new THREE.Mesh(g,material);mesh.name='tea-room/stream';mesh.visible=false;mesh.renderOrder=2;root.add(mesh);
  let rings=0,count=0,previous=-1;
  function connect(){
    const start=rings++*sides;
    if(previous>=0)for(let j=0;j<sides;j++){
      const a=previous+j,b=previous+(j+1)%sides,c=start+j,d=start+(j+1)%sides;
      ix.array[count++]=a;ix.array[count++]=b;ix.array[count++]=d;ix.array[count++]=a;ix.array[count++]=d;ix.array[count++]=c;
    }
    previous=start;return start;
  }
  const v=new THREE.Vector3(),normal=new THREE.Vector3(),rollNormal=new THREE.Vector3();
  function update(pulse: TeaPulse|undefined, t: number, tip: THREE.Vector3, x: number, z: number, flight: number, down: number, fromBowl: boolean) {
    if(!pulse || flight<=0 || t<=pulse.bead || t>=pulse.last+flight){
      if(mesh.visible){mesh.visible=false;g.setDrawRange(0,0);}return;
    }
    mesh.position.copy(tip);rings=count=0;previous=-1;
    const dx=x-tip.x,dz=z-tip.z,d=Math.hypot(dx,dz),ux=d>1e-6?dz/d:1,uz=d>1e-6?-dx/d:0;
    const hx=-uz,hz=ux,horizontal=d/flight, age0=Math.max(0,t-pulse.cut),age1=Math.min(flight,t-pulse.start);
    // At (.0462,.0562) the upper bevel meets the outer roll. The bisector
    // of those two outward normals is a supporting plane of the real glaze.
    if(fromBowl)rollNormal.set(0,.5,Math.sqrt(.75)).applyQuaternion(bowl.quaternion);
    if(age1>age0){
      if(fromBowl && age0===0 && teaFlux(pulse,t)>0){
        // A wet, lenticular sheet rides the inside, crown, and outside roll.
        // Correct its breadth for the REAL faceted rim, rather than burying a
        // tube straight through the glaze. The lid is held back at this slot.
        const speed0=Math.hypot(horizontal,down), r=Math.sqrt(teaFlux(pulse,t)/(Math.PI*speed0));
        const width=Math.min(.014,2.32*r), halfHeight=Math.min(.003,r*r/width), scale=bowl.scale.x;
        for(let k=0;k<3;k++){
          const rr=k===0?.0417:k===1?.0431:.0447, yy=k===0?.0558:k===1?.0574:.0575, base=connect();
          for(let j=0;j<sides;j++){
            const xx=width*cos[j]/scale;
            v.set(xx,yy-TEA_GAIWAN_OUTLET.y+(.00009+halfHeight*(1+sin[j]))/scale,rr-TEA_GAIWAN_OUTLET.z-Math.abs(xx)*facet).multiplyScalar(scale).applyQuaternion(bowl.quaternion);
            p.attr.setXYZ(base+j,v.x,v.y,v.z);
            normal.set(halfHeight*cos[j],width*sin[j],0).normalize().applyQuaternion(bowl.quaternion);n.attr.setXYZ(base+j,normal.x,normal.y,normal.z);depth.array[base+j]=2*halfHeight;
          }
        }
      }
      for(let i=0;i<=stations;i++){
        const age=age0+(age1-age0)*i/stations, emission=t-age, vy=down+TEA_GRAVITY*age, speed=Math.hypot(horizontal,vy), base=connect();
        const r=Math.sqrt(teaFlux(pulse,emission)/(Math.PI*speed)); // A·v=Q as gravity stretches the jet
        // Sub-millimetre capillary ovalisation carries the window streak
        // downstream; the centreline and the cross-sectional area stay put.
        const oval=.045*(1-Math.exp(-age/.012))*Math.sin(2*Math.PI*(2.4*emission-11*age));
        const flatten=(fromBowl ? 1+1.28*Math.exp(-age/.010) : 1+.12*Math.exp(-age/.022))*(1+oval);
        const width=Math.min(fromBowl?.014:.013,r*flatten), thick=width>1e-8?Math.min(fromBowl&&age===0?.003:.013,r*r/width):0;
        const f=age/flight, ortho=vy/speed, vx=hx*ortho,ny=horizontal/speed,vz=hz*ortho;
        let cx=dx*f,cy=-down*age-.5*TEA_GRAVITY*age*age,cz=dz*f;
        if(fromBowl && age<.025){
          // The tip is a ceramic contact point, NOT the centre of a hole.
          // Seat the bottom of this elliptical film on the plane; as soon as
          // the falling section clears it, the original parabola is untouched.
          const wr=(rollNormal.x*ux+rollNormal.z*uz)*width, hr=(rollNormal.x*vx+rollNormal.y*ny+rollNormal.z*vz)*thick;
          const support=Math.hypot(wr,hr),dist=cx*rollNormal.x+cy*rollNormal.y+cz*rollNormal.z;
          if(support>dist && support>1e-10){
            const k=(support-dist)/(support*support),along=width*wr*k,across=thick*hr*k;
            cx+=ux*along+vx*across;cy+=ny*across;cz+=uz*along+vz*across;
          }
        }
        for(let j=0;j<sides;j++){
          const C=cos[j],S=sin[j];
          p.attr.setXYZ(base+j,cx+ux*C*width+vx*S*thick,cy+ny*S*thick,cz+uz*C*width+vz*S*thick);
          const nc=C*Math.max(thick,1e-8),ns=S*Math.max(width,1e-8),inv=1/Math.hypot(nc,ns);
          n.attr.setXYZ(base+j,(ux*nc+hx*ortho*ns)*inv,horizontal/speed*ns*inv,(uz*nc+hz*ortho*ns)*inv); depth.array[base+j]=1.5*r;
        }
      }
    }
    for(let k=0;k<3;k++){
      const released=teaDropTime(pulse,k),age=Math.max(0,t-released),growth=teaDropGrowth(pulse,t,k);
      if(growth<=0 || age>=flight)continue;
      const r=Math.cbrt(3*TEA_DROP_M3[k]*growth/(4*Math.PI)),f=age/flight, stretch=1.12+.32*(1-f);
      const rx=r/Math.sqrt(stretch),ry=r*stretch,cy=-down*age-.5*TEA_GRAVITY*age*age-ry*(1-f);
      previous=-1; // same draw, no triangles bridging the clear air between pearls
      for(let i=0;i<=latitudes;i++){
        const a=i*Math.PI/latitudes, cs=Math.cos(a),sn=Math.sin(a),base=connect();
        for(let j=0;j<sides;j++){
          p.attr.setXYZ(base+j,dx*f+rx*sn*cos[j],cy+ry*cs,dz*f+rx*sn*sin[j]);
          const nn=sn/rx,ny=cs/ry,inv=1/Math.hypot(nn,ny);
          n.attr.setXYZ(base+j,nn*cos[j]*inv,ny*inv,nn*sin[j]*inv);depth.array[base+j]=2*r;
        }
      }
    }
    if(count){mesh.visible=true;g.setDrawRange(0,count);p.upload(rings*sides);n.upload(rings*sides);depth.upload(rings*sides);ix.upload(count);}
  }
  return {mesh,update};
}
