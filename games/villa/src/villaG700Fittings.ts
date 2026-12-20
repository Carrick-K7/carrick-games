import * as THREE from 'three';
import { G700_BERTHS, G700_SEATS, g700Zone } from './villaGrandJetCabinLayout.js';
import { G700_TABLES, G700Suite } from './villaG700Suite.js';
import { VILLA_GRAND_JET as jet } from './villaGrandJetModelDatums.js';

interface Section {name:string;start:number;count:number}
/** Move just the indexed ranges owned by each fitting. Keep the three cabin
 * batches and immutable bind positions. No per-seat lights or render passes. */
export function bindG700Fittings(meshes:THREE.Mesh[]) {
  const parts=meshes.flatMap(m=>{
    const geo=m.geometry,ix=geo.getIndex()!,pos=geo.getAttribute('position'),rgb=geo.getAttribute('color');
    const base=pos.array.slice(),col=rgb.array.slice();
    const sections=geo.userData.cabinSections as Section[];
    return sections.filter(p=>/^(charging|berth-|footrest-|privacy|places|coat|aircraft-marker|chart|lid-|ice|shade-|seat-|drawer-|table-|sidestick-|zone-|sun-|cinema|bed-tv|meal|coffee|cup|oven|fridge|tap-|bag|mirror|bath-door|suite-door|shower)/.test(p.name)).sort((a,b)=>b.count-a.count).map(p=>{
      let first=Infinity,last=0;
      for(let i=p.start;i<p.start+p.count;i++){first=Math.min(first,ix.getX(i));last=Math.max(last,ix.getX(i));}
      return {first,last,pos,rgb,base,col,name:p.name,number:Number(p.name.slice(p.name.lastIndexOf('-')+1))};
    });
  });
  const empty=new G700Suite();
  let previous:G700Suite|undefined,revision=-1,prevStick='',prevFilm=-1;
  return (suite=empty,bank=0,pitch=0,time=0,airX=0,airZ=0,heading=0)=>{
    const stick=Math.round(bank*30)+'/'+Math.round(pitch*30),frame=suite.media||suite.bedTV?Math.floor(time*9):0;
    const full=suite!==previous||revision!==suite.revision;
    if(!full&&stick===prevStick&&prevFilm===frame)return;
    for(const {name,number:i,pos,rgb,base,col,first,last} of parts){
      const isFilm=name.startsWith('sun-'),isStick=name.startsWith('sidestick-');
      if(!full&&!isFilm&&!isStick&&name!=='aircraft-marker')continue;
      let visible=true,dx=0,dy=0,dz=0,brightness=1;
      if(name==='chart'||name==='aircraft-marker')visible=suite.powered&&suite.media===2;
      if(name==='charging')visible=suite.charging&&suite.powered;
      if(name==='coat')visible=suite.coat;
      if(name==='privacy')visible=suite.showerDoor;
      if(name==='places')visible=suite.cutlery;
      if(name.startsWith('seat-'))visible=!suite.converted[g700Zone(G700_SEATS[i].z)];
      if(name.startsWith('berth-'))visible=suite.converted[g700Zone(G700_BERTHS[i].z)];
      if(name.startsWith('footrest-'))visible=suite.legRest&&suite.seat===i;
      if(name.startsWith('lid-'))visible=!suite.lid[i];
      if(name.startsWith('shade-'))visible=suite.blinds[i];
      if(name.startsWith('drawer-')&&suite.drawers[i])dx=-.19;
      if(name.startsWith('table-'))visible=suite.tables[i];
      if(name==='fridge'&&suite.fridge)dx=.22;
      if(name==='oven')visible=suite.powered&&suite.heat>0;
      if(name==='meal')visible=suite.meal==='served';
      if(name==='bag')visible=suite.bag;
      if(name==='suite-door')visible=suite.divider;
      if(name==='bath-door')visible=suite.lavLock;
      if(name==='mirror')visible=suite.mirror&&suite.powered;
      if(name==='cinema'||name==='sun-cinema')visible=suite.powered&&suite.media!==0;
      if(name==='bed-tv'||name==='sun-bed-tv')visible=suite.powered&&suite.bedTV;
      if(isFilm){
        const offset=suite.media===2?Math.min(.34,Math.max(-.34,(airX-1300)*.00023)):.24*Math.sin(time*.45);
        if(name==='sun-cinema')dz=offset;else dx=offset;
      }
      if(name.startsWith('zone-'))brightness=suite.powered&&suite.lights[i]?1:.02;
      if(name==='shower')visible=suite.powered&&suite.shower;
      if(name.startsWith('tap-'))visible=suite.powered&&suite.tap&&i===suite.tapZone;
      if(name==='cup'||name==='coffee'||name==='ice'){
        visible=suite.cup==='full'||suite.cup==='served'||name==='cup'&&suite.cup==='machine';
        if(name==='ice')visible=visible&&suite.ice;
        const table=G700_TABLES[suite.cupTable];
        if(table){dx=table.x-.579;dz=table.z+7.48-.18;dy=-.06;}
      }
      for(let k=first;k<=last;k++){
        let x=base[3*k],y=base[3*k+1],z=base[3*k+2];
        if(!visible){pos.setXYZ(k,0,jet.floorY,0);continue;}
        if(name==='aircraft-marker'){
          const u=z+2.2,v=y-jet.floorY-1.014;
          z=-2.2+Math.min(.465,Math.max(-.465,(airX-1500)*.000269))+Math.cos(heading)*u+Math.sin(heading)*v;
          y=jet.floorY+1.014+Math.min(.24,Math.max(-.24,(260-airZ)*.000269))-Math.sin(heading)*u+Math.cos(heading)*v;
        }
        if(isStick){const arm=Math.max(0,y-jet.floorY-.64);x+=bank*.48*arm;z+=pitch*.48*arm;}
        if((name.startsWith('seat-')||name.startsWith('footrest-'))&&suite.seat===i){
          const seat=G700_SEATS[i];
          if(suite.reclining&&y>jet.floorY+.52){
            const d=y-jet.floorY-.52;
            x+=Math.sin(seat.yaw)*d*.35;z+=Math.cos(seat.yaw)*d*.35;y-=d*.21;
          }
          if(suite.slide)z-=.13*Math.cos(seat.yaw);
          if(suite.swivel){
            const a=(seat.x<0?-Math.PI/2:Math.PI/2)-seat.yaw,rx=x-seat.x,rz=z-seat.z;
            x=seat.x+Math.cos(a)*rx+Math.sin(a)*rz;z=seat.z+Math.cos(a)*rz-Math.sin(a)*rx;
          }
        }
        pos.setXYZ(k,x+dx,y+dy,z+dz);
        if(name.startsWith('zone-'))rgb.setXYZ(k,col[3*k]*brightness,col[3*k+1]*brightness,col[3*k+2]*brightness);
      }
      pos.needsUpdate=true;
      if(name.startsWith('zone-'))rgb.needsUpdate=true;
    }
    if(full){
      // Local daylight and the distributed lamps follow the selected zone.
      for(const mesh of meshes){
        const pos=mesh.geometry.getAttribute('position'),colors=mesh.geometry.getAttribute('color');
        const stock=mesh.userData.linen??=colors.array.slice();
        if(mesh===meshes[2])continue;
        for(let k=0;k<pos.count;k++){
          const zone=g700Zone(pos.getZ(k)),lit=suite.powered&&(suite.lights[zone]||suite.reading&&zone===suite.readZone);
          const gain=lit?1:suite.night?.23:.53;
          colors.setXYZ(k,stock[k*3]*gain,stock[k*3+1]*gain,stock[k*3+2]*gain);
        }
        colors.needsUpdate=true;
      }
    }
    if(full)for(const {name,rgb,first,last} of parts){
      if(name!=='coffee'&&name!=='shower')continue;
      const color=new THREE.Color(name==='shower'?(suite.temperature<38?0x74ccfa:0xc8d9e1):[0x593624,0x91bddc,0xf6a332][suite.drink]);
      for(let k=first;k<=last;k++)rgb.setXYZ(k,color.r,color.g,color.b);
      rgb.needsUpdate=true;
    }
    previous=suite;revision=suite.revision;prevStick=stick;prevFilm=frame;
  };
}
