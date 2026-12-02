import * as THREE from 'three';
import { AlpineSkin } from './villaAlpineRetreatMesh.js';
import { pineBoleRadius, VILLA_PINE_GROVES } from './villaAlpineRetreatPines.js';
import type { VillaPosition } from './villaWorld.js';
import { mix, smooth } from './villaRiparianGround.js';

const [brook,east]=VILLA_PINE_GROVES;
export const VILLA_PINE_SQUIRRELS=[
  {tree:brook.trees[0],angle:.86,reach:1.34,scale:.93,rate:1,phase:0},
  {tree:brook.trees[1],angle:.36,reach:1.61,scale:.82,rate:.91,phase:12.7},
  {tree:brook.trees[5],angle:2.26,reach:1.24,scale:.74,rate:1.12,phase:6.8},
  {tree:east.trees[2],angle:1.95,reach:1.62,scale:.88,rate:.96,phase:17.4},
] as const;
type Squirrel=typeof VILLA_PINE_SQUIRRELS[number];
export type PineSquirrelActivity='forage'|'listen'|'scamper'|'climb'|'cling'|'descend';
export interface PineSquirrelPose extends VillaPosition { yaw:number;incline:number;turn:number;stride:number; gait:number; deliberate:number;activity:PineSquirrelActivity }
export const createPineSquirrelPose=():PineSquirrelPose=>({x:0,y:0,z:0,yaw:0,incline:0,turn:0,stride:0,gait:0,deliberate:0,activity:'forage'});

const progress=(time:number,a:number,b:number)=>smooth((time-a)/(b-a));
const clingRadius=(s:Squirrel,h:number)=>pineBoleRadius(s.tree,h)-.004;
/** One low, inspectable circuit, not random ground offsets. Local +X is the
 * animal's nose and +Y its back. At the perch it turns *about its own back*
 * before descending headfirst; feet stay on the same real trunk. */
export function samplePineSquirrel(s:Squirrel,seconds:number,out:PineSquirrelPose){
  const t=((seconds*s.rate+s.phase)%26+26)%26,a=s.angle,up=Math.PI/2;
  let radius:number=s.reach,angle:number=a,height=0,tilt=0,turn=0,gait=0,pause=0;
  const beat=t*13.5+.54*Math.sin(t*1.26)+s.phase*.11;
  let activity:PineSquirrelActivity;
  if(t<4.4){activity='forage';pause=.16+.14*Math.sin(3.7*t);}
  else if(t<6.9){activity='listen';pause=Math.sin(Math.PI*progress(t,4.4,6.9));tilt=.45*pause;height=.071*s.scale*Math.sin(tilt);}
  else if(t<10.1){
    activity='scamper';const p=progress(t,6.9,10.1);gait=Math.sin(Math.PI*p);
    radius=mix(s.reach,clingRadius(s,0)+.18*s.scale,p);angle=a+.21*Math.sin(Math.PI*p);
    height=gait*(.023+.043*(.5+.5*Math.sin(beat)));tilt=.058*gait*Math.cos(beat);
  }else if(t<11.2){
    activity='climb';const p=progress(t,10.1,11.2);tilt=p*up;height=.17*p;radius=clingRadius(s,height)+.18*s.scale*Math.cos(tilt);gait=.52*p;
  }else if(t<14.6){
    activity='climb';const p=progress(t,11.2,14.6);height=mix(.17,1.28,p);angle=a+.48*p;
    radius=clingRadius(s,height);tilt=up;gait=.52*(1-p)+.70*Math.sin(Math.PI*p);
  }else if(t<17.5){
    activity='cling';height=1.28;radius=clingRadius(s,height);angle=a+.48;tilt=up;
    turn=Math.PI*progress(t,15.8,17.5);pause=.54*Math.sin(Math.PI*progress(t,14.6,17.5));
  }else if(t<20.1){
    activity='descend';const p=progress(t,17.5,20.1);height=mix(1.28,.17,p);radius=clingRadius(s,height);angle=a+.48*(1-p);
    tilt=up;turn=Math.PI;gait=.70*Math.sin(Math.PI*p)+.39*p;
  }else if(t<21.3){
    activity='descend';const p=progress(t,20.1,21.3);tilt=(1-p)*up;height=.17*(1-p);
    radius=clingRadius(s,height)+.18*s.scale*Math.cos(tilt);turn=Math.PI;gait=.39*(1-p);
  }else if(t<24.5){
    activity='scamper';const p=progress(t,21.3,24.5);radius=mix(clingRadius(s,0)+.18*s.scale,s.reach,p);angle=a-.18*Math.sin(Math.PI*p);
    turn=Math.PI;gait=Math.sin(Math.PI*p);height=gait*(.025+.044*(.5+.5*Math.sin(beat)));tilt=-.055*gait*Math.cos(beat);
  }else{activity='forage';turn=Math.PI*(1+progress(t,24.5,26));pause=.14*progress(t,24.5,26);}
  out.x=s.tree.x+Math.cos(angle)*radius;out.y=s.tree.y+height;out.z=s.tree.z+Math.sin(angle)*radius;
  out.yaw=Math.PI-angle;out.incline=tilt;out.turn=turn;out.gait=gait;out.stride=beat;out.deliberate=pause;out.activity=activity;
  return out;
}

function redSquirrel(){
  const body=new AlpineSkin(),head=new AlpineSkin(),tail=new AlpineSkin(),hind=new AlpineSkin(),arm=new AlpineSkin();
  const red=new THREE.Color('#a0542f'),russet=new THREE.Color('#ae653d'),warm=new THREE.Color('#bb7546'),offWhite=new THREE.Color('#ddc9a5');
  const ochre=new THREE.Color('#bf8b62'),dark=new THREE.Color('#5b3d30'),eye=new THREE.Color('#211e1b'),ear=new THREE.Color('#a77466');
  const whisker=new THREE.Color('#baa385'),gleam=new THREE.Color('#e5dcce');
  // Deep haunch tapering to a high neck, pale ventral fur, short blunt muzzle.
  body.body([[-.127,.109,0,0],[-.117,.105,.041,.030],[-.087,.104,.070,.051],[-.047,.110,.073,.054],
    [-.006,.106,.063,.047],[.034,.113,.054,.040],[.065,.128,.045,.032],[.089,.133,.030,.027],[.099,.135,0,0]],16,
    (_x,up)=>up<-.47?offWhite:up<-.24?ochre:up>.65?red:russet);
  head.body([[-.035,.013,0,0],[-.023,.022,.038,.033],[.005,.025,.043,.039],[.031,.017,.039,.035],
    [.050,.007,.025,.026],[.070,.002,.014,.016],[.082,.007,0,0]],14,
    (x,up)=>up<-.35?(x>.038?offWhite:ochre):up>.40?warm:russet);
  head.oval(.079,.008,0,.009,.006,.009,dark,9);
  for(const s of [-1,1]){
    head.oval(.041,.028,s*.027,.011,.011,.0065,dark);head.oval(.043,.030,s*.031,.0088,.009,.0048,eye);
    head.oval(.046,.034,s*.034,.0024,.0022,.0016,gleam,6);
    const outer=[[-.018,.046,s*.019],[-.021,.071,s*.030],[-.026,.092,s*.035],[-.009,.089,s*.034],
      [.001,.075,s*.032],[.006,.047,s*.025]] as const;
    head.lobe(outer,[-.009,.067,s*.030],[.004,0,0],russet);
    head.lobe([[.001,.052,s*.025],[-.001,.073,s*.030],[-.016,.086,s*.034],[-.012,.059,s*.028]],[-.005,.068,s*.031],[.0016,0,0],ear);
    // Long pine-squirrel ear tufts are irregular individual tips, not rabbit ears.
    for(let j=0;j<3;j++)head.tube([[-.018+j*.004,.084,s*.033,.0031],[-.020+j*.003,.098+j*.001,s*.035,.0023],[-.027+j*.006,.105+.005*(j%2),s*.037,0]],4,dark);
    for(let j=0;j<3;j++)head.tube([[.061,.004-j*.002,s*.018,.00075],[.071,.004-j*.002,s*.030,.00047],[.070+j*.005,-.002+j*.003,s*.048,0]],3,whisker);
  }
  // A full swept, fluted plume tapering both ends. The curved outline and pale
  // guard-hair tips remain present in silhouette, even in gray-model studies.
  const root=new THREE.Color('#8f4d32'), plume=new THREE.Color('#ac6945'),tip=new THREE.Color('#c99768');
  tail.tube([[0,0,0,.012],[-.043,-.004,.002,.022],[-.087,.008,.004,.031,.030],[-.111,.048,.008,.040,.036],
    [-.120,.102,.012,.050,.040],[-.099,.153,.010,.053,.041],[-.065,.189,.004,.042,.033],[-.028,.210,-.002,.029,.022],
    [.010,.218,-.006,.011],[.027,.216,-.008,0]],14,plume,.077,(k,a)=>k<2?root:k>7||Math.cos(a+.27*k)>.57?tip:Math.sin(a*2+.21*k)<-.36?russet:plume);
  for(let k=0;k<7;k++){
    const t=k/6,x=-.110+.088*t,y=.076+.136*t,z=k%2?.024:-.024;
    tail.tube([[x,y,z,.010],[x-.015+.032*t,y+.024,z*1.29,.008],[x-.016+.053*t,y+.048,z*1.35,0]],5,k%2?tip:ochre);
  }
  hind.oval(.002,-.023,0,.045,.057,.031,russet,14);
  hind.tube([[.022,-.055,0,.020],[-.024,-.086,0,.012],[-.020,-.103,0,.009]],8,warm);
  hind.oval(.001,-.103,0,.038,.010,.014,ochre,9);
  arm.tube([[0,0,0,.021],[-.008,-.043,0,.014],[.010,-.074,0,.010],[.018,-.087,0,.007]],8,warm);
  arm.oval(.024,-.089,0,.016,.007,.010,ochre,9);
  for(let j=-1;j<=1;j++){
    hind.tube([[.022,-.106,j*.006,.0037],[.039-j*j*.003,-.107,j*.007,.0029],[.046-j*j*.003,-.110,j*.008,0]],5,dark);
    arm.tube([[.028,-.090,j*.004,.0027],[.041,-.091,j*.006,.0020],[.047-j*j*.002,-.094,j*.007,0]],5,dark);
  }
  return [body.finish(),head.finish(),tail.finish(),hind.finish(),arm.finish()] as const;
}
export function addVillaPineSquirrels(parent:THREE.Group){
  const root=new THREE.Group();root.name='pine-squirrels';root.userData.animated=true;parent.add(root);
  const fur=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.97,side:THREE.DoubleSide});fur.name='alpine / red coats and pale bibs';
  const skins=redSquirrel(),n=VILLA_PINE_SQUIRRELS.length;
  const batches=skins.map((skin,i)=>{
    const mesh=new THREE.InstancedMesh(skin,fur,i>2?n*2:n);mesh.name=['squirrel-coats','squirrel-heads','squirrel-brushes','squirrel-hindlegs','squirrel-forelegs'][i]!;
    mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingBox=new THREE.Box3(new THREE.Vector3(-31,-.09,-55),new THREE.Vector3(43,2,-45));
    mesh.boundingSphere=mesh.boundingBox.getBoundingSphere(new THREE.Sphere());root.add(mesh);return mesh;
  });
  const pose=createPineSquirrelPose(),base=new THREE.Object3D(),joint=new THREE.Object3D(),mat=new THREE.Matrix4();
  const pigment=new THREE.Color();
  VILLA_PINE_SQUIRRELS.forEach((s,i)=>{pigment.setRGB(i===1?.81:1,i===2?.80:.94,i===2?.71:.89);
    for(let j=0;j<batches.length;j++){const b=batches[j]!;if(j<3)b.setColorAt(i,pigment);else{b.setColorAt(2*i,pigment);b.setColorAt(2*i+1,pigment);}}
  });
  const place=(part:number,i:number,x:number,y:number,z:number,rx:number,ry:number,rz:number)=>{
    joint.position.set(x,y,z);joint.rotation.set(rx,ry,rz,'YXZ');joint.updateMatrix();
    batches[part]!.setMatrixAt(i,mat.multiplyMatrices(base.matrix,joint.matrix));
  };
  let last=NaN;
  const update=(time:number,eye?:VillaPosition)=>{
    root.visible=!eye||((eye.x+19)**2+(eye.z+49)**2+eye.y**2<62**2||(eye.x-40)**2+(eye.z+49)**2+eye.y**2<62**2);
    if(!root.visible||!Number.isFinite(time)||time===last)return;last=time;
    for(let i=0;i<n;i++){
      const s=VILLA_PINE_SQUIRRELS[i]!;samplePineSquirrel(s,time,pose);const {activity,stride,gait,deliberate:h}=pose;
      base.position.set(pose.x,pose.y,pose.z);base.rotation.set(0,pose.yaw,pose.incline,'YXZ');base.rotateY(pose.turn);base.scale.setScalar(s.scale);base.updateMatrix();
      batches[0]!.setMatrixAt(i,base.matrix);
      const nibble=activity==='forage'?-.77-.11*Math.sin(time*5.8+i):.12*h;
      place(1,i,.074,.130,0,0,.24*Math.sin(time*(activity==='listen'?.87:1.17)+i),nibble+.06*gait*Math.cos(stride));
      place(2,i,-.094,.089,0,.15*Math.sin(time*1.5+i),.14*Math.sin(time*1.74+i),.55*gait+.11*Math.sin(time*2.31+i)-h*.18);
      for(let j=0;j<2;j++){
        const side=j?1:-1,move=gait*Math.sin(stride+.76*side);
        place(3,2*i+j,-.061,.111,side*.038,0,0,-.34*move);
        place(4,2*i+j,.061,.095,side*.030,0,-.10*side*h,.47*move+.89*h+(activity==='forage'?.17*Math.sin(time*4.3+1.7*j):0));
      }
    }
    for(let i=0;i<batches.length;i++)batches[i]!.instanceMatrix.needsUpdate=true;
  };
  update(0);return {root,update};
}
