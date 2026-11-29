import {
  VILLA_CAR,
} from './villaActivities.js';
import {
  advanceVillaDriving, createVillaDriving, villaCarAnchors, villaCarDriverSide,
  villaCarExitClear, villaCarSafeExit, villaDrivingPoseBlocked, VILLA_CAR_LIMITS,
  type VillaDrivingInput, type VillaDrivingState,
} from './villaDriving.js';
import {
  advanceVillaPickup, createVillaPickup, villaPickupAnchors, villaPickupDriverSide,
  villaPickupExitClear, villaPickupPoseBlocked, villaPickupSafeExit, VILLA_PICKUP, VILLA_PICKUP_LIMITS,
} from './villaPickup.js';
import {
  advanceVillaSuv, createVillaSuv, villaSuvAnchors, villaSuvDriverSide,
  villaSuvExitClear, villaSuvPoseBlocked, villaSuvSafeExit, VILLA_SUV, VILLA_SUV_LIMITS,
} from './villaSuv.js';
import type { VillaCollider, VillaPosition } from './villaWorld.js';
import type { VillaScene } from './villaScene.js';

export const VILLA_ROAD_VEHICLES = ['car', 'pickup', 'suv'] as const;
export type VillaRoadVehicle = (typeof VILLA_ROAD_VEHICLES)[number];

export function isVillaRoadVehicle(value: unknown): value is VillaRoadVehicle {
  return value === 'car' || value === 'pickup' || value === 'suv';
}

export interface VillaRoadVehicleAnchors {
  seat: VillaPosition;
  door: VillaPosition;
  exit: VillaPosition;
  exits: readonly VillaPosition[];
}

export interface VillaRoadVehicleConst {
  readonly center: { readonly x: number; readonly z: number };
  readonly door: { readonly x: number; readonly y: number; readonly z: number };
  readonly eyeHeight: number;
}

export interface VillaRoadSpec {
  readonly id: VillaRoadVehicle;
  readonly name: string;
  readonly zh: string;
  readonly mapColor: string;
  readonly mapWidth: number;
  readonly mapLength: number;
  readonly const: VillaRoadVehicleConst;
  readonly limits: Readonly<typeof VILLA_CAR_LIMITS>;
  create(): VillaDrivingState;
  anchors(state: VillaDrivingState): VillaRoadVehicleAnchors;
  driverSide(state: VillaDrivingState, point: VillaPosition): boolean;
  safeExit(state: VillaDrivingState, obstacles: readonly VillaCollider[]): VillaPosition | null;
  exitClear(state: VillaDrivingState, obstacles: readonly VillaCollider[]): boolean;
  blocked(pose: { x: number; z: number; yaw: number }, obstacles: readonly VillaCollider[]): boolean;
  advance(
    state: VillaDrivingState,
    input: VillaDrivingInput,
    dt: number,
    obstacles: readonly VillaCollider[],
  ): void;
  getState(state: { driving: VillaDrivingState; pickup: VillaDrivingState; suv: VillaDrivingState }): VillaDrivingState;
  setState(state: { driving: VillaDrivingState; pickup: VillaDrivingState; suv: VillaDrivingState }, next: VillaDrivingState): void;
  getDoorOpen(state: { carDoorOpen?: boolean; pickupDoorOpen?: boolean; suvDoorOpen?: boolean }): boolean;
  setDoorOpen(state: { carDoorOpen?: boolean; pickupDoorOpen?: boolean; suvDoorOpen?: boolean }, open: boolean): void;
  getObstacles(scene: VillaScene | null): readonly VillaCollider[];
  getDoorProgress(scene: VillaScene | null): number;
}

export const VILLA_ROAD_SPECS: Readonly<Record<VillaRoadVehicle, VillaRoadSpec>> = {
  car: {
    id: 'car',
    name: 'Sedan',
    zh: '轿车',
    mapColor: '#d9e3dc',
    mapWidth: 1.9,
    mapLength: 4.72,
    const: VILLA_CAR,
    limits: VILLA_CAR_LIMITS,
    create: createVillaDriving,
    anchors: villaCarAnchors,
    driverSide: villaCarDriverSide,
    safeExit: villaCarSafeExit,
    exitClear: villaCarExitClear,
    blocked: villaDrivingPoseBlocked,
    advance: advanceVillaDriving,
    getState: s => s.driving,
    setState: (s, next) => { s.driving = next; },
    getDoorOpen: s => !!s.carDoorOpen,
    setDoorOpen: (s, open) => { s.carDoorOpen = open; },
    getObstacles: scene => scene?.drivingObstacles ?? [],
    getDoorProgress: scene => scene?.carDoorProgress ?? 0,
  },
  pickup: {
    id: 'pickup',
    name: 'Pickup',
    zh: '皮卡',
    mapColor: '#a28b69',
    mapWidth: 2.4,
    mapLength: 5.72,
    const: VILLA_PICKUP,
    limits: VILLA_PICKUP_LIMITS,
    create: createVillaPickup,
    anchors: villaPickupAnchors,
    driverSide: villaPickupDriverSide,
    safeExit: villaPickupSafeExit,
    exitClear: villaPickupExitClear,
    blocked: villaPickupPoseBlocked,
    advance: advanceVillaPickup,
    getState: s => s.pickup,
    setState: (s, next) => { s.pickup = next; },
    getDoorOpen: s => !!s.pickupDoorOpen,
    setDoorOpen: (s, open) => { s.pickupDoorOpen = open; },
    getObstacles: scene => scene?.pickupObstacles ?? [],
    getDoorProgress: scene => scene?.pickupDoorProgress ?? 0,
  },
  suv: {
    id: 'suv',
    name: 'SUV',
    zh: 'SUV',
    mapColor: '#4a6b8f',
    mapWidth: 1.98,
    mapLength: 4.92,
    const: VILLA_SUV,
    limits: VILLA_SUV_LIMITS,
    create: createVillaSuv,
    anchors: villaSuvAnchors,
    driverSide: villaSuvDriverSide,
    safeExit: villaSuvSafeExit,
    exitClear: villaSuvExitClear,
    blocked: villaSuvPoseBlocked,
    advance: advanceVillaSuv,
    getState: s => s.suv,
    setState: (s, next) => { s.suv = next; },
    getDoorOpen: s => !!s.suvDoorOpen,
    setDoorOpen: (s, open) => { s.suvDoorOpen = open; },
    getObstacles: scene => scene?.suvObstacles ?? [],
    getDoorProgress: scene => scene?.suvDoorProgress ?? 0,
  },
};
