import { coverCastEdges } from './villaFinishAtlas.js';
import { FittingSkin, vessel } from './villaFittingGeometry.js';
import { loft, rectRing } from './villaFurnitureForms.js';
import { rim, rocker } from './villaEscutcheonData.js';
import { villaMaterial, type VillaModelBuilder } from './villaModel.js';

export function plateStock(){
  const bronze=villaMaterial('#b59770',.354,.79);
  const ceramic=villaMaterial('#e7dfc9',.238);
  const inset=villaMaterial('#44382d',.58,.22);
  bronze.name='inside / satin architrave brass';
  ceramic.name='inside / ivory porcelain rocker';
  inset.name='inside / plate shadow';
  bronze.userData.villaMilledShadow=true;
  for(const m of [bronze,ceramic,inset])coverCastEdges(m);
  return {bronze,ceramic,inset};
}

/** The opening continues through the brass. Split the reverse where it
 * lands on the wall, away from the broad specular roll on the face. */
function pressedPlate(){
  const skin=new FittingSkin();
  let last:number[]|undefined;
  for(const [width,height,rise,depth] of rim){
    const ring:number[]=[];
    for(let c=0;c<4;c++)for(let j=0;j<=14;j++){
      const a=(c+j/14)*Math.PI/2;
      const x=(c===0||c===3?1:-1)*(width/2-rise);
      const y=(c<2?1:-1)*(height/2-rise);
      ring.push(skin.point((x+rise*Math.cos(a))*.001,(y+rise*Math.sin(a))*.001,depth*.001));
    }
    if(last)skin.join(ring,last);
    last=ring;
  }
  return skin.geometry();
}

/** Static wall detail. The porcelain pivots about the transverse axis.
 * No new button, pick region or input state is attached to the casting. */
export function fitSwitchPlate(b:VillaModelBuilder,m:ReturnType<typeof plateStock>){
  b.geometry(pressedPlate(),m.bronze);
  const inside=loft([rectRing(.058,.058,.0052,-.003,0,0,7),rectRing(.058,.058,.0052,.0013,0,0,7)]);
  b.geometry(inside,m.inset,[0,0,0],[Math.PI/2,0,0]);
  const key=loft(rocker.map(([w,h,r,z])=>rectRing(w*.001,h*.001,r*.001,z*.001,0,0,12)));
  const tilt=-4*Math.PI/180;
  b.geometry(key,m.ceramic,[0,-.001,.0067],[Math.PI/2+tilt,0,0]);
  // Flush, thumb-width pressed line, seated in the lower part of the rocker.
  const tab=loft([rectRing(.014,.0016,.00073,0,0,0,8),rectRing(.0138,.0014,.00063,.00025,0,0,8)]);
  const y=-.015,z=.00394;
  b.geometry(tab,m.bronze,[0,-.001+y*Math.cos(tilt)-z*Math.sin(tilt),.0067+y*Math.sin(tilt)+z*Math.cos(tilt)],
    [Math.PI/2+tilt,0,0]);
  // Aligned flush cap and dark circular ferrule. Both screw positions
  // lie on the flat between the rolled edge and the inner bevel.
  for(const x of [-.0349,.0349]){
    const collar=vessel([[.00362,.00537],[.00359,.00550],[.00328,.00557],[.00283,.00557],[.00268,.00534]],40);
    const cap=vessel([[.00305,.00541],[.003,.0057],[.0027,.00589],[.00237,.00596],[0,.00596]],40);
    b.geometry(collar,m.inset,[x,0,0],[Math.PI/2,0,0]);
    b.geometry(cap,m.bronze,[x,0,0],[Math.PI/2,0,0]);
    b.box(x,0,.00597,.00468,.00059,.00004,m.inset,0);
  }
}
