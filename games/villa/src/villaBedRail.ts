import { VILLA_BED_FEET as feet } from './villaBedroomLayout.js';
import * as THREE from 'three';
import { bedHalf,bedWall,bedRails,brow,turnedFoot,rearPanel,type Side } from './villaBowerProfile.js';
import { board,turn,loft,rectRing } from './villaFurnitureForms.js';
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
  // Continuous central beam and two full-depth bearing cleats.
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
  // A 9 mm walnut rebate closes the reveal between the square rail
  // and the casing's 180 mm corner. Its continuous inside lip bears
  // against the flat underside with a nominal 5 mm lap. The ten
  // sprung slats keep their ventilation and their original datum.
  const mouth=half*.953-.005, toe=1.775*.953-.005;
  const turns=fine?28:12;
  const rim=(height:number,inset:number)=>rectRing(across-inset*2,length-inset*2,
    .068-inset,height,0,z0,turns);
  const aperture=(height:number,inset:number)=>rectRing(2*(mouth+inset),2*(toe+inset),
    .175+inset,height,0,0,turns);
  const ring=loft([rim(.428,.034),rim(.4285,.033),rim(.433,.033),rim(.435,.0335),
    rim(.4365,.035),rim(.437,.037),rim(.437,.04),aperture(.437,.003),
    aperture(.437,0),aperture(.433,0),aperture(.428,0),aperture(.428,.003),
    rim(.428,.038),rim(.428,.034)],false,false);
  timber('walnut','rebate',ring,'x');
  for(let i=0;i<10;i++){
    const z=z0+(i-4.5)*.345;
    const support=board(2*inner-.002,.215,.028,.011,.003);
    timber('oak','slat',support.translate(0,.414,z),'x');
    // On each outermost slat, trim the raised land to the actual
    // rounded opening. Its lower lamination still reaches both cleats.
    const corner=Math.max(0,Math.abs(z)+.1045-toe+.175);
    const neck=mouth-.175+Math.sqrt(.175**2-corner**2)-.004;
    const land=board(2*neck,.209,.009,.011,.0015);
    timber('oak','bearing',land.translate(0,.4325,z),'x');
  }
}
