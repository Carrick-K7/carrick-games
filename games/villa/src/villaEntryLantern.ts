import { installSurfaceFinish } from './villaSurfaceBounds.js';
import * as THREE from 'three';
import { millSection, turnSection, type Section } from './villaArchitecturalStock.js';
import { VillaModelBuilder } from './villaModel.js';
import { VILLA_SOUTH_WALL } from './villaEstateLayout.js';

// Pair centred about the canopy (which also covers the edge of the screen),
// clear of the seven folded fins, the timber door and both glazing beds.
const stations=[-3.455,2.515] as const;
const y=1.61,z=VILLA_SOUTH_WALL.inner+.136;
export type VillaEntryGlass={opal:THREE.MeshStandardMaterial, flux:THREE.IUniform<THREE.Color>};

function ribbedOpal(){
  const n=224,g=new THREE.CylinderGeometry(1,1,.726,n,1,true);
  const p=g.getAttribute('position'), normal=g.getAttribute('normal');
  // 28 moulded reeds, the core ends inside the upper and lower ferrules.
  for(let i=0;i<p.count;i++){
    const a=i%(n+1)*2*Math.PI/n, k=a*28;
    const r=.037+.0016*Math.cos(k),dr=-28*.0016*Math.sin(k);
    const nx=r*Math.sin(a)-dr*Math.cos(a),nz=r*Math.cos(a)+dr*Math.sin(a);
    const l=Math.hypot(nx,nz);
    p.setXYZ(i,r*Math.sin(a),p.getY(i),r*Math.cos(a));
    normal.setXYZ(i,nx/l,0,nz/l);
  }
  return g;
}

const cheek:Section=[[-.047,-.002],[.047,-.002],[.047,.008],[.043,.013],
  [.038,.014],[.038,.019],[.034,.022],[-.034,.022],[-.038,.019],
  [-.038,.014],[-.043,.013],[-.047,.008]];
const collar:Section=[[.036,0],[.043,0],[.045,.002],[.045,.006],[.042,.009],
  [.042,.013],[.044,.014],[.044,.017],[.042,.019],[.042,.046],
  [.040,.05],[.034,.053],[.019,.054],[.018,.057],[.010,.061],
  [.004,.061],[.004,.045],[.036,.041],[.036,0]];

export function fitVillaLanterns(b:VillaModelBuilder,metal:THREE.MeshStandardMaterial,
  optics:VillaEntryGlass,stone:THREE.MeshStandardMaterial){
  for(const x of stations)b.at(x,y,z,0,()=>{
    b.geometry(millSection('y',.794,cheek),metal);
    b.geometry(ribbedOpal(),optics.opal,[0,0,.103]);
    for(const side of [-1,1]){
      const h=side*.352;
      b.geometry(turnSection(collar,56),metal,[0,h,.103],[side===1?0:Math.PI,0,0]);
      b.box(0,h+side*.031,.043,.036,.026,.061,metal,.0045);
      b.cylinder(0,h+side*.051,.103,.006,.006,.017,metal,[0,0,0],20);
      for(const dx of [-.028,.028])
        b.cylinder(dx,side*.367,.023,.0036,.0036,.004,metal,[Math.PI/2,0,0],16);
    }
    for(const dx of [-.0415,.0415])b.cylinder(dx,0,.103,.002,.002,.711,metal,[0,0,0],12);
  });
  // The same sensor drives the flat canopy lens. Only the upright tubes
  // scatter through reeds. Leave a distinct contact line inside each ferrule.
  const glass=optics.opal, base=glass.onBeforeCompile.bind(glass),glassProgram=glass.customProgramCacheKey();
  installSurfaceFinish(glass, (shader,renderer)=>{
    base(shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 reedPoint=cameraPosition-vViewPosition*mat3(viewMatrix);
      if(reedPoint.y<2.15){
        vec2 dx=reedPoint.xz-vec2(reedPoint.x<0.?${stations[0]}:${stations[1]},${(z+.103).toFixed(4)});
        float turn=atan(dx.x,dx.y);
        float detail=1.-smoothstep(.08,.28,fwidth(turn));
        float profile=.5+.5*detail*cos(28.*turn);
        float endFade=1.-.62*smoothstep(.300,.357,abs(reedPoint.y-${y}));
        float eye=max(.0,dot(normal,normalize(vViewPosition)));
        totalEmissiveRadiance*=endFade*(.28+.41*profile)*(.49+.51*eye);
      }`);
  });
  glass.customProgramCacheKey=()=>glassProgram+'|porch-opal';
  // Integrate the finite height of the wall light over the nearest face.
  // Only the stone next to it gets this short-range contribution. The
  // original entry point light continues to illuminate the walk.
  const old=stone.onBeforeCompile.bind(stone),key=stone.customProgramCacheKey();
  installSurfaceFinish(stone, (s,r)=>{
    old(s,r);
    s.uniforms.villaEntryFlux=optics.flux;
    s.fragmentShader=s.fragmentShader.replace('#include <common>',
      '#include <common>\nuniform vec3 villaEntryFlux;')
      .replace('#include <opaque_fragment>',`
       vec3 finishPoint=cameraPosition-vViewPosition*mat3(viewMatrix);
       if(abs(finishPoint.z-${z.toFixed(4)})<.024){
         float along=min(abs(finishPoint.x-${stations[1]}),abs(finishPoint.x+${Math.abs(stations[0])}));
         float over=abs(finishPoint.y-${y});
         vec2 slope=vec2(along,max(.0,over-.311));
         // Analytic integral along a line behind the diffuser, with an
         // opaque back plate, retaining the real albedo and cut joints.
         float d2=.028+along*along;
         vec2 ends=vec2(.352-over,.352+over);
         vec2 gain=ends*inversesqrt(vec2(d2)+ends*ends);
         float roll=1.-smoothstep(.39,1.34,length(slope));
         float lip=smoothstep(.035,.09,along+.45*max(.0,over-.366));
         float lambert=max(.0,dot(normal,viewMatrix[2].xyz));
         outgoingLight+=villaEntryFlux*diffuseColor.rgb*lambert*roll*lip*.014*(gain.x+gain.y)/d2;
       }
       #include <opaque_fragment>`);
  });
  stone.customProgramCacheKey=()=>key+'|entry-lanterns';
}
