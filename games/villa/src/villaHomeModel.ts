import type { VillaCloseStock } from './villaCloseStock.js';
import { VILLA_CEILING_DROP } from './villaRoomLining.js';
import {VILLA_GARAGE_ALL_BAYS} from './villaEstateLayout.js';
import * as THREE from 'three';
import {villaBadmintonRoofAt} from './villaBadmintonLayout.js';
import {villaGlassWalkwayRoofAt} from './villaGlassWalkway.js';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { makeCeilingFixture, makeShieldedPathLight } from './villaLightFixtures.js';
import { createVillaPathColliders, villaPathCircuit, VILLA_PATH_LIGHTS, type VillaPathLight } from './villaPathLights.js';
import { VILLA_HOME_LIGHTS, villaAtmosphere, type VillaHomeLight, type VillaHomeState } from './villaHome.js';
import { VILLA_ENTRY_CIRCUIT } from './villaHouseLights.js';
import { fitVillaHouseOptics, tintVillaLamp, VILLA_ENTRY_BULB, type VillaHouseBounce } from './villaHouseLightOptics.js';
import { VILLA_EAST_WALL as EAST, VILLA_WEST_WALL as WEST, VILLA_NORTH_WALL as NORTH, VILLA_SOUTH_WALL as SOUTH, VILLA_ESTATE_BUILDINGS, villaTerrainHeight } from './villaEstateLayout.js';
import { VILLA_BLOCKS, type VillaCollider, type VillaPosition } from './villaWorld.js';
import { VILLA_STREAM, villaStreamContains } from './villaStream.js';

export type VillaPracticalSink = (room: string, position: VillaPosition, kind: 'standing' | 'reading' | 'bedside' | 'pendant') => void;
export interface VillaHomeModel {
  readonly pathLampLevel: THREE.IUniform<number>;
  readonly portico: ReturnType<typeof fitVillaHouseOptics>['portico'];
  readonly houseBounce: VillaHouseBounce;
  readonly pathColliders: VillaCollider[];
  readonly addPractical: VillaPracticalSink;
  glow(room: string): THREE.MeshStandardMaterial;
  update(time: number, state: VillaHomeState, view: VillaPosition): void;
  setView(state: VillaHomeState, view: VillaPosition): void;
}
/** The stair pavilion moved west with the stairwell; rain must clear its roof. */
export const VILLA_HEADHOUSE = { minX: -1.25, maxX: 3.37, minZ: -7.6, maxZ: 1.5, roofTop: 10.73 } as const;

const OPAQUE_LIGHT_BLOCKERS: readonly VillaCollider[] = VILLA_BLOCKS
  .filter(b => b.solid && b.material !== 'glass')
  .map(b => ({ minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2, minY: b.y - b.h / 2, maxY: b.y + b.h / 2 }));

const COMPACT_ENCLOSED_ROOMS = new Set(['tea-room', 'utility', 'cinema', 'wardrobe', 'ensuite', 'study', 'massage', 'bath']);

function opaqueWallBlocksLight(from: VillaPosition, to: VillaPosition): boolean {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const minX=Math.min(from.x,to.x), maxX=Math.max(from.x,to.x), minY=Math.min(from.y,to.y), maxY=Math.max(from.y,to.y), minZ=Math.min(from.z,to.z), maxZ=Math.max(from.z,to.z);
  for (const c of OPAQUE_LIGHT_BLOCKERS) {
    if(maxX<c.minX || minX>c.maxX || maxY<c.minY || minY>c.maxY || maxZ<c.minZ || minZ>c.maxZ) continue;
    let lo = .04, hi = .94;
    for (const [o, d, min, max] of [[from.x, dx, c.minX, c.maxX], [from.y, dy, c.minY, c.maxY], [from.z, dz, c.minZ, c.maxZ]] as const) {
      if (Math.abs(d) < 1e-7) { if (o < min || o > max) { lo = 1; break; } }
      else {
        const a = (min - o) / d, b = (max - o) / d;
        lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
        if (lo > hi) break;
      }
    }
    if (lo <= hi) return true;
  }
  return false;
}

/** Rain starts above roofs instead of leaking into the occupied living spaces. */
export function villaRainFloor(x: number, z: number): number {
  let floor = villaBadmintonRoofAt(x,z) ?? villaGlassWalkwayRoofAt(x,z) ?? villaTerrainHeight(x, z);
  if (villaStreamContains(x, z, 0, true)) floor = Math.max(floor, VILLA_STREAM.waterY);
  for (const building of VILLA_ESTATE_BUILDINGS) {
    if (x < building.minX - .3 || x > building.maxX + .3 || z < building.minZ - .3 || z > building.maxZ + .3) continue;
    floor = Math.max(floor, building.id === 'garage' ? building.roofY+.13 : 7.24);
  }
  const head = VILLA_HEADHOUSE;
  if (x >= head.minX && x <= head.maxX && z >= head.minZ && z <= head.maxZ) floor = Math.max(floor, head.roofTop);
  return floor;
}
/** Logical per-room lamps share six unshadowed light slots, not dozens of expensive lights. */
export function createVillaHomeModel(parent: THREE.Object3D,detail?:VillaCloseStock): VillaHomeModel {
  const root = new THREE.Group(); root.name = 'villa-smart-home'; parent.add(root);
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const glow = (room: string) => {
    let material = materials.get(room);
    if (!material) {
      material = villaMaterial('#e9e2cc', .65);
      material.name = `villa-lamp/${room}`; material.emissive.set('#ffd397');
      materials.set(room, material);
    }
    return material;
  };
  const pathLampLevel = { value: 0 }, rooms = new Map(VILLA_HOME_LIGHTS.map(room => [room.id,room]));
  type Lamp = { room: VillaHomeLight; p: VillaPosition; kind: 'ceiling' | 'practical' | 'path' | 'entry'; id: string;
    tint: THREE.Color; cd: number; range: number; reach: number; gain: number; score: number; output: number };
  const fixtures: Lamp[] = [], dayTint = new THREE.Color('#ffd5a2');
  function register(room: VillaHomeLight,p: VillaPosition,kind: Lamp['kind'],id: string,color: string,cd: number,range: number,reach: number) {
    fixtures.push({room,p,kind,id,tint:new THREE.Color(color),cd,range,reach,gain:0,score:0,output:0});
  }
  const addPractical: VillaPracticalSink = (roomId,p,kind) => {
    const room = rooms.get(roomId); if(!room) return;
    const bedside = kind === 'bedside', standing = kind === 'standing';
    register(room,{x:p.x,y:p.y,z:p.z},'practical',kind,bedside?'#ffbd85':'#ffd0a0',bedside?3.1:standing?8.6:5.2,bedside?4.8:standing?7.4:5.8,22);
  };
  function addPath(room: VillaHomeLight,s: VillaPathLight) {
    // The persistent downward beam is carried by the actual terrain materials.
    // A little short-range spill lights nearby shoes, plants and kerbstones;
    // unlike a whole spherical field it cannot reach across the lawn to a bed.
    const pier = s.kind==='pier', wide = s.kind==='wide', low = s.kind==='entry';
    register(room,s.bulb,'path',s.id,'#ffce9f',pier?19:wide?.85:low?.73:1.8,pier?12:wide?2.65:low?2.6:3.9,pier?36:15);
  }
  const b = new VillaModelBuilder(root,'villa-room-light-fixtures',detail);
  for(const bay of VILLA_GARAGE_ALL_BAYS)for(const side of [-1,1])
    b.box(bay.x+side*1.65,6.973,bay.z,.084,.018,6.77,glow('garage'),.004);
  const metal = villaMaterial('#504b44', .64, .3), pale = villaMaterial('#d8d3c4', .78);
  // One stock for the lamp shields, exterior bollards and roof fitting.
  // Only the two inhabited storeys use the indoor glare cut.
  metal.userData.villaCoveredLamp='shared';
  for (const room of VILLA_HOME_LIGHTS) for (const [index, p] of room.fixtures.entries()) {
    const light = glow(room.id), marker = new THREE.Object3D();
    const garden = room.id === 'garden' ? VILLA_PATH_LIGHTS[index] : undefined;
    const domestic = ['living','tea-room','east-lounge','master','guest','reading-hall','study','massage'].includes(room.id);
    const twin = room.id === 'cinema' || room.id === 'gallery-0' || room.id === 'gallery-1';
    // One photometric centre per housing (between the twin gallery lenses).
    const bulb = garden ? garden.bulb : {x:p.x,y:p.y+(domestic?-.065:twin?.008:room.id==='terrace'?0:-.036),z:p.z};
    marker.name = `home-light/${room.id}/${index}`; marker.position.set(bulb.x, bulb.y, bulb.z);
    marker.userData = { room: room.id, floor: room.floor, site: garden?.id }; root.add(marker);
    if (garden) {
      addPath(room,garden);
      // The six small opals and the gate pillars are built by their existing owners.
      if(garden.kind==='hood'||garden.kind==='wide') makeShieldedPathLight(b,garden,metal,light);
    } else {
      const bedroom=room.id==='guest'||room.id==='master';
      register(room,bulb,'ceiling',room.id,bedroom?'#ffcfab':domestic?'#ffd4ac':room.id==='garage'?'#ffe3c3':'#ffe0bc',15,
        room.id==='garage'?17:bedroom?10.4:COMPACT_ENCLOSED_ROOMS.has(room.id)?10.5:14,32);
      if(room.id!=='terrace') {
        const ceiling = room.id === 'gallery-2' ? 10.50 : room.id === 'garage' ? 7.4055 : room.floor * 3.6 + 3.4 - VILLA_CEILING_DROP;
        const indoor=room.id!=='gallery-2';
        if(indoor)light.userData.villaCoveredLamp=true;
        const fit=(close:boolean)=>makeCeilingFixture(b,room.id,p,ceiling,metal,pale,light,close);
        if(detail&&room.id!=='gallery-2')detail.model(()=>fit(false),()=>fit(true));
        else fit(false);
      }
    }
  }
  for (const floor of [0, 1]) {
    b.box(-1.7, floor * 3.6 + 3.27, 0, .028, .025, 17.35, glow(`gallery-${floor}`), .006);
  }
  const roof = glow('terrace');
  const bandWest = WEST.outer - .24 - .0175, bandEast = EAST.outer + .24 + .0175;
  const bandNorth = NORTH.outer - .24 - .0175, bandSouth = SOUTH.outer + .24 + .0175, bandMid = (bandWest + bandEast) / 2;
  for (const z of [bandNorth, bandSouth]) {
    b.box((bandWest + bandMid) / 2, 7.045, z, bandMid - bandWest + .002, .085, .035, roof, .008);
    b.box((bandMid + bandEast) / 2, 7.045, z, bandEast - bandMid + .002, .085, .035, roof, .008);
  }
  const bandDepth = bandSouth - bandNorth;
  for (const x of [bandWest + .0175, bandEast - .0175]) b.box(x, 7.045, (bandNorth + bandSouth) / 2, .035, .085, bandDepth, roof, .008);
  b.finish();
  const optics = fitVillaHouseOptics(root);
  register(rooms.get(VILLA_ENTRY_CIRCUIT)!, VILLA_ENTRY_BULB, 'entry', 'canopy', '#ffcb91', 11.5, 6.2, 16);
  const pool = Array.from({ length: 6 }, (_, i) => {
    const light = new THREE.PointLight(dayTint, 0, 14, 2);
    light.name = `villa-home-light-slot-${i}`; light.castShadow = false; root.add(light); return light;
  });
  const candidates: Lamp[] = [], selected: Lamp[] = [];
  const setView = (state: VillaHomeState, view: VillaPosition) => {
    const a = villaAtmosphere(state), cell = villaPathCircuit(a.darkness);
    pathLampLevel.value = (state.lightLevels.garden ?? 0) * cell;
    const indoors = VILLA_ESTATE_BUILDINGS.some(b => view.x >= b.minX && view.x <= b.maxX && view.z >= b.minZ && view.z <= b.maxZ);
    const relativeY = indoors ? view.y : view.y - villaTerrainHeight(view.x, view.z);
    candidates.length = selected.length = 0;
    let nearbyInterior=false;
    for(const lamp of fixtures) {
      const {p,room,kind}=lamp, path=kind==='path', practical=kind==='practical';
      const circuit = practical ? state.lighting.practicalLevels[room.id] * (.12 + .88 * cell)
        : path ? cell : kind === 'entry' ? state.lighting.entryLevel : state.lighting.ceilingLevels[room.id];
      const level = (state.lightLevels[room.id] ?? 0) * circuit;
      if(level<=.001 || (indoors&&path)) continue;
      const distance=Math.hypot(p.x-view.x,p.y-view.y,p.z-view.z);
      if(distance>=lamp.reach) continue;
      // Seated, crouched and standing visitors on the same storey should see
      // the same lamp. Only fade between storeys, or down the viewing horizon.
      const dy=Math.abs(relativeY-(room.floor*3.6+1.55));
      let floor=Math.max(0,1-Math.max(0,dy-.86)/2.5)**2;
      if(!indoors && !path && dy<4.05) floor=Math.max(.24,floor); // across a real window
      const horizon=Math.min(1,(lamp.reach-distance)/(path?5:8));
      let gain=level*floor*horizon;
      if(gain<=.004) continue;
      if(!path && distance>.6 && opaqueWallBlocksLight(view,p)) gain*=practical?.065:.17;
      if(gain<=.004) continue;
      const bedroom=room.id==='master'||room.id==='guest';
      const power=lamp.cd*(kind!=='ceiling'?1:a.lampStrength*(bedroom?1-.34*a.night:room.id==='living'?1+.08*a.night:1));
      lamp.gain=gain; lamp.output=gain*power;
      // A dimmer should reduce incident light without surrendering all the
      // local slots to full-power lamps on the far side of a wall.
      const priority = Math.min(1, gain * 100 / state.lighting.zones[room.id].brightness);
      lamp.score=distance+(1-priority)*13+(practical?1.8:0);
      if(!path && gain>.20) nearbyInterior=true;
      candidates.push(lamp);
    }
    candidates.sort((a,b)=>a.score-b.score);
    // Looking back at the house must reveal its real lamp-lit furniture: six
    // nearby low path markers must not take all six slots away from its rooms.
    let pathCount=0;
    for(const candidate of candidates){
      if(candidate.kind==='path' && nearbyInterior && pathCount>=2) continue;
      selected.push(candidate); if(candidate.kind==='path') pathCount++;
      if(selected.length>pool.length) break;
    }
    const runnerUp=selected[pool.length];
    pool.forEach((light,i)=>{
      const c=selected[i]; if(!c){light.intensity=0;return;}
      const taper=i===5 && runnerUp ? Math.min(1,(runnerUp.score-c.score)/2.2) : 1;
      light.position.set(c.p.x,c.p.y,c.p.z);
      tintVillaLamp(light.color.copy(dayTint).lerp(c.tint,a.darkness), state.lighting.temperatures[c.room.id]);
      light.intensity=c.output*taper; light.distance=c.range;
      light.userData.room=c.room.id; light.userData.fixture=c.id; light.userData.kind=c.kind;
    });
  };
  const count = 480, rainGeometry = new THREE.BufferGeometry(), points = new Float32Array(count * 6);
  rainGeometry.setAttribute('position', new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage));
  const rainMaterial = new THREE.LineBasicMaterial({ color: '#b4d0e0', transparent: true, opacity: 0, depthWrite: false });
  const rain = new THREE.LineSegments(rainGeometry, rainMaterial);
  rain.name = 'villa-rain-streaks'; rain.frustumCulled = false; rain.userData = { count, outdoorOnly: true }; root.add(rain);
  const wrap = (n: number, width: number) => ((n % width) + width) % width;
  const update = (time: number, state: VillaHomeState, view: VillaPosition) => {
    const atmosphere = villaAtmosphere(state);
    setView(state, view);
    optics.update(state);
    for (const [room, material] of materials) {
      tintVillaLamp(material.emissive.setHex(0xffd397), state.lighting.temperatures[room]);
      material.emissiveIntensity = room==='garden' ? pathLampLevel.value*1.48 :
        (state.lightLevels[room] ?? 0) * (state.lighting.ceilingLevels[room] ?? 1) * atmosphere.lampStrength * (room === 'terrace' ? 3.5 : 1.8);
    }
    rain.visible = state.rain > .001; rainMaterial.opacity = state.rain * (.35 + atmosphere.night * .1);
    if (!rain.visible) return;
    for (let i = 0; i < count; i++) {
      const x = view.x + wrap(i * 13.731 - view.x + 28, 56) - 28;
      const z = view.z + wrap(i * 23.173 - view.z + 28, 56) - 28;
      const floor = villaRainFloor(x, z) + .03;
      const y = floor + 16 - wrap(time * (9 + i % 5) + i * .731, 16), length = .25 + (i % 7) * .045;
      const offset = i * 6;
      points[offset] = x; points[offset + 1] = y; points[offset + 2] = z;
      points[offset + 3] = x + .055; points[offset + 4] = Math.max(floor, y - length); points[offset + 5] = z + .025;
    }
    rainGeometry.getAttribute('position').needsUpdate = true;
  };
  root.userData = { roomCount: VILLA_HOME_LIGHTS.length, physicalLightBudget: pool.length, weather: true };
  return { glow, update, setView, pathLampLevel, portico:optics.portico, houseBounce: optics.houseBounce, addPractical, pathColliders: createVillaPathColliders() };
}
