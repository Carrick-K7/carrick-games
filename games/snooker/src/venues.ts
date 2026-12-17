import { seatAudience } from './audience';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Local +Z always faces the table. Merge static trim per material and wall
// so each camera cutaway remains independent in both renderers.
function joinery(root: T.Object3D) {
  const parts = new Map<T.Material, T.BufferGeometry[]>();
  const add = (g: T.BufferGeometry, m: T.Material) => {
    const set = parts.get(m) ?? [];
    set.push(g);
    parts.set(m, set);
  };
  const block = (m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) => {
    const g = new T.BoxGeometry(w, h, d);
    if (tilt) g.rotateX(tilt);
    add(g.translate(x, y, z), m);
  };
  const rod = (m: T.Material, x: number, y: number, z: number, u: number, v: number, w: number, r: number) => {
    const dir = new T.Vector3(u - x, v - y, w - z);
    const g = new T.CylinderGeometry(r, r, dir.length(), 10);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()));
    add(g.translate((x + u) * 0.5, (y + v) * 0.5, (z + w) * 0.5), m);
  };
  const finish = () => {
    for (const [material, pieces] of parts) {
      const mesh = new T.Mesh(mergeGeometries(pieces), material);
      mesh.receiveShadow = true;
      root.add(mesh);
      pieces.forEach((g) => g.dispose());
    }
  };
  return { block, rod, add, finish };
}
const matte = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.76 });
const glow = (color: number) => new T.MeshBasicMaterial({ color, toneMapped: false });
const floor = -0.829;

function sign(
  parent: T.Object3D,
  title: string,
  subtitle: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 280;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#0b212c';
  c.fillRect(0, 0, 1280, 280);
  c.textAlign = 'center';
  c.fillStyle = '#cba875';
  c.font = 'bold 35px Arial';
  c.fillText(subtitle, 640, 218);
  c.fillStyle = '#f2ebdc';
  c.font = 'bold 108px Georgia, serif';
  c.fillText(title, 640, 137);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const panel = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, toneMapped: false }));
  panel.name = 'tournament-sign';
  panel.position.set(x, y, z);
  parent.add(panel);
}
export function buildArena(root: T.Group) {
  const navy = matte(0x132c3e),
    slate = matte(0x314351),
    steel = matte(0x697a84),
    seat = matte(0x78414a);
  const gold = glow(0xc49b60),
    mint = glow(0x57c8bb),
    lamp = glow(0xffe7c1),
    rubber = matte(0x12191c);
  for (const signum of [-1, 1])
    for (const axis of ['x', 'z'] as const) {
      const stand = new T.Group(),
        end = axis === 'x',
        near = end ? 4.57 : 4.02;
      stand.name = 'grandstand-' + axis + signum;
      stand.position[axis] = signum * near;
      stand.rotation.y = end ? (-signum * Math.PI) / 2 : signum > 0 ? Math.PI : 0;
      stand.userData.cutaway = { axis, sign: signum, bound: near - 0.22 };
      root.add(stand);
      const { block, rod, add, finish } = joinery(stand);
      const span = end ? 7.85 : 9;
      // Five steep rows on either side of the central aisle. The camera end
      // of the court has a wide carpeted entry in place of centre seats.
      const tunnel = axis === 'z' && signum < 0;
      const seats = end ? 5 : 6;
      const half = (span - 1.52) / 2;
      for (let row = 0; row < 5; row++) {
        const z = -row * 0.79 - 0.37,
          level = floor + 0.19 + row * 0.39;
        const tier = new T.Group();
        tier.name = 'stand-tier';
        tier.position.set(0, level, z);
        stand.add(tier);
        for (const side of [-1, 1]) {
          const centre = side * (0.76 + half / 2);
          block(navy, centre, (level + floor) / 2, z, half, level - floor, 0.79);
          block(slate, centre, level, z, half, 0.018, 0.79);
          block(steel, centre, level - 0.035, z + 0.397, half, 0.026, 0.01);
          for (let n = 0; n < seats; n++) {
            const x = side * (0.76 + (half * (n + 0.5)) / seats);
            // A seat anchor in tier space also identifies the occupied
            // envelope after the timber and upholstery are batched.
            const anchor = new T.Object3D();
            anchor.position.set(x, 0.438, 0);
            anchor.name = 'spectator-seat';
            tier.add(anchor);
            // Fixed seat with an upholstered rounded back, folded cushion,
            // common pedestal and two armrests.
            block(rubber, x, level + 0.21, z, 0.09, 0.42, 0.09);
            block(seat, x, level + 0.438, z, 0.448, 0.098, 0.41);
            block(seat, x, level + 0.69, z - 0.196, 0.46, 0.48, 0.082, -0.115);
            add(
              new T.CylinderGeometry(0.23, 0.23, 0.083, 12)
                .rotateX(Math.PI / 2)
                .scale(1, 0.42, 1)
                .translate(x, level + 0.925, z - 0.222),
              seat,
            );
            for (const hand of [-1, 1]) {
              block(rubber, x + hand * 0.244, level + 0.51, z - 0.1, 0.035, 0.28, 0.045);
              block(slate, x + hand * 0.244, level + 0.637, z, 0.045, 0.044, 0.355);
            }
          }
        }
        if (!tunnel)
          for (let n = 0; n < 2; n++) {
            const top = level - (1 - n) * 0.195;
            if (top <= floor) continue;
            block(slate, 0, (floor + top) / 2, z + 0.1975 - n * 0.395, 1.51, top - floor, 0.395);
            for (const side of [-1, 1])
              block(lamp, side * 0.58, top - 0.033, z + 0.398 - n * 0.395, 0.175, 0.014, 0.007);
          }
      }
      for (const side of [-1, 1]) {
        const x = side * 0.709;
        for (const n of [0, 2, 4])
          rod(steel, x, floor + 0.19 + n * 0.39, -n * 0.79 - 0.35, x, floor + 1.1 + n * 0.39, -n * 0.79 - 0.35, 0.017);
        rod(steel, x, floor + 1.1, -0.35, x, floor + 2.66, -3.51, 0.026);
        block(navy, (side * span) / 2, 0.81, -2, 0.08, 3.28, 4);
        block(navy, side * (span / 4 + 0.38), 1.5, -4, half, 4.65, 0.07);
      }
      if (tunnel) {
        const entrance = new T.Group();
        entrance.name = 'player-tunnel';
        stand.add(entrance);
        const portal = joinery(entrance);
        for (const s of [-1, 1]) {
          portal.block(navy, s * 0.755, 0.38, -1.95, 0.07, 2.42, 4.1);
          portal.block(mint, s * 0.721, 0.35, 0.106, 0.021, 2.36, 0.018);
          for (let i = 0; i < 4; i++) portal.block(gold, s * 0.703, 0.31, -i - 0.02, 0.015, 2.2, 0.027);
        }
        portal.block(rubber, 0, 0.3, -3.84, 1.46, 2.39, 0.06);
        portal.block(slate, 0, 1.554, -1.96, 1.48, 0.065, 4.08);
        portal.block(mint, 0, 1.53, 0.105, 1.47, 0.022, 0.015);
        portal.block(navy, 0, 2.66, -3.97, 1.55, 2.32, 0.07);
        portal.finish();
      } else block(navy, 0, 1.5, -4, 1.54, 4.65, 0.07);
      block(navy, 0, 3.29, -3.88, span, 0.86, 0.2);
      for (const y of [2.86, 3.72]) block(gold, 0, y, -3.77, span, 0.016, 0.01);
      sign(stand, 'CARRICK OPEN', 'S N O O K E R   •   C H A M P I O N S H I P', 3.62, 0.78, 0, 3.28, -3.767);
      if (end) {
        // Low live-facing fascia. Leave sightlines from the first row open.
        block(navy, 0, -0.225, 0.025, span, 0.97, 0.16);
        block(mint, 0, 0.265, 0.026, span, 0.02, 0.165);
        block(gold, 0, -0.18, 0.108, span, 0.016, 0.018);
        block(navy, 0, 0.084, 0.048, 2.68, 0.576, 0.16);
        sign(stand, 'CARRICK OPEN', 'S N O O K E R   •   C H A M P I O N S H I P', 2.49, 0.512, 0, 0.094, 0.13);
        block(gold, 0, 0.375, 0.048, 2.68, 0.012, 0.166);
        for (const s of [-1, 1]) {
          block(navy, 2.54 * s, 0.155, 0.045, 2.31, 0.58, 0.16);
          block(gold, 2.54 * s, 0.45, 0.045, 2.31, 0.022, 0.175);
          // Fluted brass and a stylised triangular rack on the outer panels.
          for (let n = 0; n < 3; n++)
            for (let j = 0; j <= n; j++) {
              const x = 2.54 * s + (j - n * 0.5) * 0.112,
                y = 0.278 - n * 0.097;
              add(new T.TorusGeometry(0.045, 0.005, 6, 24).translate(x, y, 0.13), n === 0 ? mint : gold);
            }
          for (const side of [-1, 1])
            for (let i = 0; i < 13; i++)
              block(
                i === 12 ? gold : slate,
                2.54 * s + side * (0.327 + i * 0.057),
                0.148,
                0.143,
                0.012,
                0.12 + i * 0.021,
                0.027,
              );
        }
      }
      // Low footlights and handrails at the front of each seating block.
      for (const s of [-1, 1]) {
        const x = s * (0.76 + half / 2);
        block(slate, x, -0.475, 0.015, half, 0.7, 0.09);
        block(mint, x, -0.117, 0.017, half, 0.01, 0.095);
      }
      finish();
      seatAudience(stand, signum + (end ? 836 : 47));
    }
  for (const side of [-1, 1]) {
    const camera = new T.Group();
    camera.name = 'broadcast-camera';
    camera.position.set(side * 3.68, 0, 3.18);
    camera.rotation.y = Math.PI + side * 0.8;
    root.add(camera);
    const { block, rod, finish } = joinery(camera);
    for (let n = 0; n < 3; n++) {
      const a = (n * 2 * Math.PI) / 3;
      rod(steel, 0, 0.49, 0, Math.cos(a) * 0.36, floor, Math.sin(a) * 0.36, 0.021);
      rod(rubber, 0, -0.27, 0, Math.cos(a) * 0.26, -0.48, Math.sin(a) * 0.26, 0.012);
    }
    rod(rubber, 0, 0.5, 0, 0, -0.27, 0, 0.035);
    block(rubber, 0, 0.61, 0, 0.26, 0.26, 0.45);
    block(slate, 0, 0.84, -0.15, 0.29, 0.18, 0.07);
    rod(rubber, 0, 0.63, 0.2, 0, 0.63, 0.44, 0.092);
    rod(steel, 0, 0.63, 0.44, 0, 0.63, 0.46, 0.073);
    rod(rubber, 0, 0.63, 0.46, 0, 0.63, 0.462, 0.064);
    block(glow(0xe64432), 0, 0.758, 0.18, 0.061, 0.017, 0.025);
    finish();
  }
  const rig = new T.Group();
  rig.name = 'broadcast-truss';
  rig.userData.roof = 2.72;
  root.add(rig);
  const { block, rod, finish } = joinery(rig);
  for (const signum of [-1, 1]) {
    for (const height of [3.09, 3.35]) {
      rod(steel, -4.2, height, signum * 3.4, 4.2, height, signum * 3.4, 0.025);
      rod(steel, 4.2 * signum, height, -3.4, 4.2 * signum, height, 3.4, 0.025);
    }
    for (let i = 0; i < 24; i++)
      rod(
        steel,
        -4.2 + i * 0.35,
        3.09 + 0.26 * (i % 2),
        signum * 3.4,
        -4.2 + (i + 1) * 0.35,
        3.35 - 0.26 * (i % 2),
        signum * 3.4,
        0.014,
      );
    for (const x of [-3, -1, 1, 3]) {
      block(rubber, x, 2.96, signum * 3.4, 0.22, 0.22, 0.22);
      rod(lamp, x, 2.85, signum * 3.4, x, 2.837, signum * 3.4, 0.086);
    }
    rod(steel, 1.15 * signum, 3.1, -3.4, 1.15 * signum, 3.1, 3.4, 0.022);
  }
  block(navy, 0, 4.15, 0, 18, 0.08, 17);
  finish();
}

// A glazed bay looking onto a miniature riverside skyline. The towers,
// visible through mullions, move with parallax as the player orbits.
export function loungeBay(wall: T.Group, side: number, walnut: T.Material, brass: T.Material) {
  const bay = new T.Group();
  bay.name = 'lounge-bay';
  bay.rotation.y = (-side * Math.PI) / 2;
  bay.position.x = side * 4.34;
  wall.add(bay);
  const { block, rod, finish } = joinery(bay);
  const paint = matte(0x425555),
    shade = matte(0x23403d),
    black = matte(0x1f2226);
  const matteFold = matte(0x365650);
  const warm = glow(0xffd592),
    blue = glow(0x78a3b8);
  for (const s of [-1, 1]) {
    block(paint, s * 2.63, 0.689, -0.06, 1.94, 3.04, 0.12);
    block(walnut, s * 2.62, -0.413, 0.018, 1.91, 0.834, 0.039);
    for (const x of [1.84, 2.38, 2.92, 3.43]) block(walnut, s * x, -0.411, 0.057, 0.06, 0.81, 0.05);
    block(brass, s * 2.63, 0.017, 0.034, 1.94, 0.019, 0.08);
    block(walnut, s * 2.63, 0.069, 0.034, 1.94, 0.077, 0.076);
    // Bronze twin sconces with a diffusing fluted shade.
    block(brass, s * 2.62, 0.765, 0.043, 0.168, 0.51, 0.08);
    rod(brass, s * 2.62, 0.43, 0.153, s * 2.62, 1.1, 0.153, 0.027);
    rod(brass, s * 2.62, 0.68, 0.055, s * 2.62, 0.68, 0.16, 0.023);
    rod(warm, s * 2.62, 0.828, 0.153, s * 2.62, 1.102, 0.153, 0.094);
    rod(brass, s * 2.62, 1.103, 0.153, s * 2.62, 1.116, 0.153, 0.1);
    const light = new T.PointLight(0xffb876, 0.38, 1.9, 2);
    light.position.set(s * 2.62, 0.95, 0.32);
    bay.add(light);
    for (let n = 0; n < 9; n++) {
      const x = s * (1.44 + n * 0.069),
        depth = 0.156 + 0.023 * Math.cos(n * 2.6);
      rod(n % 3 === 0 ? shade : matteFold, x, -0.79, depth, x, 1.876, depth, 0.061);
    }
  }
  block(paint, 0, -0.5, -0.06, 3.32, 0.66, 0.12);
  block(paint, 0, 1.965, -0.06, 3.32, 0.5, 0.12);
  block(walnut, 0, -0.424, 0.025, 3.32, 0.696, 0.054);
  block(walnut, 0, -0.102, 0.051, 3.42, 0.094, 0.22);
  block(brass, 0, -0.054, 0.046, 3.41, 0.009, 0.212);
  rod(brass, -2.1, 1.862, 0.163, 2.1, 1.862, 0.163, 0.021);
  for (const x of [-1.645, 0, 1.645]) block(black, x, 0.83, -0.021, 0.052, 1.77, 0.116);
  for (const x of [-1.15, -0.52, 0.52, 1.15]) block(black, x, 0.83, -0.021, 0.022, 1.77, 0.075);
  for (const y of [-0.034, 1.27, 1.71]) block(black, 0, y, -0.021, 3.33, 0.041, 0.102);
  const sky = document.createElement('canvas');
  sky.width = 32;
  sky.height = 384;
  const ctx = sky.getContext('2d')!;
  for (let i = 0; i < 384; i++) {
    const v = Math.pow(i / 384, 1.8);
    ctx.fillStyle =
      'rgb(' + Math.round(21 + 160 * v) + ',' + Math.round(45 + 80 * v) + ',' + Math.round(79 + 42 * v) + ')';
    ctx.fillRect(0, i, 32, 1);
  }
  const map = new T.CanvasTexture(sky);
  map.colorSpace = T.SRGBColorSpace;
  block(new T.MeshBasicMaterial({ map, toneMapped: false }), 0, 1.28, -3.05, 18, 5.5, 0.05);
  let seed = side + 612;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const buildings = [glow(0x293547), glow(0x233144), glow(0x1b293a), glow(0x303b51)];
  for (let i = -14; i <= 14; i++) {
    const x = i * 0.4,
      top = 0.13 + random() ** 1.6 * 1.13,
      z = -2.55 + random() * 0.8;
    const material = buildings[Math.floor(random() * 4)];
    block(material, x, (top - 1.45) / 2, z, 0.37, top + 1.45, 0.35);
    block(material, x, top + 0.03, z, 0.16, 0.07, 0.23);
    if (i % 4 === 1) rod(black, x, top, z, x, top + 0.2, z, 0.009);
    for (let j = 0; j < 18; j++)
      for (let k = -3; k <= 3; k++)
        if (random() < 0.39)
          block(random() < 0.35 ? warm : blue, x + k * 0.046, top - 0.042 - j * 0.055, z + 0.178, 0.026, 0.015, 0.007);
  }
  // Low concertina radiator and a small reading ledge.
  for (let i = -15; i <= 15; i++) block(shade, i * 0.078, -0.443, 0.08, 0.054, 0.47, 0.079);
  block(brass, 0, -0.205, 0.076, 2.45, 0.018, 0.09);
  finish();
}

export function loungeDetails(room: T.Group, rear: T.Group, front: T.Group, wood: T.Material, brass: T.Material) {
  const jade = matte(0x25443e),
    ivory = glow(0xe6cd99),
    dark = matte(0x192b28);
  const { block, rod, finish } = joinery(front);
  for (const [x, width] of [
    [-1.65, 5.41],
    [3.29, 2.1],
  ]) {
    block(wood, x, -0.375, 3.432, width, 0.88, 0.052);
    block(brass, x, 0.07, 3.399, width, 0.021, 0.03);
    block(wood, x, 0.107, 3.41, width, 0.06, 0.125);
    for (let n = 0; n <= Math.floor(width / 0.63); n++)
      block(wood, x - width / 2 + n * 0.63, -0.4, 3.386, 0.051, 0.77, 0.073);
  }
  // Hand-set scoring rail, with two rows of ivory counters.
  block(wood, -1.45, 0.96, 3.393, 2.24, 0.92, 0.142);
  block(jade, -1.45, 0.967, 3.317, 2.08, 0.794, 0.023);
  for (const row of [0.81, 1.13]) {
    rod(brass, -2.39, row, 3.27, -0.51, row, 3.27, 0.01);
    for (const s of [-1, 1])
      for (let i = 0; i < 10; i++) {
        const x = -1.45 + s * (0.875 - i * 0.058);
        rod(i % 5 ? ivory : dark, x - 0.023, row, 3.27, x + 0.023, row, 3.27, 0.048);
      }
  }
  finish();
  const back = joinery(rear);
  // A framed, layered relief over the sofa. Separate brass arcs, skyline
  // and backing have real depth even from the end cushions.
  back.block(wood, -1.45, 0.81, -3.392, 2.15, 1.06, 0.095);
  back.block(brass, -1.45, 0.81, -3.34, 2.05, 0.96, 0.014);
  back.block(jade, -1.45, 0.81, -3.329, 2, 0.91, 0.014);
  for (let n = 0; n < 4; n++)
    back.add(new T.TorusGeometry(0.152 + n * 0.064, 0.006, 6, 48).translate(-1.45, 0.81, -3.31), brass);
  for (const s of [-1, 1])
    for (const delta of [0, 0.053, 0.106])
      back.block(brass, -1.45 + s * (0.654 + delta), 0.81, -3.308, 0.012, 0.588 - delta * 2, 0.017);
  back.block(brass, -1.45, 1.477, -3.27, 1.05, 0.048, 0.093);
  back.block(ivory, -1.45, 1.45, -3.27, 1.02, 0.009, 0.078);
  for (const s of [-1, 1]) back.rod(brass, -1.45 + s * 0.28, 1.47, -3.27, -1.45 + s * 0.28, 1.47, -3.47, 0.015);
  back.finish();
  const light = new T.PointLight(0xffcd8b, 0.69, 2.5, 2);
  light.position.set(-1.45, 1.33, -2.75);
  room.add(light);
  const lamp = joinery(room);
  lamp.rod(brass, 2.95, floor, -2.81, 2.95, -0.79, -2.81, 0.207);
  lamp.rod(brass, 2.95, -0.79, -2.81, 2.95, 0.72, -2.81, 0.019);
  lamp.add(new T.CylinderGeometry(0.18, 0.268, 0.36, 36).translate(2.95, 0.712, -2.81), ivory);
  lamp.finish();
}
