import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DrivingData, Landmark, TrafficSignal } from './driving';
import { signalPhase } from './driving';
import type { QualityLevel } from './quality';
import { makeLabelSprite } from './labels';

function material(color: number, quality: QualityLevel, options: { emissive?: number; roughness?: number; metalness?: number } = {}) {
  if (quality === 'high' || quality === 'ultra') return new THREE.MeshStandardMaterial({ color, ...options, roughness: options.roughness ?? 0.62, metalness: options.metalness ?? 0.08 });
  return new THREE.MeshLambertMaterial({ color, emissive: options.emissive ?? 0x000000 });
}
function landmarkColor(landmark: Landmark) {
  if (landmark.kind === 'train_station' || landmark.kind === 'transportation') return 0x287fa7;
  if (landmark.kind === 'hotel') return 0xd7a94c;
  if (landmark.kind === 'office') return 0x577ab0;
  if (landmark.kind === 'commercial' || landmark.kind === 'retail' || landmark.kind === 'yes') return 0xb05b78;
  return 0x8e958e;
}
function polygonShape(points: { x: number; y: number }[]) {
  const shape = new THREE.Shape();
  points.forEach((point, index) => index ? shape.lineTo(point.x, point.y) : shape.moveTo(point.x, point.y));
  return shape;
}
export function buildLandmarks(landmarks: Landmark[], quality: QualityLevel) {
  const group = new THREE.Group(); group.name = 'OSM named landmarks';
  for (const landmark of landmarks) {
    if (landmark.polygon.length < 3) continue;
    const geometry = new THREE.ExtrudeGeometry(polygonShape(landmark.polygon), { depth: landmark.height, bevelEnabled: false, curveSegments: 1 });
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, material(landmarkColor(landmark), quality, { roughness: 0.6 }));
    mesh.name = `landmark:${landmark.name}`; group.add(mesh);
    if (quality === 'high' || quality === 'ultra') {
      const bounds = new THREE.Box3().setFromObject(mesh), size = bounds.getSize(new THREE.Vector3());
      const bandMaterial = material(0x203a4f, quality, { roughness: 0.3, metalness: 0.2 });
      for (let level = 0.25; level < 0.9; level += 0.2) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.82, 0.22, size.z * 0.82), bandMaterial);
        band.position.set((bounds.min.x + bounds.max.x) / 2, landmark.height * level, (bounds.min.z + bounds.max.z) / 2);
        group.add(band);
      }
    }
    const label = makeLabelSprite(`${landmark.name}  ·  OSM`, 15, 3.7);
    label.sprite.position.set(landmark.x, landmark.height + 5.0, -landmark.y);
    group.add(label.sprite);
  }
  return group;
}
function quadGeometry(a: THREE.Vector3, b: THREE.Vector3, width: number, y: number) {
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz) || 1;
  const nx = -dz / length * width / 2, nz = dx / length * width / 2;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    a.x + nx, y, a.z + nz, a.x - nx, y, a.z - nz, b.x + nx, y, b.z + nz, b.x - nx, y, b.z - nz,
  ], 3));
  geometry.setIndex([0, 2, 1, 2, 3, 1]); geometry.computeVertexNormals(); return geometry;
}
function pointOnRoute(signal: TrafficSignal, along: number) {
  return new THREE.Vector3(signal.x + Math.cos(signal.heading) * along, 0, -signal.y - Math.sin(signal.heading) * along);
}
function arrowGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.42, -2.5); shape.lineTo(0.42, -2.5); shape.lineTo(0.42, 0.4); shape.lineTo(1.0, 0.4);
  shape.lineTo(0, 2.4); shape.lineTo(-1.0, 0.4); shape.lineTo(-0.42, 0.4); shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape); geometry.rotateX(-Math.PI / 2); return geometry;
}
export interface SignalWorld {
  group: THREE.Group;
  lights: { signal: TrafficSignal; red: THREE.MeshBasicMaterial; amber: THREE.MeshBasicMaterial; green: THREE.MeshBasicMaterial }[];
}
export function buildSignalWorld(signals: TrafficSignal[], quality: QualityLevel): SignalWorld {
  const group = new THREE.Group(); group.name = 'traffic signals and crossings';
  const lights: SignalWorld['lights'] = [];
  const crosswalkGeometries: THREE.BufferGeometry[] = [], whiteGeometries: THREE.BufferGeometry[] = [], arrowGeometries: THREE.BufferGeometry[] = [];
  const poleMaterial = material(0x2e3b40, quality, { metalness: 0.5, roughness: 0.45 });
  const housingMaterial = material(0x111b20, quality, { roughness: 0.4 });
  for (const signal of signals) {
    const rightX = Math.sin(signal.heading), rightY = -Math.cos(signal.heading);
    const poleX = signal.x + rightX * 7.2, poleY = signal.y + rightY * 7.2;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.8, 6), poleMaterial);
    pole.position.set(poleX, 2.9, -poleY); group.add(pole);
    const head = new THREE.Group();
    head.position.set(poleX, 5.45, -poleY);
    head.lookAt(new THREE.Vector3(signal.x, 5.45, -signal.y));
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.5, 0.3), housingMaterial);
    head.add(housing);
    const red = new THREE.MeshBasicMaterial({ color: 0x3c1112 });
    const amber = new THREE.MeshBasicMaterial({ color: 0x3d3211 });
    const green = new THREE.MeshBasicMaterial({ color: 0x12371c });
    const lampGeometry = new THREE.CircleGeometry(0.18, 12);
    for (const [index, lamp] of [red, amber, green].entries()) {
      const light = new THREE.Mesh(lampGeometry, lamp);
      light.position.set(0, 0.46 - index * 0.46, 0.17);
      head.add(light);
    }
    group.add(head);
    lights.push({ signal, red, amber, green });
    // Zebra bars across the lane at the stop line; keep them visually behind the poles.
    const stop = pointOnRoute(signal, -8);
    for (let offset = -5.25; offset <= 5.25; offset += 1.4) {
      const a = stop.clone().add(new THREE.Vector3(Math.sin(signal.heading) * offset, 0, Math.cos(signal.heading) * offset));
      const b = a.clone().add(new THREE.Vector3(Math.sin(signal.heading) * 0.72, 0, Math.cos(signal.heading) * 0.72));
      crosswalkGeometries.push(quadGeometry(a, b, 3.6, 0.18));
    }
    const lineA = pointOnRoute(signal, -6.4), lineB = pointOnRoute(signal, -6.1);
    whiteGeometries.push(quadGeometry(lineA, lineB, 11.5, 0.18));
    const arrow = arrowGeometry();
    const arrowPoint = pointOnRoute(signal, -18);
    arrow.rotateY(-signal.heading); arrow.translate(arrowPoint.x, 0.19, arrowPoint.z);
    arrowGeometries.push(arrow);
  }
  if (crosswalkGeometries.length) { const merged = mergeGeometries(crosswalkGeometries, false); crosswalkGeometries.forEach(geometry => geometry.dispose()); if (merged) group.add(new THREE.Mesh(merged, material(0xe8ebdc, quality))); }
  if (whiteGeometries.length) { const merged = mergeGeometries(whiteGeometries, false); whiteGeometries.forEach(geometry => geometry.dispose()); if (merged) group.add(new THREE.Mesh(merged, material(0xf6f7ee, quality))); }
  if (arrowGeometries.length) { const merged = mergeGeometries(arrowGeometries, false); arrowGeometries.forEach(geometry => geometry.dispose()); if (merged) group.add(new THREE.Mesh(merged, material(0xf2f3e9, quality))); }
  return { group, lights };
}
export function updateSignalLights(world: SignalWorld, data: DrivingData, elapsedSeconds: number) {
  for (const { signal, red, amber, green } of world.lights) {
    const phase = signalPhase(data.signalTiming, signal, elapsedSeconds);
    red.color.setHex(phase.state === 'red' ? 0xff3c3c : 0x3c1112);
    amber.color.setHex(phase.state === 'amber' ? 0xffb020 : 0x3d3211);
    green.color.setHex(phase.state === 'green' ? 0x40ef86 : 0x12371c);
  }
}
