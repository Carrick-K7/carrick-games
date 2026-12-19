// Separate source observations from the local time plan. No phase information in OSM.
import {roads} from './geodata.js'
import {signalInfo,rules,speedLimits,extraHubs,assignment} from './traffic-data.js'
const {cos:C,sin:S,hypot,abs,min,max}=Math;
export {rules,speedLimits}
const hubs=[
 [5,-6,'布龙路 · 坂雪岗大道','布龙路',36,31,12,10,40],
 [-1034,-6,'布龙路 · 五和大道','布龙路',36,31,12,10,42],
 [-1048,-650,'吉华路 · 五和大道','吉华路',29,32,11,10,26],
 [-310,-969,'吉华路 · 坂雪岗大道','吉华路',33,29,11,10,8],
 [-1024,568,'永香路 · 五和大道','五和大道',35,24,10,9,56],
 [-1033,88,'布龙路辅路 · 五和大道','五和大道',36,23,0,0,18],
 [-1539,866,'华南路 · 民康路','民康路',26,23,0,0,36],
 [-358,854,'永香路 · 虎山路','永香路',27,23,0,0,16],
 [-646,636,'永香路 · 和南路','永香路',28,22,0,0,31],
 [152,805,'永香路','永香路',27,20,0,0,22],
 [-80,-338,'坂雪岗大道','坂雪岗大道',42,18,0,0,8],
 [-1686,916,'民康路','民康路',26,23,0,0,5]
];
export const controllers=hubs.concat(extraHubs).map(([x,z,name,main,g1,g2,l1,l2,offset],id)=>{
 let cycle=0,steps=[];
 for(let [key,length] of [[0,g1],[1,l1],[2,g2],[3,l2]])if(length){
  steps[key]={start:cycle,length};cycle+=length+5 // yellow + all-red
 }
 return {id,x,z,name,main,cycle,steps,offset}
});
export const approaches=[];
export function prepareSignals(){
 if(approaches.length)return;
 // Three additional approaches at WUHE. No coordinates attributed to OSM signal features.
 for(const [a,b,id,ref] of [...signalInfo,[-1059,3,0,1130935651],[-1009,-15,0,1450163616],[-1027,22,0,776892277]]){
  let w=roads.find(w=>w.id===ref&&w.seg.some(q=>Math.hypot(q.x-a,q.z-b)<.03))||roads.find(w=>w.id===ref);
  if(!w)continue;
  const hub=assignment[id]?controllers[assignment[id][0]]:controllers.slice(0,12).reduce((u,v)=>hypot(v.x-a,v.z-b)<hypot(u.x-a,u.z-b)?v:u);
  let h=0,x=0,z=0,at=0,best=1e6;
  for(let q of w.seg){
   let d=min(q.l,max(0,(a-q.x)*q.u+(b-q.z)*q.v)),xx=q.x+d*q.u,zz=q.z+d*q.v,k=hypot(a-xx,b-zz);
   if(k<best){best=k;h=q.a;x=xx;z=zz;at=q.at+d}
  }
  const axis=assignment[id]?assignment[id][1]:w.n===hub.main?0:2;
  const restrictions=rules.filter(t=>t[1]===ref&&hypot(t[3]-x,t[4]-z)<60);
  const mandatoryLeft=restrictions.some(t=>t[5]==='only_left_turn');
  const left=!!hub.steps[axis+1]&&!restrictions.some(t=>t[5]==='only_straight_on');
  approaches.push({x,z,h,id,w,at,hub,axis,left,mandatoryLeft,restrictions,key:id||'via-'+ref,s:S(h),c:C(h),wide:w.w,stop:hub.id===0?3.9:2.35})
 }
}
export function phase(sig,time,turn=false){
 const {hub,axis,left}=sig,{cycle,offset,steps}=hub;
 const step=steps[axis+Number(left&&turn)],t=(time+offset+cycle-step.start)%cycle;
 const status=t<step.length?0:t<step.length+3?1:2;
 const remain=(status===0?step.length:status===1?step.length+3:cycle)-t;
 const cross=steps[2-axis],walk=(time+offset+cycle-cross.start)%cycle;
 return {status,remain,walk,walkLen:cross.length,ped:walk<cross.length-3,sec:Math.ceil(remain)}
}
export function approaching(c,time,half=2.6){
 if(Math.abs(c.elev||0)>1.28)return null;
 let best=null,dist=145;
 for(let sig of approaches){
  let x=sig.x-c.x,z=sig.z-c.z;
  if(abs(x)>158||abs(z)>158)continue;
  let cos=C(c.h-sig.h),d=x*sig.s-z*sig.c-half*cos-sig.stop,lateral=-x*sig.c-z*sig.s;
  if(d<-.35||d>dist||cos<.79||abs(lateral)>sig.wide+min(2.8,.035*d))continue;
  let left=sig.mandatoryLeft||sig.left&&(c.blink===-1||c.blink!==1&&lateral< -sig.wide+2*sig.wide/sig.w.l-.18);
  best={sig,d,lat:lateral,left,...phase(sig,time,left)};dist=d
 }
 return best
}
export function bindRoute(route,name){
 const stops=[];
 for(let sig of approaches)if(sig.w.n===name){
  let best=.08,at=-1;
  for(let q of route){
   if(C(q.a-sig.h)<.78)continue
   let d=min(q.l,max(0,(sig.x-q.x)*q.u+(sig.z-q.z)*q.v));
   let k=hypot(sig.x-q.x-q.u*d,sig.z-q.z-q.v*d);
   if(k<best){best=k;at=q.at+d-sig.stop}
  }
  if(at>=0)stops.push({at,sig})
 }
 return stops
}
export const ruleName={no_right_turn:'禁止在节点直接右转',only_straight_on:'仅准直行',only_left_turn:'仅准左转',no_left_turn:'禁止左转'};
export function advisory(c,q){
 if(!q)return '';
 const w=q.way,sign=C(c.h-q.a);
 if(w.o&&sign<-.76&&c.v>1)return '单行道 · 请勿逆行';
 const a=rules.find(a=>a[1]===w.id&&hypot(c.x-a[3],c.z-a[4])<65&&(a[3]-c.x)*S(c.h)-(a[4]-c.z)*C(c.h)>0);
 if(a&&(a[5]!=='no_right_turn'||c.blink===1))return ruleName[a[5]]+(a[5]==='no_right_turn'?' · 注意提前分流':'');
 if(speedLimits[w.id])return '限速 '+speedLimits[w.id]+' km/h';
 return ''
}
