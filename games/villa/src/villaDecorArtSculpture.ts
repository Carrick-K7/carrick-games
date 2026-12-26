import * as THREE from 'three';
import { tint } from './villaCoatSurface.js';
import { board, turn as lathe } from './villaFurnitureForms.js';
import { margin, turn, type P3 } from './villaNatureGeometry.js';
import type { DecorBench } from './villaDecorArtBench.js';

/** A continuous bronze with an open centre. Taper and twist the elliptical
 * cross-section about the actual tangent, closing the seam on shared vertices. */
export function ribbon(b: DecorBench) {
  b.contact(.205,.135,0,.019);
  b.put(board(.153,.095,.022,.007,.003).translate(0,.011,0),0x332f2b);
  b.put(board(.148,.091,.005,.006,.002).translate(0,.024,0),0xbe8951,'metal');
  b.put(board(.147,.09,.007,.005,.002).translate(0,.029,0),
    (x,_y,z) => tint(0x776856,0xd9c299,.54+.32*Math.sin(57*x+121*z)));
  const center = (a: number) => new THREE.Vector3(.064*Math.cos(a)+.013*Math.sin(2*a+.8),
    .132+.104*Math.sin(a),.029*Math.sin(2*a-.84)+.006*Math.cos(a));
  b.shape((_x,_y,_z,i)=>{
    const j = i%14, t = Math.sin(i*.037);
    if (j===0 || j===13) return tint(0xb3783f,0xf1c579,.64+t*.22);
    return tint(0x304c49,0x9f7849,.39+.26*Math.cos(j*.52)+.24*t);
  },'metal',m=>{
    const sections = 56, sides = 14;
    for (let i=0;i<sections;i++) {
      const a=i*turn/sections, origin=center(a);
      const tangent = center(a+.001).sub(center(a-.001)).normalize();
      const wide = tangent.clone().cross(new THREE.Vector3(0,0,1)).normalize().applyAxisAngle(tangent,a+.52);
      const thin = tangent.clone().cross(wide);
      for (let j=0;j<sides;j++) {
        const p = j*turn/sides;
        m.point(origin.clone().addScaledVector(wide, (.022+.008*Math.cos(2*a+.13))*Math.cos(p))
          .addScaledVector(thin, (.009+.003*Math.sin(a+.37))*Math.sin(p)).toArray());
      }
    }
    for (let i=0;i<sections;i++) for (let j=0;j<sides;j++) {
      const c = ((i+1)%sections)*sides, k=(j+1)%sides;
      m.tri(i*sides+j,i*sides+k,c+j); m.tri(i*sides+k,c+k,c+j);
    }
  });
}

export function heron(b: DecorBench) {
  b.contact(.18,.125);
  b.put(lathe([[0,.002],[.047,.002],[.050,0],[.056,0],[.062,.009],[.063,.012],[.060,.015],
    [.058,.019],[.045,.023],[0,.023]],24).scale(1.12,1,.71),
    (_x,y,z)=>tint(0x1e3336,0x566464,.19+14*y+.17*Math.sin(z*230)));
  b.put(lathe([[.062,.009],[.0635,.010],[.0636,.012],[.061,.014]],24).scale(1.12,1,.71),0xc8954a,'metal');

  // An S-neck lifted out of the breast, an offset pair of legs and individual
  // folded flight feathers. Gilding at the beak and feet catches the room light.
  for (const side of [-1,1]) {
    const z = side*.011, x = side*.011-.008;
    b.rod([[x,.02,z,.0036],[x+.005,.061,z,.0031],[x+.005,.066,z,.0041],[-.013,.119,z,.0056]],0xa97b37,'metal');
    for (const d of [-1,1]) b.rod([[x,.024,z,.0027],[x+.021,.022,z+d*.007,.001]],0xc38c3b,'metal',5);
  }
  b.shape((x,y,z) => tint(0x849da0,0xfff1d0,.42+2.4*y+.19*Math.sin(x*56+z*103)), 'glaze', m => {
    m.stem([[-.082,.129,-.012,.0025],[-.056,.126,-.008,.017],[-.027,.131,-.004,.032],
      [.001,.14,.002,.037],[.021,.147,.005,.025],[.021,.16,.006,.014],
      [.009,.179,.006,.012],[-.014,.199,.002,.009],[-.022,.217,0,.0085],
      [-.018,.234,0,.009],[0,.251,.001,.011],[.016,.255,.003,.014],
      [.027,.253,.005,.012],[.034,.252,.006,.006]],12);
  });
  b.shape((x,y) => tint(0x355659,0xb9c6bd,.52+x*7+(y-.11)*4), 'glaze', m => {
    for (const side of [-1,1]) for (let i=0;i<4;i++) {
      const root: P3 = [.012-i*.004,.151-i*.007,side*(.022+.002*i)+.001];
      m.blade(root,[-.091+.008*i,-.003-.003*i,-.009-side*.013],.010,margin.strap,.009,.06,.16,0,[0,.15,side]);
    }
  });
  b.rod([[.028,.253,.005,.0066],[.042,.251,.008,.0054],[.086,.245,.017,.00052]],0xe5ab49,'metal',9);
  for (const side of [-1,1]) {
    const z = .003+side*.012;
    b.rod([[.021,.257,z-side*.001,.0034],[.021,.257,z+side*.0018,.0029]],0xa86e26,'metal',10);
    b.rod([[.021,.257,z+side*.0015,.002],[.021,.257,z+side*.0024,.0019]],0x192624,'glaze',8);
    b.rod([[.01,.261,.004+side*.005,.0025],[-.019,.262,side*.012,.0018],[-.04,.254,side*.016,.0004]],0x35565b,'glaze',6);
  }
}
