import { GRAND_JET_CABIN_LAYOUT as cabin, g700Zone, G700_ZONES } from './villaGrandJetCabinLayout.js';
import { VILLA_GRAND_JET as jet, grandJetSkinX } from './villaGrandJetModelDatums.js';
import type { VillaGrandJetVisit } from './villaGrandJetVisit.js';

const ports=jet.windows.z;
export const GRAND_STOPS=[
  {id:'pilot',zh:'驾驶舱',en:'Flight deck',z:cabin.pilotApproach.z},
  {id:'door',zh:'舷梯',en:'Stairs',z:jet.door.z},
  ...G700_ZONES.map((zone,i)=>({...zone,id:'zone'+i,z:[-7.54,-5.06,-2.24,.55,3.47,5.90][i]}))
];
export function nearGrandPane(z:number){
  return ports.reduce<number>((a,v,i)=>Math.abs(v-z)<Math.abs(ports[a]-z)?i:a,0);
}

export function grandWindowView(slot:number){
  if(!Number.isInteger(slot)||slot<0||slot>=ports.length*2)return null;
  const z=ports[slot%ports.length],side=slot<ports.length?-1:1;
  const y=jet.windows.y;
  return {x:side*(grandJetSkinX(y,z)-.323),y:y+.032,z,yaw:-side*Math.PI/2,pitch:-.163,fov:73,gaze:0};
}

type Spot=typeof GRAND_STOPS[number];
type Stop={spot:Spot;pane:number};

/** An assistant for the existing walk controller. The avatar stays in the
 * aisle while a window is inspected. No camera walk through the furniture. */
export class GrandPassage{
  private goal:Stop|null=null;
  private pane=-1;
  yaw=0;
  pitch=0;
  pan(dx:number,dy:number){
    if(!this.looking||!Number.isFinite(dx+dy))return;
    this.yaw=Math.min(.48,Math.max(-.48,this.yaw+dx));
    this.pitch=Math.min(.5,Math.max(-.38,this.pitch+dy));
  }
  get walking(){return this.goal?.spot.id??'';}
  get window(){return this.pane;}
  get looking(){return this.pane!==-1;}
  get destination(){return this.goal?.pane??-1;}
  cancel(){this.goal=null;this.pane=-1;this.yaw=this.pitch=0;}
  request(v:VillaGrandJetVisit,id:string,zh:boolean){
    const t=(cn:string,en:string)=>zh?cn:en;
    if(v.phase!=='cabin')return t('请先进入客舱。','Enter the passenger cabin first.');
    const suite=v.suite;
    const slot=/^pane(?:[0-9]|1[0-9])$/.test(id)?Number(id.slice(4)):-1;
    const view=grandWindowView(slot);
    let spot=GRAND_STOPS.find(s=>s.id===id);
    if(view){
      // The first suite pane falls just aft of the pocket door.
      const z=Math.abs(view.z-1.95)<.215?2.23:view.z;
      spot={...GRAND_STOPS[g700Zone(z)+2],z};
    }
    if(!spot)return t('请选择舱区。','Choose a cabin area.');
    if(suite.resting&&(!view||g700Zone(view.z)!==g700Zone(v.eye.z)||suite.windowRow(v.eye.z)!==slot%10))
      return suite.belt?t('请先松开安全带，再起身。','Unbuckle and stand first.'):t('请先起身。','Stand first.');
    if(spot.id==='door'&&suite.crew)return t('飞行中舱门锁定。','The door is locked in flight.');
    if(suite.lavLock&&spot.z<4.87)return t('请先打开卫浴门锁。','Unlock the washroom door first.');
    if(suite.divider&&(v.eye.z<1.95)!==(spot.z<1.95))
      return t('请先打开套房隔门。','Open the suite partition first.');
    this.cancel();
    if(view&&suite.resting)this.pane=slot;
    else this.goal={spot,pane:slot};
    return '';
  }
  step(v:VillaGrandJetVisit,dt:number){
    if(!this.goal||!(dt>0)||!Number.isFinite(dt))return null;
    if(v.phase!=='cabin'||v.suite.resting){this.cancel();return null;}
    const {spot,pane}=this.goal;
    const max=1.18*Math.min(.25,dt),near=Math.abs(spot.z-v.eye.z)<.008;
    // Turn into the port vestibule only on the door centreline.
    const closeToDoor=Math.abs(v.eye.z-jet.door.z)<.32;
    const x=near&&spot.id==='door'?-.62:closeToDoor?0:v.eye.x;
    const dx=x-v.eye.x,dz=near?0:spot.z-v.eye.z;
    const lateral=Math.abs(dx)>.008;
    const amount=lateral?dx:dz;
    let moved=0;
    if(Math.abs(amount)>.008){
      const axis=Math.min(1,Math.max(-1,amount/max));
      moved=v.walk(lateral?0:-axis,lateral?axis:0,0,Math.min(.25,dt));
      if(moved<.00001){this.cancel();return {moved,blocked:true,end:false,yaw:null};}
    }
    const end=Math.abs(spot.z-v.eye.z)<.008&&(spot.id==='door'?Math.abs(v.eye.x+.62)<.008:v.eye.x>=-.13);
    const yaw=end&&spot.id==='door'?Math.PI*.5:end&&spot.id==='pilot'?0:
      lateral?(dx<0?Math.PI*.5:-Math.PI*.5):Math.abs(dz)>.04?dz>0?Math.PI:0:null;
    if(end){
      this.goal=null;this.pane=pane;v.selection=0;
    }
    return {moved,blocked:false,end,yaw};
  }
}
