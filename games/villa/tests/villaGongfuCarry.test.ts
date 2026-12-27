import * as THREE from 'three';
import { expect, it } from 'vitest';
import { createVillaTea } from '../src/villaTea';
import {
  advanceTeaRoom, createTeaRoom, GONGFU_POUR, HOUSE_DANCONG, interactTeaRoom, selectTeaRoomLeaf, tableSteepSeconds,
} from '../src/villaTeaRoom';
import { createGongfuCup, GONGFU_WARE as W } from '../src/villaGongfuWare';
import {
  advanceCarriedTea, buildCarriedTea, createCarriedTea, createGongfuSurface, putAwayTea, sipTea, takeTea,
} from '../src/villaPocketTea';

function served() {
  const room = createTeaRoom(), bar = createVillaTea(), hand = createCarriedTea();
  expect(selectTeaRoomLeaf(room, HOUSE_DANCONG, true)).toBe(true);
  expect(interactTeaRoom(room)).toBe('brew');
  advanceTeaRoom(room, tableSteepSeconds(room));
  expect(interactTeaRoom(room)).toBe('pour');
  advanceTeaRoom(room, GONGFU_POUR);
  return { room, bar, hand };
}

it('leaves two, then one guest cup ready after three sips each, including a pause mid-sip', () => {
  const { room, bar, hand } = served();
  for (let i=0; i<3; i++) {
    expect(room).toMatchObject({ phase:'served', gongfu:i, leaf:HOUSE_DANCONG });
    expect(takeTea(hand,bar,room,'room')).toBe(true);
    expect(hand.porcelain).toBe(true);
    expect(takeTea(createCarriedTea(),bar,room,'room')).toBe(false);
    expect(interactTeaRoom(room)).toBe('busy');
    expect(sipTea(hand)).toBe(false);
    advanceCarriedTea(hand,.55);
    for (let n=3; n>0; n--) {
      expect(sipTea(hand)).toBe(true);
      expect(advanceCarriedTea(hand,.91)).toBe(false);
      expect(sipTea(hand)).toBe(false);
      const paused = { ...hand };
      for (const dt of [0, -1, Infinity, NaN]) expect(advanceCarriedTea(hand,dt)).toBe(false);
      expect(hand).toEqual(paused);
      expect(advanceTeaRoom(room,100)).toBe(false);
      expect(room.gongfu).toBe(i);
      expect(advanceCarriedTea(hand,1)).toBe(n===1);
      expect(hand.fill).toBeCloseTo((n-1)/3);
    }
    putAwayTea(hand,bar,room);
    putAwayTea(hand,bar,room);
    expect(hand).toEqual(createCarriedTea());
    expect(room.carried).toBeUndefined();
  }
  expect(room).toEqual(createTeaRoom());
  expect(bar).toEqual(createVillaTea());
});

it('clips the horizontal free surface to the well at each fill, including steep tips and a rinse', () => {
  const material = new THREE.MeshStandardMaterial(), liquid = createGongfuSurface(material);
  const g = liquid.mesh.geometry, p = g.getAttribute('position') as THREE.BufferAttribute;
  const depth = g.getAttribute('teaDepth') as THREE.BufferAttribute;
  expect(depth.itemSize).toBe(1);
  let last = 0;
  for (let i=0; i<=12; i++) {
    liquid.update(i/12);
    expect(liquid.height()).toBeGreaterThan(last);
    last = liquid.height();
    expect(liquid.mesh.visible).toBe(i>0);
    if(i>0) {
      expect(depth.getX(0)).toBeCloseTo(last-W.cupFloor,7);
      expect(depth.getX(1)).toBeCloseTo(.0016,7);
    }
  }
  expect(last).toBeCloseTo(W.cupFill,7);
  for (const tilt of [0, .0001, .15, .42, .74, .97, 1.17]) {
    for (const fill of [1, 2/3, 1/3, .04]) {
      liquid.update(fill,tilt);
      expect(g.drawRange.count).toBeGreaterThan(6);
      const revision = p.version;
      const colourRevision = depth.version;
      liquid.update(fill,tilt);
      expect(p.version).toBe(revision);
      expect(depth.version).toBe(colourRevision);
      expect(depth.getX(0)).toBeCloseTo(p.getY(0)-W.cupFloor,7);
      expect(g.getAttribute('position')).toBe(p);
      const slope = Math.tan(tilt);
      expect(liquid.height()).toBeLessThanOrEqual(W.cupHeight-W.cupProfile.at(-1)![1]*slope);
      let error = 0, excess = 0;
      for (let i=0; i<g.drawRange.count; i++) {
        const index = g.index!.getX(i), x=p.getX(index), y=p.getY(index), z=p.getZ(index);
        const j = W.cupProfile.findIndex(([h],k) => k>0 && h>=y-1e-8);
        const [low,r] = W.cupProfile[j-1], [high,outer] = W.cupProfile[j];
        const radius = r+(outer-r)*(y-low)/(high-low);
        error = Math.max(error,Math.abs(y-z*slope-liquid.height()));
        excess = Math.max(excess,W.cupFloor-y,Math.hypot(x,z)-radius);
      }
      expect(error).toBeLessThan(.000001);
      expect(excess).toBeLessThan(.000001);
    }
  }
  liquid.update(.44,1.83);
  expect(liquid.mesh.visible).toBe(false);
  expect(g.drawRange.count).toBe(0);
  liquid.update(0);
  expect(liquid.height()).toBe(W.cupFloor);
  g.dispose(); material.dispose();
});

function meshes(root: THREE.Object3D) {
  const parts: THREE.Mesh[] = [];
  root.traverseVisible(m => { if (m instanceof THREE.Mesh) parts.push(m); });
  return parts;
}

function dispose(root: THREE.Object3D) {
  root.traverse(m => {
    if (m instanceof THREE.Mesh) { m.geometry.dispose(); m.material.dispose(); }
  });
}

it('opposes the thumb and index just below the glaze lines without breaking the thin wall', () => {
  const root = new THREE.Group(), paint = buildCarriedTea(root);
  const {room,bar,hand} = served();
  takeTea(hand,bar,room,'room'); advanceCarriedTea(hand,.6);
  paint(hand,new THREE.PerspectiveCamera(64,1.6,.065,1020),0);
  root.updateMatrixWorld();
  const cup=root.getObjectByName('gongfu/cup')!, grip=root.getObjectByName('visitor/gongfu-grip')!;
  for (const [x,side] of [[.008,1],[.015,-1]]) {
    const start=cup.localToWorld(new THREE.Vector3(x,.011,0)), dir=new THREE.Vector3(0,0,side);
    const finger=new THREE.Raycaster(start,dir).intersectObject(grip)[0].distance;
    const from=start.clone().addScaledVector(dir,.04);
    const wall=new THREE.Raycaster(from,dir.clone().negate()).intersectObject(cup)[0].distance;
    const gap=finger+wall-.04;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(.0003);
  }
  dispose(root);
});

it('builds one real porcelain grip on demand, then returns to the four original draws at either station', () => {
  const root = new THREE.Group(), paint = buildCarriedTea(root);
  const { room,bar,hand } = served(), camera = new THREE.PerspectiveCamera(64,1.6,.065,1020);
  paint(hand,camera,0);
  expect(meshes(root)).toHaveLength(0);
  bar.phase='ready';
  expect(takeTea(hand,bar,room,'bar')).toBe(true);
  paint(hand,camera,0);
  const original = meshes(root);
  expect(original).toHaveLength(4);
  expect(root.getObjectByName('gongfu/cup')).toBeUndefined();
  putAwayTea(hand,bar,room);
  const reference = createGongfuCup();
  let held: THREE.Mesh | undefined;
  for (let i=0; i<3; i++) {
    expect(takeTea(hand,bar,room,'room')).toBe(true);
    advanceCarriedTea(hand,.55);
    paint(hand,camera,1);
    const parts = meshes(root);
    expect(parts).toHaveLength(3);
    const liquor = parts.find(m => m.name==='visitor/gongfu-infusion')!.material as THREE.MeshStandardMaterial;
    expect(liquor.transparent).toBe(true);
    expect(liquor.depthWrite).toBe(false);
    expect(liquor.color.getHex()).toBe(hand.colour);
    const cup = parts.find(m => m.name==='gongfu/cup')!;
    held ??= cup;
    expect(cup).toBe(held);
    expect(cup.getWorldScale(new THREE.Vector3()).toArray()).toEqual([1,1,1]);
    const grip = parts.find(m => m.name==='visitor/gongfu-grip')!;
    expect(grip.getWorldScale(new THREE.Vector3()).toArray()).toEqual([1,1,1]);
    expect(grip.geometry.index!.count).toBe((root.getObjectByName('visitor/tea-grip') as THREE.Mesh).geometry.index!.count);
    paint(undefined,camera,1);
    expect(meshes(root)).toHaveLength(0);
    putAwayTea(hand,bar,room);
  }
  for (const key of ['position','color']) {
    expect(held!.geometry.getAttribute(key).array).toEqual(reference.geometry.getAttribute(key).array);
  }
  room.phase='served';
  expect(takeTea(hand,bar,room,'room')).toBe(true);
  paint(hand,camera,1);
  expect(meshes(root).map(p=>p.id)).toEqual(original.map(p=>p.id));
  reference.geometry.dispose(); reference.material.dispose();
  dispose(root);
});

it.each([390/844, 1.6, 844/390])('keeps the rim in view and tea level through a sip at aspect %f', aspect => {
  const root = new THREE.Group(), paint = buildCarriedTea(root), v = new THREE.Vector3();
  const {room,bar,hand} = served(), camera = new THREE.PerspectiveCamera(64,aspect,.065,1020);
  camera.position.set(-18,1.64,-15);
  expect(takeTea(hand,bar,room,'room')).toBe(true);
  advanceCarriedTea(hand,.6);
  for(let sip=0;sip<3;sip++) {
    expect(sipTea(hand)).toBe(true);
    for(const dt of [0,.4,.46,.24,.20]) {
      advanceCarriedTea(hand,dt);
      for(const pitch of [-1.3,-.56,0,1.27]) {
        camera.rotation.set(pitch,-1.21,0,'YXZ'); camera.updateMatrixWorld();
        paint(hand,camera,.35); root.updateMatrixWorld();
        const cup=root.getObjectByName('gongfu/cup') as THREE.Mesh;
        const surface=root.getObjectByName('visitor/gongfu-infusion') as THREE.Mesh;
        const p=cup.geometry.getAttribute('position');
        let max=0, near=Infinity;
        for(let i=0;i<p.count;i++) {
          v.fromBufferAttribute(p,i).applyMatrix4(cup.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
          near=Math.min(near,-v.z);
          v.applyMatrix4(camera.projectionMatrix);
          max=Math.max(max,Math.abs(v.x),Math.abs(v.y));
        }
        expect(near).toBeGreaterThan(camera.near);
        expect(max).toBeLessThan(1);
        expect(surface.visible).toBe(hand.fill>0);
        if(!surface.visible)continue;
        const q=surface.geometry.getAttribute('position');
        let top=-Infinity, bottom=Infinity;
        for(let j=0;j<surface.geometry.drawRange.count;j++) {
          v.fromBufferAttribute(q,surface.geometry.index!.getX(j)).applyMatrix4(surface.matrixWorld);
          top=Math.max(top,v.y); bottom=Math.min(bottom,v.y);
        }
        expect(top-bottom).toBeLessThan(.000001);
      }
    }
    advanceCarriedTea(hand,.6);
  }
  dispose(root);
});
