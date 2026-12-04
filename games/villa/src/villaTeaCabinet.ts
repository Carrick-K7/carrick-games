import * as THREE from 'three';
import { along } from './villaCabinetmaker.js';
import { board, casting, circleXY, fieldFrame, rectXY, turn, type FurnitureKit } from './villaFurnitureForms.js';
import { vessel } from './villaFittingGeometry.js';
import { pantryPart, type PantrySwatch } from './villaPantryFinish.js';
import { teaSlipUV as labelUV } from './villaTeaLabels.js';
import { TEA_CABINET } from './villaTeaRoom.js';
import { cabinetOrchid, cabinetTools } from './villaTeaToolWall.js';

function foldedSlip(r: number, h: number, cell: number) {
  // Six-sided storage jars present a broad flat printing face; the return
  // folds onto two adjacent facets instead of hovering over a polygonal pot.
  const g = new THREE.PlaneGeometry(1,h,3,1),p=g.getAttribute('position');
  const angles=[-.91,-Math.PI/6,Math.PI/6,.91];
  for(let i=0;i<p.count;i++) { const a=angles[i%4],sector=Math.round(a/(Math.PI/3))*Math.PI/3;
    const radius=(r*Math.cos(Math.PI/6)+.0012)/Math.cos(a-sector);
    p.setXYZ(i,radius*Math.sin(a),p.getY(i),radius*Math.cos(a));
  }
  g.computeVertexNormals();return labelUV(g,cell);
}
/** The shoulders change by firing, the paired mouth and stopper by family.
 * An exposed sealing collar, overlapping lid skirt and raised thumb button
 * make these closed caddies, not open decorative cups. */
function caddy(k: FurnitureKit, paper: THREE.Material, cell: number, bay: number, x: number, base: number) {
  const glazes: PantrySwatch[] = ['celadon','oatmeal','ochre','tenmoku','ochre','iron'];
  const z = .025, r = [.106,.097,.102,.098,.099,.106][bay], row = cell % 3;
  const h = [.213,.238,.20][row] + (bay % 2 ? .008 : 0), shoulder = [1.02,.82,.90,.70,.97,.85][bay], neck = r * shoulder * .87;
  // Folded hexagonal stock, with *one* face per panel between changes of
  // section. The belly is closed by the stopper; no invisible inner pot.
  const body=vessel([[r*.83,0],[r,.017],[r,h*.72],[r*shoulder,h*.86],[neck,h-.021]],6);
  pantryPart(k,body,glazes[bay],x,base,z,0,0,0,'turned',cell);
  k.put(vessel([[neck,h-.021],[neck,h-.012]],6),k.m.dark,x,base,z);
  const lid=vessel([[neck*1.10,-.012],[neck*1.10,.007],[neck*.22,.019],[neck*.16,.029],[neck*.22,.036],[0,.041]],6);
  pantryPart(k,lid,bay % 2 ? 'brass' : 'tenmoku',x,base+h,z,0,0,0,'turned',cell);
  k.put(foldedSlip(r,.074,cell),paper,x,base+h*.46,z);
}
const bayX = (i: number) => -1.272 + .312 * i;
export function fitTeaCabinet(k: FurnitureKit, paper: THREE.Material) {
  const { m, put, at, box } = k, C = TEA_CABINET;
  at(C.x,0,C.z,C.yaw,() => {
    // Tradition of a Ming-style open frame case: the rails bear *in* the
    // posts; a pierced skirt stands clear of the plaster on short hoof feet.
    for (const x of [-1.433,.475,1.433]) for (const z of [-.167,.156]) {
      put(along(casting([[-.034,0],[.033,0],[.024,.078],[.028,.186],[.030,.265],[.030,2.064],[-.030,2.064],[-.030,.23],[-.024,.085]],.057),'y'),m.walnut,x,0,z);
    }
    for (const y of [.16,.62,2.032]) {
      put(along(board(2.927,.421,.055,.031,.010),'x'),m.walnut,0,y,0);
    }
    // Lower drawer bank, individually framed fronts with a setback behind
    // each working edge. Their applied bronze drops cast a separate shadow.
    box(0,.398,-.159,2.845,.410,.039,m.oak,0);
    for (const x of [-1.431,-.725,-.014,.702,1.431]) box(x,.398,0,.045,.42,.343,m.walnut,0);
    for (const x of [-1.08,-.36,.36,1.08]) {
      put(fieldFrame(.678,.378,.033,.033,true),m.walnut,x,.394,.165);
      put(along(new THREE.BoxGeometry(.622,.321,.022),'x'),m.oak,x,.393,.155);
      put(turn([[.023,0],[.027,.003],[.024,.008],[.012,.013],[0,.015]],12),m.brass,x,.443,.18,Math.PI/2);
      put(new THREE.TorusGeometry(.029,.004,5,14),m.brass,x,.419,.200,-.16);
    }
    // Small ruyi-shaped piercings in the apron, never a dark painted slot.
    const cloud = [[-.082,-.008],[-.065,-.020],[-.034,-.014],[-.012,-.025],[.017,-.029],[.028,-.016],[.060,-.019],[.084,-.005],[.070,.010],[.050,.013],[.037,.006],[.019,.021],[-.006,.025],[-.022,.015],[-.019,.004],[-.044,.010],[-.062,.015]];
    const holes = Array.from({length:9},(_,i)=>cloud.map(([a,b])=>[a+(i-4)*.294,b]));
    put(along(casting(rectXY(2.836,.103,.013),.032,holes),'x'),m.walnut,0,.110,.147);
    put(along(board(3,.48,.060,.041,.016),'x'),m.walnut,0,2.130,0);
    put(along(board(2.952,.442,.027,.022,.005),'x'),m.oak,0,2.086,0);
    // Three low open shelves, two families to each softly scalloped moon back.
    for (let n=0;n<3;n++) {
      const xc=(bayX(2*n)+bayX(2*n+1))/2;
      put(along(casting(rectXY(.600,1.364,.012),.031,[circleXY(0,.259,.212,24)]),'y'),m.oak,xc,1.329,-.170);
      const arcs = vessel([[.226,0],[.232,.005],[.226,.012],[.216,.014],[.210,.010],[.210,.002]],24);
      put(arcs,m.walnut,xc,1.588,-.154,Math.PI/2);
    }
    const left=-1.430, right=.466, centre=(left+right)/2;
    for (let j=0;j<3;j++) {
      const shelf=.776+.389*j, base=shelf+.023;
      put(along(board(right-left,.368,.046,.018,.007),'x'),m.walnut,centre,shelf,.020);
      for(let i=0;i<6;i++) caddy(k,paper,i*3+j,i,bayX(i),base);
      for(const x of [left+.006,right-.006]) box(x,shelf,-.010,.071,.017,.074,m.oak,0);
    }
    box(centre,.699,.146,right-left,.111,.029,m.walnut,0); // brass label carriers screw into the apron
    for(let i=0;i<6;i++) {
      const x=bayX(i); box(x,.698,.165,.275,.074,.009,m.brass,0);
      put(labelUV(new THREE.PlaneGeometry(.263,.065),18+i),paper,x,.698,.170);
    }
    const title=1.938; // Top of the backing sockets into the rail; the paper stays below it.
    put(labelUV(new THREE.PlaneGeometry(.53,.110),24),paper,-.46,title,.156);
    box(-.46,title,.139,.590,.138,.031,m.walnut,0);
    // The art, paper, pins, and projecting bronze drop handles all fit within
    // this one stationary foot envelope. Nothing spans the east doorway.
    cabinetTools(k);
    put(labelUV(new THREE.PlaneGeometry(.332,.075),25),paper,.966,1.935,-.102);
    at(1.239,.648,.064,-.2,()=>cabinetOrchid(k));
    k.hit(0,0,0,C.width,C.height,C.depth);
  });
}
