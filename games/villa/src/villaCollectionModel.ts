import * as THREE from 'three';
import { VILLA_ROAD_VEHICLES, type VillaRoadVehicle } from './villaFleet.js';
import { villaFinishOptions, type VillaCollection, type VillaFinish } from './villaCollection.js';
import { villaFinishStocks, type VillaFinishStocks } from './villaCollectionBindings.js';
import { prepareVillaWheels } from './villaCollectionWheels.js';
import { prepareVillaInstruments } from './villaCollectionInstruments.js';
import { createVillaBays, reflectVillaBay } from './villaCollectionBays.js';
import { prepareCircuitDisplay } from './villaCircuitDisplay.js';
import type { CircuitTrial } from './villaCircuit.js';
import type { VillaDrivingState } from './villaDriving.js';
import type { VillaHouseLights } from './villaHouseLights.js';

interface Exhibition {
  collection: VillaCollection;
  poses?: Partial<Record<'driving' | Exclude<VillaRoadVehicle, 'car'>, VillaDrivingState>> & {
    trial?: CircuitTrial;
    home?: { lighting?: Pick<VillaHouseLights, 'temperatures'> };
  };
  active?: VillaRoadVehicle | null;
  focus?: VillaRoadVehicle | null;
  garageLevel?: number;
  throttle?: number;
}

function finishVehicle(id: VillaRoadVehicle, stocks: VillaFinishStocks) {
  const { paint, skin, insert } = stocks;
  const factory = {
    lacquer: paint.color.clone(), metal: paint.metalness, base: paint.roughness, coat: paint.clearcoatRoughness,
    hide: skin.color.clone(), inset: insert.color.clone(), grain: skin.roughness,
  };
  const wheels = prepareVillaWheels(stocks);
  let body = 0, cabin = 0, rims = 0;
  return (f: VillaFinish) => {
    if (body !== f.paint) {
      body = f.paint;
      const stock = body ? villaFinishOptions(id, 'paint')[body] : undefined;
      paint.color.set(stock?.color ?? factory.lacquer);
      paint.metalness = stock?.metalness ?? factory.metal;
      paint.roughness = stock?.roughness ?? factory.base;
      paint.clearcoatRoughness = stock?.coat ?? factory.coat;
    }
    if (cabin !== f.trim) {
      cabin = f.trim;
      const stock = cabin ? villaFinishOptions(id, 'trim')[cabin] : undefined;
      skin.color.set(stock?.color ?? factory.hide);
      insert.color.set(stock?.inset ?? factory.inset);
      skin.roughness = stock?.roughness ?? factory.grain;
    }
    if (rims === f.wheels) return false;
    rims = f.wheels;
    wheels(rims ? villaFinishOptions(id, 'wheels')[rims] : undefined);
    return true;
  };
}

/** Called after rigid indexing and before installing the sunlight field.
 * All five rigs keep their own animated parts, collision shapes and controls. */
export function createVillaCollectionModel(scene: THREE.Object3D) {
  const bays = createVillaBays(scene);
  const vehicles = VILLA_ROAD_VEHICLES.flatMap(id => {
    const root = scene.getObjectByName(id === 'car' ? 'villa-vehicle' : 'villa-' + id);
    const stocks = root && villaFinishStocks(root);
    if (!root || !stocks) return [];
    const apply = finishVehicle(id, stocks);
    const gauges = prepareVillaInstruments(root, id, stocks.light);
    const lamp = reflectVillaBay(stocks.paint);
    const chart = prepareCircuitDisplay(root);
    return [{ id, root, apply, gauges, lamp, chart }];
  });
  return {
    update(time: number, state: Exhibition) {
      let shadow = false;
      bays.begin();
      for (const car of vehicles) {
        const pose = state.poses?.[car.id === 'car' ? 'driving' : car.id];
        if (car.apply(state.collection[car.id])) shadow = true;
        car.gauges?.(pose, state.throttle ?? 0, state.active === car.id);
        const trial = state.poses?.trial;
        car.chart?.(pose, trial?.vehicle === car.id ? trial : undefined);
        bays.park(car.lamp, pose ?? car.root.position, state.focus === car.id);
      }
      bays.illuminate(time, state.garageLevel ?? 1, state.poses?.home?.lighting?.temperatures.garage ?? 3200);
      return shadow;
    },
  };
}
