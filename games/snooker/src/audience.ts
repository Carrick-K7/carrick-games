import * as T from 'three';

// One instanced draw per stand. Faces are deliberately quiet at television
// distance. The stand lights fall off behind the front row.
export function seatAudience(stand: T.Group, seed: number) {
  const anchors: T.Object3D[] = [];
  stand.traverse((o) => {
    if (o.name === 'spectator-seat') anchors.push(o);
  });
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const choose = (values: number[]) => values[Math.floor(rand() * values.length)];
  const units = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 7),
    new T.MeshStandardMaterial({
      roughness: 0.89,
      envMapIntensity: 0.04,
    }),
    anchors.length * 32,
  );
  units.name = 'audience';
  units.count = 0;
  const part = new T.Object3D(),
    body = new T.Object3D(),
    head = new T.Object3D();
  for (const seat of anchors) {
    if (rand() < 0.125) continue;
    const x = seat.position.x,
      z = seat.parent!.position.z,
      y = seat.parent!.position.y;
    const skin = choose([0xb78c70, 0xc99a76, 0x906044, 0x704834, 0xd5a381, 0xd8b49c]);
    const hair = choose([0x211e1c, 0x534035, 0x2f251f, 0x161618, 0x9b9385, 0x7e5d46]);
    const suit = choose([0x1f2429, 0x37363c, 0x2f3e4a, 0x3f3442, 0x16191e, 0x673c40, 0x48645e, 0x4e5048]);
    const shirt = choose([0x8a979d, 0xc4c2b6, 0x273641, 0x20242e]);
    const trousers = choose([0x252731, 0x14171c, 0x39332c]);
    const h = 1 + rand() * 0.13 - 0.08;
    const lean = rand() * 0.094;
    body.position.set(x, y, z);
    body.rotation.y = -Math.atan2(x, 7 - z) + rand() * 0.17 - 0.085;
    body.updateMatrix();
    head.position.set((rand() - 0.5) * 0.05, 0.5 + 0.71 * h, 0.07 + lean);
    head.rotation.set(0.05 + rand() * 0.19, rand() * 0.32 - 0.16, rand() * 0.19 - 0.095);
    head.updateMatrix();
    const light = 0.53 - (y + 0.64) * 0.11;
    function form(
      col: number,
      u: number,
      v: number,
      w: number,
      a: number,
      b: number,
      c: number,
      tilt = 0,
      roll = 0,
      face = false,
    ) {
      part.position.set(u, v, w);
      part.scale.set(a, b, c);
      part.rotation.set(tilt, 0, roll);
      part.updateMatrix();
      if (face) part.matrix.premultiply(head.matrix);
      part.matrix.premultiply(body.matrix);
      units.setMatrixAt(units.count, part.matrix);
      units.setColorAt(units.count++, new T.Color(col).multiplyScalar(light));
    }
    form(suit, 0, 0.49 + 0.26 * h, lean * 0.5, 0.179, 0.32 * h, 0.121, lean);
    form(suit, 0, 0.486 + 0.483 * h, 0.04 + lean, 0.2, 0.095, 0.105);
    form(shirt, 0, 0.49 + 0.457 * h, 0.105 + lean, 0.061, 0.107, 0.033, lean);
    form(skin, 0, 0.5 + 0.587 * h, 0.059 + lean, 0.059, 0.09, 0.061);
    form(skin, 0, 0.014, 0, 0.089, 0.115, 0.098, 0, 0, true);
    form(skin, 0, -0.039, 0.014, 0.076, 0.073, 0.082, 0.04, 0, true);
    form(skin, 0, -0.015, 0.096, 0.018, 0.032, 0.023, 0.25, 0, true);
    form(0x5e3931, 0, -0.063, 0.09, 0.024, 0.004, 0.005, 0, 0, true);
    form(hair, 0, 0.065, -0.016, 0.095, 0.078, 0.108, -0.22, 0.04, true);
    if (rand() < 0.27) form(hair, 0, -0.027, -0.07, 0.106, 0.16, 0.064, 0.2, 0, true);
    const folded = rand() > 0.63;
    for (const side of [-1, 1]) {
      form(skin, side * 0.087, -0.01, -0.001, 0.013, 0.027, 0.019, 0, 0, true);
      form(hair, side * 0.077, 0.042, 0, 0.019, 0.054, 0.073, 0, 0, true);
      form(0x221f21, side * 0.034, 0.002, 0.092, 0.012, 0.006, 0.004, 0, 0, true);
      form(hair, side * 0.036, 0.02, 0.087, 0.024, 0.005, 0.006, 0, 0.07 * side, true);
      form(trousers, side * 0.091, 0.528, 0.142, 0.083, 0.079, 0.225, -0.04);
      form(trousers, side * 0.1, 0.297, 0.308, 0.062, 0.245, 0.07, 0.09);
      form(0x161516, side * 0.104, 0.055, 0.338, 0.068, 0.057, 0.124);
      form(suit, side * 0.189, 0.49 + 0.335 * h, 0.083 + lean, 0.062, 0.18 * h, 0.065, -0.25);
      const handY = folded ? 0.728 : 0.636;
      form(
        suit,
        side * 0.131,
        handY,
        0.2 + lean * 0.5,
        0.053,
        folded ? 0.14 : 0.064,
        folded ? 0.056 : 0.137,
        folded ? -0.26 : 0.36,
        folded ? -0.98 * side : 0.6 * side,
      );
      form(
        skin,
        side * 0.051,
        handY + (folded ? 0.075 : -0.016),
        0.253 + lean * 0.44,
        0.047,
        0.035,
        0.069,
        0.03,
        0.7 * side,
      );
    }
  }
  units.computeBoundingSphere();
  stand.add(units);
}
