import * as THREE from 'three';
import { stock,turn,type Point,type Profile } from './villaFurnitureForms.js';
import { lampCut,shadeFormer,paperHoops,type ShadeForm } from './villaSalonShade.js';
import { lampTurn } from './villaLampLathe.js';

export type HouseLamp='standard'|'swing'|'lantern'|'bedside';
export type LampFinish='brass'|'black'|'walnut'|'oak'|'ceramic'|'enamel'|'porcelain'|'cord'|'linen';
export type RenderPart=(finish:LampFinish,shape:THREE.BufferGeometry,centre:THREE.Vector3)=>void;
type Spine=[...Point,number];
const tau=2*Math.PI;
const up=new THREE.Vector3(0,1,0);

// Ease the flex over its saddle and into the floor grommet. Cubic
// interpolation can overshoot the horizontal table at the two turns.
// Use a convex corner cut so the entire sheath stays above its support.
function easeFlex(spine:Spine[],steps:number){
  const mix=(a:Spine,b:Spine,t:number):Spine=>[
    THREE.MathUtils.lerp(a[0],b[0],t),THREE.MathUtils.lerp(a[1],b[1],t),
    THREE.MathUtils.lerp(a[2],b[2],t),THREE.MathUtils.lerp(a[3],b[3],t)];
  for(let k=0;k<steps;k++){
    const next=[spine[0]];
    for(let j=1;j<spine.length;j++){
      const a=spine[j-1],b=spine[j];
      if(j>1)next.push(mix(a,b,.235));
      if(j<spine.length-1)next.push(mix(a,b,.765));
    }
    next.push(spine[spine.length-1]);spine=next;
  }
  return spine;
}

export function lampCentre(style:HouseLamp,tall:boolean){
  if(style==='swing'){
    const scale=tall?1:.71;
    const axis=up.clone().applyEuler(new THREE.Euler(.24,0,.23));
    const mount=new THREE.Vector3(.320*scale,(tall?1.38:.374)+.071*scale,.013);
    return mount.addScaledVector(axis,-.192*scale).addScaledVector(axis,.192*scale*.26);
  }
  return new THREE.Vector3(0,style==='lantern'?1.419:tall?1.65-.405*.22:.485-.227*.22,0);
}

/** Keep the light point at the centre of the frosted globe. Model only
 * the opal envelope here. Its intensity comes from the room control. */
export function opalBulb(style:HouseLamp,tall:boolean){
  const scale=style==='swing'?(tall?1:.71):1;
  const radius=style==='lantern'?.052:style==='swing'?.038*scale:tall?.047:.034;
  const contour:Profile=[[0,-1.27],[.33,-1.27],[.47,-1.21],[.52,-1.06],[.66,-.84],[.80,-.625]];
  for(let i=0;i<=11;i++){
    const a=-.498+i*(.498+Math.PI/2)/11;
    contour.push([i===11?0:Math.cos(a),Math.sin(a)]);
  }
  const g=turn(contour.map(([r,h])=>[radius*r,radius*h]),40);
  if(style==='swing')g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(.24,0,.23+Math.PI)));
  return g;
}

/** A fixture is built in metres around its own base. Socket and top
 * ring heights come directly from the cut pattern, including the tea
 * lantern whose origin is the floor. */
export function lampMetal(emit:RenderPart,tall:boolean,style:HouseLamp,fine:boolean,phase=0) {
  const lamp=lampCentre(style,tall);
  const paint=(key:LampFinish,g:THREE.BufferGeometry)=>emit(key,g,lamp);
  const plate=(key:LampFinish,profile:Profile,sides=fine?48:16)=>paint(key,turn(profile,sides));
  const rod=(key:LampFinish,line:Spine[],n=fine?10:6)=>paint(key,stock(line,n));
  const hoop=(key:LampFinish,r:number,y:number,bore:number,steps=fine?96:32)=>{
    const g=new THREE.TorusGeometry(r,bore,fine?8:4,steps);
    paint(key,g.rotateX(Math.PI/2).translate(0,y,0));
  };
  const joint=(key:LampFinish,x:number,y:number,z:number,r:number,len:number)=>{
    paint(key,turn([[0,-len],[r*.72,-len],[r,-len+.001],[r,len-.001],[r*.8,len],[0,len]],fine?28:12)
      .rotateX(Math.PI*.5).translate(x,y,z));
  };

  // The flexible lead exits the rear gland and drops into a flush
  // service plate. Everything beyond the grommet is below the support.
  function flex(radius:number,h:number,scale=1){
    const x=radius+.057*scale,z=-.097*scale;
    // The fitting for a desk lamp is brought around the left of the
    // base, inside the writing surface and away from its paper pad.
    const d=style==='swing'&&tall?-1:1,rr=radius*d;
    const y=.00315;
    const lead:Spine[]=[
      [rr*.945,h,0,.0032],[rr,h,0,.00322],[rr+.009*d,h,0,.0032],
      [rr+.023*d,h*.71,-.003,.0032],[rr+.033*d,y+.002,-.008,.00312],
      [rr+.044*d,y,-.019,.0031],[d*(x+.014*scale),y,z*.44,.0031],
      [d*(x+.018*scale),y,z*.67,.0031],[d*(x+.014),y+.005,z+.01,.0031],
      [d*(x+.009),.012,z+.004,.0031],[d*(x+.004),.013,z,.0031],
      [d*x,.010,z,.0031],[d*x,.005,z,.0031]
    ];
    rod('cord',easeFlex(lead,fine?3:1),fine?14:7);
    rod('black',[[rr-.006*d,h,0,.0075],[rr+.003*d,h,0,.0065],[rr+.006*d,h,0,.0056],
      [rr+.011*d,h-.00064,0,.0041]],fine?20:8);
    const plug:Profile=[[.004,0],[.019,0],[.019,.0013],[.018,.0024],[.008,.0024],[.006,.004],[.004,.004]];
    paint('brass',turn(plug,fine?32:12).translate(d*x,0,z));
    paint('cord',turn([[0,.0012],[.006,.003],[.006,.0046],[.004,.006],[0,.006]],fine?20:8).translate(d*x,0,z));
  }

  if(style==='swing'){
    const end=tall?1.38:.374,scale=tall?1:.71;
    paint('brass',lampTurn('readingShoe',fine,scale));
    plate('cord',[[.024*scale,0],[.177*scale,0],[.177*scale,.004],[.024*scale,.004]]);
    flex(.198*scale,.017*scale,scale);
    plate('black',[[.026*scale,.055*scale],[.027*scale,.066*scale],[.023*scale,.085*scale],
      [.017*scale,.101*scale],[.014*scale,end-.047*scale],[.018*scale,end-.036*scale],
      [.018*scale,end-.01*scale]]);
    joint('brass',0,end,0,.030*scale,.021*scale);
    for(const sign of [-1,1]){
      const z=sign*.022*scale;
      joint('black',0,end,z,.018*scale,.005*scale);
      joint('brass',0,end,sign*.028*scale,.009*scale,.0035);
    }
    const path=[
      [0,0,0,16],[51,32,0,15],[115,65,-1.2,13.9],[206,109,-3,13.4],
      [254,124,-5,13],[275,125,-3,13],[291,121,1,13],[308,111,5,13],
      [318,96,9,13.5],[321,82,12,14],[320,71,13,14]
    ];
    const jointPath:Spine[]=path.map(([x,y,z,r])=>[x*scale*.001,end+y*scale*.001,z*.001,r*scale*.001]);
    rod('brass',easeFlex(jointPath,fine?2:1),fine?32:14);
    // A thumb latch sets the angle. Its ball closes against the brass
    // saddle, and the top of the arm meets the pivot in the shade neck.
    joint('black',0,end,-.034*scale,.008*scale,.006);
    rod('brass',[[0,end,-.038*scale,.0047],[-.031*scale,end+.043*scale,-.038*scale,.0047],
      [-.043*scale,end+.059*scale,-.038*scale,.0071]],fine?16:6);
    const rotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(.24,0,.23));
    const axis=up.clone().applyQuaternion(rotation);
    const mount=new THREE.Vector3(.320*scale,end+.071*scale,.013);
    const foot=mount.clone().addScaledVector(axis,-.192*scale);
    const aim=(g:THREE.BufferGeometry)=>g.applyQuaternion(rotation).translate(foot.x,foot.y,foot.z);
    paint('enamel',aim(lampTurn('pressing',fine,scale)));
    paint('porcelain',aim(lampTurn('vitreous',fine,scale)));
    const socket:Profile=[[14,93],[22,93],[25,98],[25,110],[23,115],[20,122],[19,173],
      [17.6,180],[17.6,192],[27,192],[27,195],[24,197],[22,199],[17.5,207],[0,210]];
    paint('brass',aim(turn(socket.map(([r,h])=>[r*scale*.001,h*scale*.001]),fine?40:12)));
    for(const y of [100,106,111])paint('black',aim(turn([[.022*scale,(y-2)*scale*.001],[.0259*scale,(y-1)*scale*.001],
      [.0259*scale,(y+1)*scale*.001],[.022*scale,(y+2)*scale*.001]],fine?36:12)));
    // A press switch with a raised insulating bezel on the base.
    paint('black',turn([[.011,0],[.012,.004],[.012,.009],[.010,.011],[0,.011]],fine?32:12)
      .translate(.119*scale,.038*scale,.03*scale));
    paint('brass',turn([[.0076,.010],[.0077,.013],[.0067,.014],[0,.014]],fine?24:10)
      .translate(.119*scale,.038*scale,.03*scale));
    return;
  }

  const rice=style==='lantern',k=tall?1:.63;
  const form:ShadeForm=rice?'rice':tall?'gathered':'bedside';
  const origin=rice?0:tall?1.65:.485;
  const h=rice?.54:tall?.405:.227;
  const lower=rice?1.28:origin-h/2;
  const radius=rice?.052:tall?.047:.034;
  const neck=lamp.y-radius*1.24;
  const start=rice?1.226:tall?1.33:.268;
  if(rice){
    paint('walnut',lampTurn('paperFoot',fine));
    // Flush floor supply through the existing 14 mm bore. A loose
    // lead here would lie in the narrow passage beside the tea mat.
    plate('black',[[.00325,0],[.00698,0],[.00698,.072],[.0063,.074],
      [.00325,.074],[.00325,0]],fine?32:12);
    plate('cord',[[0,0],[.0032,0],[.0032,.085],[0,.085]],fine?24:8);
    plate('oak',[[.038,.074],[.037,.083],[.032,.106],[.030,.167],[.025,.270],[.018,.845],
      [.019,1.166],[.022,1.215],[.026,1.226]]);
    hoop('brass',.031,.125,.0019);
  }else if(tall){
    plate('cord',[[.014,0],[.171,0],[.171,.004],[.014,.004]]);
    paint('brass',lampTurn('shoe',fine));
    paint('walnut',lampTurn('walnut',fine));
    hoop('black',.195,.021,.0012);
    hoop('brass',.0486,.123,.0018);
    flex(.196,.0155);
  }else{
    paint('walnut',lampTurn('plinth',fine));
    paint('ceramic',lampTurn('celadon',fine));
    flex(.088,.0105);
    hoop('brass',.075,.0227,.0018);
    plate('black',[[.006,.019],[.006,.27],[0,.27]]);
  }
  // Socket shoulder, knurled grip and pull switch at the real opening.
  const collar=lower-.009*k;
  plate('brass',[[.006,start],[.034,start],[.035,start+.0025],[.035,start+.005],
    [.033,start+.0075],[.027*k,start+.013],[.019*k,start+.021],[.018*k,collar-.014*k],
    [.026*k,collar-.008*k],[.028*k,collar+.009*k],[.028*k,neck-.007*k],
    [.024*k,neck],[.014*k,neck],[.008*k,start+.003],[.006,start]]);
  hoop('black',.0281*k,collar-.002*k,.0013*k);
  hoop('brass',.0281*k,neck-.009*k,.0015*k);
  const side=phase<0?-1:1;
  const end=lower-.090*k,gate=collar+.014*k;
  rod('brass',[[side*.022*k,gate,0,.004*k],[side*.036*k,gate,0,.004*k],
    [side*.042*k,gate-.004*k,0,.003*k],[side*.042*k,gate-.009*k,0,.0023*k]]);
  rod('cord',[[side*.042*k,gate-.008*k,0,.00125*k],[side*.042*k,end,0,.00125*k]]);
  paint('walnut',turn([[0,-.025],[.006,-.024],[.0074,-.018],[.004,-.005],[.004,0],[0,0]]
    .map(([x,y])=>[x*k,y*k]),fine?16:7).translate(side*.042*k,end,0));
  if(fine)for(let i=0;i<6;i++)paint('brass',new THREE.SphereGeometry(.0021*k,8,5)
    .translate(side*.042*k,end+(.006+i*.012)*k,0));

  const depth=rice?.012:tall?.0143:.0087;
  const wire=rice?.00145:.00147*k;
  const tie=rice?'oak':'brass';
  const row=(u:number)=>shadeFormer(form,u)-depth;
  const bands=rice?paperHoops:[.012,.988];
  for(const t of bands)hoop(tie,row(t),lower+h*t,1.16*wire);
  const total=rice?6:3;
  for(let i=0;i<total;i++){
    const a=tau*i/total;
    const bend=(r:number,y:number,t:number):Spine=>[r*Math.cos(a),y,-r*Math.sin(a),t];
    if(!rice||i%2===0)rod(tie,[bend(.026*k,collar+.005*k,wire*1.34),
      bend(.066*k,collar+.003*k,wire*1.14),bend(row(.012)-.017*k,lower+.003,wire),
      bend(row(.012),lower+.012*h,wire)]);
    const steps=rice?(fine?36:12):1;
    const curve:Spine[]=[];
    for(let j=0;j<=steps;j++){
      const u=.012+.976*j/steps;
      curve.push(bend(row(u),lower+h*u,wire));
    }
    rod(tie,curve);
    for(const t of [.012,.988]){
      const hem=t<.5?0:1;
      rod(tie,[bend(row(t),lower+h*t,wire),
        bend(shadeFormer(form,hem)-.0047*k,lower+h*hem+(hem?-1:1)*wire,wire)]);
    }
  }
  paint('linen',lampCut(form,fine,phase).translate(0,origin,0));
}
