import * as THREE from 'three';
import { AlpineSkin } from './villaAlpineRetreatMesh.js';
import type { PastureForm } from './villaPastureBloomsLayout.js';

type P = [number,number,number];
const tau=2*Math.PI;
const spring=new THREE.Color('#819377'), shade=new THREE.Color('#758469'), stem=new THREE.Color('#9ba184');
const milk=new THREE.Color('#d9d2bd'), pollen=new THREE.Color('#b0a589'), blush=new THREE.Color('#c6a8b1');
const clary=new THREE.Color('#ac8f9d'), calyx=new THREE.Color('#999079'), oat=new THREE.Color('#c6b69a'), husk=new THREE.Color('#aa9c84');
/** The nearest public foot is tens of metres away. Each terminal fan models
 * a BRANCHED SPRAY of small flowers or spikelets, not a single enormous petal.
 * Keep the side silhouette, deep folds and daylight between neighbouring
 * sprays. A metre-scale plant comes from one rooted foot, so a horizontal
 * clump base never floats off the downs. Nothing faces the camera. */
export function pasturePlantGeometry(form:PastureForm) {
  const m=new AlpineSkin(), root=m.vertex(0,0,0,shade),stemL=m.vertex(-.013,0,-.007,shade),stemR=m.vertex(.012,0,.006,spring);
  // Two tapered basal leaves. The folded ridge and drooping points carry the
  // spring-grey foliage below the flowers, not a coloured footprint at grade.
  for(const a of [.48,2.84]){const c=Math.cos(a),s=Math.sin(a),w=form==='oat'?.029:.068;
    const l=m.vertex(.15*c-w*s,.24,.15*s+w*c,shade),k=m.vertex(.18*c,.31,.18*s,spring),tip=m.vertex(c*.38,.17,s*.38,stem);
    m.tri(root,l,k);m.tri(l,tip,k);
  }
  if(form==='meadowsweet'){
    // Outer clipped panicles are airy, lobed, leaning and staggered in height.
    // Their cream heads turn into the light on the crowns and are earthen on
    // the sheltered keels. The lower triangle is the peduncle, not a wall.
    for(const [x,y,z,r,a] of [[-.25,.72,-.20,.236,.24],[.15,.89,-.17,.226,-.76],[.31,.59,.16,.195,.85],[-.16,.76,.24,.226,1.63]]){
      const crown=m.vertex(x+.05*r,y+.055,z-.12*r,milk,1.04),wrist=m.vertex(x*.87,y-.075,z*.88,stem),rim:number[]=[];
      for(let i=0;i<5;i++){const t=a+tau*i/5,d=r*[1,.83,.98,.77,.96][i]!;
        rim.push(m.vertex(x+d*Math.cos(t),y+(i%3-1)*.026,z+.89*d*Math.sin(t),i===3?pollen:milk,.90+.025*(i%4)));}
      for(let i=0;i<5;i++)m.tri(crown,rim[(i+1)%5]!,rim[i]!);
      m.tri(wrist,rim[0]!,crown);m.tri(stemL,stemR,wrist);
    }
  }else if(form==='clary'){
    // Three upright flower-bearing stems, two discontinuous whorls on each.
    // Opposed, cupped bracts open out of the calyx in different directions.
    for(const [x,y,z,a] of [[-.22,.77,-.16,.37],[.18,.90,-.12,1.72],[.13,.65,.27,3.07]]){
      const tip=m.vertex(x,y,z,clary);m.tri(stemL,stemR,tip);
      for(let j=0;j<2;j++){const h=y-(j?.17:.31),u=x*h/y,v=z*h/y,th=a+j*1.63,c=Math.cos(th),s=Math.sin(th),w=j?.13:.169;
        const base=m.vertex(u,h,v,calyx),rib=m.vertex(u+.025,h+.117,v,blush),l=m.vertex(u+c*w-s*.049,h+.076,v+s*w+c*.049,clary),lt=m.vertex(u+c*w*1.16,h+.134,v+s*w*1.16,blush),
          rt=m.vertex(u-c*w*.90+s*.046,h+.092,v-s*w*.90-c*.046,blush);
        m.tri(base,l,rib);m.tri(l,lt,rib);m.tri(base,rib,rt);
      }
    }
  }else{
    // Bowed oat panicles. Each nodding seed fan terminates in a taper, with a
    // narrow green opening beneath it so the hay never turns into crosses.
    for(const [x,y,z,a] of [[-.21,.80,.15,1.72],[.16,.99,.09,-.49],[.07,.69,-.25,2.75]]){
      const c=Math.cos(a),s=Math.sin(a),neck=m.vertex(x*.68,y-.18,z*.68,husk);m.tri(stemL,stemR,neck);
      for(const side of [-1,1]){
        const w=.055*side,l=m.vertex(x-s*w,y-.037,z+c*w,oat),ridge=m.vertex(x+c*.061,y+.046,z+s*.061,oat,1.07),tip=m.vertex(x+c*.17-s*w*1.9,y-.116,z+s*.17+c*w*1.9,husk);
        m.tri(neck,l,ridge);m.tri(l,tip,ridge);
      }
    }
  }
  return m.finish();
}
