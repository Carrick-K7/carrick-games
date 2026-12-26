import type { VillaRoadVehicle } from './villaFleet.js';

type Transmission = {
  idle:number;
  limit:number;
  /** Input shaft rpm per m/s in each forward ratio. Game tuning. */
  ratios:readonly number[];
  reverse:number;
  cylinders:number;
};
const box:Record<VillaRoadVehicle,Transmission>={
  car:       {idle:0,  limit:19600,ratios:[292],reverse:292,cylinders:0},
  roadster:  {idle:0,  limit:22400,ratios:[232],reverse:232,cylinders:0},
  pickup:    {idle:600,limit:6050,ratios:[392,250,203,151,128,107,84,72,58,53],reverse:360,cylinders:6},
  suv:       {idle:600,limit:6650,ratios:[423,283,191,151,115,88,72,56],reverse:326,cylinders:8},
  cabriolet: {idle:800,limit:7250,ratios:[443,271,191,145,111,90,70,56],reverse:362,cylinders:6},
};
const clamp=(a:number,b:number,t:number)=>Math.max(a,Math.min(b,Number.isFinite(t)?t:0));

/** Gear, needles and audio read the same wheel speed. Automatic shift points
 * follow pedal load, with a short lower-gear pull on a hard acceleration.
 * This presentation model never changes the player's stopping distances. */
export function villaDriveInfo(id:VillaRoadVehicle,speed:number,throttle=0){
  const b=box[id],redline=b.limit,electric=b.cylinders===0;
  const v=clamp(0,110,Math.abs(speed)),reverse=speed<-.05;
  const load=clamp(0,1,Math.abs(throttle));
  const shift=redline*(.405+.515*load);
  let i=0;
  if(!reverse)while(i+1<b.ratios.length&&v*b.ratios[i]>shift)i++;
  const ratio=reverse?b.reverse:b.ratios[i];
  const slip=electric?0:load*950*clamp(0,1,1-v/6);
  const rpm=Math.round(clamp(0,redline,Math.max(b.idle+slip,v*ratio)));
  const gear=reverse?'R':electric?'D':String(i+1);
  return {gear,rpm,load,redline,electric};
}

/** Two continuous sound sources plus filtered tyre noise, each with the
 * lifetime of this one vehicle. The motor has a separate electrical whine.
 * ICE engines mix the firing order with gearbox and wheel harmonics. */
export function villaEngineVoicing(id:VillaRoadVehicle,speed:number,throttle:number,limit:number,open=0,skid=0){
  const vmax=clamp(1,110,limit),v=clamp(0,vmax,Math.abs(speed));
  const {rpm,load,redline,electric}=villaDriveInfo(id,speed<0?-v:v,throttle);
  const rev=v/vmax,move=Math.min(1,v/8),exposed=clamp(0,1,open),slip=clamp(0,1,skid);
  const b=box[id],sport=id==='roadster',truck=id==='pickup',flat=id==='cabriolet';
  const pulses=rpm*b.cylinders/120;
  const start=b.idle*b.cylinders/120;
  const main=electric
    ? (sport?188:150)+rev*(sport?805:720)+load*(sport?57:45)
    : start+Math.max(0,pulses-start)*.475+v*(flat?1.86:truck?2.76:2.45)+load*9;
  const low=electric?main*(sport?1.5:2):pulses*(flat?1:truck?.5:.524);
  const gain=electric?move*(sport?.055:.045)+load*.02
    :(truck?.1:flat?.084:.08)+load*(flat?.089:.08)+move*.04;
  return {
    main,low,gain,
    cutoff:(electric?1300+rev*1500:truck?212+rpm/redline*1030:flat?472+rpm/redline*1950:270+rpm/redline*1460)
      +load*212+exposed*move*480,
    road:Math.sqrt(rev)*(truck?.099:sport?.073:.088)+move*(slip*.041+exposed*.043),
    tyre:(truck?253:sport?558:flat?520:electric?482:350)+rev*295+slip*690+exposed*128,
  };
}
