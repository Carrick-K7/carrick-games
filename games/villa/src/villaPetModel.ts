import { dressCoats } from './villaCompanionGroom.js';
import { villaEntryFooting } from './villaEntryLevels.js';
import * as THREE from 'three';
import { companionBody, companionHead, companionTail, companionWing, companionFoot, companionLegs, companionDish, jointedGait, felineRest } from './villaCompanionArt.js';
import { companionMaterial } from './villaCoatSurface.js';
import { VillaModelBuilder } from './villaModel.js';
import { addVillaPetRestPlaces } from './villaPetRestPlaces.js';
import { petSleepingHead, petFoldedLimbs, petPerchingToes, petSettledTorso, petSleepLower } from './villaPetSleepPose.js';
import { createVillaPets, villaPetKind, VILLA_PET_FOOD, VILLA_PET_IDS, VILLA_PET_RADIUS, type VillaPetId, type VillaPetsState } from './villaPets.js';
import { VILLA_STROKE_SECONDS } from './villaCompanions.js';
import type { VillaCollider } from './villaWorld.js';

type Triple = [number, number, number];
// The hand-woven living rug rises 28–29 mm above the boards. Blend across the hem.
const petFloor = (x: number, z: number) => villaEntryFooting(x,z) + .0285 * THREE.MathUtils.smoothstep(
  Math.min(3.05 - Math.abs(x + 8), 2.02 - Math.abs(z - 3.9)), -.08, .14);
interface PetRig {
  root: THREE.Group; body: THREE.Group; head: THREE.Group; tail: THREE.Group;
  legs: THREE.Group[]; strideMorphs: number[][]; wings: THREE.Group[]; shadow: THREE.Mesh;
  foodPlate: THREE.Group; foodFeedCount: number; headRestY: number; eyelids: number[]; restingBody: number[] | null;
}
export interface VillaPetModel {
  /** Already posed meshes, one for each position/normal morph target layout. */
  coatPrograms: readonly THREE.Mesh[];
  update(time: number, state: VillaPetsState): void;
  /** Mutable plain boxes for vehicle stopping ONLY, never walking-player collision. */
  drivingColliders: VillaCollider[];
  /** Static beds / hides / perch stands. Pass to walker + car + pet navigation, unlike drivingColliders. */
  restColliders: VillaCollider[];
}
/** Scene owns every geometry/material. One vertex-colour batch per animated part. */
export function createVillaPetModel(parent: THREE.Object3D, options: { withRestPlaces?: boolean } = {}): VillaPetModel {
  const material = companionMaterial();
  const restColliders = options.withRestPlaces ? addVillaPetRestPlaces(parent,material) : [];
  const birdShadowRadius = .18;
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x25372b, transparent: true, opacity: .24, vertexColors: true, depthWrite: false });
  // A shrinking airborne bird contact has less density too. Read the physical
  // footprint from its existing per-draw matrix so neither shared material nor
  // per-vertex alpha has to be rewritten during flight. All ground footprints
  // are at least the resting bird radius and retain their full falloff.
  shadowMaterial.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      #ifdef USE_COLOR_ALPHA
        vColor.a *= smoothstep(0.38, 1.0, length(modelMatrix[0].xyz) / ${birdShadowRadius.toFixed(2)});
      #endif`);
  };
  shadowMaterial.customProgramCacheKey = () => 'villa-soft-contact-density-v1';
  const softContact = (kind:string) => {
    const pos = [0, 0, 0], color = [1, 1, 1, 1], indices: number[] = [], n = 20;
    const bands = [[.23, .95], [.49, .64], [.73, .26], [.91, .055], [1, 0]];
    bands.forEach(([radius, alpha], k) => {
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n, p = 1 + k * n + i, q = 1 + k * n + (i + 1) % n;
        pos.push(radius * Math.cos(a), radius * Math.sin(a), 0); color.push(1, 1, 1, alpha);
        if (!k) indices.push(0, p, q); else indices.push(p - n, p, q, p - n, q, q - n);
      }
    });
    // Four small penumbras beneath the planted pads. Use the same geometry
    // and material as the broad belly contact, with no additional passes.
    if(kind==='cat'||kind==='dog')for(const side of [-1,1])for(const z of [.133,-.116]){
      const base=pos.length/3, x=side*(kind==='cat'?.074:.087);
      pos.push(x/.23,-z/.31,.0002);color.push(1,1,1,.87);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        pos.push((x+.061*Math.cos(a))/.23,(-z+.071*Math.sin(a))/.31,.0002);color.push(1,1,1,0);
        indices.push(base,base+1+i,base+1+(i+1)%12);
      }
    }
    const g = new THREE.BufferGeometry(); g.setIndex(indices); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4)); return g;
  };
  const rigs = new Map<VillaPetId, PetRig>();
  const drivingColliders: VillaCollider[] = [];

  function part(parentPart: THREE.Object3D, name: string, position: Triple, build: (b: VillaModelBuilder) => void): THREE.Group {
    const builder = new VillaModelBuilder(parentPart, name); build(builder);
    const root = builder.finish(); root.position.set(...position);
    // A walking pet passes in and out of existing tree/house shade. It receives that
    // shadow but never becomes a frozen caster, nor dirties a sun map every gait tick.
    root.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = false; o.receiveShadow = true; } });
    return root;
  }
  for (const id of VILLA_PET_IDS) {
    const kind = villaPetKind(id);
    const blue = id === 'parrot-blue', female = id === 'rabbit-female';
    const root = new THREE.Group(); root.name = `villa-pet-${id}`;
    root.userData = { petId: id, petKind: kind, peaceful: true, food: VILLA_PET_FOOD[kind], radius: VILLA_PET_RADIUS,
      sex: kind === 'rabbit' ? female ? 'female' : 'male' : null,
      appearance: kind === 'rabbit' ? female ? 'silver-cream coat, gently splayed ears' : 'warm cream coat, upright ears' : blue ? 'blue plumage' : 'natural coat/plumage' };
    parent.add(root);
    const rabbit = kind === 'rabbit', bird = kind === 'parrot';
    const size=id==='dog-teddy'?.705:1;
    root.scale.setScalar(size);
    const body = part(root, `${id}/body`, [0, 0, 0], b => companionBody(b, material, id));
    const restingBody=bird ? null : petSettledTorso(body,kind);
    const head = part(body, `${id}/head`, [0, bird ? .39 : rabbit ? .29 : .35, bird ? .04 : .175], b => companionHead(b, material, id));
    const tail = part(body, `${id}/tail`, [0, bird ? .205 : rabbit ? .18 : .26, bird ? -.075 : -.205], b => companionTail(b, material, id));
    const legs: THREE.Group[] = [], wings: THREE.Group[] = [], strideMorphs: number[][] = [];
    if (bird) for (const side of [-1, 1]) {
      const foot=part(body, `${id}/foot-${side < 0 ? 'left' : 'right'}`, [side * .042, .12, .02], b => companionFoot(b, material, side));
      legs.push(foot); strideMorphs.push(petPerchingToes(foot));
      wings.push(part(body, `${id}/wing-${side < 0 ? 'left' : 'right'}`, [side * .075, .28, 0], b => companionWing(b, material, id, side)));
    } else for (let pair = 0; pair < 2; pair++) {
      const limb = part(body, `${id}/legs-${pair}`, [0, 0, 0], b => companionLegs(b, material, id, pair));
      legs.push(limb); jointedGait(limb,pair,rabbit,kind==='cat'); strideMorphs.push(petFoldedLimbs(limb,kind,pair));
    }
    const foodPlate = part(parent, `${id}/food-plate`, [0, 0, 0], b => companionDish(b, material, id));
    foodPlate.visible = false; foodPlate.scale.setScalar(size);
    foodPlate.userData = { petId: id, petKind: kind, food: VILLA_PET_FOOD[kind], role: 'pet-food', contents: rabbit ? ['hay', 'greens'] : bird ? ['seeds'] : ['kibble'] };
    const shadow = new THREE.Mesh(softContact(kind), shadowMaterial);
    shadow.name = `${id}/contact-shadow`; shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(bird ? 0.18 : 0.23, bird ? 0.23 : 0.31, 1);
    shadow.scale.multiplyScalar(size);
    parent.add(shadow);
    rigs.set(id, { root, body, head, tail, legs, strideMorphs, wings, shadow, foodPlate, foodFeedCount: -1, headRestY: head.position.y, restingBody, eyelids: petSleepingHead(head,kind) });
    drivingColliders.push({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, minY: 0, maxY: 0 });
  }
  dressCoats(material);
  // The same coat uses different vertex programs for folded paws, the
  // napping body and the tail. Pick from the completed rigs, after posing
  // has established the morph layout. No detached copies or hidden pilots.
  const programs = new Map<string,THREE.Mesh>();
  for (const {root} of rigs.values()) root.traverse(o => {
    if (!(o instanceof THREE.Mesh) || o.material !== material) return;
    const morph = o.geometry.morphAttributes;
    const key = [morph.position?.length ?? 0, morph.normal?.length ?? 0, morph.color?.length ?? 0].join('/');
    if (!programs.has(key)) programs.set(key,o);
  });
  const coatPrograms = [...programs.values()];
  const update = (time: number, state: VillaPetsState): void => {
    const t = Number.isFinite(time) ? time : state.time;
    for (const pet of state.pets) {
      const rig = rigs.get(pet.id); if (!rig) continue;
      rig.root.position.set(pet.x, pet.y, pet.z); rig.root.rotation.y = pet.yaw;
      rig.root.userData.sheltered = pet.sheltered; rig.root.userData.shelterSite = pet.shelterSite;
      const moving=pet.speed>.01, happy=pet.mode==='happy', handDish=pet.mode==='eating', station=pet.mode==='bowl-eating', eating=handDish || station;
      const companion = pet.companion;
      const size=rig.root.scale.x, floor = companion ? petFloor(pet.x, pet.z) : 0;
      // The station already owns its physical bowl and whatever is actually in it. Never duplicate it at the animal's feet.
      if (handDish && (!rig.foodPlate.visible || rig.foodFeedCount !== pet.feedCount)) {
        // Eating begins after approach has stopped. Snapshot once, not every RAF.
        const forward = pet.kind === 'parrot' ? 0.17 : (pet.id==='dog-teddy'?.254:.275)*size;
        rig.foodPlate.position.set(pet.x + Math.sin(pet.yaw) * forward, 0, pet.z + Math.cos(pet.yaw) * forward);
        if (companion) rig.foodPlate.position.y = petFloor(rig.foodPlate.position.x, rig.foodPlate.position.z);
        rig.foodPlate.rotation.y = pet.yaw; rig.foodFeedCount = pet.feedCount;
      }
      rig.foodPlate.visible = handDish;
      const curl = companion?.curl ?? 0;
      const w=Math.max(pet.restBlend, curl), bird=pet.kind==='parrot', cat=pet.kind==='cat', rabbit=pet.kind==='rabbit';
      const run = companion ? THREE.MathUtils.smoothstep(pet.speed, .7, cat ? 2.35 : 3.2) : 0;
      const look = eating?0:(companion?.attention ?? 0) * (1 - w) * (1 - run);
      const touch = VILLA_STROKE_SECONDS - (companion?.stroke ?? 0);
      const nuzzle = eating?0:THREE.MathUtils.smoothstep(touch, 0, .38) * (1 - THREE.MathUtils.smoothstep(touch, 1.45, VILLA_STROKE_SECONDS));
      const breath=.5+.5*Math.sin(pet.gait*(bird?1.24:rabbit?1.4:1.05));
      const sitting = cat && !moving && !eating ? 1-w : 0;
      rig.body.position.y = floor/size + sitting*felineRest.lower - w*petSleepLower(pet.kind) + .013*run*Math.sin(pet.gait)**2;
      rig.body.rotation.x = sitting*felineRest.pitch;
      if(rig.restingBody)rig.restingBody[0]=w;
      rig.body.scale.y = 1+w*(bird?.012:.006)*breath;
      const dip=station ? THREE.MathUtils.smoothstep(2.25-pet.timer,0,.60)
        : handDish ? THREE.MathUtils.smoothstep(1.8-pet.timer,0,.34)*THREE.MathUtils.smoothstep(pet.timer,0,.25) : 0;
      rig.head.position.y = rig.headRestY - dip*(bird?.20:rabbit?.10:.15) - w*(bird?.024:rabbit?.054:cat?.085:.067);
      rig.head.rotation.x = dip*(.55+Math.sin(t*10)*.09) + (happy?Math.sin(t*4)*.08:0) + w*(bird?.16:rabbit?.22:cat?.33:.40);
      rig.head.position.x=w*(cat?.016:pet.kind==='dog'?-.011:0);
      rig.head.position.z=(bird?.04:.175)-w*(cat?.035:rabbit?.011:0);
      if(handDish) {
        // Aim at the contents of the dish placed on entry to this mode.
        // Solve each neck against the ground at the plate (porch/grass step).
        const teddy=pet.id==='dog-teddy';
        const nod=Math.sin(t*10), angle=bird?.83:rabbit?.9:cat?.87:.94;
        const reach=teddy?.202:bird?.130:rabbit?.229:cat?.234:.212;
        const height=teddy?.171:bird?.155:rabbit?.156:cat?.152:.194;
        rig.head.rotation.x=dip*(angle+nod*.064);
        rig.head.position.y=THREE.MathUtils.lerp(rig.headRestY,
          height+(rig.foodPlate.position.y-floor-pet.y)/size+nod*.0018,dip);
        rig.head.position.z=THREE.MathUtils.lerp(rig.head.position.z,reach,dip);
      }
      if (station && pet.bowlOffer) {
        // Solve the last reach in the existing neck rig. The beak and the three muzzles have different
        // lips: a common pitch around four different pivots would peck at air in front of the raised trays.
        const mouthY=bird?-.064:rabbit?-.034:cat?-.031:-.043, mouthZ=bird?.112:rabbit?.123:cat?.114:pet.id==='dog-teddy'?.128:.156;
        const c=Math.cos(rig.head.rotation.x), sn=Math.sin(rig.head.rotation.x);
        const tray=pet.bowlOffer, reach=Math.hypot(tray.x-pet.x,tray.z-pet.z);
        rig.head.position.y=THREE.MathUtils.lerp(rig.headRestY,(tray.y-floor-pet.y)/size+.004+Math.sin(t*10)*.004-mouthY*c+mouthZ*sn,dip);
        rig.head.position.z=THREE.MathUtils.lerp(rig.head.position.z,reach/size-mouthY*sn-mouthZ*c,dip);
      }
      rig.head.rotation.z = (happy?Math.sin(t*3)*.09:0) + w*(rabbit?.06:cat?-.18:.095);
      rig.head.rotation.y = w*(bird?(pet.id==='parrot'?.78:-.86):cat?.93:pet.kind==='dog'?-.27:0);
      // The puppy lifts his muzzle into a stroke. The cat rubs one cheek, then
      // slowly blinks. Both can do this curled on the rug without waking a sleeper.
      rig.head.rotation.x += -.28 * look + .042 * run * Math.cos(2 * pet.gait) - nuzzle * (cat ? .15 : .28);
      rig.head.position.y += .02 * look + nuzzle * (cat ? .012 : .022);
      rig.head.position.x += nuzzle * (cat ? .032 : -.012) * Math.sin(touch * 3.2);
      rig.head.rotation.z += look * .071 * Math.sin(t * 2.6) + nuzzle * (cat ? -.29 : .19) * Math.sin(touch * 3.2);
      rig.head.rotation.y += nuzzle * (cat ? -.35 : .11);
      // Short, staggered involuntary blinks. Sleep and the petting response
      // continue to hold the lids shut independently of the slow cycle.
      const phase = (t + (cat?1.49:rabbit?(pet.id==='rabbit'?2.4:3.2):bird?(pet.id==='parrot'?3.9:1.1):pet.id==='dog-teddy'?2.75:.77)) % (cat?6.8:rabbit?8.1:bird?4.4:5.5);
      const blink = 1-THREE.MathUtils.smoothstep(Math.abs(phase-.13),.017,cat?.127:.092);
      rig.eyelids[0] = Math.max(blink, pet.restBlend, curl * (.74 + .16 * breath), nuzzle * (cat ? .97 : .61));
      // Tuck the tail along the flank at rest. Keep spontaneous and hand-fed wag rhythms separate.
      if(cat) { rig.tail.position.x=.022*w; rig.tail.position.y=.26-.006*w; }
      const wag = (1 - w) * (pet.kind === 'dog'
        ? THREE.MathUtils.lerp(Math.sin(t * 7) * .3, Math.sin(t * 14) * .6, happy ? 1 : Math.max(look, nuzzle))
        : cat ? Math.sin(t * 1.8) * .16 + nuzzle * Math.sin(touch * 3) * .32 : 0);
      rig.tail.rotation.set(w*(cat?2.03:pet.id==='dog-teddy'?-.93:0),wag+w*(cat?.18:pet.kind==='dog'?-.66:0),cat?-.08*w:0,'YXZ');
      const grip=bird?THREE.MathUtils.smoothstep(pet.restProgress,.83,.986):0, airborne=bird && pet.y>.025 && grip<.995;
      if (bird) {
        rig.body.rotation.x = airborne ? 0.12 + pet.speed * 0.22 - pet.verticalSpeed * 0.25 : 0;
        rig.body.rotation.z = Math.max(-0.18, Math.min(0.18, pet.bank));
        rig.body.position.y = moving && !airborne ? Math.abs(Math.sin(pet.gait)) * 0.009 : 0;
        rig.head.rotation.x += moving && !airborne ? Math.sin(pet.gait) * 0.055 : 0;
        rig.tail.rotation.x = airborne ? -0.12 - pet.verticalSpeed * 0.2 : 0;
        const footprint = 1 - .44 * THREE.MathUtils.smoothstep(pet.y, .02, .68);
        rig.shadow.scale.set(birdShadowRadius * footprint, .23 * footprint, 1);
      }
      rig.legs.forEach((leg, i) => {
        const stride = Math.sin(pet.gait + i * Math.PI);
        if (bird) {
          rig.strideMorphs[i][0]=grip;
          leg.rotation.x = (1-grip)*(airborne ? 1.05 : moving ? stride * .27 : 0);
          leg.position.y = .12 + (1-grip)*(airborne ? .03 : moving ? Math.max(0, stride) * .028 : 0);
        } else {
          const stroke = moving ? stride : 0;
          const weights = rig.strideMorphs[i];
          weights[0] = Math.max(0, -stroke) * (1-run); weights[1] = Math.max(0, stroke) * (1-run);
          if (cat) weights[2] = sitting;
          if (!rabbit) {
            const fast = cat ? 3 : 2;
            weights[fast] = Math.max(0, -stroke) * run;
            weights[fast+1] = Math.max(0, stroke) * run;
            weights[fast+2] = Math.cos(pet.gait + i * Math.PI) < 0 ? (1 - Math.abs(stroke)) * run : 0;
          }
          weights[weights.length - 1] = w;
        }
      });
      rig.wings.forEach((wing, i) => {
        // Smooth spread/fold, asymmetric downstroke, and feather sweep in recovery.
        const flap = Math.sin(pet.wingPhase), spread = pet.wingFold;
        wing.rotation.z = (i === 0 ? -1 : 1) * spread * (0.95 + flap * (pet.verticalSpeed > 0.03 ? 0.6 : 0.42));
        wing.rotation.x = spread * (0.12 + Math.max(0, -flap) * 0.3);
        // Primaries stow rearward against the back; unfold the wrist out from the flank.
        wing.rotation.y = (i === 0 ? -1 : 1) * spread * (-.53 + Math.max(0, -flap) * .18);
      });
      const bedding=pet.restProgress>.98 && (cat || pet.kind==='dog');
      rig.shadow.position.set(pet.x, .014 + floor + (bedding?pet.y:0), pet.z); rig.shadow.rotation.z=-pet.yaw;
      const c = drivingColliders[VILLA_PET_IDS.indexOf(pet.id)], r = VILLA_PET_RADIUS;
      c.minX = pet.x - r; c.maxX = pet.x + r; c.minZ = pet.z - r; c.maxZ = pet.z + r;
      c.minY = pet.y; c.maxY = pet.y + 0.61;
    }
  };
  update(0, createVillaPets());
  return { update, drivingColliders, restColliders, coatPrograms };
}
