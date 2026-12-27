import * as THREE from 'three';
import { formedTube, vessel } from './villaFittingGeometry.js';
import { ovalLoop, roundedLoop, sectionLoft, turnedSection, type P3 } from './villaVehicleSections.js';
import type { VillaModelBuilder } from './villaModel.js';

type Finish = 'enamel' | 'canvas' | 'hide' | 'iron' | 'hub' | 'tyre' | 'lamp' | 'tail';
export type BuggyTrim = Record<Finish, THREE.Material>;

/** Die stations are [height, width, depth, corner radius, longitudinal centre].
 * Handedness is resolved on the loft, including the roof's rolled return. */
function press(rows: readonly number[][], steps=3) {
  return sectionLoft(rows.map(([y,w,d,r,z]) => roundedLoop(w,d,r,steps)
    .map(([x,v]):P3 => [x,y,z+v])),true,true,[0,1,0]);
}

export function cartShell(b: VillaModelBuilder, m: BuggyTrim) {
  // At full lock the inside tread comes in to x=.319. Only the narrow
  // spine and the axle itself cross the forward steering envelope.
  b.box(0,.271,0,.59,.128,2.29,m.iron,.018);
  b.box(0,.288,0,1.235,.116,1.084,m.iron,.019);
  b.box(0,.349,.013,1.174,.031,1.076,m.tyre,.007);
  for (const z of [-.84,.84]) b.cylinder(0,.223,z,.029,.029,1.1,m.iron,[0,0,Math.PI/2],10);
  for (const s of [-1,1]) {
    b.box(s*.606,.314,0,.024,.018,1.043,m.hub,0);
    for(let i=-4;i<=4;i++) b.box(s*.275+i*.043,.365,.224,.015,.007,.396,m.iron,0);
  }
  b.geometry(press([[.308,.802,.958,.102,-.519],[.51,.863,.962,.094,-.517],
    [.528,1.203,.999,.11,-.512],[.554,1.281,1.019,.159,-.512],[.601,1.281,1.019,.159,-.512],
    [.659,1.17,.922,.145,-.511]]),m.enamel);
  b.geometry(press([[.294,.558,.511,.083,.817],[.478,.572,.522,.084,.823],
    [.526,1.116,.646,.158,.832],[.532,1.275,.67,.172,.837],[.616,1.312,.666,.182,.853],
    [.667,1.294,.648,.201,.846],[.697,1.25,.611,.202,.819]],4),m.enamel);
  // The brass belt separates two panels cut on the same die. Its return
  // stands proud of the paint even at the rear corners of the bonnet.
  b.geometry(press([[.695,1.258,.62,.202,.82],[.7,1.266,.628,.202,.82],
    [.707,1.244,.607,.202,.815]],4),m.hub);
  b.geometry(press([[.705,1.235,.595,.2,.815],[.761,1.14,.432,.18,.763],
    [.774,1.018,.376,.164,.763]],4),m.enamel);
  b.geometry(press([[.32,1.12,.126,.058,1.16],[.353,1.27,.161,.073,1.16],
    [.41,1.29,.166,.067,1.16],[.437,1.226,.157,.072,1.16]],2),m.tyre);
  b.box(0,.405,1.244,.863,.013,.008,m.hub,0);
  // A single inset turns down at the ends, leaving the green wings clear.
  const mask = [[-.59,.053,1.141],[-.576,.102,1.167],[-.54,.124,1.183],[-.4,.134,1.197],
    [0,.135,1.198],[.4,.134,1.197],[.54,.124,1.183],[.576,.102,1.167],[.59,.053,1.141]];
  b.geometry(sectionLoft(mask.map(([x,h,z])=>roundedLoop(h,.079,.013,3)
    .map(([v,w]):P3=>[x,.597+v,z+w-.0395]))),m.iron);
  for(const side of [-1,1]) {
    b.at(.466*side, .598, 1.188, side*.118, () => {
      for(const x of [-.048,.048]) {
        b.cylinder(x,0,0,.041,.045,.038,m.hub,[Math.PI/2,0,0],14);
        b.cylinder(x,0,.019,.034,.034,.009,m.tyre,[Math.PI/2,0,0],14);
        b.cylinder(x,0,.026,.023,.027,.01,m.lamp,[Math.PI/2,0,0],14);
      }
      b.box(0,.048,.007,.17,.009,.025,m.lamp,0);
    });
    b.box(side*.462,.57,-1.01,.178,.069,.027,m.iron,.01);
    b.box(side*.462,.576,-1.023,.144,.041,.015,m.tail,.007);
    b.box(side*.463,.571,-1.031,.11,.008,.004,m.lamp,0);
  }
  for(const y of [.564,.597,.628]) b.box(0,y,1.2,.654,.008,.009,m.hub,0);
  b.box(0,.598,1.202,.084,.084,.017,m.enamel,.005);
  b.geometry(new THREE.TorusGeometry(.026,.003,5,16),m.hub,[0,.598,1.213]);
  // Rolled hardtop, dark inner reveal and an ivory headliner.
  b.geometry(press([[1.787,1.327,1.966,.193,-.02],[1.802,1.428,2.067,.23,-.02],
    [1.833,1.454,2.096,.222,-.02]],4),m.enamel);
  b.geometry(press([[1.83,1.452,2.093,.221,-.02],[1.842,1.47,2.104,.222,-.02],
    [1.876,1.443,2.086,.225,-.02],[1.9,1.367,2.01,.224,-.02],[1.917,1.019,1.68,.211,-.02]],4),m.canvas);
  b.geometry(press([[1.781,1.131,1.665,.144,-.02],[1.795,1.188,1.723,.152,-.02]],2),m.canvas);
  b.geometry(press([[.236,.769,.449,.082,-1.135],[.279,.866,.457,.065,-1.135],
    [.349,.865,.455,.077,-1.135],[.369,.845,.444,.055,-1.135]],2),m.iron);
  b.geometry(press([[.238,1.191,.144,.049,-1.299],[.253,1.269,.187,.052,-1.299],
    [.333,1.271,.184,.062,-1.299],[.359,1.23,.161,.064,-1.299]],2),m.iron);
  b.box(0,.296,-1.392,.997,.025,.014,m.hub,0);
}

export function cartSeat(b: VillaModelBuilder, side: number, m: BuggyTrim) {
  const x = side*.293;
  b.at(x, 0, 0, 0, () => {
    b.geometry(press([[.635,.484,.434,.083,-.299],[.661,.553,.534,.092,-.294],
      [.718,.563,.548,.097,-.288],[.755,.523,.496,.094,-.286]]),m.hide);
    b.geometry(press([[.739,.521,.509,.087,-.285],[.752,.53,.514,.095,-.285],
      [.77,.478,.486,.091,-.283],[.781,.431,.437,.069,-.274]]),m.canvas);
    // Backrest leans towards the rear rack. The buck, welt and bolsters
    // follow the same rake as the leather channels.
    const seat = (y:number,z:number) => z-(y-.925)*.157;
    const bolster = (w:number,h:number,r:number,d:number,off:number,mat:THREE.Material) => {
      const rows = [[-d*.48,.865],[-d*.27,.986],[d*.17,1],[d*.44,.882],[d*.5,.721]];
      b.geometry(sectionLoft(rows.map(([dz,k])=>roundedLoop(w*k,h*k,r,3).map(([u,v]):P3=>
        [u,v+.948,seat(v+.948,off+dz)]))),mat);
    };
    bolster(.566,.432,.093,.135,-.539,m.hide);
    bolster(.489,.356,.067,.067,-.479,m.canvas);
    for (let i=-2;i<=2;i++) {
      const u=i*.071;
      b.geometry(formedTube([[u,.808,seat(.808,-.455),.008,.021],[u,.835,seat(.835,-.447),.01,.033],
        [u,1.028,seat(1.028,-.447),.01,.033],[u,1.07,seat(1.07,-.454),.009,.021]],7,0,[1,0,0]),m.canvas);
      b.geometry(formedTube([[u,.775,-.477,.005,.021],[u,.779,-.433,.009,.033],
        [u,.779,-.126,.009,.033],[u,.767,-.071,.007,.022]],7,0,[1,0,0]),m.canvas);
    }
    for (const s of [-1,1]) b.box(s*.166,.717,-.548,.041,.241,.047,m.iron,.008);
  });
  const wrist=side*.586;
  b.geometry(formedTube([[wrist,.619,-.473,.019],[wrist,.73,-.442,.019],[wrist,.865,-.36,.019],
    [wrist,.875,-.322,.019],[wrist,.875,-.096,.019],[wrist,.838,-.059,.019],[wrist,.638,-.059,.019]],8,0,[1,0,0]),m.iron);
  b.geometry(press([[.876,.057,.33,.027,-.214],[.891,.081,.352,.031,-.214],[.916,.072,.325,.032,-.214]],2),m.hide,[wrist,0,0]);
}

export function clubRack(b: VillaModelBuilder, side: number, m: BuggyTrim) {
  const leather = side < 0 ? m.hide : m.enamel;
  const sand = m.canvas, strap = m.iron;
  b.at(side*.291, 0, -1.14, 0, () => {
    // A recessed, divided mouth, broad stitched belly pocket and two straps.
    b.geometry(vessel([[0,.366],[.122,.366],[.132,.389],[.127,.52],[.133,.706],[.147,1.071],
      [.159,1.13],[.137,1.143],[.123,1.108],[.12,.991],[0,.99]],20), leather);
    b.geometry(vessel([[0,1.084],[.137,1.084],[.137,1.104],[0,1.104]],16),strap);
    for (const y of [.392,1.119])
      b.geometry(new THREE.TorusGeometry(y>.5?.15:.132,.009,6,20),sand,[0,y,0],[Math.PI/2,0,0]);
    for (const y of [.449,.981]) {
      b.cylinder(0,y,0,.153,.151,.052,strap,[0,0,0],20);
      b.box(0,y,-.151,.063,.031,.017,m.hub,0);
      b.box(0,y,-.162,.037,.015,.006,strap,0);
    }
    b.geometry(press([[.475,.14,.067,.031,-.121],[.528,.228,.143,.061,-.127],
      [.742,.221,.159,.071,-.128],[.901,.194,.111,.049,-.125],[.94,.116,.062,.026,-.123]],2),sand);
    b.geometry(formedTube([[-.081,.523,-.171,.005],[-.081,.677,-.203,.005],[-.073,.823,-.185,.005],
      [-.056,.89,-.175,.005],[0,.912,-.169,.005],[.056,.89,-.175,.005],[.073,.823,-.185,.005],
      [.081,.677,-.203,.005],[.081,.523,-.171,.005]],5),leather);
    b.box(.005,.883,-.177,.013,.059,.009,m.hub,0);
    b.box(0,1.127,0,.262,.019,.012,sand,0);
    b.box(0,1.127,0,.012,.021,.261,sand,0);
    for (let k=0;k<6;k++) {
      const a=k*Math.PI/3+.22, dx=Math.cos(a), dz=Math.sin(a), y=1.29+.045*k;
      const x=dx*(.145+.007*k), z=dz*(.144+.006*k);
      b.beam([dx*.083,1.07,dz*.077],[x,y,z],.006,m.hub,7);
      b.at(x, y, z, side*(.31 + k*.42), () => {
        b.cylinder(0,-.009,0,.01,.009,.039,strap,[0,0,0],7);
        if (k>=4) {
          const head=[[-.045,.012],[-.035,.035],[.018,.042],[.041,.017],[.048,.006]];
          b.geometry(sectionLoft(head.map(([u,r])=>ovalLoop(r,r*.828,10,.81)
            .map(([v,w]):P3=>[u+side*.031,v+.023,w]))),strap);
          b.geometry(new THREE.CylinderGeometry(.022,.022,.005,10),m.hub,
            [side*.074,.025,0],[0,0,Math.PI/2]);
        } else {
          // The toe is wider than the hosel and the face has a small loft.
          const stations = [[0,.017],[.017,.029],[.067,.045],[.086,.036]];
          b.geometry(sectionLoft(stations.map(([u,h]) => roundedLoop(h,.019,.006,1)
            .map(([v,w]):P3=>[side*u,.017+v+.17*u,w+.38*v]))),m.hub);
          b.box(side*.051,.028,-.012,.05,.007,.004,strap,0);
        }
      });
    }
  });
}

export function cartTyre(r: VillaModelBuilder, side: number, m: BuggyTrim) {
  const axis: P3 = [0,0,side>0?0:Math.PI];
  r.geometry(turnedSection([[-.089,.128],[-.094,.165],[-.081,.208],[-.065,.223],[-.033,.223],
    [-.029,.215],[-.024,.223],[.024,.223],[.029,.215],[.033,.223],[.065,.223],[.081,.208],
    [.094,.165],[.091,.128]],28),m.tyre);
  r.geometry(turnedSection([[-.088,.117],[-.089,.133],[.095,.137],[.106,.132],
    [.106,.12],[.098,.115],[.067,.115],[.061,.105],[.05,.105],[.05,.117]],24),m.hub,[0,0,0],axis);
  r.cylinder(side*.038,0,0,.118,.118,.021,m.tyre,[0,0,Math.PI/2],20);
  r.cylinder(side*.078,0,0,.045,.039,.061,m.hub,[0,0,Math.PI/2],16);
  for(let j=0;j<5;j++) {
    const a=2*Math.PI*j/5;
    for (const t of [-1,1]) {
      const rim = a+t*.176;
      const tip: P3=[side*.097,.125*Math.sin(rim),.125*Math.cos(rim)];
      r.beam([side*.094,.033*Math.sin(a),.033*Math.cos(a)], tip, .009, m.hub,5);
    }
    r.cylinder(side*.11,.03*Math.sin(a),.03*Math.cos(a),.005,.005,.008,m.tyre,[0,0,Math.PI/2],6);
  }
}

export function cartConsole(b: VillaModelBuilder, m: BuggyTrim) {
  b.geometry(press([[.684,1.068,.284,.062,.611],[.751,1.144,.409,.103,.604],
    [.808,1.164,.411,.117,.61],[.822,1.144,.389,.12,.611]],3),m.iron);
  b.box(0,.784,.401,.929,.013,.018,m.hub,0);
  for (const x of [.178,.396]) {
    b.cylinder(x,.824,.612,.072,.059,.012,m.tyre,[0,0,0],18);
    b.geometry(new THREE.TorusGeometry(.068,.006,5,18),m.hub,[x,.833,.612],[Math.PI/2,0,0]);
  }
  b.geometry(press([[.793,.331,.185,.049,.624],[.866,.297,.139,.055,.645],
    [.907,.224,.114,.038,.662]],2),m.tyre,[-.322,0,0]);
  b.box(-.323,.845,.556,.216,.061,.023,m.enamel,.005);
  for(let j=-3;j<=3;j++)b.box(-.323+j*.024,.845,.542,.014,.024,.006,j<2?m.lamp:m.iron,0);
  for (const x of [-.384,-.211]) {
    b.beam([x,.355,.38],[x,.502,.456],.012,m.hub,7);
    b.geometry(new THREE.BoxGeometry(.084,.115,.019),m.tyre,[x,.491,.443],[.39,0,0]);
    for (const dy of [-.032,0,.032]) b.box(x,.495+dy,.431+dy*.39,.079,.008,.011,m.iron,0);
  }
  b.beam([-.322,.637,.654],[-.322,.954,.379],.033,m.iron,12);
  b.beam([-.322,.877,.448],[-.322,.956,.382],.038,m.hub,12);
}
