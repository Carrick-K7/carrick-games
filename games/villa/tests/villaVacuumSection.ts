import * as THREE from 'three';

type P={x:number;z:number};
type Cut=[number,number,number,number];
const bucket=(x:number,z:number)=>Math.floor(x)*128+Math.floor(z)+64;
const distance=(x:number,z:number,a:number,b:number,c:number,d:number)=>{
  const dx=c-a,dz=d-b,t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
  return (x-a-dx*t)**2+(z-b-dz*t)**2;
};
const area=(ax:number,az:number,bx:number,bz:number,cx:number,cz:number)=>(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
/** An independent continuous *mesh* witness, not the production raster/route or reported
 * state. Intersect world triangles with inspection planes through the bumper. Compare each
 * actual travelled centre segment to the cut segments at round-body radius. */
export function vacuumMeshWitness(roots:THREE.Object3D[],level:number){
  const bins=new Map<number,Cut[]>(),owners=new Map<Cut,string>();let count=0;
  const plane=new THREE.Plane(new THREE.Vector3(0,1,0),-level),corners=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],line=new THREE.Line3(),hit=new THREE.Vector3();
  const cut=(mesh:THREE.Mesh)=>{
    const g=mesh.geometry,ix=g.index,p=g.getAttribute('position'),m=mesh.matrixWorld.elements,points: number[]=[];
    for(let i=0;i<(ix?.count??p.count);i+=3){
      const a=ix?ix.getX(i):i,b=ix?ix.getX(i+1):i+1,c=ix?ix.getX(i+2):i+2;
      const height=(j:number)=>m[1]*p.getX(j)+m[5]*p.getY(j)+m[9]*p.getZ(j)+m[13];
      const u=height(a),v=height(b),w=height(c);if(Math.min(u,v,w)>level||Math.max(u,v,w)<level)continue;
      corners[0].fromBufferAttribute(p,a).applyMatrix4(mesh.matrixWorld);corners[1].fromBufferAttribute(p,b).applyMatrix4(mesh.matrixWorld);corners[2].fromBufferAttribute(p,c).applyMatrix4(mesh.matrixWorld);
      points.length=0;for(let j=0;j<3;j++){line.set(corners[j],corners[(j+1)%3]);if(plane.intersectLine(line,hit))points.push(hit.x,hit.z);}
      if(points.length<4)continue;
      const seg:Cut=[points[0],points[1],points[2],points[3]];owners.set(seg,mesh.name);
      for(let x=Math.floor(Math.min(seg[0],seg[2])-.25);x<=Math.floor(Math.max(seg[0],seg[2])+.25);x++)for(let z=Math.floor(Math.min(seg[1],seg[3])-.25);z<=Math.floor(Math.max(seg[1],seg[3])+.25);z++){
        const k=bucket(x,z);if(!bins.has(k))bins.set(k,[]);bins.get(k)!.push(seg);
      }count++;
    }
  };
  for(const root of roots){root.updateWorldMatrix(true,true);root.traverse(obj=>{const mesh=obj as THREE.Mesh;if(mesh.isMesh && obj.userData.effect!=='steam')cut(mesh);});}
  return {count,clear(a:P,b:P,r:number){
    const rr=r*r,check=(x:number,z:number)=>{
      for(const cut of bins.get(bucket(x,z))??[]){const [ax,az,bx,bz]=cut;
        if(Math.max(a.x,b.x)+r<Math.min(ax,bx)||Math.min(a.x,b.x)-r>Math.max(ax,bx)||Math.max(a.z,b.z)+r<Math.min(az,bz)||Math.min(a.z,b.z)-r>Math.max(az,bz))continue;
        if(area(a.x,a.z,b.x,b.z,ax,az)*area(a.x,a.z,b.x,b.z,bx,bz)<0 && area(ax,az,bx,bz,a.x,a.z)*area(ax,az,bx,bz,b.x,b.z)<0)return false;
        if(Math.min(distance(a.x,a.z,ax,az,bx,bz),distance(b.x,b.z,ax,az,bx,bz),distance(ax,az,a.x,a.z,b.x,b.z),distance(bx,bz,a.x,a.z,b.x,b.z))<rr)throw Error(`actual ${owners.get(cut)} at ${level}: ${JSON.stringify(cut)} vs ${JSON.stringify([a,b])}`);
      }return true;
    };
    return check(a.x,a.z)&&check(b.x,b.z);
  }};
}

/** Real vertical support hits on the installed dock/toe/buttons/tread ridges.
 * Retain only low triangles at the tray, not the station head above the bay. */
export function vacuumRampWitness(stock:THREE.Object3D[]){
  type Sample=[number,number,number,number,number,number,number,number,number,number];
  const bins=new Map<number,Sample[]>(),key=(x:number,z:number)=>Math.floor(25*x)*512+Math.floor(25*z);
  for(const o of stock){const g=(o as THREE.Mesh).geometry,ix=g.index,p=g.getAttribute('position');
    for(let k=0;k<(ix?.count??p.count);k+=3){
      const i=ix?ix.getX(k):k,ax=p.getX(i),ay=p.getY(i),az=p.getZ(i);if(ax<4.19||ax>4.72||ay<0||ay>.10||az<-8.06||az>-7.13)continue;
      const j=ix?ix.getX(k+1):k+1,l=ix?ix.getX(k+2):k+2,bx=p.getX(j),by=p.getY(j),bz=p.getZ(j),cx=p.getX(l),cy=p.getY(l),cz=p.getZ(l);
      if(by>.10||cy>.10)continue;const d=area(ax,az,bx,bz,cx,cz);if(Math.abs(d)<1e-14)continue;
      const tri:Sample=[ax,az,ay,bx,bz,by,cx,cz,cy,d];
      for(let x=Math.floor(Math.min(ax,bx,cx)*25);x<=Math.floor(Math.max(ax,bx,cx)*25);x++)for(let z=Math.floor(Math.min(az,bz,cz)*25);z<=Math.floor(Math.max(az,bz,cz)*25);z++){const bin=x*512+z;if(!bins.has(bin))bins.set(bin,[]);bins.get(bin)!.push(tri);}
    }
  }
  return (x:number,z:number)=>{let y=0;for(const [ax,az,ay,bx,bz,by,cx,cz,cy,d] of bins.get(key(x,z))??[]){
    const t=area(ax,az,x,z,cx,cz)/d,u=area(ax,az,bx,bz,x,z)/d;if(t>=-1e-6&&u>=-1e-6&&t+u<=1.000001)y=Math.max(y,ay+t*(by-ay)+u*(cy-ay));
  }return y;};
}
