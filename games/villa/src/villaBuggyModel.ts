import * as THREE from 'three';
import { type SurveyPoint } from './villaSouth.js';
import { villaMaterial } from './villaModel.js';
import { IndexedFittingBuilder } from './villaFittingGeometry.js';
import { cartConsole, cartSeat, cartShell, cartTyre, clubRack } from './villaBuggyTrim.js';
import { groundContact } from './villaGroundContact.js';
import { golfHeight } from './villaGolfCourse.js';
import type { VillaBuggy } from './villaBuggy.js';

const hubHeight = .223, halfTrack = .552, halfWheelbase = .84;

/** Short two-seat electric cart. Local +Z is the front bumper. */
function build(parent: THREE.Object3D) {
  const b = new IndexedFittingBuilder(parent,'villa/golf-cart');
  const root = b.root; root.userData.animated = true;
  const enamel = villaMaterial('#175d50',.243,.17), canvas = villaMaterial('#eddfbd',.72),
    hide = villaMaterial('#a1633b',.53), iron = villaMaterial('#35413e',.435,.26),
    hub = villaMaterial('#d6c5a4',.286,.52), tyre = villaMaterial('#25292a',.83),
    lamp = new THREE.MeshBasicMaterial({color:0xfff3c9}), tail = villaMaterial('#c7432e',.32,.24);
  const wind = new THREE.MeshStandardMaterial({
    color: 0x99c8c1, roughness: .16, opacity: .16, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const finishes = { enamel, canvas, hide, iron, hub, tyre, lamp, tail };
  cartShell(b,finishes);
  cartConsole(b,finishes);
  b.geometry(new THREE.BoxGeometry(1.17,1.008,.009),wind,[0,1.286,.807],[-.18,0,0]);
  b.box(0,.786,.897,1.198,.031,.033,iron,0);
  b.box(0,1.142,.834,1.207,.025,.025,iron);
  b.box(0,1.729,.657,.306,.102,.045,iron);
  b.beam([0,1.813,.692],[0,1.726,.68],.019,iron);
  b.box(0,1.73,.632,.28,.078,.01,hub);
  for (const side of [-1,1]) {
    const sign = side*.586;
    b.beam([sign,.657,.916],[sign,1.816,.709],.022,iron);
    b.beam([sign,.551,-.747],[sign,1.816,-.771],.023,iron);
    cartSeat(b,side,finishes);
    clubRack(b,side,finishes);
  }
  const wheels: { axle: THREE.Group; front: boolean; rotor: THREE.Group }[] = [];
  for (const sign of [-1,1]) for (const end of [-1,1]) {
    const axle = new THREE.Group(); root.add(axle);
    axle.position.set(sign*halfTrack,hubHeight,end*halfWheelbase);
    const r = new IndexedFittingBuilder(axle,'buggy/tyre');
    cartTyre(r,sign,finishes);
    wheels.push({ axle, front:end===1, rotor:r.finish() });
  }
  const column = new THREE.Group(); column.position.set(-.322,.952,.379);
  column.rotation.x=.903; root.add(column);
  const helm = new IndexedFittingBuilder(column,'buggy/steering-wheel');
  helm.geometry(new THREE.TorusGeometry(.161,.017,9,36),hide);
  helm.geometry(new THREE.TorusGeometry(.15,.006,6,32),iron,[0,0,-.011]);
  helm.cylinder(0,0,0,.043,.053,.042,enamel,[Math.PI/2,0,0]);
  for(const a of [.08,Math.PI-.08,Math.PI*1.5])
    helm.beam([0,0,0],[.158*Math.cos(a),.158*Math.sin(a),0],.012,hub,8);
  helm.geometry(new THREE.TorusGeometry(.033,.004,5,20),hub,[0,0,-.022]);
  const steering = helm.finish();
  const shade = groundContact(root,'buggy/contact',[[0,-.03,1.028,1.63,.4],
    ...wheels.map(({axle})=>[axle.position.x,axle.position.z,.238,.332,.73] as const)]);
  b.finish();
  return { root, update(s: VillaBuggy) {
    if (root.position.x!==s.x || root.position.z!==s.z || root.rotation.y!==s.yaw) {
      const cos = Math.cos(s.yaw), sin = Math.sin(s.yaw);
      const contact = wheels.map(({axle}) => {
        const {x,z} = axle.position;
        return golfHeight({ x:s.x + cos*x + sin*z, z:s.z - sin*x + cos*z });
      });
      // The turf under a tyre can change before the body crosses a mowing
      // boundary. Each wheel follows its own patch within the suspension.
      const deck = contact.reduce((a,h) => a+h,0)/contact.length;
      root.position.set(s.x,deck,s.z); root.rotation.y=s.yaw;
      for (let i=0; i<wheels.length; i++) wheels[i].axle.position.y = hubHeight+contact[i]-deck;
      shade.position.y = Math.max(...contact)-deck+.007;
    }
    for (const r of wheels) {
      if (r.front) r.axle.rotation.y=s.steer;
      r.rotor.rotation.x=s.travel/hubHeight;
    }
    steering.rotation.z=-s.steer*2;
  }};
}

type Eye = SurveyPoint & { y?: number; eyeHeight?: number };
type Target = SurveyPoint & { y: number };

/** Segment/slab test in cart space. Keep the cart in a close side view but
 * never park the canopy between the golfer's camera and the ball. */
function blocksView(s: VillaBuggy, eye: Eye, ball?: Target) {
  const cos = Math.cos(s.yaw), sin = Math.sin(s.yaw);
  const dx = eye.x-s.x, dz = eye.z-s.z, floor = golfHeight(s);
  const tx = (ball?.x ?? eye.x)-eye.x, tz = (ball?.z ?? eye.z)-eye.z;
  const height = (eye.y ?? (floor+1.65)) + (eye.eyeHeight ?? 0);
  let enter = 0, leave = 1;
  const clip = (p: number, direction: number, min: number, max: number) => {
    if (Math.abs(direction)<1e-7) return p>=min && p<=max;
    const a = (min-p)/direction, b = (max-p)/direction;
    enter = Math.max(enter, Math.min(a,b)); leave = Math.min(leave, Math.max(a,b));
    return enter<=leave;
  };
  return clip(dx*cos-dz*sin,tx*cos-tz*sin,-.765,.765) &&
    clip(dx*sin+dz*cos,tx*sin+tz*cos,-1.43,1.29) &&
    clip(height-floor,(ball?.y ?? height)-height,-.05,1.976);
}

export function createBuggyModel(parent: THREE.Object3D) {
  let cart: ReturnType<typeof build>|undefined;
  return (s: VillaBuggy|undefined, camera: Eye, ball?: Target) => {
    if (!s || (!s.active && (!s.parked || Math.hypot(s.x-camera.x,s.z-camera.z)>=150 || blocksView(s,camera,ball)))) {
      if (cart) cart.root.visible=false;
      return;
    }
    cart ??= build(parent);cart.root.visible=true;cart.update(s);
  };
}
