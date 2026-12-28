import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { millSection, turnSection } from './villaArchitecturalStock.js';
import { ARMS, TRACK } from './villaCurtainTrackData.js';

const sleeve=.19;
export function curtainBearings(span:number){
  // The plaster spandrel is continuous above the jambs. Stop short of
  // the end caps and keep the centres no more than 1.2 m apart.
  const spread=span-2*sleeve, count=Math.ceil(spread/1.2);
  return Array.from({length:count+1},(_,i)=>spread*(i/count-.5));
}

/** Rail, elbow brackets, pressed wall plates and their two flush screws
 * stay one static mesh per bay. Section depth positive towards the wall.
 * The pads touch the spandrel above the glass, clear of the curved cornice. */
export function foldedTrack(span:number,z:number){
  const side=Math.sign(z), reach=z<0?70:z>8.8?80:100;
  const section=(profile:readonly (readonly [number,number])[])=>
    profile.map(([a,h])=>[side*a*.001,h*.001] as const);
  const parts:THREE.BufferGeometry[]=[];
  function finish(input:THREE.BufferGeometry,tone:number,lip=false,rolled=false){
    const g=input.index?input.toNonIndexed():input;
    if(input!==g)input.dispose();
    const p=g.getAttribute('position'), rgb=new Float32Array(p.count*3);
    const uv=g.getAttribute('uv');
    for(let i=0;i<p.count;i++){
      if(rolled)uv.setXY(i,uv.getX(i)*2.5/1.6,uv.getY(i)*2.5/.256);
      const depth=Math.abs(p.getZ(i)),h=p.getY(i);
      const bed=lip&&depth<.022&&h<.001, line=lip&&h<-.023&&h>-.027&&depth<.038;
      rgb.fill(tone*(bed?.23:line?.56:1),3*i,3*i+3);
    }
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));parts.push(g);
  }
  finish(millSection('x',span,section(TRACK)),1,true,true);
  const z0=(.0002+reach*.001)*side;
  for(const x of curtainBearings(span)){
    finish(millSection('x',.016,section(ARMS[reach])).translate(x,0,0),.95,false,true);
    const face=(profile:readonly (readonly [number,number])[],offset:number,level:number,n:number)=>{
      const g=turnSection(profile,n);
      return g.rotateX(-side*Math.PI/2).translate(x+offset,.055,z0-side*level);
    };
    finish(face([[.0304,0],[.031,.0006],[.031,.0029],[.0308,.00375],[.0302,.00447],
      [.0293,.00479],[.0284,.00487],[.0279,.0042],[.0273,.0042],[.0266,.00498],
      [.0249,.00563],[.0231,.00595],[.021,.006],[0,.006]],0,0,64),1.02);
    for(const dx of [-.017,.017]){
      finish(face([[.00364,0],[.0037,.00057],[.00352,.00082],[.00284,.00082],[.00284,0]],dx,.00562,28),.27);
      finish(face([[.0031,0],[.0031,.00076],[.00276,.00115],[.00245,.00119],[0,.00123]],dx,.00564,32),1.04);
      finish(new THREE.BoxGeometry(.00444,.00053,.00013).translate(x+dx,.055,z0-side*.00689),.1);
    }
  }
  const rail=mergeGeometries(parts,false);
  parts.forEach(g=>g.dispose());
  if(!rail)throw Error('Mismatched track profiles');
  return rail;
}
