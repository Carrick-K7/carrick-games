import {loft,rectRing,type Point} from './villaFurnitureForms.js';
import type {FittedCaseBuilder} from './villaCabinetDressings.js';
import type * as THREE from 'three';

// A three-layer concertina. Two different returns remain hollow, even
// when the inner stack is pressed flat. Quantities below are in metres.
export function foldedKnit(w:number,d:number,h:number,phase:number,fine:boolean){
  type Course=[number,number,number,number,number];
  const path:Course[]=[];
  const r=.1705*h,thick=.159*h,turn=d*.5-r-thick;
  const line=(z0:number,z1:number,y:number,tier:number)=>{
    const count=fine?20:h>.05?2:1;
    const dz=Math.sign(z1-z0);
    for(let j=0;j<=count;j++){
      const t=j/count,z=z0+(z1-z0)*t;
      path.push([z,y,dz,0,tier]);
    }
  };
  const bend=(sign:number)=>{
    const n=fine?22:h>.05?4:3;
    for(let j=1;j<n;j++){
      const a=Math.PI*j/n;
      path.push([sign*(turn+r*Math.sin(a)),(.5-sign*.1705)*h-r*Math.cos(a),
        sign*Math.cos(a),Math.sin(a),sign>0?.5:1.5]);
    }
  };
  line(-turn*.91,turn,thick,0);
  bend(1);
  line(turn,-turn,.5*h,1);
  bend(-1);
  line(-turn,turn*.83,.841*h,2);
  // Give the bulky upper-shelf folds an extra station on each
  // shoulder, keeping a denser set of samples around the selvedge.
  const quadrant=h>.05?[0,.243,.672,1.321]:[0,.348,1.332];
  const upper=[...quadrant,Math.PI/2,...quadrant.slice(1).reverse().map(x=>Math.PI-x)];
  const section=fine?44:2*upper.length;
  const ease=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.405);
  // The same cross-section passes through each straight and curved course.
  const contour=Array.from({length:section},(_,i)=>{
    const a=i*2*Math.PI/section;
    const angle=fine?a:(i<upper.length?0:Math.PI)+upper[i%upper.length];
    const u=ease(Math.cos(angle));
    return {u,v:ease(Math.sin(angle)),edge:Math.abs(u)**7};
  });
  const cloth=loft(path.map(([z,y,tz,ty,tier],k)=>{
    const end=k===0||k===path.length-1;
    const interior=ty===0?Math.min(1,(turn-Math.abs(z))/(d*.147)):0;
    const t=interior*interior*(3-2*interior);
    const bias=(y/h-.5)*2;
    return contour.map(({u,v,edge}):Point=>{
      const roll=phase+u*4.13+z*33;
      // Keep the same broad wave along the full length of each hem.
      // Thin scarves spread less under pressure than folded sweaters.
      const side=(.00024+h*.011)*Math.sin(phase+6.8*z/d+bias)+.00152*Math.cos(3*bias+u*2+phase);
      const x=u*(w*.5+edge*side-(end?.001:0));
      const offset=.00143*Math.sin(phase+u*4.32)+.00062*Math.cos(phase*3+u*8.1)+.0031*bias*u;
      // Leave air at the mid-plane even after both faces have lofted.
      const swell=t*(tier===1||((tier===0&&v>0)||(tier===2&&v<0))?.0055*h:0);
      const radius=(thick+swell)*(1-edge*.165-(end?.145:0));
      const tick=v*radius;
      const pinch=edge*.017*h*Math.sin(2*roll+1.6*y/h);
      return [x,y+tz*tick+pinch,z-ty*tick+offset+edge*phase*.0002];
    });
  }));
  // Advance the wale along the cut, including both curved returns.
  // Projecting this mesh by dominant normal put a jump at each fold.
  const p=cloth.getAttribute('position'),uv=cloth.getAttribute('uv');
  let run=0;
  for(let row=0;row<path.length;row++){
    const [z,y]=path[row];
    if(row) run+=Math.hypot(z-path[row-1][0],y-path[row-1][1]);
    for(let j=0;j<section;j++){
      const i=row*section+j;
      uv.setXY(i,p.getX(i)+phase*.021,run+phase*.043);
    }
  }
  // Two small turned hems have their own cap vertices at the ends.
  for(let i=path.length*section;i<p.count;i++){
    uv.setXY(i,p.getX(i)+phase*.021,p.getY(i)+phase*.043);
  }
  cloth.userData.villaFoldCourses={section,count:path.length};
  return cloth;
}

// A lined reed tray. Vertical ribs sit behind alternate runs of split
// cane. Draw the two crossed directions as solids with a 0.2 mm seam.
export function warpReeds(){
  const path=rectRing(.302,.240,.021,0,0,0,12);
  const course=path.concat([path[0]]);
  const lengths=[0];
  for(let j=1;j<course.length;j++)lengths[j]=lengths[j-1]+Math.hypot(
    course[j][0]-course[j-1][0],course[j][2]-course[j-1][2]);
  const p=lengths[lengths.length-1];
  const ribs=76;
  const at=(q:number)=>{
    const along=(q+ribs)%ribs*p/ribs;
    let j=1;
    while(lengths[j]<along)j++;
    const [x,,z]=course[j-1],[a,,b]=course[j];
    const t=(along-lengths[j-1])/(lengths[j]-lengths[j-1]);
    const inv=1/Math.hypot(b-z,a-x);
    return [x+(a-x)*t,z+(b-z)*t,-(b-z)*inv,(a-x)*inv];
  };
  const walls=[];
  const post=loft([.006,.008,.073,.076].map(y=>
    rectRing(.0109,.00132,.00055,y,0,0,2)));
  for(let r=0;r<ribs;r++){
    const [x,z,u,v]=at(r);
    // The long axis of a slat follows the tangential direction.
    walls.push(post.clone().rotateY(Math.atan2(u,v)).translate(x,0,z));
  }
  const offsets=[0,.316,.418,.5,.582,.684];
  const stations=Array.from({length:ribs*offsets.length},(_,j)=>{
    const t=Math.floor(j/offsets.length)+offsets[j%offsets.length];
    const [x,z,u,v]=at(t);
    return {t,x,z,u,v};
  });
  for(let layer=0;layer<6;layer++){
    const y=.014+.0106*layer;
    const ring=(dy:number,h:number):Point[]=>stations.map(({x,z,u,v,t})=>{
      const weave=Math.cos(Math.PI*(layer+t));
      const radius=h+.00169*Math.max(-1,Math.min(1,4*weave));
      return [x+u*radius,y+dy,z+v*radius];
    });
    walls.push(loft([ring(-.0049,-.00049),ring(-.0049,.00037),ring(-.00454,.00063),
      ring(.00454,.00063),ring(.0049,.00037),ring(.0049,-.00049),ring(-.0049,-.00049)],false,false));
  }
  return walls;
}

export function scarfTray(b:FittedCaseBuilder,skin:THREE.Material,reed:THREE.Material,
                          lining:THREE.Material,fine:boolean,walls?:readonly THREE.BufferGeometry[]){
  // The liner is continuous under the split cane. Beyond the joint's
  // projected width the leather crest and liner frame an uninterrupted
  // cane face to stop the horizontal strips aliasing.
  if(!fine){
    const ring=(h:number,k:number)=>rectRing(.302+2*k,.24+2*k,.021+k,h,0,0,2);
    b.geometry(loft([ring(0,.002),ring(.009,.002)]),skin);
    b.geometry(loft([ring(.008,.002),ring(.073,.002),
      ring(.073,-.0025),ring(.008,-.0025),ring(.008,.002)],false,false),reed);
    b.geometry(loft([ring(.009,-.003),ring(.077,-.003),ring(.077,-.005),
      ring(.009,-.005)],false,true),lining);
    b.geometry(loft([ring(.072,.003),ring(.08,.002),ring(.08,-.005),
      ring(.072,-.005),ring(.072,.003)],false,false),skin);
    return;
  }
  const rim=14;
  const at=(h:number,k:number)=>rectRing(.302+2*k,.24+2*k,.021+k,h,0,0,rim);
  b.geometry(loft([at(0,.0006),at(.0012,.0028),at(.005,.0028),at(.007,.0021),
    at(.01,.0021),at(.01,-.0034),at(.006,-.0034)]),skin);
  b.geometry(loft([at(.006,-.0029),at(.071,-.0029),at(.078,-.0029),at(.078,-.005),
    at(.015,-.0053),at(.011,-.007),at(.009,-.010)]),lining);
  b.geometry(loft([at(.072,-.005),at(.072,.0026),at(.073,.0032),at(.078,.003),
    at(.079,.002),at(.08,-.0012),at(.08,-.005),at(.079,-.006),at(.075,-.006),
    at(.072,-.005)],false,false),skin);
  // UV projection, wood tint and placement are applied to each copy.
  // Never pass the shared die to the builder, which mutates its input.
  for(const portion of walls??warpReeds())b.geometry(portion.clone(),reed);
}
