import { expect, test, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { villaRegression } from './villaBrowserCases';
import { boardRoadCar, chooseRoadRoute, draw, leaveRoadCar, mountWitness, releaseWitness, rideTo, tick, use, viewport } from './executiveCockpitWitness';
import { VILLA_PRIVATE_G650, VILLA_PRIVATE_PROMENADE } from '../src/villaAirfieldLayout.js';
import { VILLA_FLIGHT_RUNWAY_X } from '../src/villaFlightRoute.js';

const STAND_X = VILLA_PRIVATE_G650.x, STAND_Z = VILLA_PRIVATE_G650.z;
const MAX_SPEED = 68;
const CONNECTOR_Z = 35;
const R = 8;                       // the Grand Jet's own ground turn radius
const LEAD_IN_X = 1121.5 - R;      // the taxiway centre line less the turn radius
const ARC_ONE_X = 1121.5;          // the taxiway centre line
const ARC_TWO_X = 1121.5 + R;      // the taxiway centre line plus the turn radius
const RUNWAY_ARC_X = VILLA_FLIGHT_RUNWAY_X - R;
const CENTRE_X = VILLA_FLIGHT_RUNWAY_X;
const PROMENADE_X = (VILLA_PRIVATE_PROMENADE.minX + VILLA_PRIVATE_PROMENADE.maxX) / 2;

/** The Grand Jet's own published ground corridor: the straight lead-in lane,
 * the parallel taxiway, the ONE connector at z 35 and the runway centre line.
 * These are the layout's own numbers, not a private route. */
const OUT_WAYPOINTS: readonly [number, number][] = [
  [LEAD_IN_X, STAND_Z], [ARC_ONE_X, STAND_Z - R], [ARC_ONE_X, CONNECTOR_Z + R],
  [ARC_TWO_X, CONNECTOR_Z], [RUNWAY_ARC_X, CONNECTOR_Z], [CENTRE_X, CONNECTOR_Z - R],
];
const BACK_WAYPOINTS: readonly [number, number][] = [
  [CENTRE_X, CONNECTOR_Z - R], [RUNWAY_ARC_X, CONNECTOR_Z], [ARC_TWO_X, CONNECTOR_Z],
  [ARC_ONE_X, CONNECTOR_Z + R], [ARC_ONE_X, STAND_Z - R], [LEAD_IN_X, STAND_Z], [STAND_X, STAND_Z],
];

type FlightKey = 'w' | 's' | 'a' | 'd' | 'ArrowUp' | 'ArrowDown' | 'Space';
interface Aircraft { x:number; y:number; z:number; heading:number; bank:number; pitch:number; steer:number;
  speed:number; throttle:number; groundY:number; verticalSpeed:number; airborne:boolean; autopilot:boolean;
  flights:number; landings:number; phase:string; distance:number; engineSpool:number }

const wrap = (r:number) => Math.atan2(Math.sin(r), Math.cos(r));

/** Aim the walking player by holding normal rotation keys; no assignment to yaw/pitch. */
async function keysFor(page:Page, k:string, seconds:number) {
  await page.keyboard.down(k);
  try { await page.evaluate(sec => { const g=(window as any).sight.g; for (let t=sec;t>1e-7;t-=.05) g.update(Math.min(.05,t)); }, seconds); }
  finally { await page.keyboard.up(k); }
}
async function turnTo(page:Page, target:number) {
  const yaw = await page.evaluate(() => (window as any).sight.g.yaw), delta = wrap(target-yaw);
  if (Math.abs(delta) > .001) await keysFor(page, delta>0 ? 'ArrowLeft' : 'ArrowRight', Math.abs(delta)/1.5);
}
async function walkTo(page:Page, x:number, z:number, cabin=false) {
  const position = () => page.evaluate(c => ({ ...(c ? (window as any).sight.g.state.grandJetVisit.eye : (window as any).sight.g.position) }), cabin);
  const from = await position(), d = Math.hypot(x-from.x, z-from.z);
  if (d < .02) return;
  await turnTo(page, Math.atan2(from.x-x, from.z-z));
  await keysFor(page, 'w', d/(cabin ? 1.18 : 2.75));
  const end = await position();
  expect(Math.hypot(end.x-x, end.z-z), `walk to ${x},${z} from ${JSON.stringify(from)} ended at ${JSON.stringify(end)}`).toBeLessThan(.12);
}

/** The closed loop, driven only by the ordinary keys a player holds. */
async function grandJetLoop(page:Page, touch:boolean, driveToAirport=true) {
  if (driveToAirport) {
    await boardRoadCar(page, 'car', touch);
    await draw(page);
    await chooseRoadRoute(page, 'airport', touch);
    const trip = await rideTo(page, 'car', 'arrived');
    expect(trip.distance).toBeGreaterThan(1050);
    await leaveRoadCar(page, 'car', touch);
    // The published walking route: the drop-off kerb, the kerb link, the
    // promenade, the G650's own branch north of its wing, then down in front
    // of its nose to its door. The wing hangs 0.99 m over the pavement, so the
    // branch is the only way in.
    await walkTo(page, 1010, 73.3);
    await walkTo(page, 1021, 73.3);
    await walkTo(page, PROMENADE_X, 73.3);
    await walkTo(page, PROMENADE_X, 53);
    await walkTo(page, VILLA_PRIVATE_G650.boarding.x, 53);
  }
  await walkTo(page, VILLA_PRIVATE_G650.boarding.x, VILLA_PRIVATE_G650.boarding.z);
  expect(await page.evaluate(() => (window as any).sight.g.hotspot()?.id)).toBe('grand-jet');
  await use(page, touch);
  // The door opens, the stair deploys and the visitor walks up it.
  const ascent = await page.evaluate(() => {
    const { g, tick } = (window as any).sight, v = g.state.grandJetVisit;
    let last = g.view(), h0 = last.y, peakStep = 0, open = false, onStairs = false;
    for (let i=0;i<700;i++) {
      tick(); const p = g.view();
      peakStep = Math.max(peakStep, Math.hypot(p.x-last.x, p.y-last.y, p.z-last.z)); last = p;
      open ||= v.door === 1; onStairs ||= v.phase === 'boarding' && v.eye.y > 2.9;
      if (v.phase === 'cabin') return { rise: p.y-h0, peakStep, open, onStairs, seat: g.state.seated };
    }
    throw Error('Did not reach the Grand Jet cabin');
  });
  expect(ascent.open && ascent.onStairs && ascent.seat === 'grand-jet-cabin', `no continuous stair ascent: ${JSON.stringify(ascent)}`).toBe(true);
  expect(ascent.rise).toBeGreaterThan(1.2);
  expect(ascent.peakStep).toBeLessThan(.15);
  // The club cabin: walk the aisle aft, then forward to the flight deck.
  await walkTo(page, 0, 3.5, true);
  await walkTo(page, 0, -8.3, true);
  expect(await page.evaluate(() => (window as any).sight.g.state.grandJetVisit.action)).toBe('pilot');
  await use(page, touch);
  await tick(page, 180);
  expect(await page.evaluate(() => { const g=(window as any).sight.g;
    return g.state.seated === 'grand-jet' && g.state.grandJetVisit.readyToFly; })).toBe(true);
  const deck = await page.evaluate(() => {
    const { g, math, draw } = (window as any).sight; draw();
    const scene = g.scene, cam = scene.camera, root = scene.scene.getObjectByName('villa-grand-jet');
    if (!root) throw Error('The Grand Jet is not installed');
    const V = math.Vector3, ray = new math.Raycaster(), eye = cam.position.clone();
    const forward = new V(0,0,-1).applyQuaternion(cam.quaternion);
    ray.set(eye, forward); ray.near = .01; ray.far = 400;
    const hits = ray.intersectObject(root, true);
    const first = hits[0];
    return { installed: true, glazing: first ? first.object.name : null,
      eye: eye.toArray(), forward: forward.toArray(), fov: cam.fov, size: [g.width, g.height] };
  });
  expect(deck.installed).toBe(true);
  expect(deck.glazing, 'the forward view must look through the windscreen glazing').toBe('grandjet-clear-glazing');
  const deckSize = deck.size as number[];
  // Take off by hand, fly the published scenic legs, land, and come home.
  const held = new Set<FlightKey>();
  const step = async (keys:FlightKey[], n:number) => {
    for (const k of [...held]) if (!keys.includes(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of keys) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
    return page.evaluate(n => {
      const { g, tick } = (window as any).sight, f = g.state.grandJet;
      for (let i=0;i<n;i++) { const x=f.x,y=f.y,z=f.z; tick();
        if (f.autopilot || g.state.seated !== 'grand-jet' || Math.hypot(f.x-x,f.y-y,f.z-z) > 3.1)
          throw Error('The Grand Jet flight was interrupted, teleported or taken over'); }
      return { ...f };
    }, n);
  };
  let pattern;
  try {
    pattern = await flyGrandJet(page, step);
    expect(pattern.landings, 'the Grand Jet must land once').toBe(1);
    expect(pattern.flights, 'the Grand Jet must fly once').toBe(1);
    expect(pattern.phase, 'the Grand Jet must park on its own stand').toBe('parked');
    expect(pattern.homeError).toBeLessThan(.87);
    expect(pattern.maxBank).toBeGreaterThan(.30);
    expect(pattern.maxHeight).toBeGreaterThan(40);
  } finally { for (const k of held) await page.keyboard.up(k); held.clear(); }
  // The runway really is in the forward view, through the windscreen.
  const runway = await page.evaluate(() => {
    const { g, math, draw } = (window as any).sight; draw();
    const scene = g.scene, cam = scene.camera, root = scene.scene.getObjectByName('villa-grand-jet');
    const V = math.Vector3, ray = new math.Raycaster(), eye = cam.position.clone();
    const forward = new V(0,0,-1).applyQuaternion(cam.quaternion);
    ray.set(eye, forward); ray.near = .01; ray.far = 600;
    const hits = ray.intersectObjects([root, scene.scene], true);
    const glazing = hits.find(h => h.object.name === 'grandjet-clear-glazing');
    const ground = hits.find(h => h.object.name !== 'grandjet-clear-glazing' && h.point.y < 1.2);
    return { glazing: !!glazing, groundX: ground ? ground.point.x : null, groundZ: ground ? ground.point.z : null,
      forward: forward.toArray() };
  });
  expect(runway.glazing, 'the runway must be seen through the windscreen').toBe(true);
  expect(runway.groundX).not.toBeNull();
  // Leave the aircraft again, down the stairs, and stand on the apron.
  await use(page, touch); await tick(page, 180);
  expect(await page.evaluate(() => (window as any).sight.g.state.seated)).toBe('grand-jet-cabin');
  // The aisle clamp lets the visitor slide aft to the entry first, then
  // across the left vestibule to the door.
  await walkTo(page, 0, -7.6, true);
  await walkTo(page, -0.6, -7.6, true);
  expect(await page.evaluate(() => (window as any).sight.g.state.grandJetVisit.action)).toBe('door');
  await use(page, touch); await tick(page, 200);
  expect(await page.evaluate(() => (window as any).sight.g.state.seated)).toBe(null);
  return { ascent, pattern: pattern.end, runway, size: deckSize };
}

/** A short manual traffic pattern with the Grand Jet's own numbers. */
async function flyGrandJet(page:Page, step:(keys:FlightKey[], n:number) => Promise<Aircraft>) {
  const initial = await page.evaluate(() => ({ ...(window as any).sight.g.state.grandJet }));
  const home = { x: initial.x, z: initial.z, heading: initial.heading };
  // The counters are cumulative for the life of the aircraft: this run owns
  // exactly one more flight and one more landing than it started with.
  const baseFlights = initial.flights, baseLandings = initial.landings;
  let s = initial, sim = 0, peakBank = 0, peakHeight = 0;
  const aim = (x:number, z:number) => wrap(Math.atan2(x-s.x, s.z-z) - s.heading);
  const diag = () => JSON.stringify({ sim, s });
  const hand = async (desiredPower:number, turn:number, pitch:number, brake:boolean, ground:boolean, nominal:number) => {
    const keys:FlightKey[] = [], diff = desiredPower - s.throttle;
    let n = nominal;
    if (brake) keys.push('Space');
    else if (Math.abs(diff) > .015) { keys.push(diff>0 ? 'ArrowUp' : 'ArrowDown'); n = Math.min(n, Math.max(1, Math.round(Math.abs(diff)/.026))); }
    const error = turn - (ground ? s.steer*.085 : s.bank*.71);
    if (Math.abs(error) > (ground ? .022 : .027)) { keys.push(error>0 ? 'd' : 'a'); if (Math.abs(error) < .12) n = Math.min(n, 2); }
    if (pitch) keys.push(pitch>0 ? 'w' : 's');
    const old = s; s = await step(keys, n); sim += n*.05;
    expect(s.autopilot, 'the Grand Jet AP must stay disengaged').toBe(false);
    expect(Math.hypot(s.x-old.x, s.z-old.z, s.y-old.y)).toBeLessThan(n*.05*65+.02);
    peakBank = Math.max(peakBank, Math.abs(s.bank)); peakHeight = Math.max(peakHeight, s.y-s.groundY);
  };
  const taxi = async (x:number, z:number, cruise:number) => {
    const start = sim;
    while (sim-start < 130) {
      const d = Math.hypot(x-s.x, z-s.z), turn = aim(x,z);
      if (d < .49 && s.speed < .13) return;
      const brake = d < .49 || (s.speed > .18 && d < .36 + s.speed*s.speed/13) || Math.abs(turn) > .33;
      await hand(brake?0:Math.min(cruise,Math.max(1.25,d*.72))/MAX_SPEED, d<.49?0:turn, 0, brake, true, d>15?12:4);
    }
    throw new Error(`The Grand Jet did not taxi to ${x},${z}: ${diag()}`);
  };
  const align = async (h:number) => {
    const start = sim;
    while (Math.abs(wrap(h-s.heading)) > .035 || Math.abs(s.steer) > .12) {
      if (sim-start > 40) throw new Error('The Grand Jet failed to align: '+diag());
      await hand(0, wrap(h-s.heading), 0, true, true, 4);
    }
  };
  for (const [x,z] of OUT_WAYPOINTS) await taxi(x, z, 3.3);
  await align(0);
  const start = sim;
  while (s.y - initial.y < 46) {
    if (sim-start > 80) throw new Error('No manual runway liftoff: '+diag());
    await hand(.72, aim(CENTRE_X, s.z-30), 1, false, !s.airborne, 8);
  }
  expect(s.airborne, 'the Grand Jet must lift off by hand: '+diag()).toBe(true);
  expect(s.flights-baseFlights, 'the Grand Jet must fly exactly once in this run: '+diag()).toBe(1);
  for (const [x,z] of [[835,-202],[733,-385],[840,-568],[987,-601],[CENTRE_X,-493]]) {
    const legStart = sim;
    while (Math.hypot(x-s.x, z-s.z) > 46) {
      if (sim-legStart > 90) throw new Error(`Lost the manual turn to ${x},${z}: ${diag()}`);
      const h = 68 - s.y - s.verticalSpeed*.68, pitch = h>2 ? 1 : h< -2 ? -1 : 0;
      await hand(.34, aim(x,z), pitch, false, false, 7);
    }
  }
  const finalStart = sim;
  while (s.airborne) {
    if (sim-finalStart > 95) throw new Error('The Grand Jet did not touch down: '+diag());
    const glide = Math.max(-3, (-140-s.z)*.14), h = glide - s.y - s.verticalSpeed*.57;
    await hand(.17, aim(CENTRE_X, s.z+32), h>1.1?1:h<-.7?-1:0, false, false, 5);
  }
  expect(s.landings-baseLandings, 'the Grand Jet must land once: '+diag()).toBe(1);
  expect(Math.abs(s.x-CENTRE_X)).toBeLessThan(5);
  for (const [x,z] of BACK_WAYPOINTS) await taxi(x, z, x===CENTRE_X ? 12 : 3.5);
  // The stand is a dead end for a nose-east aeroplane: swing the nose round on
  // the stand's own pavement, exactly as the automatic pilot turns on the main gear.
  const swing = sim;
  while (Math.abs(wrap(Math.PI/2 - s.heading)) > .05) {
    if (sim-swing > 70) throw new Error('The Grand Jet could not turn on its stand: '+diag());
    await hand(0, wrap(Math.PI/2-s.heading), 0, true, true, 4);
  }
  // Settle with the stick centred, so the parked state can be reached.
  for (let n=0;n<60 && s.phase!=='parked';n++) await hand(0, s.steer*.085, 0, true, true, 4);
  expect(s.phase, 'the Grand Jet must park: '+diag()).toBe('parked');
  expect(s.autopilot).toBe(false);
  expect(s.speed).toBeLessThan(.13);
  return { landings: s.landings-baseLandings, flights: s.flights-baseFlights, phase: s.phase,
    homeError: Math.hypot(s.x-home.x, s.z-home.z), maxBank: peakBank, maxHeight: peakHeight, end: s };
}

villaRegression('the Grand Jet: walk to the stand, board, take the captain seat, fly a circuit and come home', async ({page}) => {
  test.setTimeout(300_000);
  const errors:string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 896, height: 560 });
  await mountWitness(page, gameModuleUrl('villa'));
  try {
    const r = await grandJetLoop(page, false);
    await test.info().attach('grand-jet-desktop', { body: JSON.stringify(r), contentType: 'application/json' });
    expect(errors).toEqual([]);
  } finally { await releaseWitness(page); }
});

test.describe('the Grand Jet on a phone', () => {
  test.use({ hasTouch:true, isMobile:true, viewport:{width:320,height:568}, deviceScaleFactor:1 });
  villaRegression('the same closed loop holds in portrait and in landscape', async ({page}) => {
    test.setTimeout(420_000);
    const errors:string[] = []; page.on('pageerror', e => errors.push(e.message));
    await mountWitness(page, gameModuleUrl('villa'));
    try {
      const portrait = await grandJetLoop(page, true);
      await test.info().attach('grand-jet-portrait', { body: JSON.stringify(portrait), contentType: 'application/json' });
      expect(portrait.size, 'the portrait flight deck must be measured in portrait').toEqual([320, 568]);
      // The same closed loop, in landscape, from the visitor's own stand.
      await viewport(page, 568, 320);
      const landscape = await grandJetLoop(page, true, false);
      await test.info().attach('grand-jet-landscape', { body: JSON.stringify(landscape), contentType: 'application/json' });
      expect(landscape.size, 'the landscape flight deck must be measured in landscape').toEqual([568, 320]);
      expect(errors).toEqual([]);
    } finally { await releaseWitness(page); }
  });
});
