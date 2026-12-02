import * as THREE from 'three';
import { AlpineSkin } from './villaAlpineRetreatMesh.js';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import { NatureMesh, type P3 } from './villaNatureGeometry.js';
import { riparianSeed } from './villaRiparianGround.js';
import { PLAYER_RADIUS, setVillaColliderNarrowPhase, type VillaCollider } from './villaWorld.js';

type Habit='standard'|'spire'|'sapling';
export interface RetreatPine {x:number;z:number;height:number;habit:Habit;lean:number;y:number;radius:number}
function pine(x:number,z:number,height:number,habit:Habit,lean:number):RetreatPine {
  return {x,z,height,habit,lean,y:villaTerrainGroundHeight(x,z)-.022,radius:height*(habit==='standard'?.026:habit==='spire'?.020:.017)};
}
// The mature stand grows along (not in) the cut bank, with a walkable opening
// from the footbridge. The eastern clump is younger and columnar. No forest
// blanket across the pasture, road, badminton court, stream approach or airfield.
export const VILLA_PINE_GROVES=[
  {id:'brook-pines',trees:[pine(-12.6,-47.6,8.2,'standard',.58),pine(-17.8,-50.5,10.8,'standard',.77),
    pine(-11.2,-53.1,4.6,'sapling',-.20),pine(-21.5,-46.7,6.2,'spire',.19),pine(-23.7,-53.1,11.6,'standard',-.65),
    pine(-27.9,-50.3,6.9,'standard',.33),pine(-30.8,-54.3,5.1,'sapling',.12),pine(-33.8,-50.6,9.2,'standard',.84)]},
  {id:'east-pines',trees:[pine(31.1,-49.7,5.8,'spire',.15),pine(36.2,-52.9,8.3,'spire',-.22),pine(40,-48.8,9.6,'spire',.37),
    pine(44.7,-53.5,7.5,'spire',.25),pine(47.2,-48.5,4.1,'sapling',.11),pine(52.8,-51.8,10.3,'standard',-.48)]},
] as const;
const tau=Math.PI*2;
/** The lowest bole is straight even on a wind-shorn tree. The animals' cling
 * and the collision shell both follow these same collars. */
export const pineTrunkEnd=(tree:RetreatPine)=>Math.min(2.36,tree.height*.37);
export function pineBoleRadius(tree:RetreatPine,metres:number){
  const r=tree.radius;if(metres<.20)return r*(1.32-.30*Math.max(0,metres)/.20);
  return r*(1.02-.16*Math.min(1,(metres-.20)/(pineTrunkEnd(tree)-.20)));
}

/** Two LOCAL fixed-branch charts, not tree sprites. RGB remains green outside
 * the alpha silhouette for sane mip edges. A barked rachis forks into shoots
 * bearing paired needles; the broader, tufted chart belongs to older pines. */
function needleAtlas(){
  const width=256,height=128,data=new Uint8Array(width*height*4);
  for(let j=0;j<data.length;j+=4){data[j]=78;data[j+1]=103;data[j+2]=78;}
  for(let tile=0;tile<2;tile++){
    const rand=riparianSeed(51277+tile*859),offset=tile*128;
    const line=(ax:number,ay:number,bx:number,by:number,r:number,R:number,G:number,B:number)=>{
      const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;
      for(let y=Math.max(1,Math.floor(Math.min(ay,by)-r-1));y<=Math.min(126,Math.ceil(Math.max(ay,by)+r+1));y++)
        for(let x=Math.max(1,Math.floor(Math.min(ax,bx)-r-1));x<=Math.min(126,Math.ceil(Math.max(ax,bx)+r+1));x++){
          const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(l||1)));
          const d=Math.hypot(x-ax-t*dx,y-ay-t*dy),alpha=Math.max(0,Math.min(1,.70+r*(1-.62*t)-d));
          if(!alpha)continue; const i=4*(y*width+x+offset),a=alpha*.88;
          data[i]=data[i]!*(1-a)+R*a;data[i+1]=data[i+1]!*(1-a)+G*a;data[i+2]=data[i+2]!*(1-a)+B*a;
          data[i+3]=Math.round(255-(255-data[i+3]!)*(1-alpha));
        }
    };
    const brush=(ax:number,ay:number,bx:number,by:number,spread:number,needles:number)=>{
      const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy),u=dx/len,v=dy/len;
      line(ax,ay,bx,by,1.8,112,95,63);
      for(let n=0;n<needles;n++){
        const t=.20+.79*(n+rand()*.65)/needles,x=ax+t*dx,y=ay+t*dy,sgn=n%2?1:-1;
        const reach=spread*(.34+.66*Math.sin(Math.PI*(t-.10)))*(.60+.40*rand());
        for(let pair=0;pair<2;pair++){
          const cross=sgn*reach*(pair?.72:1),along=reach*(.38+.65*rand()),k=rand();
          line(x,y,x+along*u-cross*v,y+along*v+cross*u,.63+.58*rand(),59+55*k,90+51*k,67+33*k);
        }
      }
    };
    const x0=tile?59:65;line(x0,2,65,99,2.5,128,104,69);
    for(let i=0;i<8;i++){
      const t=i/9,ax=x0+(65-x0)*t,ay=10+i*8.9,side=i%2?1:-1;
      const reach=(tile?38:30)*(1-.54*t)+rand()*7;
      brush(ax,ay,ax+side*reach,ay+15+rand()*16,12+rand()*4,25);
      if(i>1)brush(ax+side*reach*.58,ay+9,ax+side*reach*1.12,ay+22,8,14);
    }
    brush(64,74,66,110,15,38);brush(64,92,65,120,8,22);
  }
  const map=new THREE.DataTexture(data,width,height);map.name='alpine/fixed-pine-shoots';map.colorSpace=THREE.SRGBColorSpace;
  map.generateMipmaps=true;map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;map.needsUpdate=true;return map;
}

const lowBark=new THREE.Color('#52483c'),bark=new THREE.Color('#886f53'),russet=new THREE.Color('#ac7a56');
const ashBark=new THREE.Color('#846f5b'),fissure=new THREE.Color('#5f503f');
const darkCone=new THREE.Color('#5f4b3d'),scaleTip=new THREE.Color('#9c7950');
function pinecone(wood:AlpineSkin,x:number,y:number,z:number,a:number,scale:number){
  // The distal scales open away from their central core. A fallen cone lies on
  // its broad shoulder; it isn't a smooth football hanging over the forest floor.
  const ca=Math.cos(a),sa=Math.sin(a);
  const p=(u:number,v:number,w:number):P3=>[x+(ca*u-sa*w)*scale,y+v*scale,z+(sa*u+ca*w)*scale];
  const rings:number[][]=[];
  for(let i=0;i<5;i++){
    const u=(i-2)*.024,r=[.011,.026,.028,.021,.009][i]!,ring:number[]=[];
    for(let j=0;j<6;j++){
      const angle=tau*(j+i*.42)/6,v=Math.cos(angle),w=Math.sin(angle);
      ring.push(wood.pt(p(u,.025+v*r,w*r),darkCone));
      if(i>0&&i<4){const l=wood.pt(p(u-.014,.025+v*r-w*.008,w*r+v*.008),bark),h=wood.pt(p(u+.012,.025+v*r*1.3,w*r*1.3),scaleTip);
        wood.tri(ring[j]!,l,h);}
    }
    if(i)wood.shell(rings[i-1]!,ring);rings.push(ring);
  }
}

function pineArt(tree:RetreatPine,seed:number,wood:AlpineSkin,leaf:NatureMesh){
  const rand=riparianSeed(seed),{x,y,z,height:h,radius:r,habit}=tree,old=habit==='standard',phase=tau*rand();
  const clear=pineTrunkEnd(tree),skew=rand()-.5;
  function stem(t:number):P3{const k=Math.max(0,(t-clear/h)/(1-clear/h));return [x+tree.lean*k*k,y+t*h,z+skew*k*(.71+.29*k)];}
  const station=(t:number,rad:number):[number,number,number,number]=>[...stem(t),rad];
  wood.tube([[x,y-.09,z,r*1.32],[x,y+.2,z,r*1.02],station(clear/h,r*.86),station(.55,r*.64),station(.76,r*.40),station(.90,r*.19),station(1.0,0)],
    old?11:8,bark,.033, (k,a)=>k<2?(Math.cos(a*3)<-.25?lowBark:bark):k<4?(Math.sin(a*3+k)<.42?bark:russet):russet);
  // Near-eye bark scales: fissured gray basal plates thin into copper flakes.
  // They follow the actual taper; their rolled lips project just millimetres.
  const columns=old?10:7;
  for(let j=0;j<columns;j++){
    const bearing=phase+j*tau/columns;let heel=.058+.19*rand();
    while(heel<clear-.24){
      const span=.13+.26*rand(),a=bearing+.060*Math.sin(heel*5+j),w=tau/columns*(.25+.15*rand());
      const flake=(angle:number,v:number,e:number):P3=>{
        const rr=pineBoleRadius(tree,v)+e;return [x+rr*Math.cos(angle),y+v,z+rr*Math.sin(angle)];
      };
      const base=wood.pt(flake(a-.32*w,heel,.002),fissure),lo=wood.pt(flake(a-w,heel+span*.26,.002),lowBark);
      const hi=wood.pt(flake(a+w,heel+span*.17,.001),ashBark),lip=wood.pt(flake(a+w*.57,heel+span*.77,.004),ashBark);
      const cap=wood.pt(flake(a-w*.38,heel+span,.002),bark),rib=wood.pt(flake(a,heel+span*.47,.008),ashBark);
      wood.tri(base,lo,rib);wood.tri(base,rib,hi);wood.tri(lo,cap,rib);wood.tri(cap,lip,rib);wood.tri(lip,hi,rib);
      heel+=span+.025+.079*rand();
    }
  }
  for(let i=0;i<(old?5:3);i++){
    const a=phase+i*2.31,c=Math.cos(a),s=Math.sin(a),len=r*(2.3+1.5*rand());
    wood.tube([[x+c*len,y-.043,z+s*len,.029],[x+c*r*1.15,y+.039,z+s*r*1.15,r*.40],[x+c*r*.68,y+.26,z+s*r*.68,r*.48]],5,lowBark);
  }
  const tile=old?1:0;
  const fan=(base:P3,a:number,len:number,rise:number,width:number,tilt:number,shade:number)=>{
    const dx=Math.cos(a),dz=Math.sin(a),fold=.15+rand()*.10;
    // Fixed curved, ridged, uphill-facing shoots, each on its own 3D axis.
    // Small twists give negative spaces and expose the upper AND lower surface.
    const rows:number[][]=[];
    for(let i=0;i<3;i++){
      const t=i*.5,cy=base[1]+rise*t+Math.sin(t*Math.PI)*len*.075;
      const roll=tilt+.17*t,w=width*(i===1?1:.92),ids:number[]=[];
      for(const side of [-1,0,1]){
        const across=side*w*Math.cos(roll),yy=cy+side*w*Math.sin(roll)+(side===0?w*fold*Math.sin(Math.PI*t):0);
        const ton=shade*(.87+.18*t)*(side===0?1.04:.97);
        ids.push(leaf.point([base[0]+dx*t*len-dz*across,yy,base[2]+dz*t*len+dx*across],ton,
          [(tile+.01+.49*(side+1))/2,.012+.976*t],[ton*(old?.98:.87),ton,ton*(old?.85:1.03)]));
      }
      if(i){const p=rows[i-1]!;for(let j=0;j<2;j++){leaf.tri(p[j]!,p[j+1]!,ids[j]!);leaf.tri(p[j+1]!,ids[j+1]!,ids[j]!);}}
      rows.push(ids);
    }
  };
  // A few snapped whorls below the crown expose where live limbs originate.
  for(let i=0;i<2;i++){
    const t=.22+.085*i+(old?.07:0),p=stem(t),a=phase+i*2.7,c=Math.cos(a),s=Math.sin(a),l=h*(.045+.045*rand());
    wood.tube([[...p,r*.34],[p[0]+c*l*.58,p[1]+.041,p[2]+s*l*.58,r*.19],[p[0]+c*l,p[1]+l*.27,p[2]+s*l,r*.052]],5,lowBark);
  }
  const layers=old?5:6,low=old?.36:habit==='sapling'?.21:.19;
  for(let j=0;j<layers;j++){
    const t=j/(layers-1),level=low+(1-low-.067)*t,n=old?(j===4?4:5):(j>3?4:5);
    for(let k=0;k<n;k++){
      const a=phase+2.10*j+tau*k/n+.35*(rand()-.5),c=Math.cos(a),s=Math.sin(a);
      const p=stem(level+.035*(rand()-.5));
      const spread=(old?.295:.231)*h*(old?(.84+.24*Math.sin(Math.PI*t))*(1-.75*t*t):1-.81*t);
      const l=spread*(.78+.32*rand())*(1+.10*Math.cos(a-phase)),sweep=(rand()-.5)*.17;
      const elbow:P3=[p[0]+l*.45*c,p[1]+l*(old?.05:-.13),p[2]+l*.45*s];
      const fork:P3=[p[0]+l*(.74*c-s*sweep),p[1]+l*(old?.15:-.01),p[2]+l*(.74*s+c*sweep)];
      const rad=r*(1-.75*t)*(old?.37:.28);
      wood.tube([[...p,rad],[...elbow,rad*.66],[...fork,rad*.27],[fork[0]+.16*l*c,fork[1]+.12*l,fork[2]+.16*l*s,0]],5,bark);
      const heel:P3=[p[0]+.47*(elbow[0]-p[0]),p[1]+.47*(elbow[1]-p[1]),p[2]+.47*(elbow[2]-p[2])];
      for(let u=0;u<6;u++){
        const side=u%2?1:-1,inner=u<2,middle=u<4;
        const turn=side*((inner?.68:middle?.43:.20)+.25*rand()),base=inner?heel:middle?elbow:fork;
        const bearing=a+turn,len=l*(inner?.67:middle?.76:.59)*(.91+.26*rand())+.15;
        fan(base,bearing,len,len*((inner?-.14:.09)+.42*rand()),len*(old?.50:.46),side*(.15+.62*rand()),.82+.24*t+.23*rand());
      }
      if(k%2===0){ // uprights at the whorl tips catch the blue sky between horizontal sprays
        fan(fork,a+.20,l*.30+.11,l*(.24+.14*rand()),l*.18+.04,.52*(rand()-.5),1.06);
      }
    }
  }
  const crown=stem(.91);for(let i=0;i<3;i++)fan(crown,phase+tau*i/3,h*.052,h*.095,h*.029,.54,1.12);
  for(let i=0;i<(old?7:3);i++){
    const a=phase+tau*rand(),d=r*(1.8+5.6*rand());pinecone(wood,x+Math.cos(a)*d,y+.001,z+Math.sin(a)*d,a, .64+.45*rand());
  }
}
export function addVillaPineGroves(parent:THREE.Group){
  const barkMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.98});barkMaterial.name='alpine / resinous branch bark';
  const leaves=new THREE.MeshStandardMaterial({map:needleAtlas(),vertexColors:true,roughness:.91,side:THREE.DoubleSide,alphaTest:.31});
  leaves.name='alpine / paired pine needles';const colliders:VillaCollider[]=[];
  VILLA_PINE_GROVES.forEach((grove,k)=>{
    const root=new THREE.Group();root.name=grove.id;parent.add(root);
    const wood=new AlpineSkin(),needle=new NatureMesh();
    grove.trees.forEach((tree,i)=>{
      pineArt(tree,2195+i*127+k*1157,wood,needle);
      const {x,y,z,radius:r}=tree,foot=r*1.37;
      const c={minX:x-foot,maxX:x+foot,minY:y-.09,maxY:y+pineTrunkEnd(tree),minZ:z-foot,maxZ:z+foot};
      setVillaColliderNarrowPhase(c,p=>(p.x-x)**2+(p.z-z)**2<(pineBoleRadius(tree,Math.max(0,p.y-y))+PLAYER_RADIUS)**2);colliders.push(c);
    });
    const g=needle.geometry(true);g.computeBoundingBox();g.computeBoundingSphere();
    const b=new THREE.Mesh(wood.finish(),barkMaterial),l=new THREE.Mesh(g,leaves);b.name='rooted-stems';l.name='fixed-needle-fans';
    b.castShadow=b.receiveShadow=l.castShadow=l.receiveShadow=true;b.matrixAutoUpdate=l.matrixAutoUpdate=false;root.add(b,l);
  });
  return colliders;
}
