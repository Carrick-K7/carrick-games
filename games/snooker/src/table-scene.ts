import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TABLE, W, H, BAULK, DR, POCKETS, SPOTS, type Vec } from './engine';
import { clothCanvas, woodCanvas, cueCanvas, venueCanvas } from './materials';
import { scoreboard } from './scoreboard';
import { buildArena, loungeBay, loungeDetails } from './venues';
import { TABLE_ASSET } from './table-asset';

export function shapeOf(points: Vec[]) {
  const s = new T.Shape();
  points.forEach((p, i) => (i ? s.lineTo(p.x - W / 2, H / 2 - p.y) : s.moveTo(p.x - W / 2, H / 2 - p.y)));
  s.closePath();
  return s;
}
function texture(canvas: HTMLCanvasElement) {
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
function mat(color: number, roughness = 0.6, metalness = 0) {
  return new T.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.35 });
}
function box(root: T.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: T.Material) {
  const radius = Number(m.userData.rounded || 0),
    g = radius
      ? new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, h * 0.4, w * 0.4, d * 0.4))
      : new T.BoxGeometry(w, h, d);
  const mesh = new T.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}
function line(root: T.Object3D, pts: T.Vector3[], material: T.LineBasicMaterial) {
  root.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), material));
}
function label(
  root: T.Object3D,
  text: string,
  w: number,
  h: number,
  color: string,
  bg: string,
  x: number,
  y: number,
  z: number,
  flat = false,
) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = color;
  ctx.font = '500 45px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, 64);
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: texture(c), color: 0xffffff }));
  mesh.position.set(x, y, z);
  if (flat) mesh.rotation.x = -Math.PI / 2;
  mesh.userData.label = { text, color, bg };
  root.add(mesh);
  return mesh;
}

export function buildTable(root: T.Object3D, anisotropy = 4) {
  const ct = texture(clothCanvas());
  ct.wrapS = ct.wrapT = T.RepeatWrapping;
  ct.repeat.set(8, 4);
  ct.anisotropy = anisotropy;
  const cloth = new T.MeshStandardMaterial({
    map: ct,
    roughness: 1,
    bumpMap: ct,
    bumpScale: 0.00005,
    envMapIntensity: 0.08,
  });
  cloth.userData.softwareColor = '#2b7533';
  const s = shapeOf([
    { x: -0.145, y: -0.145 },
    { x: W + 0.145, y: -0.145 },
    { x: W + 0.145, y: H + 0.145 },
    { x: -0.145, y: H + 0.145 },
  ]);
  for (const p of POCKETS) {
    const hole = new T.Path();
    hole.absarc(p.x - W / 2, H / 2 - p.y, p.well, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  // Keep the arc tessellation local to each pocket. Triangulating the
  // entire cloth with six circles creates metre-long slivers that expose
  // isolated slate pixels when seen along the cue.
  const xs = [-0.145, 0.12, W / 2 - 0.12, W / 2 + 0.12, W - 0.12, W + 0.145];
  const ys = [-0.145, 0.09, H - 0.09, H + 0.145];
  const panels: T.Shape[] = [];
  for (let i = 1; i < xs.length; i++)
    for (let j = 1; j < ys.length; j++) {
      const x = xs[i - 1],
        right = xs[i],
        y = ys[j - 1],
        bottom = ys[j];
      const panel = shapeOf([
        { x, y },
        { x: right, y },
        { x: right, y: bottom },
        { x, y: bottom },
      ]);
      POCKETS.forEach((p, k) => {
        if (p.x > x && p.x < right && p.y > y && p.y < bottom) panel.holes.push(s.holes[k]);
      });
      panels.push(panel);
    }
  const bed = new T.Mesh(new T.ShapeGeometry(panels, 72), cloth);
  bed.name = 'table-cloth';
  bed.rotation.x = -Math.PI / 2;
  bed.receiveShadow = true;
  root.add(bed);
  const wt = texture(woodCanvas());
  wt.wrapS = wt.wrapT = T.RepeatWrapping;
  const wood = new T.MeshPhysicalMaterial({
    map: wt,
    roughness: 0.38,
    clearcoat: 0.42,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.3,
  });
  wood.userData.softwareColor = '#492b1f';
  wood.userData.rounded = 0.007;
  const ebony = mat(0x20181a, 0.4),
    trim = mat(0x8c7a50, 0.4, 0.65);
  const slabG = new T.ExtrudeGeometry(s, { depth: TABLE.slateDepth, bevelEnabled: false, steps: 1, curveSegments: 72 });
  slabG.rotateX(-Math.PI / 2);
  const slab = new T.Mesh(slabG, ebony);
  slab.name = 'table-slate';
  slab.position.y = -TABLE.slateDepth - TABLE.clothDepth;
  slab.castShadow = true;
  slab.receiveShadow = true;
  root.add(slab);
  const rubber = new T.MeshStandardMaterial({
    map: ct,
    color: 0xf7f8f2,
    roughness: 0.98,
    bumpMap: ct,
    bumpScale: 0.0003,
    envMapIntensity: 0.08,
  });
  rubber.userData.softwareColor = '#2b7533';
  const pocketGrain = texture(venueCanvas('leather', [57, 35, 24]));
  pocketGrain.wrapS = pocketGrain.wrapT = T.RepeatWrapping;
  pocketGrain.repeat.set(5, 5);
  const leather = new T.MeshStandardMaterial({
      map: pocketGrain,
      bumpMap: pocketGrain,
      bumpScale: 0.00022,
      roughness: 0.8,
      envMapIntensity: 0.16,
    }),
    liner = mat(0x12120d, 1);
  liner.side = T.DoubleSide;
  const netMat = new T.LineBasicMaterial({ color: 0xa69a7a, transparent: true, opacity: 0.38 });
  // Evaluated Blender meshes are synchronous data, shared by hardware and
  // software rendering. No loader flash, no replacement of the physics model.
  const authoredMaterials: Record<string, T.Material> = { wood, rubber, leather, trim, ebony };
  for (const data of TABLE_ASSET.meshes) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(data.position, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(data.normal, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(data.uv, 2));
    geometry.setIndex(data.index);
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, authoredMaterials[data.material]);
    mesh.name = data.name.startsWith('cushion-') ? 'cushion' : data.name;
    mesh.userData.authoredAsset = 'carrick-table.blend';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  for (const positions of TABLE_ASSET.nets) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    const strand = new T.Line(geometry, netMat);
    strand.name = 'pocket-net';
    root.add(strand);
  }
  POCKETS.forEach((p, index) => {
    // The liner starts at the slate, flush with its cutout, and stays below the cloth.
    const well = new T.Mesh(
      new T.CylinderGeometry(p.well, p.well * p.profile.linerRatio, p.profile.linerDepth, 96, 1, true),
      liner,
    );
    well.position.set(p.x - W / 2, -p.profile.linerDepth / 2, p.y - H / 2);
    well.name = 'pocket-liner-' + index;
    root.add(well);
    const dark = new T.Mesh(new T.CircleGeometry(p.well * 0.9, 72), new T.MeshBasicMaterial({ color: 0x030504 }));
    dark.name = 'pocket-bottom-' + index;
    dark.castShadow = true;
    dark.rotation.x = -Math.PI / 2;
    dark.position.set(p.x - W / 2, 0.003 - p.profile.linerDepth, p.y - H / 2);
    root.add(dark);
    const collector = new T.Group();
    collector.name = 'pocket-collector-' + index;
    collector.userData.pocket = index;
    root.add(collector);
    const direction = p.x > W / 2 ? -1 : 1,
      side = p.y > H / 2 ? 1 : -1;
    const steel = mat(0x918b7d, 0.34, 0.7);
    // Open runners beneath each net, sized to retain all fifteen reds without stacking.
    for (const lateral of [-1, 1]) {
      const points = [
        new T.Vector3(p.x - W / 2, -0.285, p.y - H / 2 + lateral * 0.032),
        new T.Vector3(p.x - W / 2 + direction * 0.065, -0.335, p.y - H / 2 + side * 0.05 + lateral * 0.032),
        new T.Vector3(p.x - W / 2 + direction * 0.85, -0.345, p.y - H / 2 + side * 0.05 + lateral * 0.032),
      ];
      const rail = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 16, 0.006, 8, false), steel);
      rail.name = 'collector-runner';
      collector.add(rail);
    }
    box(
      collector,
      0.81,
      0.012,
      0.068,
      p.x - W / 2 + direction * 0.445,
      -0.352,
      p.y - H / 2 + side * 0.05,
      mat(0x3d3529, 0.9),
    );
    box(collector, 0.014, 0.055, 0.082, p.x - W / 2 + direction * 0.86, -0.32, p.y - H / 2 + side * 0.05, steel);
    for (const along of [0.09, 0.43, 0.81])
      for (const lateral of [-1, 1])
        box(
          collector,
          0.009,
          0.065,
          0.009,
          p.x - W / 2 + direction * along,
          -0.305,
          p.y - H / 2 + side * 0.05 + lateral * 0.039,
          steel,
        );
  });
  const marking = new T.LineBasicMaterial({ color: 0xd6dac4, transparent: true, opacity: 0.36 });
  line(root, [new T.Vector3(BAULK - W / 2, 0.0015, -H / 2), new T.Vector3(BAULK - W / 2, 0.0015, H / 2)], marking);
  const arc: T.Vector3[] = [];
  for (let n = 0; n <= 80; n++) {
    const a = Math.PI / 2 + (n * Math.PI) / 80;
    arc.push(new T.Vector3(BAULK - W / 2 + Math.cos(a) * DR, 0.0015, Math.sin(a) * DR));
  }
  line(root, arc, marking);
  for (const p of Object.values(SPOTS)) {
    const m = new T.Mesh(
      new T.CircleGeometry(0.0027, 10),
      new T.MeshBasicMaterial({ color: 0xc7d0b2, transparent: true, opacity: 0.55 }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x - W / 2, 0.0015, p.y - H / 2);
    root.add(m);
  }
  const footHeight = 0.011;
  const capitalHeight = 0.181;
  const capitalTop = -TABLE.slateDepth - TABLE.clothDepth;
  const profile = [
    new T.Vector2(0.085, 0),
    new T.Vector2(0.088, 0.024),
    new T.Vector2(0.072, 0.046),
    new T.Vector2(0.052, 0.13),
    new T.Vector2(0.058, 0.2),
    new T.Vector2(0.08, 0.25),
    new T.Vector2(0.081, 0.285),
    new T.Vector2(0.054, 0.33),
    new T.Vector2(0.074, 0.39),
    new T.Vector2(0.092, 0.49),
    new T.Vector2(0.093, 0.512),
    new T.Vector2(0.081, 0.526),
    new T.Vector2(0.086, TABLE.bedHeight - footHeight + capitalTop - capitalHeight),
  ];
  for (const x of [-1.53, -0.53, 0.53, 1.53])
    for (const z of [-0.66, 0.66]) {
      const leg = new T.Mesh(new T.LatheGeometry(profile, 20), wood);
      leg.position.set(x, footHeight - TABLE.bedHeight, z);
      leg.name = 'table-leg';
      const capital = box(root, 0.204, capitalHeight, 0.208, x, capitalTop - capitalHeight / 2, z, wood);
      capital.name = 'table-capital';
      box(root, 0.205, 0.009, 0.209, x, -0.249, z, trim);
      if (z > 0) box(root, 0.142, 0.148, 1.32, x, -0.154, 0, ebony);
      leg.castShadow = true;
      root.add(leg);
      const foot = new T.Mesh(new T.CylinderGeometry(0.086, 0.084, footHeight, 20), trim);
      foot.position.set(x, footHeight / 2 - TABLE.bedHeight, z);
      foot.name = 'table-foot';
      root.add(foot);
    }
  for (const z of [-0.66, 0.66]) box(root, 3.31, 0.101, 0.135, 0, -0.1305, z, wood);
  box(root, W - 0.35, 0.075, 0.075, 0, -0.44, -0.66, ebony);
  box(root, W - 0.35, 0.075, 0.075, 0, -0.44, 0.66, ebony);
  label(root, 'C A R R I C K', 0.31, 0.037, '#c5b387', '#342329', 0.28, 0.046, H / 2 + 0.146, true);
}

export function buildCue() {
  const root = new T.Group();
  root.userData.dynamic = true;
  root.userData.kind = 'cue';
  const shaftMat = new T.MeshPhysicalMaterial({
    map: texture(cueCanvas()),
    roughness: 0.39,
    clearcoat: 0.5,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.4,
  });
  shaftMat.userData.softwareColor = '#cbb07a';
  shaftMat.map!.anisotropy = 8;
  const shaft = new T.Mesh(new T.CylinderGeometry(0.0048, 0.0147, 1.46, 48), shaftMat);
  shaft.name = 'ash-shaft';
  shaft.rotation.z = -Math.PI / 2;
  shaft.position.x = -0.741;
  root.add(shaft);
  // Axial profiles in mm, including the burnished edge of the leather.
  // The chalk dome ends at the same +5 mm contact used by shaftPosition.
  const turn = (name: string, profile: number[][], material: T.Material) => {
    const geometry = new T.LatheGeometry(
      profile.map(([x, r]) => new T.Vector2(r * 0.001, x * 0.001)),
      48,
    );
    const part = new T.Mesh(geometry, material);
    part.name = name;
    part.rotation.z = -Math.PI / 2;
    root.add(part);
    return part;
  };
  const brass = mat(0xd1aa65, 0.24, 0.69);
  brass.envMapIntensity = 1.15;
  turn(
    'brass-ferrule',
    [
      [-11.1, 4.7],
      [-10.8, 4.84],
      [0.74, 4.8],
      [1, 4.7],
    ],
    brass,
  );
  turn(
    'leather-tip',
    [
      [1, 4.7],
      [1.2, 4.75],
      [3.05, 4.69],
      [3.46, 4.4],
    ],
    mat(0x433c33, 0.63),
  );
  turn(
    'cue-chalk',
    [
      [3.26, 4.59],
      [3.58, 4.34],
      [3.98, 3.92],
      [4.42, 3.11],
      [4.77, 2.1],
      [4.94, 1.06],
      [5, 0],
    ],
    mat(0x799aaa, 0.96),
  );
  const bumper = new T.Mesh(new T.CylinderGeometry(0.0146, 0.0144, 0.006, 32), mat(0x141613, 0.8));
  bumper.rotation.z = -Math.PI / 2;
  bumper.position.x = -1.474;
  root.add(bumper);
  const extension = new T.Mesh(new T.CylinderGeometry(0.0147, 0.015, 0.47, 20), mat(0x262227, 0.48));
  extension.rotation.z = -Math.PI / 2;
  extension.position.x = -1.712;
  extension.name = 'cue-extension';
  extension.visible = false;
  root.add(extension);
  root.traverse((o) => {
    if (o instanceof T.Mesh) o.castShadow = true;
  });
  return root;
}

export function buildVenues(scene: T.Scene) {
  const masters = new T.Group(),
    club = new T.Group();
  scene.add(masters, club);
  masters.name = 'competition-venue';
  club.name = 'private-room';
  const floorY = -TABLE.bedHeight;
  const floor = (root: T.Group, m: T.Material) => {
    const f = box(root, 17.5, 0.02, 16.5, 0, floorY - 0.01, 0, m);
    f.name = 'venue-floor';
  };
  const surface = (kind: 'walnut' | 'carpet' | 'leather' | 'stone', roughness: number, repeat = 1) => {
    const map = texture(venueCanvas(kind));
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(repeat, repeat);
    map.anisotropy = 4;
    const material = new T.MeshStandardMaterial({
      map,
      roughness,
      bumpMap: map,
      bumpScale: kind === 'carpet' ? 0.0015 : 0.00045,
      envMapIntensity: 0.22,
    });
    material.userData.softwareColor = { walnut: '#584230', carpet: '#626860', leather: '#4f3a2b', stone: '#40413b' }[
      kind
    ];
    return material;
  };
  const carpet = surface('carpet', 0.98, 18),
    walnut = surface('walnut', 0.48),
    stone = surface('stone', 0.36),
    upholstery = surface('leather', 0.76, 2);
  walnut.userData.rounded = 0.006;
  stone.userData.rounded = 0.012;
  upholstery.userData.rounded = 0.034;
  carpet.color.setHex(0x719bb6);
  floor(masters, carpet);
  // The fitted rug and boards share one finished floor datum.
  const planks = surface('walnut', 0.68, 8);
  for (const sign of [-1, 1]) {
    box(club, 2.1, 0.02, 7.2, sign * 3.35, floorY - 0.01, 0, planks).name = 'venue-floor';
    box(club, 4.6, 0.02, 2.15, 0, floorY - 0.01, sign * 2.525, planks).name = 'venue-floor';
  }
  // Flush plank joints keep the private room floor from reading as one flat slab.
  const joints = new T.LineBasicMaterial({ color: 0x302a22, transparent: true, opacity: 0.35 });
  for (let row = 0; row < 24; row++) {
    const z = -3.6 + row * 0.3;
    for (const s of [-1, 1])
      line(
        club,
        [
          new T.Vector3(s * 4.4, floorY + 0.001, z),
          new T.Vector3(s * (Math.abs(z) < 1.45 ? 2.3 : 0), floorY + 0.001, z),
        ],
        joints,
      );
    for (let x = -4.4 + (row % 2) * 0.9; x < 4.4; x += 1.8)
      if (Math.abs(z + 0.15) > 1.6 || Math.abs(x) > 2.3)
        line(club, [new T.Vector3(x, floorY + 0.001, z), new T.Vector3(x, floorY + 0.001, z + 0.3)], joints);
  }
  const navy = mat(0x353e3d, 0.92),
    edge = mat(0x525b57, 0.7),
    metal = mat(0x48514f, 0.4, 0.65);
  buildArena(masters);
  const chair = (parent: T.Object3D, x: number, y: number, z: number, yaw: number) => {
    const g = new T.Group();
    g.name = 'player-chair';
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    parent.add(g);
    box(g, 0.52, 0.075, 0.47, 0, 0.395, 0, walnut);
    const seat = box(g, 0.48, 0.12, 0.43, 0, 0.475, 0.008, upholstery);
    seat.rotation.x = 0.018;
    const back = box(g, 0.5, 0.52, 0.115, 0, 0.755, -0.22, upholstery);
    back.rotation.x = -0.1;
    box(g, 0.42, 0.15, 0.075, 0, 0.632, -0.145, upholstery);
    for (const side of [-1, 1]) {
      for (const z of [-0.17, 0.18]) box(g, 0.035, 0.37, 0.035, side * 0.205, 0.19, z, walnut);
      box(g, 0.042, 0.19, 0.042, side * 0.267, 0.49, -0.12, metal);
      box(g, 0.066, 0.05, 0.47, side * 0.267, 0.608, 0, walnut);
    }
    const seam = new T.LineBasicMaterial({ color: 0xb19b7d, transparent: true, opacity: 0.32 });
    line(g, [new T.Vector3(-0.21, 0.505, 0.214), new T.Vector3(0.21, 0.505, 0.214)], seam);
    return g;
  };
  // Four continuous boards, with an entrance behind the player seats. The
  // boards' inner faces enclose every furnishing and leave a full cue envelope.
  const barrier = (w: number, d: number, x: number, z: number) => {
    const g = new T.Group();
    g.name = 'arena-barrier';
    g.userData.cutaway = { axis: w > d ? 'z' : 'x', sign: Math.sign(w > d ? z : x), bound: w > d ? 3.6 : 4.2 };
    masters.add(g);
    box(g, w, 0.72, d, x, -0.47, z, navy);
    box(g, w, 0.025, d + 0.015, x, -0.098, z, walnut);
    const horizontal = w > d,
      inner = horizontal ? -Math.sign(z) : -Math.sign(x),
      span = horizontal ? w : d;
    // Recessed fabric panels and narrow reveals on the table-facing surface.
    const panelMat = surface('carpet', 0.98, 2);
    panelMat.color.setHex(0x737d73);
    panelMat.userData.softwareColor = '#343e37';
    const count = Math.max(1, Math.round(span / 1.15)),
      part = span / count;
    for (let i = 0; i < count; i++) {
      const along = -span / 2 + part * (i + 0.5);
      box(
        g,
        horizontal ? part - 0.045 : 0.007,
        0.54,
        horizontal ? 0.007 : part - 0.045,
        x + (horizontal ? along : inner * (w / 2 + 0.004)),
        -0.47,
        z + (horizontal ? inner * (d / 2 + 0.004) : along),
        panelMat,
      );
    }
    box(
      g,
      horizontal ? w : 0.009,
      0.014,
      horizontal ? 0.009 : d,
      x + (horizontal ? 0 : inner * (w / 2 + 0.01)),
      -0.16,
      z + (horizontal ? inner * (d / 2 + 0.01) : 0),
      edge,
    );
    return g;
  };
  barrier(8.7, 0.08, 0, 3.7);
  barrier(0.08, 7.32, -4.31, 0);
  barrier(0.08, 7.32, 4.31, 0);
  barrier(3.7, 0.08, -2.5, -3.7);
  barrier(3.7, 0.08, 2.5, -3.7);
  label(masters, 'C A R R I C K', 1.55, 0.18, '#e5e4de', '#353e3d', -2.5, -0.45, -3.653);
  label(masters, 'C A R R I C K', 1.55, 0.18, '#e5e4de', '#353e3d', 2.5, -0.45, -3.653);
  // Players sit clear of the cueing envelope, each with a drinks table and cue rest.
  for (const side of [-1, 1]) {
    const rest = new T.Group();
    rest.name = 'player-rest-area';
    rest.position.set(side * 1.65, 0, -2.95);
    masters.add(rest);
    chair(rest, 0, floorY, 0, side * 0.13);
    box(rest, 0.43, 0.035, 0.43, side * 0.62, -0.27, 0, stone);
    box(rest, 0.055, 0.53, 0.055, side * 0.62, -0.56, 0, metal);
    box(rest, 0.32, 0.018, 0.32, side * 0.62, floorY + 0.009, 0, metal);
    box(rest, 0.3, 0.012, 0.23, side * 0.62, -0.246, 0, walnut);
    for (const offset of [-0.09, 0.09]) {
      const bottle = new T.Mesh(new T.CylinderGeometry(0.025, 0.027, 0.17, 12), mat(0x99aaad, 0.35));
      bottle.position.set(side * 0.62 + offset, -0.155, 0);
      rest.add(bottle);
      const cap = new T.Mesh(new T.CylinderGeometry(0.015, 0.016, 0.024, 12), mat(0xc3c3b9, 0.5));
      cap.position.set(side * 0.62 + offset, -0.058, 0);
      rest.add(cap);
    }
    const cue = new T.Mesh(new T.CylinderGeometry(0.005, 0.012, 1.45, 10), mat(0xc7ac78, 0.5));
    cue.position.set(-side * 0.44, -0.07, -0.08);
    cue.rotation.z = side * 0.07;
    rest.add(cue);
  }
  const screens: T.Mesh[] = [];
  const scoringMachine = (root: T.Object3D, x: number, z: number, yaw: number) => {
    const g = new T.Group();
    g.name = 'scoring-machine';
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    root.add(g);
    box(g, 0.67, 0.035, 0.48, 0, -0.8, 0, metal);
    box(g, 0.085, 0.88, 0.075, 0, -0.36, -0.07, metal);
    const housing = mat(0x171b1d, 0.42);
    housing.userData.rounded = 0.016;
    box(g, 1.1, 0.57, 0.1, 0, 0.2, 0, housing);
    box(g, 0.86, 0.39, 0.045, 0, 0.2, -0.067, housing);
    for (let i = 0; i < 9; i++) box(g, 0.004, 0.13, 0.003, -0.12 + i * 0.03, 0.2, -0.091, metal);
    box(g, 0.018, 0.004, 0.004, 0.48, -0.061, 0.054, new T.MeshBasicMaterial({ color: 0x859a79 }));
    const screen = label(g, 'CARRICK', 1.02, 0.49, '#ebece4', '#121b20', 0, 0.2, 0.056);
    screen.name = 'live-score-display';
    screens.push(screen);
    box(g, 0.43, 0.035, 0.25, 0, -0.24, 0.12, mat(0x252b2e, 0.5));
  };
  scoringMachine(masters, -3.2, -2.9, 0.22);
  scoringMachine(masters, 3.2, -2.9, -0.22);
  const leather = surface('leather', 0.49, 2);
  leather.color.setHex(0xa0ffed);
  leather.userData.rounded = 0.046;
  const rearWall = new T.Group();
  rearWall.name = 'room-rear-wall';
  rearWall.userData.cutaway = { axis: 'z', sign: -1, bound: 3.5 };
  club.add(rearWall);
  box(rearWall, 8.8, 3.05, 0.12, 0, 0.69, -3.54, mat(0x686861, 0.95));
  for (let i = -19; i <= 19; i++) box(rearWall, 0.045, 2.9, 0.03, i * 0.2, 0.66, -3.465, walnut);
  const rug = box(club, 4.6, 0.008, 2.9, 0, floorY - 0.004, 0, surface('carpet', 1, 7));
  rug.name = 'venue-rug';
  rug.receiveShadow = true;
  const rugEdge = new T.LineBasicMaterial({ color: 0xaaa18a, transparent: true, opacity: 0.4 });
  line(
    club,
    [
      [-2.22, -1.37],
      [2.22, -1.37],
      [2.22, 1.37],
      [-2.22, 1.37],
      [-2.22, -1.37],
    ].map(([x, z]) => new T.Vector3(x, floorY + 0.001, z)),
    rugEdge,
  );
  // Three-seat leather sofa: recessed seats, arms, piping and low brass feet.
  const sofa = new T.Group();
  sofa.name = 'room-sofa';
  sofa.position.set(-1.46, 0, -2.85);
  club.add(sofa);
  box(sofa, 1.92, 0.19, 0.63, 0, -0.59, 0, leather);
  box(sofa, 1.94, 0.47, 0.16, 0, -0.27, -0.28, leather);
  for (const side of [-1, 1]) {
    box(sofa, 0.17, 0.3, 0.68, side * 0.94, -0.38, 0.005, leather);
    for (const z of [-0.2, 0.21]) box(sofa, 0.04, 0.144, 0.04, side * 0.79, -0.757, z, mat(0x8a7650, 0.4, 0.5));
  }
  for (let n = -1; n <= 1; n++) {
    const seat = box(sofa, 0.55, 0.13, 0.48, n * 0.565, -0.43, 0.035, leather);
    seat.rotation.x = 0.025;
    const cushion = box(sofa, 0.55, 0.3, 0.13, n * 0.565, -0.23, -0.165, leather);
    cushion.rotation.x = -0.09;
    const stitching = new T.LineBasicMaterial({ color: 0x8c7560, transparent: true, opacity: 0.24 });
    line(
      sofa,
      [new T.Vector3(n * 0.565 - 0.255, -0.369, 0.264), new T.Vector3(n * 0.565 + 0.255, -0.369, 0.264)],
      stitching,
    );
  }
  // Small side table and a cue case beside the seating.
  const sideTable = stone;
  box(club, 0.4, 0.036, 0.43, -2.77, -0.37, -2.74, sideTable);
  box(club, 0.07, 0.441, 0.07, -2.77, -0.6085, -2.74, sideTable);
  box(club, 0.24, 0.043, 0.16, -2.77, -0.327, -2.74, mat(0x1c2827, 0.8));
  const cabinet = new T.Group();
  cabinet.name = 'display-cabinet';
  cabinet.position.set(1.65, 0, -3.23);
  club.add(cabinet);
  const brass = mat(0x8b7850, 0.4, 0.6),
    cabinetWood = walnut;
  box(cabinet, 1.45, 0.144, 0.39, 0, -0.757, 0, cabinetWood);
  box(cabinet, 1.45, 0.07, 0.39, 0, 0.86, 0, cabinetWood);
  for (const x of [-0.7, 0.7]) box(cabinet, 0.05, 1.58, 0.39, x, 0.045, 0, cabinetWood);
  box(cabinet, 1.37, 1.55, 0.04, 0, 0.06, -0.18, mat(0x30352e, 0.94));
  for (const y of [-0.25, 0.27, 0.77]) {
    box(cabinet, 1.37, 0.014, 0.34, 0, y, 0, brass);
    box(cabinet, 1.27, 0.008, 0.012, 0, y - 0.012, 0.13, new T.MeshBasicMaterial({ color: 0xd6bd89 }));
  }
  for (const x of [-0.69, 0, 0.69]) box(cabinet, 0.012, 1.57, 0.012, x, 0.04, 0.202, brass);
  const glass = new T.MeshPhysicalMaterial({
    color: 0xa7b5b0,
    roughness: 0.1,
    metalness: 0.05,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
  });
  const door = box(cabinet, 1.35, 1.5, 0.003, 0, 0.055, 0.198, glass);
  door.userData.glass = true;
  door.castShadow = false;
  for (const x of [-0.35, 0.35]) {
    box(cabinet, 0.19, 0.036, 0.15, x, 0.301, 0, mat(0x151815, 0.6));
    const cup = new T.Mesh(
      new T.LatheGeometry(
        [
          new T.Vector2(0.055, 0),
          new T.Vector2(0.028, 0.04),
          new T.Vector2(0.018, 0.1),
          new T.Vector2(0.085, 0.17),
          new T.Vector2(0.09, 0.22),
        ],
        20,
      ),
      brass,
    );
    cup.position.set(x, 0.32, 0);
    cabinet.add(cup);
    const handles = new T.Mesh(new T.TorusGeometry(0.06, 0.008, 8, 20), brass);
    handles.position.set(x, 0.47, 0);
    handles.scale.x = 1.7;
    cabinet.add(handles);
  }
  for (const [i, color] of [0x51413a, 0x394131, 0x2e4551, 0x7c5841, 0x69413a, 0x365249, 0x3c3941].entries()) {
    const x = -0.573 + i * 0.072,
      h = 0.215 + ((i * 3) % 4) * 0.024;
    box(cabinet, 0.07, h, 0.193, x, -0.242 + h / 2, 0.023, mat(color, 0.8));
    for (const dy of [0.04, 0.07]) box(cabinet, 0.057, 0.006, 0.003, x, -0.242 + dy, 0.121, brass);
  }
  for (const z of [-0.055, 0.076]) {
    box(cabinet, 0.97, 0.08, 0.113, 0, -0.64, z, mat(0x262426, 0.6));
    for (const x of [-0.36, 0.36]) box(cabinet, 0.02, 0.08, 0.014, x, -0.64, z + 0.052, brass);
  }
  label(cabinet, 'C A R R I C K', 0.65, 0.085, '#b4a079', '#2d241d', 0, 0.862, 0.201);
  // Warm cabinet illumination stays subordinate to neutral table lighting.
  const warm = new T.PointLight(0xe8be83, 1.0, 3, 2);
  warm.position.set(1.65, 0.9, -2.91);
  club.add(warm);
  for (const x of [-2.65, 2.65]) {
    box(rearWall, 0.085, 0.62, 0.04, x, 0.65, -3.433, brass);
    box(rearWall, 0.032, 0.48, 0.018, x, 0.65, -3.405, new T.MeshBasicMaterial({ color: 0xd9c29a }));
    const glow = new T.PointLight(0xffd8a5, 0.32, 1.4, 2);
    glow.position.set(x, 0.75, -3.3);
    rearWall.add(glow);
  }
  const plaster = mat(0xaaa79a, 0.95),
    skirting = mat(0x564537, 0.7);
  for (const side of [-1, 1]) {
    const wall = new T.Group();
    wall.name = side < 0 ? 'room-left-wall' : 'room-right-wall';
    wall.userData.cutaway = { axis: 'x', sign: side, bound: 4.35 };
    club.add(wall);
    loungeBay(wall, side, walnut, brass);
  }
  const front = new T.Group();
  front.name = 'room-door-wall';
  front.userData.cutaway = { axis: 'z', sign: 1, bound: 3.5 };
  club.add(front);
  box(front, 5.5, 3.05, 0.12, -1.65, 0.69, 3.54, plaster);
  box(front, 2.2, 3.05, 0.12, 3.3, 0.69, 3.54, plaster);
  box(front, 1.1, 0.9, 0.12, 1.65, 1.77, 3.54, plaster);
  const roomDoor = box(front, 1.03, 2.11, 0.055, 1.65, 0.225, 3.52, walnut);
  roomDoor.name = 'room-door';
  for (const x of [1.1, 2.2]) box(front, 0.055, 2.2, 0.18, x, 0.27, 3.5, skirting);
  box(front, 1.15, 0.055, 0.18, 1.65, 1.37, 3.5, skirting);
  box(front, 0.14, 0.025, 0.04, 2.0, 0.14, 3.475, brass);
  box(front, 5.45, 0.14, 0.035, -1.65, -0.75, 3.455, skirting);
  box(front, 2.15, 0.14, 0.035, 3.3, -0.75, 3.455, skirting);
  loungeDetails(club, rearWall, front, walnut, brass);
  const roof = new T.Group();
  roof.name = 'room-ceiling';
  roof.userData.roof = 2.12;
  club.add(roof);
  box(roof, 8.8, 0.1, 7.2, 0, 2.24, 0, mat(0xc1beb2, 0.95));
  for (const side of [-1, 1]) {
    box(roof, 8.6, 0.12, 0.14, 0, 2.13, side * 3.3, skirting);
    box(roof, 0.14, 0.12, 6.6, side * 4.15, 2.13, 0, skirting);
  }
  const lighting = (parent: T.Object3D, height: number) => {
    const rig = new T.Group();
    rig.name = 'table-light-rig';
    rig.userData.roof = height - 0.05;
    parent.add(rig);
    box(rig, 3.0, 0.09, 1.02, 0, height, 0, mat(0x303434, 0.5));
    for (const x of [-0.97, 0, 0.97]) {
      const panel = box(rig, 0.89, 0.009, 0.87, x, height - 0.05, 0, new T.MeshBasicMaterial({ color: 0xe4e2d4 }));
      panel.name = 'diffused-table-light';
    }
    for (const x of [-1.15, 1.15])
      box(
        rig,
        0.012,
        parent === club ? 0.265 : 0.405,
        0.012,
        x,
        height + (parent === club ? 0.1775 : 0.2475),
        0,
        brass,
      );
  };
  lighting(masters, 2.65);
  lighting(club, 1.88);
  scoringMachine(club, 3.78, -2.85, -0.22);
  // Compact wall-mounted cue rack on the opposite side of the display cabinet.
  for (const y of [-0.6, 0.62]) box(rearWall, 0.85, 0.05, 0.14, -3.32, y, -3.36, walnut);
  for (let n = 0; n < 4; n++) {
    const stick = new T.Mesh(new T.CylinderGeometry(0.005, 0.012, 1.45, 10), mat(0xc1a572, 0.5));
    stick.position.set(-3.62 + n * 0.2, 0.07, -3.29);
    rearWall.add(stick);
  }
  const cutaways: T.Object3D[] = [];
  for (const root of [masters, club])
    root.traverse((o) => {
      if (o.userData.cutaway || o.userData.roof !== undefined || o.userData.roofSector) cutaways.push(o);
    });
  return { masters, club, screens, cutaways };
}

export function updateVenue(
  venues: ReturnType<typeof buildVenues>,
  camera: T.PerspectiveCamera,
  game: { scores: number[]; break: number; turn: number; frame: number },
  venue: string,
  score = scoreboard(game, false),
) {
  for (const o of venues.cutaways) {
    if (o.userData.roof !== undefined) o.visible = camera.position.y < o.userData.roof;
    const sector = o.userData.roofSector;
    if (sector)
      o.visible = camera.position.y < 2.2 || camera.position.x * sector.x + camera.position.z * sector.z < -0.05;
    const cut = o.userData.cutaway;
    if (cut)
      o.visible = !(
        camera.position[cut.axis as 'x' | 'z'] * cut.sign > cut.bound ||
        (camera.position.y > 2.2 && camera.position[cut.axis as 'x' | 'z'] * cut.sign > 0)
      );
  }
  const key = [...score.names, ...score.points, score.event, score.frames, score.run, game.turn].join('/');
  for (const screen of venues.screens) {
    if (screen.userData.scoreKey === key) continue;
    screen.userData.scoreKey = key;
    const material = screen.material as T.MeshBasicMaterial,
      canvas = material.map!.image as HTMLCanvasElement;
    canvas.width = 768;
    canvas.height = 360;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#131a1e';
    c.fillRect(0, 0, 768, 360);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#b7bfbb';
    c.font = '24px Arial';
    c.fillText(score.event, 384, 48);
    c.font = 'bold 27px Arial, sans-serif';
    c.fillText(score.names[0], 185, 114, 330);
    c.fillText(score.names[1], 583, 114, 330);
    c.fillStyle = '#f0efe7';
    c.font = 'bold 112px Arial';
    c.fillText(String(score.points[0]), 185, 210);
    c.fillText(String(score.points[1]), 583, 210);
    c.fillStyle = '#b6a778';
    c.fillRect(game.turn === 0 ? 80 : 478, 276, 210, 5);
    c.font = '24px Arial';
    c.fillText(score.frames, 384, 210);
    c.fillText(score.run, 384, 325);
    material.map!.needsUpdate = true;
  }
  venues.masters.visible = venue === 'masters';
  venues.club.visible = venue === 'club';
  return key;
}

export function studioEnvironment(gl: T.WebGLRenderer) {
  const room = new T.Scene();
  room.background = new T.Color(0x090b0d);
  for (const x of [-1.1, 0, 1.1]) {
    const panel = new T.Mesh(new T.PlaneGeometry(0.82, 0.48), new T.MeshBasicMaterial({ color: 0xffffff }));
    panel.position.set(x, 2.8, 0);
    panel.rotation.x = Math.PI / 2;
    room.add(panel);
  }
  const pmrem = new T.PMREMGenerator(gl),
    target = pmrem.fromScene(room, 0.018);
  pmrem.dispose();
  room.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.geometry.dispose();
      (o.material as T.Material).dispose();
    }
  });
  return target;
}
