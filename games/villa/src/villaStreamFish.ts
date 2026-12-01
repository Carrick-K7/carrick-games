import * as THREE from 'three';
import { AlpineSkin } from './villaAlpineRetreatMesh.js';
import { smooth } from './villaRiparianGround.js';
import { VILLA_STREAM, villaStreamSectionAt, type VillaStreamSection } from './villaStream.js';
import type { VillaPosition } from './villaWorld.js';

// Three small loose shoals, not aquarium fish set loose in an opaque ribbon.
// The two bridge stations sit on OPPOSITE sides of the deck; the third is a
// quiet downstream glide. Across-bank offsets are fractions of the wet half span.
const stations=[-4,4.5,19.45] as const;
const shoals=[
  // Leave the dense shingle/flag-iris pinch around X=-5.4 to the bank plants.
  [[-3.94,-.17,.286],[-3.23,.13,.238],[-.12,-.22,.202],[.61,-.21,.263],[.87,.19,.181]],
  [[-1.16,-.11,.265],[-.74,.22,.312],[-.24,-.23,.212],[.16,.12,.228],[.92,-.11,.194],[1.56,.04,.247]],
  [[-1.27,-.13,.294],[-.73,.25,.219],[-.23,-.35,.272],[.11,.05,.253],[.76,.29,.179],[1.02,-.17,.208]],
] as const;
export const VILLA_STREAM_FISH = shoals.flatMap((shoal,station)=>shoal.map(([dx,lane,length],i)=>({
  station,x:stations[station]+dx,lane,length,phase:(i*.73+station*2.11),
  // One or two bolder fish in each shoal make a slightly wider feeding loop.
  reach:i===1||i===4?.53:.26+.034*(i%3),pace:.565+.029*station,
})));
type Fish=typeof VILLA_STREAM_FISH[number];
export interface StreamFishPose extends VillaPosition { yaw:number;roll:number;pitch:number;tail:number; section:VillaStreamSection; forward:VillaStreamSection }
export const createStreamFishPose=():StreamFishPose=>({x:0,y:0,z:0,yaw:0,roll:0,pitch:0,tail:0,section:{x:0,z:0,halfWidth:0},forward:{x:0,z:0,halfWidth:0}});

/** Absolute game-clock motion, independent of view switches/frame rate. Face
 * into the incident current even when drifting backwards relative to the bank.
 * The small cross-channel ellipse gives the foraging turn a finite radius. */
export function sampleStreamFish(f:Fish,time:number,out:StreamFishPose) {
  const p=f.phase,group=.32*time+f.station,g=time*f.pace+.14*p+.18*Math.sin(group)+.04*Math.sin(.60*time+p);
  const dg=f.pace+.0576*Math.cos(group)+.024*Math.cos(.60*time+p),slow=.28*time+f.station;
  const surge=Math.sin(g), side=Math.cos(g), wav=.77*time+p;
  const x=f.x+f.reach*surge+.14*Math.sin(slow)+.043*Math.sin(wav);
  const dx=f.reach*side*dg+.0392*Math.cos(slow)+.03311*Math.cos(wav);
  const s=villaStreamSectionAt(x,out.section)!,b=villaStreamSectionAt(x+.06,out.forward)!;
  const bankTangent=(b.z-s.z)/.06;
  const lane=f.lane+.122*side+.046*Math.sin(.39*time+p);
  const dz=bankTangent*dx+s.halfWidth*(-.122*surge*dg+.01794*Math.cos(.39*time+p));
  const current=VILLA_STREAM.flowMetresPerSecond/Math.hypot(1,bankTangent);
  const ux=dx-current,uz=dz-current*bankTangent,speed=Math.hypot(ux,uz);
  out.x=x;out.z=s.z+lane*s.halfWidth;
  // The entire route is INSIDE both -42 cm shelves (bank edges are -12 cm).
  // Hold in the middle layer; don't stick the belly or caudal fin on the bed.
  out.y=-.299+.027*Math.sin(.53*time+p)+.013*Math.cos(.83*time+p*1.9);
  // At the instant drift equals current, atan2 of the near-zero relative
  // velocity would flip a whole fish in a frame. Keep its upstream set; the
  // bolder feeding loop gets a finite, handed turn into and out of the eddy.
  const angle=Math.atan2(uz-ux*bankTangent,Math.max(.092,-ux-uz*bankTangent));
  const turning=smooth((f.reach-.32)/.17)*smooth((side-.23)/.75);
  out.yaw=Math.PI-Math.atan(bankTangent)+angle*(1-turning)+(f.lane<0?-1:1)*(2.66+.13*surge)*turning;
  out.pitch=.034*Math.sin(.53*time+p+.5);out.roll=.086*Math.cos(g-.24);
  out.tail=(.12+Math.min(.49,speed*1.07))*Math.sin(time*(10.1+2.7*(.30-f.length)/.12)+p*2.1+1.1*surge);
  return out;
}

function streamDace(){
  const hide=new AlpineSkin(),tail=new AlpineSkin();
  const spine=new THREE.Color('#7a8963'),shoulder=new THREE.Color('#b7c2a0'),line=new THREE.Color('#4a5954');
  const flank=new THREE.Color('#d7d8c0'),chin=new THREE.Color('#e1dac4'),ray=new THREE.Color('#9d946e');
  const wet=new THREE.Color('#1a2426'),iris=new THREE.Color('#d9cc91');
  // Low snout, long shoulders, narrow peduncle. The two dark margins on a pale
  // lateral flash read from the bridge; the dorsum isn't painted silver like a flank.
  hide.body([[-.346,.007,0,0],[-.317,.008,.035,.025],[-.24,.005,.045,.033],[-.14,.001,.087,.054],
    [.016,0,.13,.075],[.145,-.005,.133,.079],[.257,.002,.105,.069],[.355,.009,.085,.058],
    [.436,-.005,.052,.04],[.484,-.014,.022,.022],[.494,-.012,0,0]],16,
    (x,up)=>up>.67?spine:up>.29?shoulder:up>-.04&&x<.31?line:up>-.6?flank:chin);
  hide.lobe([[.08,.108,0],[.004,.203,-.006],[-.102,.173,.005],[-.122,.079,0]],[.004,.146,0],[0,0,.009],ray);
  hide.lobe([[-.117,-.067,0],[-.197,-.139,0],[-.215,-.046,0]],[-.17,-.082,0],[0,0,.006],ray);
  for(const h of [-1,1]){
    hide.lobe([[.202,-.033,h*.066],[.040,-.086,h*.153],[.062,-.099,h*.12],[.158,-.076,h*.066]],
      [.112,-.074,h*.101],[0,.007,0],ray);
    hide.lobe([[.008,-.094,h*.045],[-.099,-.139,h*.103],[-.082,-.127,h*.081]],[-.054,-.119,h*.075],[0,.004,0],ray);
    hide.oval(.343,.028,h*.054,.031,.030,.015,iris,10);hide.oval(.348,.029,h*.064,.022,.022,.009,wet,10);
  }
  // Forked caudal lobes have finite section and ray direction; pivot is inside
  // the peduncle so tail motion never opens a gap between body and fin.
  tail.body([[-.093,0,0,0],[-.065,.004,.039,.014],[-.018,.004,.031,.023],[.029,.007,.031,.024],[.049,.007,0,0]],10,()=>shoulder);
  tail.lobe([[.008,.025,0],[-.095,.113,0],[-.199,.126,.003],[-.139,.012,0],[-.086,-.013,0],[-.012,-.016,0]],[-.094,.048,0],[0,0,.009],ray);
  tail.lobe([[.007,-.019,0],[-.093,-.01,0],[-.139,.012,0],[-.198,-.105,-.003],[-.113,-.087,0]],[-.095,-.046,0],[0,0,.008],ray);
  return [hide.finish(),tail.finish()] as const;
}
export function addVillaStreamFish(parent:THREE.Object3D){
  const root=new THREE.Group();root.name='north-stream-shoals';root.userData.animated=true;parent.add(root);
  const fish=VILLA_STREAM_FISH,mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.035,side:THREE.DoubleSide});
  mat.name='stream / pewter scales and amber fins';const [body,fin]=streamDace();
  const bodies=new THREE.InstancedMesh(body,mat,fish.length), tails=new THREE.InstancedMesh(fin,mat,fish.length);
  bodies.name='stream-dace';tails.name='stream-caudal-fins';root.add(bodies,tails);
  const pigment=new THREE.Color();
  for(const m of [bodies,tails]){
    m.receiveShadow=true;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Cover the entire motion, not only the first cached ray/frustum test.
    m.boundingBox=new THREE.Box3(new THREE.Vector3(-9,-.49,-41.5),new THREE.Vector3(23,-.12,-33));
    m.boundingSphere=m.boundingBox.getBoundingSphere(new THREE.Sphere());
    fish.forEach((f,i)=>m.setColorAt(i,pigment.setRGB(.84+.13*Math.cos(f.phase),.85+.10*Math.cos(f.phase*.9),.82+.11*Math.sin(f.phase))));
  }
  const pose=createStreamFishPose(),frame=new THREE.Object3D(),joint=new THREE.Matrix4(),bend=new THREE.Matrix4();
  let last=NaN;
  const update=(time:number,eye?:VillaPosition)=>{
    root.visible=!eye||(eye.x-7)**2+(eye.z+37)**2+eye.y**2<85**2;
    if(!root.visible||!Number.isFinite(time)||time===last)return;
    last=time;
    for(let i=0;i<fish.length;i++){
      const f=fish[i]!;sampleStreamFish(f,time,pose);
      frame.position.set(pose.x,pose.y,pose.z);frame.rotation.set(pose.roll,pose.yaw,pose.pitch,'YXZ');frame.scale.setScalar(f.length);frame.updateMatrix();
      bodies.setMatrixAt(i,frame.matrix);joint.makeTranslation(-.31,0,0).multiply(bend.makeRotationY(pose.tail)).premultiply(frame.matrix);tails.setMatrixAt(i,joint);
    }
    bodies.instanceMatrix.needsUpdate=tails.instanceMatrix.needsUpdate=true;
  };
  update(0);return {root,update};
}
