import { VILLA_FLIGHT_SCENIC, VILLA_FLIGHT_RETURN } from './villaFlightRoute.js';
import { G700_TABLES } from './villaG700Suite.js';
import { VILLA_GRAND_JET as jet, grandJetSection, grandJetSkinX } from './villaGrandJetModelDatums.js';
import { G700_ZONES, GRAND_JET_CLUB_ROWS, G700_BERTHS, G700_SEATS } from './villaGrandJetCabinLayout.js';
import { CabinBatch, type CabinShop, type P3, TAU, ellipseInPlan, mix, mount, palette as C, plan, trimPlate } from './villaExecutiveCabinStock.js';
import { ovalLoop } from './villaVehicleSections.js';
import { upholsteredSeat } from './villaExecutiveCabinSaloon.js';

const F = jet.floorY, WAL = jet.windows;
const first = jet.cabin.start, last = jet.cabin.end, capY = 3.10;
/** The passenger lining stops BEHIND the flight deck. Its head liner and side
 * walls must not reach forward into the windscreen, and they must leave the
 * pilot's own side light open. */
const deckFront = -11.935;
const cheek = (y: number, z: number) => grandJetSkinX(y, z) - .135;
/** The headliner may never rise through the pressure crown. The nose crown
 * falls away forward of the flight deck, so the roof lift is scaled by the
 * local section height instead of using one flat cabin height. */
const crownOf = (z: number) => { const s = grandJetSection(z); return s.cy + s.ry; };
const roofLift = (z: number) => Math.max(0, Math.min(1, (crownOf(z) - .10 - capY) / (jet.finishedCeilingY - capY)));
const yOfRoof = (u: number, z: number) => capY + (jet.finishedCeilingY - capY) * (1 - u * u) * roofLift(z);
const wall = (sg: number, y: number, z: number, inset = .135): P3 => [sg * (grandJetSkinX(y, z) - inset), y - F, z];
const oval = (z: number, rz: number, ry: number, a: number) => [z + Math.cos(a) * rz, WAL.y + Math.sin(a) * ry];

/** Mirror-moulded shell liners. Each window bay is an actual pierced annulus;
 * the cream flare returns to the exterior gasket without duplicating its glazing. */
function cabinLining({ soft: b, satin, light }: CabinShop) {
  const lower = WAL.y - .40, upper = capY;
  for (const sg of [-1, 1]) {
    const sidePatch = (z0: number, z1: number, h0: number, h1: number, col: number, rows = 5, inset = .135) =>
      b.patch(Math.max(2, Math.ceil((z1 - z0) * 2)), rows, (u, v) => wall(sg, mix(h0, h1, v), mix(z0, z1, u), inset), col, [-sg, 0, 0], (_, v) => .90 + .10 * v);
    const door = jet.door;
    const doorLo = door.z - door.width / 2 - .015, doorHi = door.z + door.width / 2 + .015;
    // The port wall stops CLEAR of the doorway. The entry is a real opening in
    // the liner, not a painted recess behind a closed panel.
    // The flight deck keeps a dark dado below the quarter light: the wall
    // beside the captain is a finished moulding, not bare shell. It stops
    // under the window sill, so the light itself stays open.
    sidePatch(-13.775, deckFront, F, 2.28, C.basalt, 6);
    if (sg < 0) {
      sidePatch(deckFront, doorLo, F, upper, C.mould);
    } else sidePatch(deckFront, first, F, upper, C.mould);
    if (sg < 0) sidePatch(doorHi, last, F, lower, C.mould, 8);
    else sidePatch(first, last, F, lower, C.mould, 8);
    WAL.z.forEach((z, j) => {
      const z0 = j === 0 ? (sg < 0 ? doorHi : first) : (WAL.z[j - 1] + z) / 2, z1 = j === WAL.z.length - 1 ? last : (z + WAL.z[j + 1]) / 2;
      const contour = (kind: number, a: number): P3 => {
        const c = Math.cos(a), s = Math.sin(a);
        if (kind === 0) { const t = 1 / Math.max(Math.abs(c), Math.abs(s)); return wall(sg, WAL.y + (s > 0 ? upper - WAL.y : WAL.y - lower) * s * t, z + (c > 0 ? z1 - z : z - z0) * c * t); }
        // The thinnest part stays 22 mm inside the exterior skin. The interior
        // mould opens OUT towards the visitor; its aperture never caps the sky.
        const [rz, ry, offset] = kind === 1 ? [.453, .331, .135] : kind === 2 ? [.421, .306, .115] : kind === 3 ? [.383, .278, .063] : [WAL.width * .487, WAL.height * .482, .022];
        const [zz, yy] = oval(z, rz, ry, a); return wall(sg, yy, zz, offset);
      };
      b.part(`window-${sg < 0 ? 'port' : 'starboard'}-${j}`, () => {
        // Winding towards the aisle, both in the annular bay and on its flare.
        const rings = Array.from({ length: 5 }, (_, k) => Array.from({ length: 32 }, (_, i) => contour(k, i * TAU / 32)));
        for (let k = 0; k < 4; k++) b.loft([rings[k], rings[k + 1]], k === 0 ? C.ivory : k === 1 ? C.chalk : k === 2 ? C.parchment : C.mould, [-sg, 0, 0], false, false);
      });
      // A slim spliced joint in the mould is visible between windows, not across a pane.
      if (j) b.patch(1, 7, (u, v) => wall(sg, mix(lower + .004, upper - .016, v), z0 + .003 * (u - .5), .085), C.mould, [-sg, 0, 0]);
    });
    // The buckled ceiling is three trimmed fabric fields. Stop short of the
    // upper corner of the door: the head lining must not bridge the aperture.
    const roof = (u: number, z: number, drop = 0): P3 => [sg * u * cheek(capY, z), yOfRoof(u, z) - F - drop, z];
    const roofPatch = (a: number, d: number, z0: number, z1: number, drop: number, col: number) =>
      b.patch(6, 8, (u, v) => roof(mix(a, d, u), mix(z0, z1, v), drop), col, [0, -1, 0], u => 1 - .09 * u);
    roofPatch(0, .51, deckFront, last, .015, C.ivory);
    roofPatch(.51, .555, deckFront, last, .006, C.mould);
    roofPatch(.555, .84, deckFront, last, .001, C.chalk);
    if (sg === 1) roofPatch(.84, 1, deckFront, last, 0, C.chalk);
    else { roofPatch(.84, 1, deckFront, door.z - door.width / 2 - .015, 0, C.chalk); roofPatch(.84, 1, door.z + door.width / 2 + .015, last, 0, C.chalk); }
    // Shielded linear source, not a freestanding lamp or world-scale glow.
    light.patch(1, 2, (u,v)=>roof(.520+.019*u,mix(deckFront+.06,first,v),.009),C.pool,[0,-1,0]);
    G700_ZONES.forEach(({start},i)=>{
      const end=G700_ZONES[i+1]?.start??last-.14;
      light.part('zone-'+i,()=>light.patch(1, 4, (u,v)=>roof(.516+.032*u,mix(start+.022,end-.022,v),.011),C.pool,[0,-1,0]));
    });
    // Escutcheons sit on the actual arched ceiling mould. Eyeball lamp + air nozzle
    // per seating station; concentric turned lips have a dark recessed throat.
    for (const [j, row] of GRAND_JET_CLUB_ROWS.entries()) for (const vent of [false, true]) {
      const z = row.z + (vent ? .105 : -.062), u = .82, x = sg * u * cheek(capY, z), cy = yOfRoof(u, z) - F - .002;
      const dir: P3 = [-sg * .47, -.882, 0], across: P3 = [.882, -sg * .47, 0];
      const ring = (r: number, p: number) => ovalLoop(r, r, 16).map(([a, d]): P3 => [x + across[0] * a + dir[0] * p, cy + across[1] * a + dir[1] * p, z + d]);
      satin.part(`reading-head-${sg}-${j}`, () => satin.loft([ring(.043, .001), ring(.044, .008), ring(.036, .015), ring(.029, .013), ring(.027, .003)], C.silver, dir, false, false));
      if (vent) { b.face(ring(.028, .003), C.ink, dir); for (const d of [-.009, .007]) satin.tube([[x - .019, cy + .007, z + d], [x + .019, cy - .013, z + d]], .0023, C.slate, 5); }
      else { light.face(ring(.026, .004), C.pool, dir); }
    }
  }
  // The aft pressure bulkhead has a real bottom, cheeks and curved top. A closed
  // wardrobe terminates the tour without a false passage into the tail cone.
  const aft = last, half = cheek(capY, aft);
  const rim: P3[] = [[-cheek(F, aft), 0, aft], [cheek(F, aft), 0, aft], wall(1, 1.65, aft), wall(1, 2.15, aft), wall(1, 2.58, aft), wall(1, capY, aft)];
  for (let i = 1; i < 16; i++) { const u = 1 - 2 * i / 16; rim.push([u * half, yOfRoof(u, aft) - F, aft]); }
  rim.push(wall(-1, capY, aft), wall(-1, 2.58, aft), wall(-1, 2.15, aft), wall(-1, 1.65, aft));
  b.face(rim, C.mould, [0, 0, -1]);
  // The flight deck bulkhead: TWO real panels either side of an open doorway on
  // the centreline, so the pilot walks forward through the saloon and the
  // cabin never ends in a painted false wall.
  const fwd = first, fhalf = cheek(capY, fwd), gate = .46;
  for (const [a0, a1] of [[-1, -gate], [gate, 1]] as const) {
    const rim: P3[] = [[a0 * fhalf, 0, fwd], [a0 * fhalf, 1.24, fwd]];
    for (let i = 0; i <= 8; i++) {
      const u = mix(a0, a1, i / 8);
      rim.push([u * fhalf, yOfRoof(Math.min(1, Math.abs(u)), fwd) - F, fwd]);
    }
    rim.push([a1 * fhalf, 1.24, fwd], [a1 * fhalf, 0, fwd]);
    b.face(rim, C.mould, [0, 0, 1]);
    // A shallow return so the partition is solid from the flight deck too.
    const back: P3[] = rim.map(p => [p[0], p[1], p[2] - .055]);
    b.face(back, C.mould, [0, 0, -1]);
  }
  // Level cut-pile carpet; slight warp and bounded pile variation (no external map).
  const floorStart = -13.835;
  b.patch(24, 92, (u, v) => { const z = mix(floorStart, aft, v); return [(2 * u - 1) * Math.max(.2, cheek(F, z)), 0, z]; }, C.wool, [0, 1, 0], (u, v) => {
    const z = mix(floorStart, aft, v), x = Math.abs(2 * u - 1);
    const shade = Math.min(1, GRAND_JET_CLUB_ROWS.reduce((t, s) => Math.min(t, Math.abs(s.z - z) * 1.7), 1));
    return .73 + .105 * Math.sin(u * 43 + 1.5 * Math.cos(v * 63)) ** 2 + .035 * Math.sin(v * 153) ** 2 + .12 * (1 - Math.min(1, x) * (.44 + .56 * (1 - shade)));
  });
  for (const sg of [-1, 1]) for (const [off, w] of [[.278, .009], [.297, .004]])
    b.patch(1, 1, (u, v) => [sg * (off + w * u), .0009, mix(first, last, v)], C.border, [0, 1, 0]);
  // The structural floor finishes just inside the shell; bridge the last few
  // cm only in the door, to the shared sill datum (not a plate through closed skin).
  b.patch(1, 1, (u, v) => [mix(jet.door.sill.x, -cheek(F, jet.door.z), u), 0, jet.door.z + (v - .5) * .81], C.wool, [0, 1, 0]);
}

function grain(u: number, v: number) {
  // Figure at veneer scale. Grain follows the cabinet's cut, not world axes.
  const s = u + .045 * Math.sin(v * 5 + .8 * Math.cos(u * 4)) + .028 * Math.sin(v * 2.7 + u * 6);
  return .94 + .12 * Math.sin(s * 44) + .063 * Math.sin(s * 79 + v * 2) + .027 * Math.cos(s * 112);
}
export function fitGrandJetSaloon(shop: CabinShop) {
  mount(shop, 'pierced saloon and carpet', 0, F, 0, 0, () => cabinLining(shop));
  mount(shop, 'finished salon', 0, F, 0, 0, () => furniture(shop));
}
// Custom upholstery on club chairs, compact double benches in the conference
// group. Positions are shared with the passenger camera and task picker.
function furniture(shop:CabinShop) {
  const {soft:b,satin:w,light}=shop;
  const mould={soft:new CabinBatch(),satin:new CabinBatch(),light:new CabinBatch()};
  upholsteredSeat(mould);
  const cushion=(x:number,y:number,z:number,width:number,h:number,d:number,c:number)=>{
    const r=Math.min(width,d)*.14;
    b.loft([plan(x,y-h*.5,z,width*.91,d*.93,r),plan(x,y-h*.3,z,width,d,r),
      plan(x,y+h*.21,z,width,d,r),plan(x,y+h*.5,z,width*.91,d*.94,r)],c,[0,1,0],true,true,[.79,.94,1,.99]);
  };
  G700_BERTHS.forEach(({x,z,width},i)=>mount(shop,'berth-'+i,x,0,z,0,()=>{
    trimPlate(w,0,.203,0,width-.044,.382,1.97,.048,C.walnut);
    cushion(0,.467,0,width,.178,2.02,C.ivory);
    cushion(0,.579,-.69,width-.042,.135,.388,C.chalk);
    trimPlate(b,0,.56,.296,width-.012,.047,1.35,.021,C.parchment);
    b.box(0,.585,.678,width-.015,.006,.161,0x527671);
  }));
  G700_SEATS.forEach(({x,z,yaw},i)=>mount(shop,'seat-'+i,x,0,z,yaw,()=>{
    if(i<4){b.stamp(mould.soft);w.stamp(mould.satin);return;}
    const sofa=i<7,width=sofa?.691:i<9?.563:.515;
    trimPlate(w,0,.184,0,width-.03,.31,.54,.056,C.walnut);
    cushion(0,.431,0,width,.174,.66,C.ivory);
    cushion(0,.716,.261,width,.574,.168,C.oatmeal);
    cushion(0,.994,.276,width-.067,.133,.19,C.chalk);
    for(const k of [-1,1]){
      w.tube([[k*(width/2-.034),.51,-.265],[k*(width/2-.034),.515,.15],
        [k*(width/2-.034),.922,.177]],.004,C.thread);
      if(!sofa)trimPlate(b,k*(width/2-.032),.588,-.024,.054,.118,.51,.02,C.hide);
    }
  }));
  for(let i=0;i<4;i++){
    const p=G700_SEATS[i];
    mount(shop,'footrest-'+i,p.x,.35,p.z,p.yaw,()=>{
      trimPlate(b,0,0,-.48,.437,.094,.32,.038,C.oatmeal);
      w.box(0,-.055,-.37,.26,.033,.28,C.silver);
    });
  }
  const counter=(x:number,z:number,d:number,width:number,h:number,zone:number)=>{
    const inner=x-Math.sign(x)*width*.5;
    trimPlate(w,x,h/2,z,width,h,d,.047,C.walnut);
    trimPlate(w,x,h,z,width+.028,.039,d+.014,.048,C.parchment);
    w.patch(20,7,(u,v)=>[inner-Math.sign(x)*.004,.062+(h-.115)*v,z+(u-.5)*(d-.1)],C.burl,
      [-Math.sign(x),0,0],(u,v)=>grain(u,v));
    w.part('drawer-'+zone,()=>{
      trimPlate(w,inner-Math.sign(x)*.032,h-.148,z,.06,.2,d-.14,.02,C.root);
      w.box(inner-Math.sign(x)*.072,h-.14,z,.035,.017,.2,C.champagne);
    });
    light.part('zone-'+zone,()=>light.box(inner,.053,z,.017,.014,d-.12,C.pool));
  };
  // Galley, espresso dispenser, inset basin, pull-out chill box and oven.
  counter(.77,-7.62,2.17,.57,.78,0);
  trimPlate(w,-.76,.412,-7.5,.565,.824,1.87,.05,C.walnut);
  trimPlate(w,-.76,.838,-7.5,.585,.032,1.92,.05,C.ivory);
  w.part('coat',()=>{
    w.tube([[-.87,1.34,-8.04],[-.87,1.43,-7.88],[-.87,1.34,-7.70]],.014,C.champagne);
    trimPlate(w,-.84,1.127,-7.88,.089,.476,.429,.032,C.slate);
  });
  w.part('fridge',()=>{
    trimPlate(w,-.477,.42,-7.99,.042,.692,.81,.014,C.burl);
    w.box(-.44,.682,-7.99,.032,.03,.36,C.silver);
  });
  w.box(-.467,.48,-7.06,.035,.39,.74,C.seal);
  w.part('oven',()=>w.box(-.444,.48,-7.06,.016,.25,.59,0xcb8248));
  trimPlate(w,.83,1,-7.48,.334,.399,.433,.06,C.ink);
  w.box(.61,1.101,-7.48,.16,.058,.31,C.silver);
  w.box(.575,1.055,-7.48,.046,.059,.044,C.champagne);
  w.part('cup',()=>{
    w.loft([ellipseInPlan(.579,.804,-7.48,.085,.085),ellipseInPlan(.579,.93,-7.48,.124,.124),
      ellipseInPlan(.579,.931,-7.48,.11,.11),ellipseInPlan(.579,.82,-7.48,.079,.079)],C.chalk,[0,1,0],true,false);
    w.tube([[.575,.90,-7.427],[.575,.89,-7.38],[.575,.844,-7.38],[.575,.838,-7.44]],.009,C.chalk);
  });
  w.part('ice',()=>{for(const dz of [-.022,.019])w.box(.582,.917,-7.48+dz,.031,.03,.028,0xd2eaeb);});
  w.part('coffee',()=>w.face(ellipseInPlan(.579,.912,-7.48,.102,.102),0x593624,[0,1,0]));
  // Recessed cabin controls and drink wells in the window ledges.
  for(const side of [-1,1]) {
    for(const [z,d,zone] of [[-5.03,2.65,1],[-2.24,2.32,2],[.54,2.57,3],[3.30,2.48,4]]){
      const x=side*1.121;
      trimPlate(w,x,.678,z,.211,.093,d,.041,C.walnut);
      trimPlate(w,x,.731,z,.214,.018,d-.016,.034,C.burl);
      w.box(side*1.014,.702,z,.006,.009,d-.082,C.champagne);
      light.part('zone-'+zone,()=>light.box(side*1.018,.628,z,.016,.013,d-.104,C.pool));
      if(zone===1||zone===3){
        for(const k of [-1,1]){
          const cz=z+k*.422;
          w.face(ellipseInPlan(x,.744,cz,.129,.129,20),C.champagne,[0,1,0]);
          w.face(ellipseInPlan(x,.746,cz,.114,.114,20),C.seal,[0,1,0]);
        }
        trimPlate(w,x,.743,z,.148,.013,.244,.018,C.ink);
        for(const k of [-1,0,1])w.box(x,.751,z+k*.054,.078,.004,.016,C.slate);
        light.part('charging',()=>light.box(x,.755,z,.083,.004,.017,0x6fdec6));
      }
    }
  }
  G700_TABLES.forEach(({x,z},i)=>{
    const width=i===3?.927:.55;
    w.part('table-'+i,()=>{
      trimPlate(w,x,.71,z,width,.048,.623,.05,C.walnut);
      trimPlate(w,x,.737,z,width-.032,.01,.595,.03,C.burl);
      w.box(x,.41,z,.065,.59,.075,C.champagne);
      for(const side of [-1,1])w.face(ellipseInPlan(x,.745,z+side*.2,.085,.085,12),C.root,[0,1,0]);
    });
  });
  w.part('places',()=>{
    for(const x of [-.79,-.328,.755])for(const z of [.41,.69]){
      w.face(ellipseInPlan(x,.751,z,.217,.217,20),C.chalk,[0,1,0]);
      w.face(ellipseInPlan(x,.753,z,.164,.164,20),C.parchment,[0,1,0]);
      for(const side of [-1,1])w.box(x+side*.138,.752,z,.014,.007,.154,C.silver);
    }
  });
  w.part('meal',()=>{
    trimPlate(w,-.52,.76,.55,.365,.029,.48,.044,C.silver);
    w.face(ellipseInPlan(-.52,.778,.55,.31,.31),C.chalk,[0,1,0]);
    trimPlate(w,-.52,.798,.55,.14,.036,.19,.042,0xb9683b);
  });
  counter(.852,-2.23,2.22,.42,.63,2);
  // A low credenza opposite the permanent queen bed and an inset end screen.
  counter(.86,3.27,2.33,.414,.56,4);
  const screen=(name:string,x:number,y:number,z:number,angle:number,size:number)=>{
    mount(shop,name,x,y,z,angle,()=>{
      if(name==='cinema'){
        w.box(0,-.341,-.032,.22,.186,.042,C.silver);
        w.box(0,-.374,-.07,.37,.021,.173,C.ink);
      }
      w.box(0,0,0,size,.57*size,.036,C.ink);
      w.box(0,0,.02,size-.036,size*.57-.036,.009,0x224449);
      // Layered hills and a moving brass sun, rendered in the screen plane.
      for(let j=0;j<3;j++)w.patch(20,1,(u,v)=>[(u-.5)*(size-.055),size*(-.25+v*(.30-.068*j+.046*Math.sin(u*7+j*3))),.027+.002*j],
        [0x497478,0x477273,0x284f56][j],[0,0,1]);
      light.part('sun-'+name,()=>light.face(ovalLoop(.048,.048,16).map(([a,d])=>[a,.129+d,.036]),0xffdda4,[0,0,1]));
    });
  };
  screen('cinema',.59,1.014,-2.2,-Math.PI/2,1.03);
  // Inboard-facing moving map in metres, on the same lift as the film.
  light.at(.59,1.014,-2.2,-Math.PI/2,()=>{
    light.part('chart',()=>{
      light.box(0,0,.041,.997,.544,.005,0x12303b);
      const plot=({x,z}:{x:number;z:number}):P3=>[(x-1500)*.000269,(260-z)*.000269,.051];
      const points=[{x:160,z:60},{x:330,z:260},...VILLA_FLIGHT_SCENIC,...VILLA_FLIGHT_RETURN,{x:2005,z:260}];
      light.tube(points.map(plot),.003,0x65cdbc,5);
      light.box(-.0538,0,.057,.538,.011,.004,0xf5f2d3);
      for(const p of points){const [x,y]=plot(p);light.box(x,y,.056,.011,.011,.005,0xffdea2);}
    });
    light.part('aircraft-marker',()=>light.face([[0,.018,.064],[-.014,-.016,.064],[.014,-.016,.064]],0xff9c42,[0,0,1]));
  });
  for(const z of [1.95,4.64]){
    for(const [x,width] of [[-.586,.82],[.739,.48]]) {
      trimPlate(w,x,.757,z,width,1.512,.061,.025,C.walnut);
      // Scribed arch, contrasting veneer inlays and a recessed door jamb.
      const inner=x<0?-.176:.499, outer=x<0?-.988:.97;
      for(const side of [-1,1]){
        const plane=z+side*.0316;
        w.patch(24,5,(u,v)=>[mix(inner,outer,u),.092+1.372*v,plane],C.burl,[0,0,side],grain);
        w.patch(14,2,(u,v)=>{
          const px=mix(inner,outer*.944,u),roof=yOfRoof(px/cheek(capY,z),z)-F-.029;
          return [px,mix(1.49,roof,v),plane];
        },C.walnut,[0,0,side]);
        for(const py of [.1,1.423,1.455])w.box(x,py,plane+side*.003,width-.046,.007,.005,C.champagne);
      }
      w.box(inner, .832,z,.023,1.654,.084,C.edge);
      w.box(x,.071,z,width-.033,.072,.074,C.root);
    }
    w.box(.161,1.793,z,.688,.147,.065,C.walnut);
    light.part('zone-'+(z<3?4:5),()=>light.box(.16,1.718,z,.57,.014,.053,C.pool));
    w.part(z<3?'suite-door':'bath-door',()=>{
      w.box(.16,.866,z,.71,1.732,.042,C.burl);w.box(.417,.9,z,.022,.292,.073,C.champagne);
    });
  }
  trimPlate(w,-.575,.23,3.29,1.011,.441,2.26,.102,C.root);
  cushion(-.575,.504,3.29,1.03,.222,2.26,C.ivory);
  cushion(-.575,.605,3.516,1.022,.143,1.82,C.chalk);
  for(const x of [-.77,-.318])cushion(x,.664,2.492,.421,.155,.402,C.parchment);
  trimPlate(b,-.574,.681,3.98,1.018,.05,.336,.021,0x527671);
  for(const z of [3.85,4.11])b.box(-.532,.709,z,.94,.005,.014,C.champagne);
  screen('bed-tv',-.505,1.12,4.58,Math.PI,.74);
  for(const [x,z,h] of [[.806,-8.224,.815],[.772,5.396,.789]]){
    w.face(ellipseInPlan(x,h,z,.387,.474),C.silver,[0,1,0]);
    w.face(ellipseInPlan(x,h+.004,z,.35,.423),C.ivory,[0,1,0]);
    w.tube([[x+.166,h,z],[x+.167,h+.17,z],[x+.083,h+.211,z],[x,h+.174,z],[x,h+.117,z]],.014,C.silver);
    w.part('tap-'+(z<0?0:5),()=>w.tube([[x,h+.118,z],[x,h,z]],.008,0x9ddfea));
  }
  counter(.75,5.37,1.19,.51,.74,5);
  w.box(1.02,1.166,5.373,.024,.599,.73,0x92afae);
  light.part('mirror',()=>light.box(.999,1.485,5.373,.019,.021,.728,C.pool));
  for(const [x,z] of [[-.707,5.467],[.702,-9.39]]){
    w.part('lid-'+(z>0?1:0),()=>trimPlate(w,x,.491,z,.421,.027,.492,.14,C.parchment));
    w.loft([ellipseInPlan(x,.04,z,.344,.407),ellipseInPlan(x,.427,z,.443,.531)],C.ivory,[0,1,0]);
    trimPlate(b,x,.452,z,.44,.051,.529,.15,C.chalk);
  }
  w.part('privacy',()=>{
    for(let i=0;i<14;i++)w.box(.303,.749,6.182+i*.073,.021,1.416,.069,0xb9cbca);
    w.box(.273,.779,6.21,.021,.26,.026,C.champagne);
  });
  // Separate rain shower at the starboard aft corner.
  trimPlate(w,.674,.052,6.66,.743,.097,1.072,.11,C.mould);
  w.tube([[.932,.67,6.56],[.932,1.34,6.56],[.692,1.456,6.56]],.015,C.silver);
  w.face(ellipseInPlan(.692,1.442,6.56,.26,.26),C.silver,[0,-1,0]);
  w.part('shower',()=>{for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    w.tube([[.692+.088*Math.sin(a),1.435,6.56+.088*Math.cos(a)],
      [.692+.157*Math.sin(a),.106,6.56+.16*Math.cos(a)]],.0039,0xbadce1,4);
  }});
  // The aft shower has a slatted drain, mixer, shelf and a towel rail.
  for(let i=0;i<9;i++)w.box(.663,.104,6.313+i*.083,.525,.012,.051,C.parchment);
  w.box(.688,.114,7.09,.312,.01,.028,C.slate);
  w.box(.94,.942,6.627,.044,.223,.232,C.slate);
  for(const z of [6.575,6.682])w.box(.902,.942,z,.047,.059,.056,C.silver);
  w.tube([[-.226,1.166,7.313],[-.226,1.166,7.242],[.386,1.166,7.242],[.386,1.166,7.313]],.013,C.champagne);
  for(const x of [-.052,.208]){
    trimPlate(b,x,.96,7.214,.225,.456,.05,.021,C.chalk);
    for(const y of [.777,.802])b.box(x,y,7.187,.212,.006,.004,C.oatmeal);
  }
  trimPlate(w,-.7,.62,6.676,.564,1.24,1.046,.055,C.walnut);
  trimPlate(w,-.7,1.24,6.676,.589,.032,1.066,.036,C.parchment);
  w.patch(16,5,(u,v)=>[-.95+.50*u,.085+1.117*v,6.151],C.burl,[0,0,-1],grain);
  for(const y of [.093,.46,.827,1.191]){
    w.box(-.701,y,6.148,.489,.011,.01,C.champagne);
    if(y>.1)w.box(-.701,y-.059,6.127,.167,.019,.029,C.edge);
  }
  w.box(-.415,.684,6.59,.026,.187,.037,C.champagne);
  w.part('bag',()=>{trimPlate(w,-.336,.289,6.66,.17,.526,.65,.049,C.hide);
    w.tube([[-.331,.55,6.56],[-.331,.609,6.56],[-.331,.609,6.76],[-.331,.55,6.76]],.014,C.champagne);});
  for(const side of [-1,1])WAL.z.forEach((z,i)=>{
    const slot=i+(side<0?0:10);
    b.part('shade-'+slot,()=>b.patch(8,12,(u,v)=>wall(side,WAL.y+(v-.5)*.549,z+.747*(u-.5),.074),
      C.chalk,[-side,0,0]));
  });
}
