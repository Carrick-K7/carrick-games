import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { GOLF_RADIUS, golfHeight } from './villaGolfCourse.js';
import { createGolfTracer } from './villaGolfTracer.js';
import { createGolfPlayer, golfGripPoint } from './villaGolfPlayer.js';
import { GOLF_WINDUP, type VillaGolfState } from './villaGolf.js';
import { clamp, distance, PUTTER, WEDGE } from './villaGolfPhysics.js';

/** Shallow, staggered indentations and a dark putting mark on the actual
 * spinning sphere. Built only after a player first addresses a ball. */
function ballMesh(){
  const nx=72,ny=48,g=new THREE.SphereGeometry(GOLF_RADIUS,nx,ny);
  const p=g.getAttribute('position'),colours=new Float32Array(p.count*3);
  for(let i=0;i<=ny;i++){
    const across=Math.max(3,Math.round(Math.sin(i*Math.PI/ny)*24));
    for(let j=0;j<=nx;j++){
      const n=i*(nx+1)+j,shift=(Math.floor((i+1)/3)%2)*.5;
      const around=j*across/nx+shift,depth=i%3===0&&i!==0&&i!==ny&&Math.abs(around-Math.round(around))<.28?.989:1;
      const band=Math.abs(j/nx-.25)<.006&&i>17&&i<32;
      colours[n*3]=band?.012:depth;colours[n*3+1]=band?.09:depth;colours[n*3+2]=band?.07:depth*.94;
      p.setXYZ(n,p.getX(n)*depth,p.getY(n)*depth,p.getZ(n)*depth);
    }
  }
  g.setAttribute('color',new THREE.BufferAttribute(colours,3));g.computeVertexNormals();
  const ball=new THREE.Mesh(g,new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.36,emissive:0x33342d,emissiveIntensity:.43,
  }));
  ball.name='golf/ball';return ball;
}
function clubMesh(root:THREE.Group){
  // Build in address coordinates and swing about the grip. The face
  // passes through the ball once, on the downswing at t = 0.
  const club=new THREE.Group(),pivot=new THREE.Group(),base=new THREE.Group();
  club.name='golf/club';pivot.name='golf/swing';root.add(club);club.add(pivot);pivot.add(base);
  const chrome=villaMaterial('#dbe1df',.22,.56),leather=villaMaterial('#40251c',.77),
    enamel=villaMaterial('#104940',.29,.15),inlay=villaMaterial('#d6af6a',.34,.3),
    sole=villaMaterial('#141e20',.41,.1),ivory=villaMaterial('#ffefca',.52);
  const shaft=new VillaModelBuilder(base,'golf/shaft');
  const point=golfGripPoint;
  shaft.beam(point(0),point(.84),.0061,chrome,10);
  shaft.beam(point(.764),point(1.036),.014,leather,12);
  for(const t of [.042,.763,.793,.993,1.034])shaft.beam(point(t),point(t+.008),t<.1?.009:.0148,inlay,12);
  shaft.beam(point(0),point(.064),.008,enamel);
  for(let i=0;i<9;i++)shaft.beam(point(.804+i*.019),point(.807+i*.019),.0144,sole);
  shaft.finish();pivot.position.set(...point(.929));base.position.copy(pivot.position).negate();
  const wood=new VillaModelBuilder(base,'golf/head/wood');
  wood.ellipsoid(0,.035,-.078,.062,.034,.056,enamel);
  wood.box(0,.034,-.029,.101,.052,.011,chrome,.005);
  wood.box(0,.069,-.075,.004,.002,.035,ivory,0);
  wood.beam([-.039,.055,-.067],[.039,.055,-.067],.0025,inlay);
  for(let i=0;i<4;i++)wood.box(0,.019+.009*i,-.023,.089,.001,.0012,sole,0);
  const iron=new VillaModelBuilder(base,'golf/head/iron');
  iron.geometry(new THREE.BoxGeometry(.102,.057,.014),chrome,[0,.03,-.033],[-.39,0,0]);
  iron.box(0,.015,-.045,.095,.018,.014,sole,.004);
  iron.box(0,.025,-.046,.045,.004,.002,inlay,0);
  const putter=new VillaModelBuilder(base,'golf/head/putter');
  putter.box(0,.017,-.05,.126,.032,.054,sole,.006);
  putter.box(0,.017,-.023,.108,.024,.003,inlay,.001);
  putter.box(0,.033,-.051,.004,.001,.042,ivory,0);
  for(const sign of [-1,1])putter.box(sign*.052,.026,-.051,.012,.018,.046,chrome,.003);
  const heads=[wood.finish(),iron.finish(),putter.finish()];
  const player=createGolfPlayer(club,pivot,base);
  return (s:VillaGolfState)=>{
    const dt=s.elapsed-GOLF_WINDUP,isPutt=s.club===PUTTER;
    // A short putt can leave the camera behind both feet well after
    // impact. Hold the finish there until the shot ends. Cull long drives
    // only once the tracking camera has passed the original stance.
    club.visible=s.phase==='aim'||!!s.shot&&(dt<.41||distance(s.origin,s.ball)<12);
    if(!club.visible)return;
    // Leave a sightline to the ball at address, particularly past a
    // wood's tall face. Close the small gap as the backswing unwinds.
    const gap=(isPutt?.052:.122)*(!s.shot?1:clamp(-dt/GOLF_WINDUP,0,1));
    club.position.set(s.origin.x,s.origin.y-GOLF_RADIUS,s.origin.z);
    club.rotation.y=s.heading;
    const index=isPutt?2:s.club<2?0:1;
    heads.forEach((h,i)=>{h.visible=i===index;});
    const swing=!s.shot?0:dt<0?Math.sin(-dt/GOLF_WINDUP*Math.PI):-Math.sin(Math.min(.32,dt)/.64*Math.PI);
    player(s,swing*(isPutt?.21:s.club===WEDGE?.83:1.14)*(.4+.6*s.power),gap);
  };
}
function build(parent:THREE.Object3D){
  const root=new THREE.Group();root.name='villa/golf-round';root.userData.animated=true;parent.add(root);
  const ball=ballMesh(),updateClub=clubMesh(root),trace=createGolfTracer(root);root.add(ball);
  const shadowMat=new THREE.MeshBasicMaterial({color:0x172414,transparent:true,opacity:.34,depthWrite:false});
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(1,24),shadowMat);
  shadow.rotation.x=-Math.PI/2;root.add(shadow);
  const ring=(r:number,w:number,colour:number)=>{
    const ink=new THREE.MeshBasicMaterial({color:colour,transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false});
    const m=new THREE.Mesh(new THREE.RingGeometry(r-w,r,48),ink);m.rotation.x=-Math.PI/2;
    root.add(m);return m;
  };
  const locator=ring(.084,.009,0xffebae),landing=ring(1,.06,0xfce4a4),splash=ring(1,.047,0xd9eddf);
  const arc=new THREE.BufferGeometry();
  const position=new THREE.BufferAttribute(new Float32Array(120*3),3).setUsage(THREE.DynamicDrawUsage);
  arc.setAttribute('position',position);
  const guide=new THREE.Line(arc,new THREE.LineBasicMaterial({
    color:0xffe3a4,transparent:true,opacity:.82,depthWrite:false,
  }));
  guide.name='golf/carry-guide';guide.frustumCulled=false;root.add(guide);
  const tee=new THREE.Mesh(new THREE.CylinderGeometry(.011,.005,.047,12),villaMaterial('#f5e3bc',.6));
  root.add(tee);
  let previous:VillaGolfState|undefined,revision=-1;
  return {root,update(s:VillaGolfState){
    const p=s.ball,ground=golfHeight(p),high=Math.max(0,p.y-ground-GOLF_RADIUS);
    const aiming=s.phase==='aim';
    tee.visible=s.club!==PUTTER&&s.lie==='tee'&&(!s.strokes&&aiming||s.strokes===1&&!!s.shot);
    if(tee.visible)tee.position.set(s.origin.x,s.origin.y-GOLF_RADIUS-.023,s.origin.z);
    ball.position.set(p.x,p.y,p.z);
    const travel=distance(p,s.origin);
    ball.rotation.set(travel/GOLF_RADIUS,s.heading,0,'YXZ');
    shadow.position.set(p.x,ground+.002,p.z);
    shadow.visible=p.y>ground;shadow.scale.set(.04+high*.008,.031+high*.008,1);
    shadowMat.opacity=.44/(1+high*.25);
    locator.visible=p.y>ground&&!s.shot;
    if(locator.visible)locator.position.set(p.x,ground+.003,p.z);
    guide.visible=landing.visible=aiming;
    if(aiming&&(s!==previous||s.revision!==revision)){
      previous=s;revision=s.revision;
      const n=Math.min(s.path.length,position.count);
      for(let i=0;i<n;i++){
        const q=s.path[i];position.setXYZ(i,q.x,q.y+.006,q.z);
      }
      arc.setDrawRange(0,n);position.needsUpdate=true;
      const target=s.preview;
      landing.position.set(target.x,golfHeight(target)+.009,target.z);
      landing.scale.setScalar(clamp(s.forecast*.012,.044,2));
    }
    splash.visible=s.event==='water'&&!!s.impact&&s.elapsed<2.8;
    if(splash.visible){
      const q=s.impact!;splash.position.set(q.x,golfHeight(q)+.013,q.z);
      splash.scale.setScalar(.12+.66*s.elapsed);splash.material.opacity=Math.max(0,1-s.elapsed/2.8);
    }
    updateClub(s);
    trace(s);
  }};
}

/** Hidden visits have no active golf meshes or render targets. */
export function createGolfModel(scene:THREE.Object3D){
  let model:ReturnType<typeof build>|undefined;
  return (s?:VillaGolfState)=>{
    if(!s||s.phase==='idle'){if(model)model.root.visible=false;return;}
    model??=build(scene);
    model.root.visible=true;model.update(s);
  };
}
