import { DATA_FONT, TITLE_FONT } from './villaTypography.js';
import type { BufferGeometry } from 'three';
import { TEA_COLLECTION, TEA_FAMILIES, type TeaFamily } from './villaTeaCollection.js';

/** Slips appended *below* the unchanged 1024-square domestic press page. Its
 * material owns a single transform from historical page units to the taller
 * sheet: the original tiles keep their exact pixels, UVs and material batch. */
export const TEA_REGISTER_HEIGHT = 448; // four columns, seven 64px rows
const PAGE = 1024, W = 256, H = 64;
export function paintTeaRegister(ink: CanvasRenderingContext2D) {
  ink.save(); ink.translate(0,PAGE); ink.fillStyle = '#ddcaa4'; ink.fillRect(0,0,PAGE,TEA_REGISTER_HEIGHT);
  const stamp = (cell: number, zh: string, en: string, accent: string, ref?: string) => {
    const x = (cell % 4) * W, y = Math.floor(cell / 4) * H;
    ink.fillStyle = '#f5ead0'; ink.fillRect(x+2,y+2,W-4,H-4); ink.fillStyle = accent; ink.fillRect(x+5,y+5,3,H-10);
    ink.textAlign = 'center'; ink.fillStyle = '#302c25';
    ink.font = `600 25px ${TITLE_FONT}`; ink.fillText(zh,x+128,y+31,236);
    ink.font = `600 15px ${TITLE_FONT}`; ink.fillText(en,x+128,y+52,233);
    if (ref) { ink.fillStyle = accent; ink.font = `500 10px ${DATA_FONT}`; ink.fillText(ref,x+21,y+17); }
  };
  TEA_COLLECTION.forEach((t,i)=>stamp(i,t.zh,t.name,TEA_FAMILIES[t.family].ink,String(i+1).padStart(2,'0')));
  (Object.keys(TEA_FAMILIES) as TeaFamily[]).forEach((f,i)=>stamp(18+i,f==='oolong'?'乌龙茶':TEA_FAMILIES[f].zh,TEA_FAMILIES[f].name,TEA_FAMILIES[f].ink));
  stamp(24,'六色茶藏','THE SIX TEA FAMILIES','#784b35'); stamp(25,'茶具','TEA UTENSILS','#746340');
  stamp(26,'茶器清供','VESSELS FOR THE TEA TABLE','#6c563d'); ink.restore();
}
export function teaSlipUV(g: BufferGeometry, cell: number) {
  const uv = g.getAttribute('uv'), left = (cell%4)*W+2, bottom = -(Math.floor(cell/4)+1)*H+2;
  for(let i=0;i<uv.count;i++) uv.setXY(i,(left+uv.getX(i)*(W-4))/PAGE,(bottom+uv.getY(i)*(H-4))/PAGE);
  return g;
}
