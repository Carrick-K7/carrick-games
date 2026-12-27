import * as THREE from 'three';
import type { AirportStock } from './villaAirportStock.js';
import { VILLA_HANGAR as h } from './villaHangar.js';
import { roundedLoop, type P3 } from './villaVehicleSections.js';

const steel = 0x35454a, slate = 0x4f6466, linen = 0xd6d7cc, brass = 0xb78e59,
  oak = 0x986741, pale = 0xc9d0c7, light = 0xfff1d4, lamp = 0xffe3a5;
const slope = .082, axis = 13.344;
const top = (x: number) => axis - Math.abs(x)*Math.tan(slope);

// Contact faces of the diagonal tubes terminate inside the beam webs.
function brace(b: AirportStock, x1: number, x2: number, lower: number, z: number) {
  const upper = top(x1), y = upper-lower, dx = x1-x2;
  const tube = new THREE.CylinderGeometry(.095,.095,Math.hypot(dx,y),4,1,true);
  b.put(tube, pale, [(x1+x2)/2,(upper+lower)/2,z], [0,0,-Math.atan2(dx,y)]);
}

/** A pair of deep rafters on each of seven frames. The lower tie runs
 * uninterrupted from post to post above the aircraft and door tracks. */
function frame(b: AirportStock, z: number) {
  const lower = 10.88;
  b.box(0,lower,z,43.5,.209,.162,steel);
  for (const sign of [-1,1]) {
    b.box(0, lower + sign*.104, z, 43.5,.045,.327,pale);
    const x = sign*21.52;
    b.box(x,5.87,z,.4,11.74,.352,steel);
    b.box(x-sign*.198,5.81,z,.072,11.59,.492,slate);
    b.box(x-sign*.167,.58,z,.174,1.14,.523,brass);
    b.box(x-sign*.163,lower,z,.57,.54,.46,slate);
    function chord(y: number, height: number, depth: number, color: number) {
      b.box(sign*11, top(11)+y, z, 22.24,height,depth,color,[0,0,-sign*slope]);
    }
    chord(0,.234,.164,linen);
    for (const y of [-.13,.13]) chord(y,.043,.38,slate);
    // The old web used a second, flatter height curve. Hit the actual
    // chord centrelines at both ends, including the two knees and ridge.
    for (let k=0; k<6; k++) {
      const a = sign*(k+k%2)*3.57, c = sign*(k+1-k%2)*3.57;
      brace(b,a,c,lower,z);
      if (k%2===0) {
        b.box(c,lower+.07,z,.376,.331,.348,slate);
        if (k || sign>0) b.box(a,top(a)-.07,z,.394,.319,.289,pale);
      }
    }
    // Suspended strip lights stay entirely above the moving leaves.
    for (const offset of [5,15]) {
      b.box(sign*offset,10.703,z,5.604,.114,.323,steel);
      b.box(sign*offset,10.634,z,5.486,.042,.251,light);
    }
  }
}

function roof(b: AirportStock) {
  for (const side of [-1,1]) {
    const roll: P3 = [0,0,-side*slope];
    b.box(side*11.11,12.71,0,22.62,.20,h.depth+1.8,steel,roll);
    // The skin returns beneath the eave; a warm liner and continuous
    // purlins catch indirect light between the main portal frames.
    b.box(side*10.92,top(10.92)+.168,0,21.954,.061,h.depth+.91,linen,roll);
    for (let i=1; i<12; i++) {
      const x = i*1.93;
      b.box(side*x, top(x)+.071,0,.091,.161,45.9,slate,roll);
    }
    b.box(side*22.267,11.723,0,.237,.307,47.58,steel);
    b.box(side*22.383,11.714,0,.046,.067,47.61,brass);
    // Two-sided gables seal the triangular slit over the door header.
    for (const facing of [-1,1]) {
      const z = side*23 + facing*.095;
      b.fan([0,12.46,z], [[-21.99,11.66,z],[0,13.555,z],[21.99,11.66,z]], slate, [0,0,facing]);
    }
    b.box(side*11.11,12.637,23.75,22.619,.323,.223,steel,roll);
    b.box(side*11.11,12.598,23.87,22.66,.064,.045,brass,roll);
  }
  b.box(0,13.62,0,.496,.235,h.depth+1.83,steel);
  for(let i=0; i<=6; i++) frame(b,-22.6+i*7.5);
  b.box(0,11.213,23,44.7,1.606,.82,steel);
  b.box(0,10.476,23.46,42.3,.113,.13,brass);
  for (let k=0; k<10; k++) {
    const track = h.depth/2 - .27 - k*.22;
    b.box(0,10.422,track,40.2,.142,.156,k%2 ? steel : slate);
    // The recessed guide crosses the painted ramp at pavement level.
    stripe(b, 0, track, 40.11, .055, .0425, 0x878e8a);
  }
}

/** Three seating bays along the north glazing. Keep the public walk under
 * the eave and the view from the warm side of the glass unobstructed. */
function lounge(b: AirportStock) {
  b.box(-25.54,4.54,0,8.8,.41,h.depth+1.2,oak);
  b.box(-25.68,4.82,0,8.72,.24,h.depth+1.4,steel);
  b.box(-25.65,-.045,0,7.5,.12,h.depth,0xc9baa2);
  b.box(-25.58,2.14,-22.77,7.1,4.28,.19,oak);
  b.box(-29.28,4.29,0,.288,.275,46.9,slate);
  b.box(-29.431,4.305,0,.035,.053,46.89,brass);
  for (let i=0; i<=14; i++)
    b.box(-29.04+i*.49,4.319,0,.362,.076,45.72,i%3===1 ? 0x96633f : 0xa9784d);
  for (let i=0; i<19; i++) b.box(-29.14,2.18,-22+i*2.5,.24,4.36,.138,oak);
  for (let i=0; i<7; i++) {
    const t = -22.6+i*7.5;
    b.box(-25.54,4.219,t,7.31,.137,.112,slate);
    b.box(-25.33,4.144,t,4.51,.035,.106,light);
  }

  // The seat and back are curved solid sections over a dark oak stretcher.
  for (const t of [-10,3,13]) {
    b.box(-27,.202,t,.986,.215,3.62,0x694a34);
    b.box(-27.457,.579,t,.157,.84,3.68,oak);
    for (const sign of [-1,1]) {
      b.box(-27,.408,t+sign*1.792,1.034,.536,.144,oak);
      for (const x of [-.36,.36]) b.box(-27+x,.094,t+sign*1.639,.065,.183,.093,steel);
      b.box(-27.01,.688,t+sign*1.792,1.03,.045,.146,0xb58b69);
      for (const x of [-.394,.394]) b.box(-25.51+x,.234,t+sign*.829,.053,.479,.053,steel);
    }
    for (let k=-1; k<=1; k++) {
      const centre = t+k*1.14;
      const cushion = (x:number,y:number,width:number,height:number,slope:number,color:number) => {
        const cross = [[-.564,.81],[-.481,1],[.481,1],[.564,.81]];
        b.loft(cross.map(([z,m]) => roundedLoop(width*m,height*m,.066,1).map(([u,v]):P3 =>
          [x+u-v*slope,y+v,centre+z])),color,[0,0,1]);
      };
      cushion(-26.939,.388,.903,.204,0,0xd4b185);
      cushion(-27.266,.702,.217,.627,.209,0xb88a5d);
    }
    // Flush brass reveal, dark edge and oak surface under the book and coffee tray.
    b.box(-25.51,.447,t,1.017,.048,1.93,steel);
    b.box(-25.51,.474,t,1.026,.021,1.934,brass);
    b.box(-25.51,.506,t,1.064,.052,1.97,oak);
    b.box(-25.56,.548,t+.48,.409,.034,.287,0x465e57,[0,.088,0]);
    b.box(-25.56,.551,t+.48,.399,.016,.29,linen,[0,.088,0]);
    b.rod([-25.42,.534,t-.343],[-25.42,.56,t-.343],.189,0x624231,10);
    for (const side of [-1,1]) {
      const z = t-.343+side*.081;
      b.rod([-25.42,.56,z],[-25.42,.645,z],.044,linen,8,.058);
      b.rod([-25.42,.643,z],[-25.42,.648,z],.049,0x5c3929,8);
    }
  }
}

// Painted lines are flush with the slab. A locker face and its recessed
// channel are backed by the carcass. Only the folded lip projects into the aisle.
function stripe(b: AirportStock, x: number, z: number, w: number, d: number, y: number, color: number) {
  b.sheet(1,1,(u,v) => [x+(u-.5)*w,y,z+(v-.5)*d],color,[0,1,0]);
}
function fascia(b: AirportStock, x: number, y: number, z: number, w: number, h: number, color: number) {
  b.sheet(1,1,(u,v) => [x+(u-.5)*w,y+(v-.5)*h,z],color,[0,0,1]);
}

function lockers(b: AirportStock, x: number) {
  b.box(x,.634,-21.971,3.59,1.181,1.241,steel);
  b.box(x,1.239,-21.906,3.688,.078,1.406,oak);
  b.box(x,1.297,-22.53,3.618,.157,.104,slate);
  b.box(x,1.184,-21.284,3.56,.036,.052,brass);
  for (const s of [-1,1]) {
    const pos = x + s*.898;
    b.box(pos,.16,-21.306,1.77,.152,.151,slate);
    for (const [y,height] of [[.417,.329],[.723,.247],[.923,.117],[1.067,.139]]) {
      fascia(b,pos,y,-21.344,1.744,height,0x45625f);
      fascia(b,pos,y+height/2-.046,-21.341,1.419,.047,steel);
      const lip = y+height/2-.028;
      fascia(b,pos,lip,-21.28,1.456,.028,pale);
      stripe(b,pos,-21.32,1.456,.08,lip+.014,pale);
    }
    fascia(b,pos,2.101,-22.818,1.716,1.16,slate);
    for (let i=0; i<4; i++) fascia(b,pos,1.722+i*.252,-22.808,1.615,.033,i%2 ? pale : steel);
    b.box(pos,2.782,-22.588,1.811,.131,.498,steel);
    fascia(b,pos,2.763,-22.334,1.732,.036,light);
  }
  const side = x>0 ? 1 : -1;
  b.box(x+side*.776,1.437,-21.973,.89,.311,.491,0xa45a3b);
  b.box(x+side*.776,1.544,-21.966,.934,.066,.552,steel);
  b.box(x+side*.776,1.611,-21.971,.41,.062,.066,slate);
  for (const edge of [-1,1]) b.box(x+side*.776+edge*.216,1.495,-21.697,.07,.109,.043,pale);
}

// The flanks carry pressed, triangular standing seams. Both flanges end
// inside the wall or its sill; leaving the backs out avoids hidden panels.
function seam(b: AirportStock, x: number, depth: number, z: number, base: number, cap: number, color: number) {
  for (const s of [-1,1]) {
    b.sheet(1,1,(u,v) => [x+depth*u,base+v*(cap-base),z+s*.042*(1-u)],color,[Math.sign(depth),0,s]);
  }
}

export function manorHangar(b: AirportStock) {
  b.at(h.x,0,h.z,-Math.PI/2,() => {
    b.box(0,-.064,0,h.width,.204,h.depth,0xbcbcb3);
    b.box(0,5.86,-h.depth/2,h.width,11.72,.34,linen);
    for (let i=-3; i<=3; i++) {
      stripe(b,i*5.51,0,.025,45.905,.0405,0x747f7d);
      stripe(b,0,i*5.76,43.94,.021,.04,0x747f7d);
    }
    for (const side of [-1,1]) {
      const sx = side*(h.width/2-.13);
      b.box(sx,10.89,0,.26,.92,h.depth,steel);
      b.box(sx,11.59,0,.26,.49,h.depth,steel);
      b.box(sx,8.87,0,.24,1.47,h.depth,linen);
      b.box(sx,6.21,0,.24,3.86,h.depth,linen);
      if (side>0) b.box(sx,2.15,0,.24,4.30,h.depth,linen);
      b.box(side*21,5.4,22.79,2,10.8,.54,steel);
      b.box(side*20.189,5.181,23.083,.163,10.38,.055,brass);
      b.box(side*20.88,3.251,23.071,.947,6.433,.114,slate);
      b.box(side*20.88,6.38,23.142,.682,.063,.046,lamp);
      for (let i=0; i<=23; i++) {
        const z = -23+2*i;
        seam(b,side*21.982,side*.099,z,side>0?.024:4.284,11.56,0x687475);
        seam(b,side*21.756,-side*.075,z,4.309,9.621,0x9dada7);
      }
      b.box(side*21.718,4.361,0,.204,.19,45.76,slate);
      b.box(side*21.613,4.366,0,.044,.036,45.75,brass);
      // Keep the old 37 m clear working lane and the painted centre stop.
      stripe(b,side*18.5,0,.11,44,.0545,0xe7b852);
      stripe(b,side*20,0,2.76,43.89,.042,0x929c98);
      for (let i=0; i<6; i++) {
        const x = side*(1.739+i*3.376);
        b.box(x,6.972,-22.751,.116,9.46,.162,0xb1bbb5);
      }
      for (let i=0; i<5; i++) lockers(b,side*(2.3+3.74*i));
    }
    b.box(0,.049,0,.143,.014,45.89,0xdca642);
    b.box(0,.05,-8,5.6,.01,.141,0xdca642);
    roof(b); lounge(b);
  });
}
