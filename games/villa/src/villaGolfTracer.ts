import * as THREE from 'three';
import { golfView, type VillaGolfState } from './villaGolf.js';
import { clamp, PUTTER, type GolfShot } from './villaGolfPhysics.js';

/** A soft edge around the far-away ball, with a dark hairline for pale
 * skies and sand. Its centre stays transparent over the regulation mesh. */
function trackingLight(root: THREE.Group) {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const r = Math.hypot((i % n + .5) / n - .5, (Math.floor(i / n) + .5) / n - .5) * 2;
    const j = i * 4, ink = r > .277 && r < .39;
    data[j] = ink ? 60 : 255;
    data[j + 1] = ink ? 50 : 249;
    data[j + 2] = ink ? 24 : r < .28 ? 220 : 130;
    data[j + 3] = r < .076 ? 0 : ink ? 177 : r < .277 ? 251 : 95 * Math.max(0, (1 - r) / .61) ** 2;
  }
  const map = new THREE.DataTexture(data, n, n);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const light = new THREE.Sprite(new THREE.SpriteMaterial({
    map, transparent: true, depthWrite: false, sizeAttenuation: false, toneMapped: false,
  }));
  light.name = 'golf/tracking-light';
  light.renderOrder = 3;
  light.frustumCulled = false;
  // Visual cue only. Keep world picks and physical clearance tests on the ball.
  light.raycast = () => {};
  root.add(light);
  return light;
}

/** Short translucent ribbon through recorded positions. Its length is
 * capped in metres, so a skipped render cannot draw a stripe across the
 * fairway. Never sample the aim preview or extrapolate through a bounce. */
export function createGolfTracer(root: THREE.Group) {
  const light = trackingLight(root);
  const count = 18, samples = Array.from({ length: count }, () => new THREE.Vector3());
  const geometry = new THREE.BufferGeometry(), index: number[] = [];
  const p = new THREE.BufferAttribute(new Float32Array(6 * count), 3).setUsage(THREE.DynamicDrawUsage);
  const colours = new THREE.BufferAttribute(new Float32Array(8 * count), 4).setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < count - 1; i++) {
    const k = i * 2;
    index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  geometry.setIndex(index);
  geometry.setAttribute('position', p);
  geometry.setAttribute('color', colours);
  geometry.setDrawRange(0, 0);
  const ribbon = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide, transparent: true, vertexColors: true, depthWrite: false, toneMapped: false,
  }));
  ribbon.name = 'golf/flight-ribbon';
  ribbon.frustumCulled = false;
  ribbon.renderOrder = 2;
  root.add(ribbon);
  const tip = new THREE.Vector3(), side = new THREE.Vector3(), eye = new THREE.Vector3();
  let previous: GolfShot | null = null, lastTime = -1, size = 0;
  return (s: VillaGolfState) => {
    const shot = s.shot;
    light.visible = ribbon.visible = false;
    if (shot !== previous || !shot || shot.time < lastTime) {
      size = 0;
      previous = shot;
      lastTime = -1;
      if (shot && shot.time < .16) {
        samples[0].copy(s.origin);
        size = 1;
        lastTime = 0;
      }
    }
    if (!shot || shot.time <= 0 || s.club === PUTTER) return;
    const speed = Math.hypot(shot.velocity.x, shot.velocity.y, shot.velocity.z);
    const camera = golfView(s)!;
    eye.set(camera.x, camera.y + (camera.eyeHeight ?? 0), camera.z);
    tip.copy(s.ball);
    const depth = eye.distanceTo(tip), brightness = clamp((depth - 2.85) / 2.8, 0, 1);
    light.visible = brightness > 0;
    light.position.copy(tip);
    light.scale.setScalar(.034);
    light.material.opacity = brightness;
    if (shot.time !== lastTime) {
      size = Math.min(count, size + 1);
      for (let i = size - 1; i > 0; i--) samples[i].copy(samples[i - 1]);
      samples[0].copy(tip);
      lastTime = shot.time;
    }
    if (size < 2 || speed < 1 || depth < 2) return;
    const length = Math.min(.41 + .042 * speed, depth * .39, 3.24);
    const width = clamp(depth * .00164, .0048, .039);
    side.set(Math.cos(s.heading), 0, -Math.sin(s.heading));
    let distance = 0, used = 0;
    for (let i = 0; i < size; i++) {
      if (i) {
        const segment = samples[i].distanceTo(samples[i - 1]);
        if (segment <= .00001) continue;
        tip.lerpVectors(samples[i - 1], samples[i], Math.min(1, (length - distance) / segment));
        distance = Math.min(length, distance + segment);
      }
      const fade = 1 - distance / length, r = width * (.09 + .91 * fade);
      for (let j = 0; j < 2; j++) {
        const shift = j === 0 ? r : -r, slot = used * 2 + j;
        p.setXYZ(slot, tip.x + side.x * shift, tip.y + .001, tip.z + side.z * shift);
        colours.setXYZW(slot, 1, .835, .45, fade * .68);
      }
      used++;
      if (distance >= length) break;
    }
    p.needsUpdate = colours.needsUpdate = true;
    geometry.setDrawRange(0, 6 * (used - 1));
    ribbon.visible = used > 1;
  };
}
