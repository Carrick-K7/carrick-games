import * as THREE from 'three';
import { tint } from './villaCoatSurface.js';
import { loft, rectRing } from './villaFurnitureForms.js';
import { createDecorPrint, type PrintId } from './villaDecorArtPrints.js';
import type { DecorBench } from './villaDecorArtBench.js';

export function framedPrint(b: DecorBench, id: PrintId, width: number, height: number, depth: number) {
  const wall = id.startsWith('print-'), tilt = wall ? 0 : .185;
  const d = wall ? depth : .014;
  // From the nearest picture rail the front lip projects about 16 mm
  // beyond the back on either side. Keep a sliver of penumbra visible.
  const w = width - (wall ? .052 : .004), h = wall ? height-.054 : (height-d*Math.sin(tilt))/Math.cos(tilt);
  const trim = wall ? .028 : .009, border = trim + (wall ? .067 : .009);
  const inkW = w-2*border, inkH = h-2*border;
  b.print = createDecorPrint(id,inkW/inkH);
  const mat = new THREE.Matrix4();
  if (!wall) mat.makeTranslation(0,0,depth*.31).multiply(new THREE.Matrix4().makeRotationX(-tilt))
    .multiply(new THREE.Matrix4().makeTranslation(0,h/2,0));
  // One continuous section, from the rear of the moulding over the eased
  // outer edge and gilt fillet down to a cut mat and recessed print.
  const walnut = id==='print-lake' || id==='portrait-cat' || id==='estate';
  const oak = id==='portrait-dog' || id==='print-grove';
  const timber = walnut ? 0x76422c : oak ? 0xb5824b : 0x293937;
  const rail: [number,number,number][] = [
    [.12*trim,0,0x40312a],[0,d*.08,timber],[0,d*.84,timber],[trim*.13,d,oak?0xe2b882:walnut?0x986041:0x485550],
    [trim*.54,d,timber],[trim*.61,d*.924,timber],[trim*.65,d*.951,0xb58347],[trim*.86,d*.94,0xdba969],
    [trim*.97,d*.83,0x996534],[trim,d*.68,0x735944],[trim,d*.60,0xae9677],
    [trim*1.19,d*.60,0xf4e8d0],[border-trim*.22,d*.60,0xfff3db],
    [border-trim*.07,d*.591,0xdbc8a9],[border,d*.535,0xa58e72],
  ];
  const frame = loft(rail.map(([inset,z])=>rectRing(w-2*inset,h-2*inset,wall?.0024:.0014,z,0,0,2)),true,false)
    .rotateX(Math.PI/2).applyMatrix4(mat);
  b.put(frame,(x,y,_z,i)=>{
    const j=Math.floor(i/12);
    if(j>=rail.length)return 0x514138;
    return j>5 ? rail[j][2] : tint(rail[j][2],0x241a14,.09+.08*Math.sin(35*x+50*y));
  });
  const image = new THREE.PlaneGeometry(inkW+.001,inkH+.001).translate(0,0,d*.536).applyMatrix4(mat);
  if (b.print) {
    const size = b.print.image, uv = image.getAttribute('uv');
    for(let i=0;i<uv.count;i++) uv.setXY(i,(1+uv.getX(i)*(size.width-34))/size.width, (1+uv.getY(i)*(size.height-2))/size.height);
  }
  b.put(image,b.print ? 0xffffff : 0xc4b99c,'clay',!!b.print);

  if (wall) {
    b.contact(width,height,0,.011,true);
    return;
  }
  // The hinged strut and the bottom moulding rest separately on the desk.
  const hinge = new THREE.Vector3(0,h*.12,-.002).applyMatrix4(mat);
  const heel = -depth*.367;
  b.put(loft([rectRing(.042,.006,.001,0,0,heel),rectRing(.042,.006,.001,.004,0,heel),
    rectRing(.029,.005,.001,hinge.y-.005,0,hinge.z-.002),rectRing(.029,.005,.001,hinge.y,0,hinge.z)]),0x5c4231);
  b.rod([[-.022,hinge.y,hinge.z,.003],[.022,hinge.y,hinge.z,.003]],0xbd8b4b,'metal',10);
  for (const side of [-1,1]) {
    const pin = new THREE.Vector3(side*(w*.5-trim),-.17*h,-.0006).applyMatrix4(mat);
    b.put(new THREE.BoxGeometry(.012,.004,.0013).rotateX(-tilt).translate(...pin.toArray()),0x976c40,'metal');
  }
  b.contact(width,.036,depth*.34,.007,false,1.19);
  b.contact(.065,.029,heel,.009);
  b.contact(width,depth,0,.038,false,.39);
}
