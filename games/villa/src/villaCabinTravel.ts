import type { VillaRoadVehicle } from './villaFleet.js';
import type { VillaRoadDestination, VillaRoadTour } from './villaRoadTour.js';
import { villaCarNavigationLabel, villaCarNavigationStatus, type VillaCarNavigationSnapshot } from './villaCarNavigation.js';

/** The cabin has one action, not another permanent shell utility. The hit area
 * is shared by the native control, painted instrument and viewport telemetry. */
export function villaCabinTravelButton(width:number,height:number,s:number,safe:{right:number;bottom:number;left?:number},touch:boolean,active:boolean,zh:boolean) {
  // The wheel and real dials occupy the lower middle in portrait. Use the free
  // strip BETWEEN stick and Exit below the instrument panel, not its glass.
  const left=(safe.left??0)+135*s,right=width-safe.right-75*s;
  const lowerSlot=touch && height>width && right-left>=60*s;
  const w=lowerSlot?Math.min(86*s,right-left):(touch?86:122)*s,h=44*s;
  return {id:'road-nav', x:lowerSlot?(left+right-w)/2:width-safe.right-w-(touch?16:24)*s,
    y:height-safe.bottom-(lowerSlot?94:touch?205:68)*s, w,h,
    label:touch ? (active?(zh?'接管':'Take over'):(zh?'导航':'Navigate')) : (active?(zh?'接管 · G':'Take over · G'):(zh?'车载导航 · G':'Navigate · G'))};
}
export function villaCabinTravelSnapshot(vehicle:VillaRoadVehicle,run:VillaRoadTour):VillaCarNavigationSnapshot {
  if(run.vehicle!==vehicle || !run.destination)return {vehicle,phase:'idle'};
  const phase=run.active ? (run.phase==='waiting'?'yielding':'driving') : run.phase==='arrived'?'arrived':run.phase==='failed'?'failed':'idle';
  return {vehicle,phase,destination:phase==='idle'?null:run.destination,remainingMetres:run.remaining,
    ...(run.failed?{reason:run.failed}:{})};
}
/** Only the active cab gets driving guidance. Distances are intentionally rounded;
 * a spoken announcement or fresh WebGL redraw for every metre would be distracting. */
export function villaCabinGuidance(run:VillaRoadTour,zh:boolean,compact:boolean):string {
  const name=run.destination ? villaCarNavigationLabel(run.destination,zh):'';
  if(run.phase==='waiting')return run.waitingFor==='gate'?(zh?'等候庄园闸门':'Waiting for gate'):(zh?'前方受阻 · 正在让行':'Waiting for a clear lane');
  if(run.phase==='arrived' && run.vehicle)return villaCarNavigationStatus(villaCabinTravelSnapshot(run.vehicle,run),zh);
  const m=Math.max(0,Math.round(run.remaining/5)*5),distance=m>=1000?`${(m/1000).toFixed(1)} km`:`${m} m`;
  return compact?`${name} · ${distance}`:(zh?`自动驾驶：${name} · ${distance}`:`Autodrive: ${name} · ${distance}`);
}
export function villaCabinRefusal(reason:string,destination:VillaRoadDestination,zh:boolean):string {
  switch(reason){
    case 'already-there':return destination==='garage' ? (zh?'车辆已经在自己的车位里。':'Already in your own bay.') : (zh?'车辆已经在目的地。':'Already at this destination.');
    case 'off-road':return zh?'请先驶回车道，或从自己的车位出发。':'Move onto a road or start from your own bay.';
    case 'unsafe-heading':return zh?'请先放慢车速并顺着车道摆正车头，再开启导航。':'Slow down and align the car with the lane before starting.';
    case 'blocked':return zh?'当前没有安全的出发路线，请先移开障碍或调整车位。':'No safe route from here. Clear the obstruction or reposition the car.';
    case 'active':return zh?'这段行程已经开始。':'This trip is already underway.';
    default:return zh?'当前位置无法安全接入这条路线，请先手动驶至车道。':'This route cannot be joined safely here. Drive onto the lane first.';
  }
}
