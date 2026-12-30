import * as THREE from 'three';
import { vessel,type Section } from './villaFittingGeometry.js';
import { loft,rectRing,turn } from './villaFurnitureForms.js';
import type { FittedCaseBuilder } from './villaCabinetDressings.js';
import { crown,scentDie,traceFlacon,type FlaconPart } from './villaVanityCrystal.js';
import { bureau,dresserStations } from './villaVanityFinish.js';
import { vanityBrushes } from './villaVanityBrush.js';

/** A recessed underside and bullnose lip around the limestone worktop.
 * Contact plane is y=820 mm. No part of the cut enters the knee bay. */
export function stoneApron(width:number,depth:number,fine:boolean){
  const steps=fine?18:3;
  return loft([[.758,.014],[.7588,.0101],[.762,.0064],[.7661,.00421],
    [.772,.0035],[.799,.0035],[.801,.0012],[.803,.00048],[.807,0],
    [.812,.00031],[.815,.0015],[.818,.0041],[.8193,.0061],[.820,.0097]]
      .filter((_,i)=>fine||[0,3,4,5,8,11,13].includes(i))
      .map(([y,offset])=>rectRing(width-2*offset,depth-2*offset,.046-offset,y,0,0,steps)));
}
type Finish=Record<'brass'|'porcelain'|'crystal'|'rose'|'charcoal'|'shadowOak',THREE.Material>;
type Spot=[number,number,number];

function prism(stations:Section[],tone:string,alpha:number,facets:number,shape=scentDie.exponent,part:FlaconPart='bottle'){
  // Both ends of the narrow neck and the inner break above the foot
  // must survive. Skipping either crosses the collar or the perfume.
  if(facets<=12 && stations.length===28)stations=stations.filter((_,i)=>
    [0,3,5,9,11,13,14,15,17,18,20,22,23,24,25,26,27].includes(i));
  const g=vessel(stations,facets,shape),c=new THREE.Color(tone),p=g.getAttribute('position');
  const rgba=new Float32Array(4*p.count);
  for(let j=0;j<p.count;j++){
    const weight=.92+.08*Math.cos(12*Math.atan2(p.getZ(j),p.getX(j)));
    rgba.set([c.r*weight,c.g*weight,c.b*weight,alpha],4*j);
  }
  g.setAttribute('color',new THREE.BufferAttribute(rgba,4));
  const inside=stations.findIndex(([x,y])=>x===.008&&y===.111);
  if(part==='bottle'&&inside<1)throw Error('Missing flacon inner lip');
  traceFlacon(g,part,1+(inside-1)*facets);
  return g;
}

/** Separate thick foot, internal shoulder, cut stopper and scent.
 * Keep the meniscus clear of the inner polish all the way around. */
export function carafe(fine:boolean){
  const faces=fine?32:12;
  const shell=prism([[0,.001],[.023,.001,.012],[.028,0,.015],[.033,0,.019],
    [.037,.002,.023],[.040,.006,.026],[.040,.013,.026],[.039,.015,.025],
    [.04,.017,.026],[.04,.076,.026],[.039,.079,.0255],[.033,.085,.023],
    [.018,.091,.014],[.014,.093,.012],[.013,.095,.011],[.013,.108,.011],
    [.014,.109,.012],[.014,.111,.012],[.008,.111,.007],[.0075,.109,.0065],
    [.0075,.093,.0065],[.015,.087,.011],[.031,.081,.019],[.035,.076,.021],
    [.035,.017,.021],[.033,.013,.019],[.029,.011,.016],[0,.011]],'#d8ede8',.324,faces);
  const {rx,rz,top,bottom,exponent}=scentDie;
  const perfume=prism([[0,bottom],[.028,.0115,.015],[.032,.0135,.018],
    [rx,.0175,rz],[rx,.0615,rz],[.0339,top,.0199],
    [.0321,.0608,.0182],[.028,.0607,.015],[0,.0607]],'#b76423',.727,faces,exponent,'scent');
  const cap=prism([[0,.100],[.005,.100,.004],[.0068,.101,.0059],
    [.007,.112,.006],...crown.bands,[0,.146]],'#e9e2cf',.59,fine?crown.sides:8,crown.exponent,'stopper');
  return {shell,perfume,cap};
}

function lipstick(fine:boolean){
  const lipstick=turn([[0,0],[.0056,0],[.0059,.0101],[.00584,.0217],
    [.00576,.0224],[.00542,.0229],[.0048,.02325],[.0041,.02343],[0,.02363]],fine?48:7);
  const p=lipstick.getAttribute('position');
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i);
    p.setY(i,y+THREE.MathUtils.smoothstep(y,.008,.0217)*(.77*x-13*x*x));
  }
  lipstick.computeVertexNormals();return lipstick;
}

export function creamPot(fine:boolean){
  if(!fine)return turn([[0,0],[.031,0],[.035,.005],[.034,.031],[.030,.034],
    [.030,.041],[.027,.041],[.027,.010],[0,.010]],10);
  return turn([[0,.001],[.026,.001],[.028,0],[.031,0],[.033,.001],
    [.0345,.003],[.035,.008],[.0348,.026],[.034,.031],[.032,.033],
    [.030,.0336],[.030,.041],[.028,.041],[.027,.039],[.027,.010],[0,.010]],80);
}

export function creamLid(fine:boolean){
  if(!fine)return turn([[0,.041],[.03045,.041],[.0308,.036],[.035,.036],
    [.035,.045],[.034,.046],[0,.046]],10);
  // The grip sits between two uninterrupted polished lips. Each
  // flute returns to the outside radius without cutting into the seat.
  const flutes=60,depth=.00033;
  const g=turn([[0,.041],[.03028,.041],[.03045,.0409],[.03045,.0364],[.0308,.036],
    [.034,.036],[.035,.037],[.035,.03772],[.035,.03834],[.035,.04361],[.035,.04423],
    [.035,.045],[.034,.046],[.031,.046],[.030,.045],[.028,.045],[.027,.046],[0,.046]],4*flutes);
  const p=g.getAttribute('position'),normal=g.getAttribute('normal');
  for(let i=0;i<p.count;i++){
    const y=p.getY(i);
    if(y<.0377||y>.0443||Math.hypot(p.getX(i),p.getZ(i))<.03499)continue;
    const a=Math.atan2(p.getZ(i),p.getX(i)),c=Math.cos(a),s=Math.sin(a);
    const inner=y>.038&&y<.044;
    const recess=depth*.5*(1-Math.cos(flutes*a));
    const r=.035-(inner?recess:0);
    const roll=inner?-depth*.5*flutes*Math.sin(flutes*a)/r:0;
    const up=(y<.041?1:-1)*.5*recess/.00062;
    const length=Math.hypot(1,roll,up);
    p.setXYZ(i,r*c,y,r*s);
    normal.setXYZ(i,(c+s*roll)/length,up/length,(s-c*roll)/length);
  }
  return g;
}
// The lip seats on the shoulder. Shape, facet phase and depth all
// match the non-circular neck of the flacon.
export function scentCollar(fine:boolean){
  if(!fine)return vessel([[.014,.093,.012],[.0163,.094,.0143],[.015,.101,.013],
    [.0158,.104,.0138],[.0133,.104,.0113],[.0133,.095,.0113],[.014,.093,.012]],12,.566);
  return vessel([[.014,.093,.012],[.016,.093,.014],[.0163,.094,.0143],
    [.0162,.095,.0142],[.015,.096,.013],[.015,.101,.013],[.0158,.102,.0138],
    [.0156,.104,.0136],[.0133,.104,.0113],[.0133,.095,.0113],[.014,.093,.012]],
    32,.566);
}

function partingComb(b:FittedCaseBuilder,material:THREE.Material,x:number,fine:boolean){
  // Teeth are individually tapered, bound into one arched spine. Finer
  // pitch on the end used to part the hair. Both sizes have open gaps.
  b.at(x,.82,bureau.combZ,bureau.combYaw,()=>{
    const n=fine?14:4;
    b.geometry(vessel([[0,0],[.092,0,.008],[.096,.0009,.009],[.097,.0028,.010],
      [.096,.0046,.0097],[.091,.0057,.008],[.063,.0065,.006],[0,.007]],fine?80:12,.39),material);
    const row=[-.088,-.082,-.076,-.070,-.064,-.058,-.052,-.046,-.040,-.034,-.028,-.022,
      -.016,-.010,-.004,.002,...Array.from({length:23},(_,j)=>.008+j*.00365)];
    for(let j=0;j<row.length;j++){
      const u=row[j],len=.043-.0063*(u/.09)**4;
      const r=j===0?.0024:u<.008?.00179:.00113;
      const tooth=vessel(fine?[[0,0],[r,0,.0022],[r,.009,.002],[r*.854,len*.66,.00164],
        [r*.467,len-.0008,.00093],[r*.21,len-.0002,.00046],[0,len]]:[[0,0],[r,0,.0022],[0,len]],n);
      b.geometry(tooth,material,[u,.00282,.003],[Math.PI/2,0,0]);
    }
  });
}

/** A low-sided lathe cuts inside the nominal circular bore. Offset the
 * room die by the sagitta so even the middle of a facet clears a shaft.
 * Keep the outside fixed to carry the two brass wires. */
export function brushCup(fine:boolean){
  const sides=fine?96:12;
  const inner=fine?.0378:.0378/Math.cos(Math.PI/sides);
  const roll=fine?.0388:inner+.00056;
  const rings:[number,number][]=[[0,.002],[.026,.002],[.030,0],[.034,0],[.037,.002],
    [.039,.005],[.039,.009],[.038,.011],[.039,.015],[.04,.021],
    [.043,.076],[.044,.105],[.044,.109],[.043,.111],[.041,.112],
    [roll,.112],[inner,.111],[inner,.108],[.0379,.081],[.034,.028],
    [.033,.020],[.030,.016],[.024,.014],[0,.014]];
  return turn(fine?rings:[0,2,3,5,9,12,14,15,17,20,22,23].map(i=>rings[i]),sides);
}

export function dressingSet(b:FittedCaseBuilder,width:number,finish:Finish,fine:boolean){
  const {brass,porcelain,crystal,rose,charcoal,shadowOak}=finish;
  const {tray,cup}=dresserStations(width);
  // Give the wide tray more sections than the narrow cylindrical cup.
  // The brass wire and ceramic must share their angular stations.
  const n=fine?96:28,cupSides=fine?96:12,small=fine?48:7;
  // Switch the whole group at once so that the inserted pieces never
  // cross when their matching finish is still showing the coarser die.
  const select=<T extends [number,number,number?]>(rows:T[],keep:number[])=>fine?rows:keep.map(i=>rows[i]);
  const plate:Spot=[tray,.82,bureau.plate],jar:Spot=[cup,.82,bureau.holder];
  const place=([x,z]:readonly [number,number]):Spot=>[tray+x,.834,z];
  // A raised foot under the liner leaves a broad level interior. The
  // scent, lipstick, rings and pots all sit on the same 14 mm datum.
  b.geometry(vessel(select([[0,.002],[.207,.002,.095],[.210,0,.098],[.216,0,.104],
    [.219,.001,.107],[.221,.004,.109],[.247,.004,.123],[.258,.007,.136],
    [.269,.017,.145],[.272,.032,.148],[.271,.036,.147],[.267,.038,.143],
    [.263,.037,.139],[.259,.031,.135],[.254,.020,.130],[.248,.015,.124],
    [.242,.014,.118],[0,.014]],[0,2,3,6,7,8,9,11,14,16,17]),n,.471),porcelain,plate);
  b.geometry(vessel([[.266,.037,.142],[.268,.037,.144],[.268,.0384,.144],
    [.266,.0385,.142],[.266,.037,.142]],n,.471),brass,plate);
  const scent=place(bureau.scent);
  const {shell,perfume,cap}=carafe(fine);
  for(const piece of [perfume,shell,cap])b.geometry(piece,crystal,scent);
  b.geometry(scentCollar(fine),brass,scent);
  const stick=place(bureau.tube);
  b.geometry(turn(select([[0,0],[.010,0],[.011,.0008],[.011,.021],[.0105,.023],
    [.0108,.024],[.0107,.033],[.009,.034],[.008,.035],[.008,.047],[.00782,.0485],
    [.00664,.0486],[.00654,.048],[.00642,.041],[0,.041]],[0,1,6,8,10,11,13,14]),small),brass,stick);
  b.geometry(lipstick(fine),rose,[stick[0],.875,stick[2]]);
  const lid=place(bureau.lid);
  b.geometry(turn(select([[0,0],[.011,0],[.011,.00065],[.0117,.002],
    [.0117,.039],[.011,.040],[.0095,.040],[.0095,.004],[0,.004]],[0,1,4,6,7,8]),small),rose,lid);
  b.geometry(turn([[.0115,.004],[.012,.004],[.012,.0057],[.0115,.0057],[.0115,.004]],small),brass,lid);
  for(const [x,z,scale]of bureau.jars){
    const spot:Spot=[tray+x,.834,z];
    b.geometry(creamPot(fine).scale(scale,scale,scale),porcelain,spot);
    b.geometry(creamLid(fine).scale(scale,scale,scale),brass,spot);
    b.geometry(turn([[0,.046],[.024,.046],[.025,.0465],[.024,.047],[0,.047]],small)
      .scale(scale,scale,scale),rose,spot);
  }
  for(const [dx,dz,r]of bureau.rings){
    b.geometry(turn(select([[r-.0018,0],[r+.0018,0],[r+.002,.00065],[r+.002,.0026],
      [r+.0014,.003],[r-.0016,.003],[r-.002,.00255],[r-.002,.00042],[r-.0018,0]],[0,1,4,5,8]),small),
      brass,[tray+dx,.834,bureau.plate+dz]);
  }
  // The cup narrows at the foot. Its bore is circular all the way to
  // the rolled rim, with a 14 mm floor shared by all five handles.
  b.geometry(brushCup(fine),porcelain,jar);
  b.geometry(turn([[.043,.106],[.0443,.106],[.0443,.1077],[.043,.1077],[.043,.106]],cupSides),brass,jar);
  b.geometry(turn([[.038,.006],[.0393,.006],[.0393,.0074],[.038,.0074],[.038,.006]],cupSides),brass,jar);
  vanityBrushes(b,cup,shadowOak,brass,charcoal,fine);
  partingComb(b,shadowOak,cup-.3,fine);
}
