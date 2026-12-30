import * as THREE from 'three';

// The liquid is extruded between the heel and the free surface. Its
// flanks follow exactly the same softly squared section as the bottle.
export const scentDie={rx:.0344,rz:.0204,exponent:.566,bottom:.0115,top:.0618};
export type FlaconPart='bottle'|'scent'|'stopper';

/** Keep part identity separate from tint and opacity. Local metres are
 * saved before fitting the assembly to its fixed, axis-aligned station. */
export function traceFlacon(g:THREE.BufferGeometry,part:FlaconPart,inner:number){
  const p=g.getAttribute('position'),v=new THREE.BufferAttribute(new Float32Array(p.count*4),4);
  for(let i=0;i<p.count;i++)v.setXYZW(i,p.getX(i),p.getY(i),p.getZ(i),
    part==='scent'?2:part==='stopper'?3:i>=inner?0:1);
  g.setAttribute('flacon',v);
}

// The visible inside of a hollow vessel is behind the contents. Three
// sorts meshes but not triangles in one draw. Keep the inner wall first,
// followed by liquid, outer polish (including the lip), then the stopper.
export function layerFlacon(g:THREE.BufferGeometry){
  const ix=g.index!,attr=g.getAttribute('flacon'),layers:number[][]=[[],[],[],[]];
  for(let i=0;i<ix.count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    const id=Math.max(attr.getW(a),attr.getW(b),attr.getW(c));
    layers[[0,2,1,3][id]].push(a,b,c);
  }
  let offset=0;
  for(const indices of layers){
    if(!indices.length)throw Error('Incomplete flacon');
    ix.array.set(indices,offset);offset+=indices.length;
  }
  ix.needsUpdate=true;
}

// A ray exits the intersection of a set of half spaces at the first
// forward plane. Opposite facets have opposite normals and the same
// support radius. Bake those constants once, with no marching or LUT.
function facets(n:number){
  const {rx,rz,exponent}=scentDie;
  const signed=(x:number)=>Math.sign(x)*Math.abs(x)**exponent;
  const point=(i:number)=>{
    const a=i*Math.PI*2/n;
    return new THREE.Vector2(rx*signed(Math.cos(a)),rz*signed(Math.sin(a)));
  };
  return Array.from({length:n/2},(_,i)=>{
    const p=point(i),q=point(i+1);
    const normal=new THREE.Vector2(q.y-p.y,p.x-q.x).normalize();
    const vec=[normal.x,normal.y,p.dot(normal)].map(v=>v.toFixed(9)).join(',');
    return 'chord = min(chord, villaExit(vec3('+vec+'),localP.xz,inside.xz));';
  }).join('\n');
}

// Above the ferrule, each bevel has its own two oval sections. The
// 8-sided die is a subset of the 24-sided cut. Both keep the same
// optical boundary, including the narrow flat on top.
export const crown={
  sides:24,exponent:.799,
  bands:[[.011,.114,.010],[.023,.118,.014],[.026,.126,.016],
    [.026,.139,.016],[.019,.145,.012],[.008,.146,.007]]
} as const;

export function crownSupports(){
  const {bands,sides,exponent}=crown;
  const sp=(v:number)=>Math.sign(v)*Math.abs(v)**exponent;
  const rails=bands.map(([x,y,z])=>Array.from({length:sides},(_,i)=>{
    const a=2*Math.PI*i/sides;
    return new THREE.Vector3(x*sp(Math.cos(a)),y,z*sp(Math.sin(a)));
  }));
  const vertices=rails.flat(),planes:THREE.Vector4[]=[];
  for(let i=0;i<sides/2;i++)for(let j=1;j<rails.length;j++){
    // The four corners need not lie on one plane. Use the mid-edge
    // tangents, then support *all* vertices so a ray starts inside.
    const a=rails[j-1][i],b=rails[j-1][i+1],c=rails[j][i],d=rails[j][i+1];
    const across=b.clone().sub(a).add(d).sub(c);
    const up=c.clone().sub(a).add(d).sub(b);
    const n=up.cross(across).normalize();
    const depth=Math.max(...vertices.map(p=>p.dot(n)));
    planes.push(new THREE.Vector4(n.x,n.y,n.z,depth));
  }
  return planes;
}

function crystalCut(){
  const planes=crownSupports();
  return 'const int nCuts='+planes.length+';\nconst vec4 cuts[nCuts]=vec4[nCuts](\n'+
    planes.map(p=>'vec4('+p.toArray().map(x=>x.toFixed(9)).join(',')+')').join(',\n')+');';
}

export function cutCrystal(){
  const m=new THREE.MeshStandardMaterial({name:'Vanity/cut crystal',roughness:.096,metalness:0,
    flatShading:true,vertexColors:true,transparent:true,depthWrite:false});
  m.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 flacon; varying vec4 vFlacon;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vFlacon=flacon;');
    shader.fragmentShader=`
      varying vec4 vFlacon;
      // Half-space intersection in local metres. Keep the normal at
      // the earliest outward crossing, including top and lower facets.
      void cutPlane(vec3 p,vec3 d,vec3 n,float bound,inout vec4 hit){
        float speed=dot(n,d);
        if(speed>.00001){
          float t=(bound-dot(n,p))/speed;
          if(t>.000001 && t<hit.w)hit=vec4(normalize(n),t);
        }
      }
      vec4 cutExit(vec3 p,vec3 d){
        ${crystalCut()}
        vec4 hit=vec4(0.,-1.,0.,1.);
        cutPlane(p,d,vec3(0.,1.,0.),${crown.bands[crown.bands.length-1][1]},hit);
        cutPlane(p,d,vec3(0.,-1.,0.),-${crown.bands[0][1]},hit);
        for(int i=0;i<nCuts;i++){
          vec4 face=cuts[i];
          cutPlane(p,d,face.xyz,face.w,hit);
          cutPlane(p,d,face.xyz*vec3(-1.,1.,-1.),face.w,hit);
        }
        return hit;
      }
      float villaExit(vec3 plane, vec2 p, vec2 d){
        float speed=dot(d,plane.xy);
        return (plane.z-sign(speed)*dot(p,plane.xy))/max(abs(speed),.00001);
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 localP=vFlacon.xyz;
      vec3 look=normalize(vViewPosition);
      float facing=clamp(dot(look,normal),0.0,1.0);
      float fresnel=.0426+.9574*pow(1.0-facing,5.0);
      vec3 irradianceBottle=min(totalDiffuse/max(diffuseColor.rgb,vec3(.009)),vec3(1.6));
      if(vFlacon.w>1.5 && vFlacon.w<2.5){
        // Net air to scent refraction. The near-parallel faces of the
        // clear glass offset the ray slightly but preserve its direction.
        vec3 inside=transformDirectionByInverseViewMatrix(refract(-look,normal,1.0/1.38),viewMatrix);
        float limitY=inside.y>0.0 ? ${scentDie.top}-localP.y : localP.y-${scentDie.bottom};
        float chord=min(.105,limitY/max(.00001,abs(inside.y)));
        ${facets(32)}
        float thickness=clamp(chord/${2*scentDie.rz},.0,2.5);
        vec3 amber=exp(log(max(diffuseColor.rgb,vec3(.008)))*max(.17,thickness));
        outgoingLight=irradianceBottle*amber*.79+totalSpecular*.62;
        diffuseColor.a=clamp(.22+(1.0-exp(-1.82*thickness))*.79+.12*fresnel,.2,.94);
      }else{
        float stopper=step(2.5,vFlacon.w);
        float heel=1.0-smoothstep(.003,.018,localP.y);
        float polish=smoothstep(.08,.76,1.0-facing);
        float mass=clamp(.56*polish+.56*heel+.38*stopper,0.0,1.0);
        float cover=clamp(.053+.37*mass+.69*fresnel,.04,.94);
        vec3 returnLight=diffuseColor.rgb*mix(vec3(.28,.39,.42),vec3(.49,.43,.32),stopper);
        outgoingLight=irradianceBottle*returnLight+totalSpecular*(.82/max(cover,.095));
        diffuseColor.a=cover;
        if(stopper>.5 && localP.y>.114){
          // A 1.52 IOR glass crown sees the same projected room as
          // its metal collar. Preserve nearby objects through parallel
          // planes. The crown's bevels can return the room from above.
          vec3 into=transformDirectionByInverseViewMatrix(refract(-look,normal,1./1.52),viewMatrix);
          vec4 exitFace=cutExit(localP,into);
          vec3 through=refract(into,-exitFace.xyz,1.52);
          float total=1.-step(.1,dot(through,through));
          vec3 ray=through;
          vec3 travel=into*min(exitFace.w,.06);
          if(total>.5){
            vec3 bounce=reflect(into,exitFace.xyz);
            vec4 nextHit=cutExit(localP+travel,bounce);
            travel+=bounce*min(nextHit.w,.06);
            vec3 outAgain=refract(bounce,-nextHit.xyz,1.52);
            ray=dot(outAgain,outAgain)>.1 ? outAgain : reflect(bounce,nextHit.xyz);
          }
          vec3 incident=transformDirectionByInverseViewMatrix(-look,viewMatrix);
          float change=smoothstep(.004,.50,1.-dot(incident,ray));
          vec3 fallback=irradianceBottle*mix(vec3(.19,.22,.24),vec3(.91,.86,.74),.5+.5*ray.y);
          vec3 field=fallback;
          #ifdef VILLA_ROOM_FIELD
            field=villaReflectedRoom(fallback,vEstateSun+travel,ray,.067);
          #endif
          float turn=max(change,total);
          float path=clamp(exitFace.w/.041,0.,1.);
          vec3 filterGlass=exp(-path*vec3(.129,.071,.063));
          float weight=clamp(.28+.51*turn+.36*fresnel,.28,.95);
          vec3 room=mix(fallback,field,.59+.23*turn);
          outgoingLight=room*filterGlass+totalSpecular/max(weight,.1);
          diffuseColor.a=weight;
        }
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>'villa-vanity-flacon-polish-v3';
  return m;
}
