import * as THREE from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { beforeFurnishedScene } from './villaFurnishedScene.js';
import { furnishVilla } from '../src/villaFurnishings';
import { VillaGame } from '../src/villa';
import { createVillaMotion } from '../src/villaMotion';
import { createVillaFridge, VILLA_FRIDGE_FREEZER as F } from '../src/villaWardrobe';
import { TEA_CADDY, createTeaCaddy } from '../src/villaTeaCaddy';
import { advanceTeaRoom, createTeaRoom, interactTeaRoom, selectTeaRoomLeaf, teaRoomPrompt,
  TEA_POUR_SECONDS, TEA_DRINK_SECONDS, TEA_TABLE as T, isTeaRoomSeat, VILLA_TEA_ROOM_HOTSPOTS as spots } from '../src/villaTeaRoom';
import { teaLeaf, teaSteepSeconds } from '../src/villaTeaCollection';
import { VILLA_RELAX_SEATS } from '../src/villaSeating';

describe('the kitchen fridge is a side-by-side pair of doors', () => {
  const root = new THREE.Group();
  const fridge = createVillaFridge(root);
  const chill = root.getObjectByName('Kitchen/fridge-door-chill')!;
  const freeze = root.getObjectByName('Kitchen/fridge-door-freeze')!;
  const farthest = (leaf: THREE.Object3D) => {
    leaf.updateMatrixWorld(true);
    const p = new THREE.Vector3(); let best = { z: -Infinity, x: 0 };
    leaf.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const pos = o.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        if (p.z > best.z) best = { z: p.z, x: p.x };
      }
    });
    return best;
  };
  it('hangs two separate leaves on their own outer hinges, with a real seam between them', () => {
    expect(chill).toBeDefined(); expect(freeze).toBeDefined();
    expect(chill.position.x - F.x).toBeCloseTo(F.width / 2 - .003, 4);
    expect(freeze.position.x - F.x).toBeCloseTo(-(F.width / 2 - .003), 4);
    root.updateMatrixWorld(true);
    const chillBox = new THREE.Box3().setFromObject(chill), freezeBox = new THREE.Box3().setFromObject(freeze);
    // A visible meeting seam between two door panels, not one painted front.
    const seam = chillBox.min.x - freezeBox.max.x;
    expect(seam).toBeGreaterThan(.006); expect(seam).toBeLessThan(.020);
    // Each leaf covers its own half of the cabinet front.
    expect(chillBox.max.x - chillBox.min.x).toBeCloseTo(F.width / 2 - .009, 3);
    expect(freezeBox.max.x - freezeBox.min.x).toBeCloseTo(F.width / 2 - .009, 3);
  });
  it('carries a full-height pull on each leaf, close to the meeting seam', () => {
    const pull = farthest(chill), other = farthest(freeze);
    // The pull stands proud of the door face instead of lying flat on it.
    expect(pull.z - (F.z + F.depth / 2)).toBeGreaterThan(.04);
    expect(other.z - (F.z + F.depth / 2)).toBeGreaterThan(.04);
    // Both pulls straddle the centre seam, one on each leaf.
    expect(Math.abs(pull.x - F.x)).toBeLessThan(.09);
    expect(Math.abs(other.x - F.x)).toBeLessThan(.09);
    expect(Math.sign(pull.x - F.x)).not.toBe(Math.sign(other.x - F.x));
  });
  it('keeps the carcass collider equal to the reserved kitchen footprint', () => {
    const box = fridge.colliders[0];
    expect(box.maxX - box.minX).toBeCloseTo(F.width, 4);
    expect(box.maxZ - box.minZ).toBeCloseTo(F.depth, 4);
    expect(box.maxY - box.minY).toBeCloseTo(F.height, 4);
    expect((box.minX + box.maxX) / 2).toBeCloseTo(F.x, 4);
    expect((box.minZ + box.maxZ) / 2).toBeCloseTo(F.z, 4);
  });
});

describe('the tea caddy standing on the tea table', () => {
  it('opens its lid once a caddy of leaves has been taken', () => {
    const root = new THREE.Group(), caddy = createTeaCaddy(root);
    expect(caddy.root.position.x).toBeCloseTo(T.x + TEA_CADDY.x, 5);
    expect(caddy.root.position.z).toBeCloseTo(T.z + TEA_CADDY.z, 5);
    const state = createTeaRoom();
    caddy.update(state, .3);
    const closed = caddy.lid.position.clone();
    expect(closed.y).toBeCloseTo(TEA_CADDY.height, 4);
    expect(caddy.held()).toBe(false);
    selectTeaRoomLeaf(state, 'xihu-longjing');
    caddy.update(state, .3);
    // The lid comes off and is set down on the table; it never hovers.
    expect(caddy.lid.position.y).toBeLessThan(closed.y - .05);
    expect(caddy.held()).toBe(true);
  });
  it('prints the taken tea on its own slip from the cabinet register', () => {
    const root = new THREE.Group(), paper = new THREE.MeshStandardMaterial();
    const caddy = createTeaCaddy(root, paper), state = createTeaRoom();
    const slip = caddy.root.getObjectByName('tea-room/caddy-slip') as THREE.Mesh;
    expect(slip).toBeDefined();
    caddy.update(state, .3);
    expect(slip.visible).toBe(false);
    selectTeaRoomLeaf(state, 'xihu-longjing');
    caddy.update(state, .3);
    expect(slip.visible).toBe(true);
    const uv = slip.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) expect(uv.getX(i)).toBeLessThan(.25);
  });
});

const scene = new THREE.Scene();
let f: ReturnType<typeof furnishVilla>;
const fixed = { evening: false, fireplace: false, gaming: false, fedUntil: 0 };
beforeFurnishedScene('TeaCaddy', () => {
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  try { f = furnishVilla(scene); } finally { vi.unstubAllGlobals(); }
  scene.updateMatrixWorld(true);
});
afterAll(() => {
  const gs = new Set<THREE.BufferGeometry>(), ms = new Set<THREE.Material>(), ts = new Set<THREE.Texture>();
  scene.traverse(o => { if (o instanceof THREE.Mesh) { gs.add(o.geometry); for (const m of Array.isArray(o.material) ? o.material : [o.material]) ms.add(m); } });
  gs.forEach(g => g.dispose());
  ms.forEach(m => { for (const value of Object.values(m)) if (value instanceof THREE.Texture) ts.add(value); m.dispose(); });
  ts.forEach(t => t.dispose()); scene.clear();
});
const tick = (s: ReturnType<typeof createTeaRoom>, dt = 0) => {
  advanceTeaRoom(s, dt); f.update(10 + s.elapsed, { ...fixed, teaRoom: s }, spots[1]); scene.updateMatrixWorld(true);
};

describe('taking tea from the caddy and tasting it', () => {
  it('keeps the measured dose inside the caddy until the scoop lifts it out', () => {
    const state = createTeaRoom();
    selectTeaRoomLeaf(state, 'wuyi-dahongpao');
    tick(state);
    const dose = scene.getObjectByName('tea-room/leaf-dose') as THREE.Mesh;
    expect(dose.visible).toBe(true);
    const inCaddy = new THREE.Vector3(T.x + TEA_CADDY.dose.x, TEA_CADDY.dose.y, T.z + TEA_CADDY.dose.z);
    expect(dose.getWorldPosition(new THREE.Vector3()).distanceTo(inCaddy)).toBeLessThan(.01);
    // The brew lifts the dose out of the caddy and carries it to the gaiwan.
    interactTeaRoom(state); tick(state, .34);
    expect(dose.getWorldPosition(new THREE.Vector3()).distanceTo(inCaddy)).toBeGreaterThan(.1);
  });
  it('offers the caddy as the first step of the table prompt', () => {
    const state = createTeaRoom();
    expect(teaRoomPrompt(state, 'tea-service').zh).toBe('从茶罐取茶');
    expect(teaRoomPrompt(state, 'tea-service').name).toBe('Take tea from the caddy');
  });
});

describe('sitting down at the tea table to taste the tea', () => {
  const mockGame = (over: Record<string, unknown> = {}) => Object.assign(Object.create(VillaGame.prototype), {
    scene: { colliders: [], updateActivities() {} },
    state: { seated: null, relaxSeatId: null, relaxSeatPosition: null, relaxEntryPosition: null,
      teaRoom: createTeaRoom(), badminton: { phase: 'idle' }, elevator: { riding: false },
      outdoor: { camping: { carried: false } }, snookerActive: false, ...over },
    position: { x: 0, y: 0, z: 0 }, eyeY: 0, time: 0, yaw: 0, pitch: 0, motion: createVillaMotion(),
    enterCarAt: Infinity, exitCarAt: Infinity, transition: null, hotspot: () => null,
    audio: { cue() {} }, clearInput() {}, message() {}, refuse() {}, isZhLang: () => false, publishState() {},
  });
  it('offers three guest places that can be entered and left again', () => {
    const seats = VILLA_RELAX_SEATS.filter(s => isTeaRoomSeat(s.id));
    expect(seats).toHaveLength(3);
    for (const seat of seats) {
      const game = mockGame();
      game.position = { ...seat.seat };
      game.takeRelaxSeat(seat.id);
      expect(game.state.seated).toBe('stool');
      expect(game.state.relaxSeatId).toBe(seat.id);
      game.leaveSeat();
      expect(game.state.seated).toBeNull();
      expect(game.state.relaxSeatId).toBeNull();
    }
  });
  it('serves the tea from the seat and still lets the visitor stand up', () => {
    const state = createTeaRoom();
    selectTeaRoomLeaf(state, 'wuyi-dahongpao');
    const game = mockGame({ teaRoom: state, seated: 'stool', relaxSeatId: 'stool-tea-2' });
    game.position = { ...VILLA_RELAX_SEATS.find(s => s.id === 'stool-tea-2')!.seat };
    // The seated secondary action is the service itself: brew, decant, sip.
    game.secondaryInteraction();
    expect(state.phase).toBe('steeping');
    const hint = game.interactionHint();
    expect(hint).toContain('Q'); expect(hint).toContain('E');
    // E still stands the visitor up: the tasting never traps them on the cushion.
    game.interact();
    expect(game.state.seated).toBeNull();
  });
  it('runs the whole take → brew → decant → sip chain from the seat', () => {
    const state = createTeaRoom();
    selectTeaRoomLeaf(state, 'wuyi-dahongpao');
    const game = mockGame({ teaRoom: state, seated: 'stool', relaxSeatId: 'stool-tea-3' });
    game.position = { ...VILLA_RELAX_SEATS.find(s => s.id === 'stool-tea-3')!.seat };
    game.secondaryInteraction();
    expect(state.phase).toBe('steeping');
    advanceTeaRoom(state, teaSteepSeconds(teaLeaf('wuyi-dahongpao')!));
    expect(state.phase).toBe('infused');
    game.secondaryInteraction();
    expect(state.phase).toBe('pouring');
    advanceTeaRoom(state, TEA_POUR_SECONDS);
    expect(state.phase).toBe('served');
    game.secondaryInteraction();
    expect(state.phase).toBe('drinking');
    advanceTeaRoom(state, TEA_DRINK_SECONDS);
    expect(state).toEqual(createTeaRoom());
  });
});