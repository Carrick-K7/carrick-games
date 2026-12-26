import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { advanceGolf, createVillaGolf, GOLF_CLUBS, golfAction, golfView, leaveGolf, startGolf, type VillaGolfState } from '../src/villaGolf.js';
import { GOLF_CUP, GOLF_FIELDS, GOLF_RADIUS, golfHeight, golfPoint } from '../src/villaGolfCourse.js';
import { createGolfModel } from '../src/villaGolfModel.js';
import { PUTTER } from '../src/villaGolfPhysics.js';
import { type SurveyPoint, southHeight } from '../src/villaSouth.js';
import { createVillaSouth } from '../src/villaSouthGround.js';

const still = { aim: 0, power: 0, rain: false };
const position = (s: VillaGolfState) => new THREE.Vector3(s.ball.x, s.ball.y, s.ball.z);
function camera(s: VillaGolfState, aspect: number) {
  const view = golfView(s, aspect)!;
  const c = new THREE.PerspectiveCamera(view.fov, aspect, .065, 1020);
  c.position.set(view.x, view.y + (view.eyeHeight ?? 0), view.z);
  c.rotation.set(view.pitch, view.yaw, 0, 'YXZ');
  c.updateMatrixWorld(true);
  return c;
}

describe('Villa golf meshes and tracking camera', () => {
  it('puts both returned nines on the surveyed turf with a flagstick and a real opening into each cup', () => {
    const south = createVillaSouth(new THREE.Scene(), new THREE.MeshBasicMaterial());
    const course = south.getObjectByName('south / golf')!;
    course.updateWorldMatrix(true, true);
    const probe = (p: SurveyPoint) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(p.x, 40, p.z), new THREE.Vector3(0, -1, 0));
      return ray.intersectObject(course, true)[0]?.point.y;
    };
    for (const f of GOLF_FIELDS) {
      const h = f.hole;
      const floor = southHeight(h.green.x, h.green.z);
      expect(probe(h.green)).toBeCloseTo(floor + 2.31, 4);
      expect(probe(golfPoint(h, -.03, h.metres))).toBeCloseTo(floor - .036, 4);
      for (const p of [h.tee, golfPoint(h, -GOLF_CUP - .006, h.metres), golfPoint(h, 0, .5 * h.metres)]) {
        expect(probe(p)).toBeCloseTo(golfHeight(p), 4);
      }
    }
    for (const f of [GOLF_FIELDS[1], GOLF_FIELDS[10]]) {
      for (const p of [...f.sand, f.water!]) expect(probe(p)).toBeCloseTo(golfHeight(p), 4);
    }
  });
  it('builds once, switches the head in hand, and leaves a clear sightline to a regulation ball', () => {
    const s = createVillaGolf(), scene = new THREE.Scene(), update = createGolfModel(scene);
    update(s);
    expect(scene.children).toHaveLength(0);
    startGolf(s);
    update(s);
    const root = scene.getObjectByName('villa/golf-round')!;
    const named = (name: string) => root.getObjectByName('golf/' + name)!;
    const ball = named('ball') as THREE.Mesh;
    ball.geometry.computeBoundingSphere();
    expect(ball.geometry.boundingSphere!.radius).toBeCloseTo(GOLF_RADIUS, 5);
    const guide = named('carry-guide') as THREE.Line;
    expect(guide.geometry.drawRange.count).toBeGreaterThan(8);
    const heads = ['wood', 'iron', 'putter'].map(name => named('head/' + name));
    for (let i = 0; i < GOLF_CLUBS.length; i++) {
      update(s);
      scene.updateMatrixWorld(true);
      const selected = heads[s.club < 2 ? 0 : s.club === PUTTER ? 2 : 1];
      expect(heads.filter(h => h.visible)).toEqual([selected]);
      const eye = camera(s, 16/10).position, direction = position(s).sub(eye);
      const ray = new THREE.Raycaster(eye, direction.clone().normalize(), 0, direction.length() - GOLF_RADIUS);
      const inWay = ray.intersectObjects([selected, named('shaft')], true);
      expect(inWay.map(hit => hit.object.name), GOLF_CLUBS[s.club].en).toEqual([]);
      golfAction(s, 'next');
    }
    const swing = named('swing'), atRest = swing.rotation.x;
    golfAction(s, 'swing');
    advanceGolf(s, .14, still);
    update(s);
    expect(swing.rotation.x).toBeGreaterThan(atRest);
    expect(guide.visible).toBe(false);
    for (let i = 0; i < 6; i++) advanceGolf(s, .1, still);
    update(s);
    expect(named('club').visible).toBe(false);
    expect(ball.position.distanceTo(position(s))).toBeLessThan(1e-6);
    leaveGolf(s);
    update(s);
    expect(root.visible).toBe(false);
    startGolf(s, 10);
    update(s);
    expect(root.visible).toBe(true);
    expect(scene.children).toHaveLength(1);
  });
  it('keeps the ball in frame over the flight, bounces, roll and putt at portrait and landscape aspect ratios', () => {
    const s = createVillaGolf();
    startGolf(s, 3);
    let samples = 0;
    function check() {
      for (const aspect of [1280/800, 390/844]) {
        const ndc = position(s).project(camera(s, aspect)), vertical = (1 - ndc.y) / 2;
        expect(Math.abs(ndc.x)).toBeLessThan(.01);
        expect(vertical).toBeGreaterThan(.44);
        expect(vertical).toBeLessThan(.8);
        expect(Math.abs(ndc.z)).toBeLessThan(1);
      }
      samples++;
    }
    for (let i = 0; i < 2; i++) {
      golfAction(s, 'align');
      check();
      golfAction(s, 'swing');
      for (let j = 0; j < 200 && s.shot; j++) {
        advanceGolf(s, .1, still);
        check();
      }
      if (s.phase === 'rest') golfAction(s, 'continue');
    }
    expect(s.event).toBe('cup');
    expect(samples).toBeGreaterThan(50);
  });
});

describe('Villa golfer and flight cues', () => {
  it('plants both feet and keeps the arms joined to both grips throughout the stroke', () => {
    const scene = new THREE.Scene(), update = createGolfModel(scene);
    const named = (name: string) => scene.getObjectByName('golf/' + name)!;
    const world = (node: THREE.Object3D) => node.getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < GOLF_CLUBS.length; i++) {
      const s = createVillaGolf();
      startGolf(s);
      for (let j = 0; s.club !== i && j < GOLF_CLUBS.length; j++) golfAction(s, 'next');
      expect(s.club).toBe(i);
      s.power = 1;
      update(s);
      scene.updateMatrixWorld(true);
      const leadFoot = world(named('lead-leg')), trailFoot = world(named('trail-leg'));
      const figure = [named('player'), named('lead-glove'), named('trail-hand')];
      if (i === 0 || i === PUTTER) {
        let draws = 0, triangles = 0;
        const phone = camera(s, 390 / 844), extent = new THREE.Box3(), point = new THREE.Vector3();
        for (const node of figure) node.traverseVisible(child => {
          if (!(child instanceof THREE.Mesh)) return;
          const geometry = child.geometry, xyz = geometry.getAttribute('position');
          draws++;
          triangles += (geometry.index?.count ?? xyz.count) / 3;
          for (let j = 0; j < xyz.count; j++) {
            point.fromBufferAttribute(xyz, j).applyMatrix4(child.matrixWorld).project(phone);
            extent.expandByPoint(point);
          }
        });
        expect(draws).toBeLessThanOrEqual(11);
        expect(triangles).toBeLessThan(19000);
        expect(extent.max.x).toBeLessThan(.96);
        expect(extent.min.x).toBeGreaterThan(.12);
        expect(extent.max.y).toBeLessThan(.92);
        expect(extent.min.y).toBeGreaterThan(-.82);
      }
      for (let step = 0; step <= 23; step++) {
        if (step === 1) golfAction(s, 'swing');
        if (step) advanceGolf(s, .025, still);
        update(s);
        scene.updateMatrixWorld(true);
        expect(named('club').visible).toBe(true);
        expect(leadFoot.distanceTo(world(named('lead-leg')))).toBeLessThan(1e-6);
        expect(trailFoot.distanceTo(world(named('trail-leg')))).toBeLessThan(1e-6);
        for (const side of ['lead', 'trail']) {
          const hand = named(side === 'lead' ? 'lead-glove' : 'trail-hand');
          const h = world(hand).y - s.origin.y + GOLF_RADIUS;
          expect(h).toBeGreaterThan(.69);
          expect(h).toBeLessThan(1.21);
          const upper = named(side + '-sleeve'), lower = named(side + '-forearm');
          const wrist = hand.localToWorld(new THREE.Vector3(-.061, .033, side === 'lead' ? .043 : -.043));
          expect(upper.localToWorld(new THREE.Vector3(0, .319, 0)).distanceTo(world(lower))).toBeLessThan(1e-6);
          expect(lower.localToWorld(new THREE.Vector3(0, .302, 0)).distanceTo(wrist)).toBeLessThan(1e-6);
          expect(Math.max(upper.scale.y, lower.scale.y)).toBeLessThan(1.1);
        }
        for (const aspect of [1280 / 800, 390 / 844]) {
          const eye = camera(s, aspect).position, delta = position(s).sub(eye);
          const ray = new THREE.Raycaster(eye, delta.clone().normalize(), 0, delta.length() - GOLF_RADIUS);
          expect(ray.intersectObjects(figure, true).map(hit => hit.object.name)).toEqual([]);
        }
      }
    }
  });

  it('holds the short follow-through on the original stance until the camera changes lie', () => {
    const scene = new THREE.Scene(), update = createGolfModel(scene);
    const s = createVillaGolf();
    startGolf(s);
    for (let j = 0; s.club !== PUTTER && j < GOLF_CLUBS.length; j++) golfAction(s, 'next');
    s.power = .58;
    update(s);
    const club = scene.getObjectByName('golf/club')!, swing = scene.getObjectByName('golf/swing')!;
    const stance = club.position.clone();
    golfAction(s, 'swing');
    let finish = 0, frames = 0;
    for (let i = 0; i < 180 && s.shot; i++) {
      advanceGolf(s, .05, still);
      update(s);
      if (!s.shot || s.shot.time < .32 || stance.distanceTo(position(s)) >= 10) continue;
      expect(club.visible).toBe(true);
      expect(club.position.distanceTo(stance)).toBeLessThan(1e-6);
      expect(swing.rotation.x).toBeLessThan(0);
      if (!frames) finish = swing.rotation.x;
      expect(swing.rotation.x).toBeCloseTo(finish, 6);
      frames++;
    }
    expect(frames).toBeGreaterThan(6);
    expect(s.phase).toBe('rest');
    golfAction(s, 'continue');
    update(s);
    expect(s.phase).toBe('aim');
    expect(swing.rotation.x).toBe(0);
    expect(club.position.distanceTo(stance)).toBeGreaterThan(.2);
    expect(club.position.distanceTo(position(s))).toBeCloseTo(GOLF_RADIUS, 5);
  });

  it('tracks only the actual airborne shot, caps the tail and removes cues for a putt or rest', () => {
    const scene = new THREE.Scene(), update = createGolfModel(scene);
    const s = createVillaGolf();
    startGolf(s);
    update(s);
    const light = scene.getObjectByName('golf/tracking-light') as THREE.Sprite;
    const ribbon = scene.getObjectByName('golf/flight-ribbon') as THREE.Mesh;
    const vertices = ribbon.geometry.getAttribute('position') as THREE.BufferAttribute;
    const sample = (k: number) => new THREE.Vector3().fromBufferAttribute(vertices, k)
      .lerp(new THREE.Vector3().fromBufferAttribute(vertices, k + 1), .5);
    expect(light.visible || ribbon.visible).toBe(false);
    golfAction(s, 'swing');
    let tracked = 0;
    for (let i = 0; i < 450 && s.shot; i++) {
      advanceGolf(s, .05, still);
      update(s);
      if (!light.visible || !ribbon.visible) continue;
      expect(light.position.distanceTo(position(s))).toBeLessThan(1e-6);
      expect(sample(0).distanceTo(position(s))).toBeLessThan(.002);
      const last = ribbon.geometry.drawRange.count / 3;
      expect(sample(0).distanceTo(sample(last))).toBeLessThan(3.241);
      expect(ribbon.geometry.getAttribute('color').getW(last)).toBeLessThan(.1);
      tracked++;
    }
    expect(tracked).toBeGreaterThan(25);
    expect(s.shot).toBeFalsy();
    expect(light.visible || ribbon.visible).toBe(false);
    startGolf(s);
    for (let j = 0; s.club !== PUTTER && j < GOLF_CLUBS.length; j++) golfAction(s, 'next');
    expect(s.club).toBe(PUTTER);
    golfAction(s, 'swing');
    for (let i = 0; i < 12; i++) {
      advanceGolf(s, .07, still);
      update(s);
      expect(light.visible || ribbon.visible).toBe(false);
    }
  });
});
