import * as THREE from 'three';
import { VILLA_GRAND_JET_GEAR } from './villaGrandJetModelDatums.js';
import { groundContact } from './villaGroundContact.js';
import { AirportStock } from './villaAirportStock.js';
import { VILLA_AIRFIELD_PAVEMENT_Y } from './villaPrivateApron.js';
import { roundedLoop, turnedSection, type P3 } from './villaVehicleSections.js';

/** Low-profile electric ground tractor. Axle centres and fork sockets use
 * the same +Z-aft frame as the aircraft. The wheel centres pass 12 m ahead
 * of the aircraft origin. The nose strut is 8.33 m ahead of that origin. */
export function groundTug(scene: THREE.Scene, paint: THREE.Material) {
  const tug = new THREE.Group(); tug.name = 'G700 / ground tug'; scene.add(tug);
  const b = new AirportStock(tug, 'ground handling', paint);
  const yellow = 0xe3ae45, shade = 0x9d6828, slate = 0x354447, black = 0x202b2f,
    rubber = 0x252d2f, chrome = 0xb7bcb4, white = 0xfff0ca, amber = 0xff9a33;
  const radius = .31, offset = 12, nose = VILLA_GRAND_JET_GEAR[0], reach = offset + nose.z;
  function casing(y: number, width: number, depth: number, h: number, r: number, color: number) {
    const rings = [[0, .028], [.024, 0], [h-.023, 0], [h, .028]];
    b.loft(rings.map(([dy, inset]) =>
      roundedLoop(width-inset*2, depth-inset*2, r-inset, 2).map(([x, z]): P3 => [x, y+dy, z])), color, [0,1,0]);
  }
  casing(.17, 1.425, 2.71, .476, .093, slate);
  casing(.634, 1.934, 2.866, .103, .124, yellow);
  casing(.732, 1.738, 2.473, .059, .13, shade);
  casing(.778, 1.69, 2.422, .062, .12, yellow);
  b.box(0,.83,.04,1.093,.028,1.772,slate);
  for (let i=-3; i<=3; i++) b.box(i*.141, .851, .04, .101, .025, 1.62, black);
  for (const side of [-1,1]) {
    // Slotted battery doors, guides and corner markers, inside the overhang.
    b.box(side*.82, .454, 0, .27,.366, .899, yellow);
    b.box(side*.952, .399, 0, .018,.176, .71, slate);
    for (let i=-3; i<=3; i++)
      b.box(side*.963,.399,i*.085, .016,.136,.034, black, [.23,0,0]);
    b.box(side*.96,.56,0,.022,.046,.28,black);
    b.box(side*.973,.566,0,.012,.018,.19,chrome);
    for (const z of [-1.13,1.13]) {
      b.rod([side*.82,.73,z],[side*.82,.781,z],.067,black,12);
      b.rod([side*.82,.777,z],[side*.82,.829,z],.048,amber,12,.043);
    }
    b.box(0,.438,side*1.308,1.81,.412,.271,yellow);
    b.box(0,.22,side*1.333,1.82,.115,.238,black);
    for (const x of [-.692,.692]) {
      b.box(x,.492,side*1.44,.28,.151,.032,black);
      b.box(x,.492,side*1.46,.203,.064,.014,side<0?white:0xc34632);
      b.box(x,.33,side*1.45,.189,.034,.017,white);
    }
    b.box(0,.49,side*1.452,.692,.174,.036,black);
    for (const dy of [-.049,0,.049]) b.box(0,.49+dy,side*1.476,.642,.018,.021,slate);
  }
  // The tow bar forks before reaching the two tyres. The couplers meet
  // the axle from the outside, leaving the nose-wheel tread unobstructed.
  b.box(0,.331,1.448,.32,.16,.194,slate);
  b.rod([0,.25,1.513],[0,.434,1.513],.045,chrome,10);
  b.rod([0,.347,1.496],[0,.305,3.01],.054,chrome,10);
  b.rod([0,.34,1.762],[0,.319,2.493],.061,yellow,10);
  for (const side of [-1,1]) {
    const x = side*.254;
    b.rod([0,.305,2.983],[x,.284,3.286],.037,slate,8);
    b.rod([x,.284,3.259],[x,nose.r,reach],.032,yellow,8);
    b.rod([side*.203,nose.r,reach],[side*.293,nose.r,reach],.056,slate,12);
    b.rod([side*.289,nose.r,reach],[side*.306,nose.r,reach],.033,chrome,10);
  }
  b.finish();

  const axles = [-.831,.831].map(z => {
    const axle = new AirportStock(tug, 'tug / axle', paint);
    for (const side of [-1,1]) {
      const hub: P3 = [side*.857,0,0];
      const profile = turnedSection([[-.128,.169], [-.128,.241], [-.112,.287], [-.084,radius],
        [-.041,radius], [-.035,.297], [-.025,radius], [.025,radius], [.035,.297], [.041,radius],
        [.084,radius],[.112,.287],[.128,.241],[.128,.169]], 24);
      axle.put(profile, rubber, hub);
      axle.rod([side*.707,0,0],[side*.988,0,0],.175,chrome,24);
      axle.rod([side*.981,0,0],[side*.993,0,0],.142,slate,24);
      axle.rod([side*.99,0,0],[side*1.012,0,0],.085,yellow,16,.074);
      for (let i=0; i<6; i++) {
        const a=i*Math.PI/3, y=.112*Math.sin(a), dz=.112*Math.cos(a);
        axle.rod([side*.989,y,dz],[side*1.003,y,dz],.013,chrome,6);
      }
    }
    const rotor = axle.finish();
    rotor.position.set(0,radius,z);
    return rotor;
  });
  const contact = groundContact(tug, 'tug / contact', [[0, 0, 1.24, 1.93, .49],
    ...[-.831,.831].flatMap(z => [-.857,.857].map(x => [x,z,.31,.456,.66] as const))]);
  contact.position.y = .018;
  tug.visible = false;
  return (towing: boolean, x: number, z: number, heading: number) => {
    if (!towing) { tug.visible = false; return; }
    const sin = Math.sin(heading), cos = Math.cos(heading);
    const tx = x + sin*offset, tz = z - cos*offset;
    if (tug.visible) {
      // Project onto the mid-turn wheel axis. The same arc in reverse
      // cancels the forward spin even at reduced update rates.
      const mid = (heading-tug.rotation.y)/2;
      const travel = (tz-tug.position.z)*Math.cos(mid) - (tx-tug.position.x)*Math.sin(mid);
      for (const axle of axles) axle.rotation.x += travel/radius;
    }
    tug.position.set(tx, VILLA_AIRFIELD_PAVEMENT_Y, tz);
    tug.rotation.y = -heading; tug.visible = true;
  };
}
