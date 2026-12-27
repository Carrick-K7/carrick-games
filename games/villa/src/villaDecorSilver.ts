import * as THREE from 'three';
import { VILLA_MIRROR_SITES } from './villaMirrorPlateLayout.js';
import type { VillaPosition } from './villaWorld.js';

type Glass = typeof panes[keyof typeof panes];
/** Inner edge of the actual silver, in metres. Use the plane of the face,
 * not the surveying eye in front of it. Keep the bevel out of the mask. */
const panes={
  master:  {z:VILLA_MIRROR_SITES.master.eye[2]-.025,   x:-22.3, y:5.38,n: 1,w:2.39, h:1.27,r:.095},
  bath:    {z:VILLA_MIRROR_SITES.bath.eye[2]+.0295,   x:13.7,  y:5.56,n:-1,w:1.44, h:1.34,r:.227},
  ensuite: {z:VILLA_MIRROR_SITES.ensuite.eye[2]-.047, x:-8,    y:5.56,n: 1,w:4.033,h:1.213,r:.051}
} as const;
function pane(site:string){
  if(site==='primary')return panes.master;
  if(site==='ensuite'||site==='linen')return panes.ensuite;
  if(site==='east-bath')return panes.bath;
}

/** Reject the back of the mirror, other storeys, and objects whose entire
 * bounding sphere projects outside the glass before issuing any draw call. */
export function silverInSight(face:Glass,eye:VillaPosition,p:VillaPosition,r:number){
  const a=(eye.z-face.z)*face.n,b=(p.z-face.z)*face.n;
  if(a<=.005||b<=0||a>9.6||eye.y<3.6||eye.y>7.09)return false;
  const t=a/(a+b);
  const edge=Math.max(.01,a+b-r);
  const inside=(u:number,v:number,w:number)=>Math.abs(u+(v-u)*t)<w/2+r*t*(1+(r+Math.abs(v-u))/edge);
  return inside(eye.x-face.x,p.x-face.x,face.w)&&inside(eye.y-face.y,p.y-face.y,face.h);
}

/** The room plate retains the static shell. The player can move a vase every
 * frame. Reflect only that piece's original triangles, with their existing
 * lighting and maps. Place depth just inside the bezel, so the tap, ledge and
 * anything between the observer and the pane still occlude the reflection.
 * No recursive world render, copy of the texture, or extra framebuffer. */
function silverMaterial(original:THREE.MeshStandardMaterial,glass:Glass){
  const mat=original.clone();
  mat.name=original.name+'/silver';
  mat.side=THREE.BackSide; // reflection reverses winding
  mat.color.multiply(new THREE.Color(.90,.94,.93));
  mat.customProgramCacheKey=()=> 'villa-collection-silver-v1';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.collectionPane={value:new THREE.Vector4(glass.x,glass.y,glass.z,glass.n)};
    shader.uniforms.collectionTrim={value:new THREE.Vector3(glass.w/2-.004,glass.h/2-.004,glass.r)};
    shader.vertexShader='uniform vec4 collectionPane; varying vec3 vSilverFoot;\n'+shader.vertexShader
      .replace('#include <defaultnormal_vertex>',`#include <defaultnormal_vertex>
        transformedNormal = -transformedNormal;`)
      .replace('#include <project_vertex>',`#include <project_vertex>
        vec3 replica = (modelMatrix * vec4(transformed,1.)).xyz;
        replica.z = 2.*collectionPane.z - replica.z;
        float source = (cameraPosition.z - collectionPane.z)*collectionPane.w;
        float dist = max(.0001,(cameraPosition.z - replica.z)*collectionPane.w);
        vSilverFoot = vec3((cameraPosition.xy-collectionPane.xy)*dist
                    + (replica.xy-cameraPosition.xy)*source,dist);
        vec3 foot = mix(cameraPosition, replica, (source-.003+.0002*min(8.,dist))/dist);
        vec4 depth = projectionMatrix * viewMatrix * vec4(foot,1.);
        gl_Position = projectionMatrix * viewMatrix * vec4(replica,1.);
        gl_Position.z = gl_Position.w * depth.z / max(.0001,depth.w);`);
    shader.fragmentShader='uniform vec3 collectionTrim; varying vec3 vSilverFoot;\n'+shader.fragmentShader
      .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
        vec2 frame = abs(vSilverFoot.xy / max(.0001,vSilverFoot.z)) - collectionTrim.xy + collectionTrim.z;
        if(length(max(frame,vec2(0.))) > collectionTrim.z) discard;`);
  };
  return mat;
}

export function decorSilver(parent:THREE.Group){
  type Proxy={face:Glass;mesh:THREE.Mesh;centre:THREE.Vector3;radius:number};
  const active:Proxy[]=[],pool=new Map<THREE.Mesh,Proxy>();
  return {
    reset(){for(const p of active)p.mesh.visible=false;active.length=0;},
    place(site:string,object:THREE.Group){
      const face=pane(site);
      if(!face)return;
      const source=object.children.find(o=>o instanceof THREE.Mesh&&o.material instanceof THREE.MeshStandardMaterial);
      if(!(source instanceof THREE.Mesh))return;
      let p=pool.get(source);
      if(!p){
        const mesh=new THREE.Mesh(source.geometry,silverMaterial(source.material,face));
        mesh.name='collection/silver/'+site;mesh.visible=false;mesh.frustumCulled=false;
        parent.add(mesh);
        if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();
        p={face,mesh,centre:new THREE.Vector3(),radius:mesh.geometry.boundingSphere!.radius};
        pool.set(source,p);
      }
      p.mesh.position.copy(object.position);p.mesh.rotation.copy(object.rotation);
      p.centre.copy(p.mesh.geometry.boundingSphere!.center).applyQuaternion(object.quaternion).add(object.position);
      active.push(p);
    },
    look(eye?:VillaPosition){
      for(const p of active)p.mesh.visible=!!eye&&silverInSight(p.face,eye,p.centre,p.radius);
    }
  };
}
