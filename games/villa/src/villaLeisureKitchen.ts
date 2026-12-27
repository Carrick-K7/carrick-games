import * as THREE from 'three';
import { GRILL_REACH, GRILL_SECONDS, leisureDish, type LeisureFood, type VillaLeisureState } from './villaLeisure.js';
import { LeisureCraft, ease, mix, speckledFish, turn } from './villaLeisureCraft.js';
import { clothY, picnicModel } from './villaLeisurePicnic.js';
import { teaGrip } from './villaTeaGrip.js';

// The terrace cart's steel bars are 9 mm in radius with
// axes at .909 above the terrace. The burner tents sit 19.6 cm lower.
const grate = .918, at = -GRILL_REACH;
const plateBase = .022;
const rise = { bread: .041, fruit: .02, fish: .044, vegetables: .036, meals: .041 };

/** A scored bâtard, baked with the belly against the board. The cuts
 * open in the crust itself, so they turn with the bread and take grill marks. */
function roll(b: LeisureCraft, z: number) {
  const g = new THREE.SphereGeometry(1,18,40).rotateZ(-Math.PI/2);
  const p = g.getAttribute('position'), rgb = new Float32Array(p.count*3);
  const crust = new THREE.Color(0xb56128), toast = new THREE.Color(0xeb9f4a);
  const crumb = new THREE.Color(0xffe5aa), tone = new THREE.Color();
  for(let i=0;i<p.count;i++){
    const u=p.getX(i), v=p.getY(i), w=p.getZ(i);
    const x=.174*u, flank=1+.27*u*u, dz=.0465*flank*w;
    const t=(x-.43*dz)/.051;
    const cut = Math.abs(t)<2.5 ? ease(1-Math.abs(t-Math.round(t))*4.7)*ease((v-.26)*2.2) : 0;
    const y=Math.max(-.041,.044*v*flank-.003)-.007*cut;
    p.setXYZ(i,x,y,dz);
    tone.copy(crust).lerp(toast,.24+.57*ease(v+.18)+.09*Math.cos(5*u+11*w));
    tone.lerp(crumb,cut).toArray(rgb,3*i);
  }
  g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
  g.computeVertexNormals();
  b.shape(g,[0,0,z],0xffffff);
}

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
        roll(b,z);
      }
    }
  }
  const serving = b.finish();
  const g = (serving.children[0] as THREE.Mesh).geometry;
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const down = key === 'fish' ? p.getZ(i) : -p.getY(i);
    uv.setXY(i, .5 + (p.getX(i)+.0013*Math.sin(p.getZ(i)*173+p.getY(i)*37))/.11, ease(.5 + down / rise[key]));
  }
  return serving;
}

function platter(host: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const plate = new LeisureCraft(host, 'leisure-serving-plate', stock);
  plate.turned([0, 0, 0], [[0,.004],[.119,.004],[.121,-.006],[.129,-.006],[.132,.004],[.151,.004], [.199, .019], [.228, .037], [.229, .042],
    [.217, .043], [.192, .032], [.159, .022], [0, plateBase]], 0xa4bdb2, 0xfff5df, 40);
  for (const radius of [.221, .209]) plate.ring([0, radius > .22 ? .043 : .039, 0], radius, .002, 0x276659, undefined, 36);
  plate.ring([0,.043,0],.216,.0013,0xc49754,undefined,48);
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
  const stock = new THREE.MeshStandardMaterial({
    vertexColors:true, emissive:0x221409, transparent:true, depthWrite:false, roughness:.97,
  });
  const b = new LeisureCraft(host, 'leisure-burners', stock);
  // Short, blue gas cones with intermittent amber tips. Each rim starts
  // at a burner rail. The exposed flame flexes independently above it.
  const base=.661;
  let jets=0;
  const cold=new THREE.Color(0x4174ec), core=new THREE.Color(0x94dcff);
  const honey=new THREE.Color(0xffaf34), tip=new THREE.Color(0xff6825);
  for (const x of [-.498,-.166,.166,.498]) {
    for (const side of [-1,1]) for(let i=-5; i<=5; i++){
      jets++;
      const jet=x+side*.064, z=at+.044*i;
      const offset=x*27+i*2.33+side, h=.098+.035*Math.sin(offset);
      const profile=[[.008,0],[.014,.015],[.011,h*.37],[.006,h*.72],[.0005,h]];
      const flame=new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),7);
      const pos=flame.getAttribute('position'), colour=[];
      const gold=core.clone().lerp(honey,.85+.1*Math.cos(offset));
      const bands=[cold,core,gold,honey,tip];
      for(let k=0;k<pos.count;k++){
        const r=k%5, f=pos.getY(k)/h;
        pos.setX(k,pos.getX(k)+side*(.014*f+.006*Math.sin(f*4)*f));
        pos.setZ(k,pos.getZ(k)+Math.sin(offset)*.018*f*f);
        colour.push(...bands[r].toArray(),[.84,.91,.82,.63,.12][r]);
      }
      flame.setAttribute('color',new THREE.Float32BufferAttribute(colour,4));
      flame.computeVertexNormals();
      b.shape(flame,[jet,base,z],0xffffff);
    }
  }
  const glow=b.finish();
  const geometry=(glow.children[0] as THREE.Mesh).geometry;
  const column=geometry.getAttribute('position') as THREE.BufferAttribute;
  column.setUsage(THREE.DynamicDrawUsage);
  const rest=column.array.slice();
  const stride=column.count/jets;
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius+=.04;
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
    const picnic=s.spot?.kind==='meadow';
    glow.visible=hot;
    wisps.visible=hot||picnic;
    if(!wisps.visible)return;
    wisps.material.size=picnic ? .049 : .135;
    wisps.material.opacity=picnic ? .225 : .36;
    if(picnic){
      const base=clothY(.356,-.91)+.112;
      for(let i=0;i<p.count;i++){
        const f=(i*.618+s.clock*.53)%1;
        p.setXYZ(i,.356+.014*Math.cos(i+f*5)+.028*f*Math.sin(8*f-s.clock),
          base+.16*f,-.91+.022*Math.sin(i*4.78)-.031*f);
      }
      p.needsUpdate=true;
      g.computeBoundingSphere();
      return;
    }
    stock.emissiveIntensity = .94 + .46 * Math.sin(s.clock * 8);
    for(let j=0;j<jets;j++){
      const pulse=Math.sin(s.clock*10.2+j*5.11), sway=.071*Math.cos(s.clock*7.2-j*1.71);
      for(let i=j*stride;i<(j+1)*stride;i++){
        const h=rest[i*3+1]-base;
        column.setY(i,base+h*(1+.175*pulse));
        column.setZ(i,rest[i*3+2]+sway*h);
      }
    }
    column.needsUpdate=true;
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
  fork.rod([0,0,0],[.072,0,.131],.006,steel,.005);
  fork.oval([0,.002,0],[.024,.004,.021],steel,[.21,.51,0],undefined,10);
  fork.rod([.068, 0, .122], [.148, 0, .27], .011, 0x86522f, .014);
  for (const v of [.5,.86]) {
    fork.rod([.148*v,0,.27*v],[.148*v+.004,0,.27*v+.007],.0137,0xd8b475,.0137,10);
  }
  for (const i of [-1.5,-.5,.5,1.5]) fork.rod([.009*i,0,-.005*i],
    [-.027+.01*i,.012,-.05-.005*i],.003,steel,.0012,5);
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
