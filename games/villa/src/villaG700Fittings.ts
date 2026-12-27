import * as THREE from 'three';
import { serviceChart } from './villaG700ServiceChart.js';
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
    const normal=geo.getAttribute('normal');
    const sourceNormals=sections.some(p=>p.name.startsWith('service-'))?normal.array.slice():null;
    // Nested sections are recorded inner-first. Apply the outer mount
    // before a child, including when the film sun is its only light.
    return sections.filter(p=>/^(turn-|service-|charging|berth-|footrest-|privacy|places|coat|aircraft-marker|chart|lid-|ice|shade-|seat-|drawer-|table-|sidestick-|zone-|sun-|cinema|bed-tv|meal|coffee|cup|oven|fridge|tap-|bag|mirror|bath-door|suite-door|shower)/.test(p.name)).reverse().sort((a,b)=>b.count-a.count).map(p=>{
      let first=Infinity,last=0;
      for(let i=p.start;i<p.start+p.count;i++){first=Math.min(first,ix.getX(i));last=Math.max(last,ix.getX(i));}
      return {first,last,pos,rgb,base,col,normal,sourceNormals,name:p.name,number:Number(p.name.slice(p.name.lastIndexOf('-')+1))};
    });
  });
  const empty=new G700Suite();
  let previous:G700Suite|undefined,revision=-1,prevStick='',prevFilm=-1;
  let lastChart:ReturnType<typeof serviceChart>|undefined,lastX=NaN,lastZ=NaN,lastHeading=NaN,lastPower=false;
  return (suite=empty,bank=0,pitch=0,time=0,airX=0,airZ=0,heading=0,tour?:string)=>{
    const stick=Math.round(bank*30)+'/'+Math.round(pitch*30);
    const frame=suite.powered&&(suite.media===1||suite.bedTV)?Math.floor(time*9):0;
    const chart=serviceChart(tour),map=suite.powered&&suite.media===2;
    const track=map&&(airX!==lastX||airZ!==lastZ||heading!==lastHeading);
    const full=suite!==previous||revision!==suite.revision||lastPower!==suite.powered||map&&chart!==lastChart;
    if(!full&&!track&&stick===prevStick&&prevFilm===frame)return;
    const markerX=Math.min(.451,Math.max(-.451,chart.u(airX)));
    const markerY=Math.min(.221,Math.max(-.221,chart.v(airZ)));
    const cos=Math.cos(heading),sin=Math.sin(heading);
    const {service}=suite,{place}=service;
    const c=Math.cos(place.yaw),s=Math.sin(place.yaw);
    for(const {name,number:i,pos,rgb,base,col,normal,sourceNormals,first,last} of parts){
      const isFilm=name.startsWith('sun-'),isStick=name.startsWith('sidestick-');
      // A moving map only changes its small light batch. It should not
      // dirty the upholstery or re-upload cockpit stick positions.
      if(!full&&!(isFilm&&frame!==prevFilm)&&!(isStick&&stick!==prevStick)&&
        !(name==='aircraft-marker'&&track))continue;
      let visible=true,dx=0,dy=0,dz=0,brightness=1;
      if(name==='turn-open')visible=suite.turndown;
      if(name==='turn-made')visible=!suite.turndown;
      if(name==='turn-lamp')visible=suite.powered&&(suite.turndown||suite.reading&&suite.readZone===4);
      if(name==='chart'||name==='aircraft-marker')visible=map;
      if(name.startsWith('chart-route-'))visible=map&&name==='chart-route-'+chart.tour.id;
      const tray=name.startsWith('service-');
      if(tray){
        visible=service.active;
        if(name==='service-board')visible=visible&&place.table<0;
        if(name==='service-cover')visible=service.phase==='preparing';
        if(name==='service-glass')visible=visible&&service.dish!==2;
        if(name==='service-cup')visible=visible&&service.dish===2;
        if(name.startsWith('service-food-'))visible=service.delivered&&service.dish===i&&!service.ate;
        if(name.startsWith('service-liquid-'))visible=service.delivered&&service.dish===i&&!service.sipped;
        dx=place.x;dy=place.y;dz=place.z;
      }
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
      if(name==='oven')visible=suite.powered&&(suite.heat>0||service.phase==='preparing'&&service.dish!==2);
      if(name==='meal')visible=suite.meal==='served';
      if(name==='bag')visible=suite.bag;
      if(name==='suite-door')visible=suite.divider;
      if(name==='bath-door')visible=suite.lavLock;
      if(name==='mirror')visible=suite.mirror&&suite.powered;
      if(name==='cinema'||name==='sun-cinema')visible=suite.powered&&suite.media!==0;
      if(name==='bed-tv'||name==='sun-bed-tv')visible=suite.powered&&suite.bedTV;
      if(isFilm){
        const offset=.24*Math.sin(time*.45);
        if(name==='sun-cinema'){dz=offset;visible=visible&&!map;}else dx=offset;
      }
      if(name.startsWith('zone-'))brightness=suite.powered&&suite.lights[i]?(i===4&&suite.turndown?.29:1):.02;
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
        if(tray&&sourceNormals){
          const rx=x;
          x=rx*c+z*s;z=z*c-rx*s;
          const nx=sourceNormals[3*k],nz=sourceNormals[3*k+2];
          normal.setXYZ(k,nx*c+nz*s,sourceNormals[3*k+1],nz*c-nx*s);
        }
        if(name==='aircraft-marker'){
          const u=z+2.2,v=y-jet.floorY-1.014;
          z=-2.2+markerX+cos*u+sin*v;
          y=jet.floorY+1.014+markerY-sin*u+cos*v;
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
      if(tray&&visible)normal.needsUpdate=true;
      if(name.startsWith('zone-'))rgb.needsUpdate=true;
    }
    if(full){
      // Local daylight and the distributed lamps follow the selected zone.
      const lit=suite.lights.map((on,i)=>suite.powered&&(on||suite.reading&&i===suite.readZone));
      const warm=suite.powered&&suite.turndown&&!(suite.reading&&suite.readZone===4);
      const amber=suite.lights[4]?.63:suite.night?.41:.35;
      for(const mesh of meshes){
        const pos=mesh.geometry.getAttribute('position'),colors=mesh.geometry.getAttribute('color');
        if(mesh===meshes[2])continue;
        const stock=mesh.userData.linen??=colors.array.slice();
        for(let k=0;k<pos.count;k++){
          const zone=g700Zone(pos.getZ(k));
          const gain=lit[zone]?1:suite.night?.23:.53;
          if(warm&&zone===4){
            colors.setXYZ(k,stock[k*3]*amber,stock[k*3+1]*amber*.79,stock[k*3+2]*amber*.6);
          }else colors.setXYZ(k,stock[k*3]*gain,stock[k*3+1]*gain,stock[k*3+2]*gain);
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
    lastChart=chart;lastX=airX;lastZ=airZ;lastHeading=heading;lastPower=suite.powered;
  };
}
