import * as THREE from 'three';
import { markingSpec, crosswalkPitchM, type MarkingSpec } from './markings';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DrivingData, Landmark, TrafficSignal } from './driving';
import { signalPhase } from './driving';
import type { QualityLevel } from './quality';
import { makeLabel, makeLabelSprite } from './labels';

function material(color: number, quality: QualityLevel, options: { emissive?: number; roughness?: number; metalness?: number; polygonOffset?: boolean } = {}) {
  const standard = quality === 'high' || quality === 'ultra';
  const created = standard
    ? new THREE.MeshStandardMaterial({ color, emissive: options.emissive ?? 0x000000, roughness: options.roughness ?? 0.62, metalness: options.metalness ?? 0.08 })
    : new THREE.MeshLambertMaterial({ color, emissive: options.emissive ?? 0x000000 });
  if (options.polygonOffset) { created.polygonOffset = true; created.polygonOffsetFactor = -2; created.polygonOffsetUnits = -2; }
  return created;
}
function markingMaterial(quality: QualityLevel) {
  return material(0xf2f3e9, quality, { roughness: 0.88, polygonOffset: true });
}
function landmarkColor(landmark: Landmark) {
  if (landmark.kind === 'train_station' || landmark.kind === 'transportation') return 0x2b7f9e;
  if (landmark.kind === 'hotel') return 0xd0a34a;
  if (landmark.kind === 'office') return 0x577ab0;
  if (landmark.kind === 'commercial' || landmark.kind === 'retail' || landmark.kind === 'yes') return 0xb05b78;
  return 0x8e958e;
}
function polygonShape(points: { x: number; y: number }[]) {
  const shape = new THREE.Shape();
  points.forEach((point, index) => index ? shape.lineTo(point.x, point.y) : shape.moveTo(point.x, point.y));
  return shape;
}
function worldYaw(heading: number) { return Math.atan2(-Math.cos(heading), Math.sin(heading)); }
function box(size: THREE.Vector3, color: number, quality: QualityLevel, options: { roughness?: number; metalness?: number } = {}) {
  return new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), material(color, quality, options));
}
function barBetween(a: THREE.Vector3, b: THREE.Vector3, thickness: number, quality: QualityLevel, color = 0x2e3b40) {
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz) || 0.01;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(length, thickness, thickness), material(color, quality, { metalness: 0.45, roughness: 0.5 }));
  mesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  mesh.rotation.y = Math.atan2(-dz / length, dx / length);
  return mesh;
}

/**
 * Landmarks: only OSM-named buildings from driving.landmarks. Each gets a simplified but
 * recognisable volume for its OSM kind plus a rooftop name plate that faces oncoming traffic.
 * No name is invented here: the label text is exactly `landmark.name`.
 */
export function buildLandmarks(landmarks: Landmark[], quality: QualityLevel, approachHeadings: Map<string, number> = new Map()) {
  const group = new THREE.Group(); group.name = 'OSM named landmarks';
  const detailed = quality === 'high' || quality === 'ultra';
  for (const landmark of landmarks) {
    if (landmark.polygon.length < 3) continue;
    const geometry = new THREE.ExtrudeGeometry(polygonShape(landmark.polygon), { depth: landmark.height, bevelEnabled: false, curveSegments: 1 });
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, material(landmarkColor(landmark), quality, { roughness: 0.58 }));
    mesh.name = `landmark:${landmark.name}`; group.add(mesh);
    const bounds = new THREE.Box3().setFromObject(mesh);
    const size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
    const top = Math.max(1, bounds.max.y);
    const heading = approachHeadings.get(landmark.id) ?? 0;
    const width = Math.max(3, Math.min(size.x, size.z));
    if (detailed) {
      const bandMaterial = material(0x223b4e, quality, { roughness: 0.28, metalness: 0.25 });
      const bandGeometry = new THREE.BoxGeometry(Math.max(1, size.x * 0.84), 0.18, Math.max(1, size.z * 0.84));
      for (let level = 0.24; level < 0.92; level += 0.19) {
        const band = new THREE.Mesh(bandGeometry, bandMaterial);
        band.position.set(center.x, top * level, center.z);
        group.add(band);
      }
      // Parapet / crown makes the silhouette read as a building instead of an extruded footprint.
      const parapet = box(new THREE.Vector3(Math.max(1, size.x * 0.9), 0.55, Math.max(1, size.z * 0.9)), 0x334a55, quality, { roughness: 0.7 });
      parapet.position.set(center.x, top + 0.27, center.z); group.add(parapet);
    }
    if (landmark.kind === 'train_station' || landmark.kind === 'transportation') {
      // Elevated station: long canopy along the footprint plus two pylons.
      const canopy = box(new THREE.Vector3(Math.max(4, size.x * 1.04), 0.42, Math.max(3, size.z * 0.62)), 0x9cb8c4, quality, { roughness: 0.45, metalness: 0.2 });
      canopy.position.set(center.x, top * 0.58, center.z); group.add(canopy);
      for (const side of [-1, 1]) {
        const pylon = box(new THREE.Vector3(0.7, top * 0.58, 0.7), 0x6d8590, quality, { roughness: 0.5 });
        pylon.position.set(center.x + side * Math.max(1.5, size.x * 0.32), top * 0.29, center.z); group.add(pylon);
      }
    } else if (landmark.kind === 'hotel') {
      // Hotel: crown slab plus a sign mast, the classic Shenzhen roadside silhouette.
      const crown = box(new THREE.Vector3(Math.max(2, size.x * 0.55), 1.4, Math.max(2, size.z * 0.55)), 0x3c4f5c, quality, { roughness: 0.4, metalness: 0.3 });
      crown.position.set(center.x, top + 0.9, center.z); group.add(crown);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, Math.max(4, width * 0.8), 6), material(0x8698a0, quality, { metalness: 0.6 }));
      mast.position.set(center.x, top + 2 + Math.max(2, width * 0.4), center.z); group.add(mast);
    } else if (landmark.kind === 'office' || landmark.kind === 'commercial' || landmark.kind === 'retail' || landmark.kind === 'yes') {
      // Shop / office: a slightly narrower taller block keeps the podium readable.
      const tower = box(new THREE.Vector3(Math.max(2, size.x * 0.56), Math.max(2, top * 0.24), Math.max(2, size.z * 0.56)), 0x415f72, quality, { roughness: 0.5, metalness: 0.12 });
      tower.position.set(center.x, top + Math.max(2, top * 0.12), center.z); group.add(tower);
    }
    // Rooftop plate with the OSM name, facing the direction the bus approaches from.
    const signWidth = Math.max(4, Math.min(width * 1.05, 26));
    const sign = makeLabel(landmark.name, signWidth, signWidth * 0.2, { background: 'rgba(8,30,44,.95)', color: '#eaf8ff', accent: '#f6c453', font: 56, doubleSided: true });
    sign.mesh.name = `landmark-sign:${landmark.name}`;
    sign.mesh.position.set(center.x, top + signWidth * 0.13, center.z);
    sign.mesh.rotation.y = worldYaw(heading);
    group.add(sign.mesh);
    // Distant readability: name only (no invented text), with a small OSM provenance suffix.
    const label = makeLabelSprite(`${landmark.name} · OSM`, Math.max(9, Math.min(width * 2.4, 22)), 3.4);
    label.sprite.position.set(center.x, top + Math.max(6, signWidth * 0.26), center.z);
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
function arrowGeometry(spec: MarkingSpec) {
  const halfShaft = spec.arrowShaftWidthM / 2;
  const halfHead = spec.arrowHeadWidthM / 2;
  const tail = -spec.arrowLengthM / 2;
  const shoulder = spec.arrowLengthM / 2 - spec.arrowHeadLengthM;
  const tip = spec.arrowLengthM / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-halfShaft, tail); shape.lineTo(halfShaft, tail); shape.lineTo(halfShaft, shoulder);
  shape.lineTo(halfHead, shoulder); shape.lineTo(0, tip); shape.lineTo(-halfHead, shoulder);
  shape.lineTo(-halfShaft, shoulder); shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape); geometry.rotateX(-Math.PI / 2); return geometry;
}
function pointOnSignal(signal: TrafficSignal, along: number, lateral = 0) {
  const cos = Math.cos(signal.heading), sin = Math.sin(signal.heading);
  // travel direction in world space is (cos, -sin); lateral (bus right) is (sin, cos).
  return new THREE.Vector3(signal.x + cos * along + sin * lateral, 0, -signal.y - sin * along + cos * lateral);
}
export interface SignalWorld {
  group: THREE.Group;
  lights: { signal: TrafficSignal; red: THREE.MeshBasicMaterial; amber: THREE.MeshBasicMaterial; green: THREE.MeshBasicMaterial }[];
}
/**
 * Traffic signals from driving.signals + driving.signalTiming.
 * The head hangs over the bus lane at the stop line and faces the oncoming bus, so the
 * red/amber/green lenses are readable from the driver's seat. Markings sit 3–5 cm above
 * the road surface (not 16 cm) so they read as paint instead of floating plates.
 */
/**
 * 停止线/斑马线的半幅宽度：取该路口车行道宽度的一半，夹在 3–9 m。
 * 0.4.23 以前固定 ±5.7 m（停止线）/±5.4 m（斑马线），窄路会溢到人行道。
 * 0.4.25 起提成纯函数，单测可直接证伪。
 */
export function stopLineHalfWidthM(roadWidthM?: number): number {
  const width = typeof roadWidthM === 'number' && Number.isFinite(roadWidthM) ? roadWidthM : 11.4;
  return Math.min(9, Math.max(3, width / 2));
}

export function buildSignalWorld(signals: TrafficSignal[], quality: QualityLevel): SignalWorld {
  const group = new THREE.Group(); group.name = 'traffic signals and crossings';
  const lights: SignalWorld['lights'] = [];
  const markingGeometries: THREE.BufferGeometry[] = [];
  const poleMaterial = material(0x2e3b40, quality, { metalness: 0.5, roughness: 0.45 });
  const housingMaterial = material(0x111b20, quality, { roughness: 0.4 });
  const backboardMaterial = material(0x0d222c, quality, { roughness: 0.5 });
  for (const signal of signals) {
    const base = new THREE.Vector3(signal.x, 0, -signal.y);
    const travel = new THREE.Vector3(Math.cos(signal.heading), 0, -Math.sin(signal.heading));
    const right = new THREE.Vector3(Math.sin(signal.heading), 0, Math.cos(signal.heading));
    const stopAlong = Number.isFinite(signal.stopLineDistance) ? signal.stopLineDistance - signal.routeDistance : -8;
    const poleBase = base.clone().addScaledVector(right, 7.0).addScaledVector(travel, 0.6);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 6.3, 8), poleMaterial);
    pole.position.set(poleBase.x, 3.1, poleBase.z); group.add(pole);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.32, 10), housingMaterial);
    foot.position.set(poleBase.x, 0.16, poleBase.z); group.add(foot);
    const headCenter = base.clone().addScaledVector(right, 0.9).addScaledVector(travel, 0.4).setY(5.85);
    group.add(barBetween(poleBase.clone().setY(5.95), headCenter.clone().setY(5.95), 0.14, quality));
    const head = new THREE.Group();
    head.name = `signal head:${signal.id}`;
    head.position.copy(headCenter);
    head.lookAt(headCenter.clone().addScaledVector(travel, -30));
    const backboard = new THREE.Mesh(new THREE.BoxGeometry(1.02, 2.02, 0.07), backboardMaterial);
    backboard.position.z = -0.16; head.add(backboard);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.76, 0.28), housingMaterial);
    head.add(housing);
    const red = new THREE.MeshBasicMaterial({ color: 0x2b0d0e });
    const amber = new THREE.MeshBasicMaterial({ color: 0x2b240a });
    const green = new THREE.MeshBasicMaterial({ color: 0x0b2b15 });
    const lampGeometry = new THREE.CircleGeometry(0.235, 20);
    for (const [index, lamp] of [red, amber, green].entries()) {
      const light = new THREE.Mesh(lampGeometry, lamp);
      light.position.set(0, 0.57 - index * 0.57, 0.15);
      head.add(light);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.26), housingMaterial);
      visor.position.set(0, 0.57 - index * 0.57 + 0.22, 0.24); head.add(visor);
    }
    group.add(head);
    lights.push({ signal, red, amber, green });

    // 0.4.22：按 GB 5768.3 参数表画停止线与人行横道——停止线 40 cm、距斑马线 2 m，
    // 斑马线 40 cm 线宽 / 60 cm 净距、纵深 5 m（主干路一档）。
    const marking = markingSpec();
    // 0.4.23：横向范围按该路口车行道宽裁（构建期写入 signals[].roadWidthM）。
    const half = stopLineHalfWidthM(signal.roadWidthM);
    const lineA = pointOnSignal(signal, stopAlong, -half), lineB = pointOnSignal(signal, stopAlong, half);
    markingGeometries.push(quadGeometry(lineA, lineB, marking.stopLineWidthM, 0.03));
    const crossFrom = stopAlong + marking.stopLineToCrosswalkM;
    const crossTo = crossFrom + marking.crosswalkDepthM;
    for (let lateral = -half + 0.2; lateral <= half - 0.2; lateral += crosswalkPitchM(marking)) {
      const a = pointOnSignal(signal, crossFrom, lateral);
      const b = pointOnSignal(signal, crossTo, lateral);
      markingGeometries.push(quadGeometry(a, b, marking.crosswalkStripeWidthM, 0.034));
    }
    // Straight-ahead guide arrows in both approach lanes, before the stop line.
    const arrow = arrowGeometry(marking);
    const yaw = Math.atan2(-Math.cos(signal.heading), Math.sin(signal.heading));
    for (const lateral of [-2.85, 2.85]) {
      const direction = pointOnSignal(signal, stopAlong - 22, lateral);
      geometryForArrow(arrow, yaw, direction, markingGeometries);
    }
  }
  if (markingGeometries.length) {
    const merged = mergeGeometries(markingGeometries, false);
    markingGeometries.forEach(geometry => geometry.dispose());
    if (merged) { const mesh = new THREE.Mesh(merged, markingMaterial(quality)); mesh.renderOrder = 2; group.add(mesh); }
  }
  return { group, lights };
}
function geometryForArrow(arrow: THREE.BufferGeometry, yaw: number, position: THREE.Vector3, out: THREE.BufferGeometry[]) {
  const copy = arrow.clone();
  copy.deleteAttribute('uv');
  copy.rotateY(yaw);
  copy.translate(position.x, 0.045, position.z);
  out.push(copy);
}
export function updateSignalLights(world: SignalWorld, data: DrivingData, elapsedSeconds: number) {
  for (const { signal, red, amber, green } of world.lights) {
    const phase = signalPhase(data.signalTiming, signal, elapsedSeconds);
    red.color.setHex(phase.state === 'red' ? 0xff3a30 : 0x2b0d0e);
    amber.color.setHex(phase.state === 'amber' ? 0xffb020 : 0x2b240a);
    green.color.setHex(phase.state === 'green' ? 0x3df07a : 0x0b2b15);
  }
}
