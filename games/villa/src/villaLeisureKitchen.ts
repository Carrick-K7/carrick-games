import * as THREE from 'three';
import { GRILL_REACH, GRILL_SECONDS, leisureDish, type LeisureFood, type VillaLeisureState } from './villaLeisure.js';
import { LeisureCraft, ease, mix, speckledFish, turn } from './villaLeisureCraft.js';
import { clothY, picnicModel } from './villaLeisurePicnic.js';
import { teaGrip } from './villaTeaGrip.js';

// The terrace cart is preserved. Its steel bars are 9 mm in radius with
// axes at .909 above the terrace. The burner tents sit 19.6 cm lower.
const grate = .918, at = -GRILL_REACH;
const plateBase = .022;
const rise = { bread: .041, fruit: .02, fish: .044, vegetables: .036, meals: .041 };

function fruitSlice(b: LeisureCraft, x: number, z: number, radius: number, orange: boolean) {
  b.rod([x, -.018, z], [x, .018, z], radius, orange ? 0xefa735 : 0x839146, radius, 18);
  const juice = orange ? 0xffb226 : 0xe9d072;
  for (const side of [-1, 1]) {
    const h = side * .019;
    b.ring([x, h, z], radius * .92, .004, 0xffebb8);
    b.rod([x, h - .001, z], [x, h + .001, z], radius * .855, juice, radius * .855, 18);
    for (let i = 0; i < 8; i++) {
      const a = i * turn / 8;
      b.rod([x, h, z], [x + Math.cos(a) * radius * .9, h, z + Math.sin(a) * radius * .9], .0018, 0xffe29a, .0015, 5);
    }
  }
}

function kebab(b: LeisureCraft, z: number) {
  b.rod([-.17, 0, z], [.17, 0, z], .0045, 0xa0592a, .0025);
  for (const sign of [-1, 1]) {
    const x = sign * .111;
    b.oval([x, 0, z], [.029, .035, .035], 0xa32814, undefined, 0xfa663e);
    b.oval([x, .031, z], [.014, .006, .019], 0x52672e);
    b.rod([sign * .043, 0, z], [sign * .079, 0, z], .036, 0x5c8631, .035, 12);
    for (const p of [.041, .079]) b.rod([sign * p, 0, z], [sign * (p + .003), 0, z], .031, 0xc2d27c, .031, 12);
  }
  b.oval([0, 0, z], [.039, .034, .037], 0xde8725, undefined, 0xffcd56);
  for (const y of [-.027, .027]) b.rod([-.026, y, z], [.026, y, z], .008, 0xefaa36);
}

// One band per 110 mm steel bar, in the same coordinates as grillCart.
// V controls the contact time of the two faces independently. This keeps
// the uncooked top pale and brings out the first face's marks on the flip.
function grillMarks() {
  const w = 64, h = 32, pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = 4 * (x + y * w);
    const d = Math.abs((x + .5) / w - .5) * .11;
    const toast = ease((.012 - d) / .008) * y / (h - 1);
    pixels[k] = 255 - 179 * toast;
    pixels[k + 1] = 255 - 209 * toast;
    pixels[k + 2] = 255 - 222 * toast;
    pixels[k + 3] = 255;
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.wrapS = THREE.RepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function servings(host: THREE.Group, stock: THREE.MeshStandardMaterial, key: LeisureFood) {
  const b = new LeisureCraft(host, 'leisure-' + key, stock);
  if (key === 'fish') {
    speckledFish(b);
  } else if (key === 'fruit') {
    for (const side of [-1, 1]) {
      fruitSlice(b, side * .124, .016, .059, false);
      fruitSlice(b, 0, side * .069, .066, true);
    }
  } else {
    if (key === 'vegetables' || key === 'meals') {
      for (const z of key === 'meals' ? [.05] : [-.047, .047]) kebab(b, z);
    }
    if (key === 'bread' || key === 'meals') {
      for (const z of key === 'meals' ? [-.05] : [-.051, .051]) {
        b.oval([0, 0, z], [.174, .041, .05], 0x9f5928, undefined, 0xfad795, 18);
        for (let i = -2; i <= 2; i++) {
          const h = .04 - .0025 * i * i;
          b.oval([.051 * i, h, z], [.009, .004, .024], 0xb46a3a, [0, -.46, 0], 0xffe69d, 8);
        }
      }
    }
  }
  const serving = b.finish();
  const g = (serving.children[0] as THREE.Mesh).geometry;
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const down = key === 'fish' ? p.getZ(i) : -p.getY(i);
    uv.setXY(i, .5 + p.getX(i) / .11, ease(.5 + down / rise[key]));
  }
  return serving;
}

function platter(host: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const plate = new LeisureCraft(host, 'leisure-serving-plate', stock);
  plate.turned([0, 0, 0], [[0, .004], [.151, .004], [.199, .019], [.228, .037], [.229, .042],
    [.217, .043], [.192, .032], [.159, .022], [0, plateBase]], 0xa4bdb2, 0xfff5df, 40);
  for (const radius of [.221, .209]) plate.ring([0, radius > .22 ? .043 : .039, 0], radius, .002, 0x276659, undefined, 36);
  for (const x of [-.043, .051]) {
    for (let i = 0; i < 3; i++) {
      plate.oval([x + i * .019, .033, -.139 - .007 * i], [.024, .006, .01],
        0x457437, [.15, .5 + .76 * i, -.028], 0x7c9a44);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * .049, z = .141;
    plate.oval([x, .034, z], [.045, .012, .022], 0xf4b331, [0, .31 * side, .1], 0xffde71);
    for (let i = -1; i <= 1; i++) plate.rod([x, .045, z - .012],
      [x + i * .021, .044, z + .012], .0016, 0xffeda6, .0014, 5);
  }
  const holder = plate.finish();
  const shade = new THREE.CircleGeometry(1, 32);
  const rgb: number[] = [];
  for (let i = 0; i < shade.getAttribute('position').count; i++) rgb.push(.20, .114, .047, i === 0 ? .76 : 0);
  shade.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 4));
  const contact = new THREE.Mesh(shade, new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, vertexColors: true,
  }));
  contact.name = 'leisure-food-contact';
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = plateBase + .002;
  holder.add(contact);
  return { holder, contact };
}

function fireBox(host: THREE.Group) {
  const stock = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x862107 });
  const b = new LeisureCraft(host, 'leisure-burners', stock);
  // A row of tapered jets rises on either side of each existing burner
  // tent. The brass bars sit well above their tips.
  for (const x of [-.498, -.166, .166, .498]) {
    for (const side of [-1, 1]) for (let i = -5; i <= 5; i++) {
      const jet = x + side * .064, z = at + .044 * i;
      const sway = Math.sin(x * 27 + i * 2.33 + side);
      const h = .105 + .032 * sway;
      const profile = [[.005, 0], [.019, .023], [.012, .058], [.001, h]];
      const flame = new THREE.LatheGeometry(profile.map(v => new THREE.Vector2(...v)), 6);
      b.shape(flame, [jet, .663, z], 0x6f699f, [.12 * sway, 0, .21 * side], 0xffae25);
    }
  }
  const glow = b.finish();
  // One soft particle batch for the wisps of cooking steam.
  const d = 24, rgba = new Uint8Array(d * d * 4);
  rgba.fill(255);
  for (let i = 0; i < rgba.length / 4; i++) {
    const a = 1 - Math.hypot((i % d + .5) / d - .5, (Math.floor(i / d) + .5) / d - .5) * 2;
    rgba[4 * i + 3] = Math.max(0, a) ** 2 * 181;
  }
  const map = new THREE.DataTexture(rgba, d, d);
  map.needsUpdate = true;
  const g = new THREE.BufferGeometry(), p = new THREE.BufferAttribute(new Float32Array(16 * 3), 3);
  p.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', p);
  const wisps = new THREE.Points(g, new THREE.PointsMaterial({
    map, color: 0xffefd4, size: .135, transparent: true, depthWrite: false, opacity: .36,
  }));
  wisps.name = 'leisure-steam';
  host.add(wisps);
  return (s: VillaLeisureState, hot: boolean) => {
    glow.visible = wisps.visible = hot;
    if (!hot) return;
    stock.emissiveIntensity = .94 + .46 * Math.sin(s.clock * 8);
    glow.scale.y = 1 + .016 * Math.sin(s.clock * 11);
    for (let i = 0; i < p.count; i++) {
      const f = (i * .618 + s.clock * .72) % 1;
      p.setXYZ(i, .126 * Math.cos(i * 1.91) + .073 * Math.sin(s.clock * 2 + f * 3),
        1.012 + .31 * f, at + .053 * Math.sin(i * 2.84) - .086 * f);
    }
    p.needsUpdate = true;
    g.computeBoundingSphere();
  };
}

function cutlery(host: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const fork = new LeisureCraft(host, 'leisure-picnic-fork', stock);
  const steel = 0xc6d3ce;
  fork.rod([0, 0, 0], [.072, 0, .131], .005, steel);
  fork.rod([.068, 0, .122], [.148, 0, .27], .011, 0x86522f, .014);
  for (let i = -1; i <= 1; i++) fork.rod([.008 * i, 0, 0], [-.037 + .011 * i, .012, -.048], .003, steel, .0017, 5);
  const turning = new LeisureCraft(host, 'leisure-grill-tongs', stock);
  for (const sign of [-1, 1]) {
    turning.tube([[.012, .012, sign * .045], [.063, .033, sign * .06],
      [.161, .051, sign * .064 + .092], [.34, .072, sign * .021 + .32]], .008, steel);
    turning.oval([.033, 0, sign * .045], [.048, .023, .006], steel);
    turning.rod([.22, .057, sign * .046 + .17], [.338, .074, sign * .021 + .32], .017, 0x86492b);
  }
  return { tongs: turning.finish(), fork: fork.finish() };
}

export function kitchenModel(host: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const dishes = new THREE.Group();
  host.add(dishes);
  const cook = stock.clone(), { holder: plate, contact } = platter(host, stock), { fork, tongs } = cutlery(host, stock);
  const marks = cook.map = grillMarks();
  const hand = teaGrip();
  hand.name = 'leisure-plate-hand';
  hand.rotation.x = -.72;
  hand.scale.x = -1;
  host.add(hand);
  const linen = new THREE.Group();
  host.add(linen);
  const portions: Partial<Record<LeisureFood, THREE.Group>> = {};
  let food: THREE.Group | undefined;
  const glow = fireBox(host);
  const crust = new THREE.Color(0xbb683b), cream = new THREE.Color(0xffffff);
  const crumb = new THREE.Mesh(new THREE.SphereGeometry(.021, 9, 6), new THREE.MeshStandardMaterial());
  crumb.name = 'leisure-morsel';
  fork.add(crumb);
  crumb.position.set(-.027, .012, -.035);
  return (s: VillaLeisureState) => {
    const key = leisureDish(s, s.food ?? 'bread'), grill = s.spot!.kind === 'grill', phase = s.phase;
    if (food) food.visible = false;
    food = portions[key] ??= servings(dishes, cook, key);
    food.visible = true;
    contact.scale.set(.177, key === 'fish' ? .086 : .126, 1);
    contact.material.opacity = 1;
    const y = rise[key], rest = key === 'fish' ? Math.PI / 2 : 0;
    linen.visible = !grill;
    glow(s, grill && (phase === 'first' || phase === 'second') && s.clock > .71);
    fork.visible = false;
    tongs.visible = false;
    hand.visible = grill;
    if (!grill) {
      if (!linen.children.length) picnicModel(linen, stock);
      const top = clothY(0, -.825) + .004;
      plate.position.set(0, top, -.825);
      const bite = phase === 'taste';
      const eating = phase === 'eaten' ? 1 : bite ? ease(s.age / .55) : 0;
      const size = 1 - .32 * eating;
      dishes.scale.setScalar(size);
      dishes.rotation.x = rest;
      dishes.position.set(0, top + plateBase + y * size, -.825);
      cook.color.copy(cream).lerp(crust, s.food === 'meals' ? .71 : 0);
      marks.offset.y = s.food === 'meals' ? 1 : 0;
      marks.repeat.y = 0;
      const u = bite ? ease(s.age / 1.03) : 0;
      const take = bite ? ease(s.age / .26) : 0;
      fork.visible = !bite || u < 1;
      fork.position.set(mix(.251, .112, take) - .081 * u, top + .043 + .105 * take + .748 * u,
        mix(-.849, -.796, take) + .676 * u);
      crumb.visible = bite && take > .56;
      crumb.material.color.setHex(key === 'fruit' ? 0xf4bc4c : key === 'vegetables' ? 0x7cac50 : 0xc57e35);
      return;
    }
    dishes.scale.setScalar(1);
    const first = phase === 'first', second = phase === 'second', serving = phase === 'served';
    // Slide the plate away only after the old hinged lid has cleared the
    // path. On the return trip it meets the lifted fish above the rim.
    const place = first ? ease(Math.min(s.age, s.clock - .72) / .48) : second || serving ? 1 : 0;
    const flip = first || phase === 'menu' ? 0 : second ? ease(s.age / .61) : 1;
    const off = serving ? ease(s.age / .57) : 0;
    const overGrate = place * (1 - off);
    const turn = Math.sin(flip * Math.PI), transfer = Math.sin(overGrate * Math.PI);
    const ready = first ? .45 * ease(s.age / GRILL_SECONDS) :
      second ? .45 + .55 * ease(s.age / GRILL_SECONDS) : serving ? 1 : 0;
    cook.color.copy(cream).lerp(crust, ready * .71);
    const lower = first ? ease((s.age - .55) / (GRILL_SECONDS - .55)) : second || serving ? 1 : 0;
    const upper = second ? ease((s.age - .61) / (GRILL_SECONDS - .61)) : serving ? 1 : 0;
    marks.offset.y = upper;
    marks.repeat.y = lower - upper;
    // The hood's leading lip swings up through the usual serving position.
    // Hold the plate outside the cart until that lip has swung behind it.
    const inHand = mix(-.368, -.69, ease((s.clock - .46) / .245));
    const tray = ease((overGrate - .12) / .82);
    plate.position.set(1.052 * tray, mix(1.155, .889, tray), mix(inHand, at, tray));
    contact.material.opacity = 1 - ease(overGrate / .39);
    const release = ease(tray / .82);
    hand.position.copy(plate.position);
    hand.position.x -= .18 + .81 * release;
    hand.position.y -= .017 + .163 * release;
    hand.position.z += .041 + .42 * release;
    hand.visible = release < 1;
    dishes.position.set(0, y + mix(1.155 + plateBase, grate + .002, overGrate) +
      .186 * turn + .207 * transfer, mix(inHand, at, overGrate));
    dishes.rotation.x = rest + flip * Math.PI;
    tongs.visible = second && s.age < .81 || first && place > .035 && place < .997 ||
      serving && off < .97;
    if (tongs.visible) {
      tongs.position.copy(dishes.position);
      tongs.position.x += .124 + .24 * ease((s.age - .6) / .21) * Number(second);
      tongs.rotation.x = .14 * turn;
    }
  };
}
