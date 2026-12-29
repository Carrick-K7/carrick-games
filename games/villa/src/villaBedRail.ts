import { VILLA_BED_FEET as feet } from './villaBedroomLayout.js';
import * as THREE from 'three';
import { bedHalf,bedWall,bedRails,brow,turnedFoot,rearPanel,type Side } from './villaBowerProfile.js';
import { board,turn } from './villaFurnitureForms.js';
import { along } from './villaCabinetmaker.js';

export type BedFinish='oak'|'walnut'|'brass'|'felt'|'cover';
export type PieceSink=(finish:BedFinish,piece:THREE.BufferGeometry,part:string)=>void;

/** Full scale bed carcase. Slats bear on the cleats and on the middle
 * bearer. Feet, corner blocks and rails seat on the real bedroom rugs. */
export function fitBed(room:Side,fine:boolean,emit:PieceSink){
  const guest=room==='guest';
  const half=bedHalf(room)-.15,outer=half+.063,inner=outer-.106;
  const lean=guest?.027:.026,top=lean+.179;
  const head=bedWall-.00075,foot=-1.86,z0=(head+foot)/2;
  const length=head-foot,across=2*outer;
  const fleck=guest?.154:.687;
  let seed=fleck;
  function timber(key:'walnut'|'oak',part:string,g:THREE.BufferGeometry,axis:'x'|'y'|'z'){
    emit(key,along(g,axis,seed=(seed+.177)%1),part);
  }
  emit('oak',brow(room,'brow',fine),'canopy');
  emit('brass',brow(room,'key',fine),'filet');
  timber('walnut','back',rearPanel(room,fine),'x');
  for(let i=0;i<4;i++)for(const shape of ['rail','footline'] as const){
    const cut=bedRails(shape,i%2?length:across,i%2?across:length,fine,fleck+i*.187);
    cut.rotateY(i*Math.PI/2).translate(0,0,z0);
    emit(shape==='footline'?'brass':'oak',cut,shape);
  }
  // Continuous central beam and two rebated cleats. The top datum .437
  // coincides exactly with the lower contact of the ticking.
  timber('walnut','beam',board(.123,length-.212,.12,.012,.006).translate(0,.34,z0),'z');
  for(const dir of [-1,1]){
    timber('oak','ledge',board(.052,length-.212,.068,.008,.003).translate(dir*(inner-.026),.366,z0),'z');
    for(const front of [true,false]){
      const x=dir*(half-feet.inset),z=front?feet.foot:feet.head;
      const left=inner-.188,cz=front?foot+.106+.119:head-.106-.119;
      const shoe=board(inner-left,.238,.332-top,.019,.008);
      timber('walnut','block',shoe.translate(dir*(inner+left)*.5,(.332+top)*.5,cz),'z');
      const pad=turn([[0,0],[.043,0],[.044,.001],[.044,.004],[0,.004]],fine?60:20);
      emit('felt',pad.translate(x,lean,z),'sole');
      const ring=turnedFoot('band',fine);
      emit('brass',ring.translate(x,lean,z),'band');
      timber('walnut','ankle',turnedFoot('ankle',fine).translate(x,lean,z),'y');
      // The dowel is let into the axial bore; its exposed cap also
      // closes the hollow against the underside of its timber block.
      const plug=turn([[0,.004],[.00498,.004],[.00498,.179],[0,.179]],fine?18:8);
      timber('oak','pin',plug.translate(x,lean,z),'y');
    }
  }
  for(let i=0;i<10;i++){
    const support=board(2*inner-.002,.215,.037,.011,.004);
    timber('oak','slat',support.translate(0,.4185,z0+(i-4.5)*.345),'x');
  }
}
