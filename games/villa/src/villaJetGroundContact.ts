import * as THREE from 'three';
import { VILLA_AIRFIELD as field, villaAirfieldPavementContains } from './villaAirfieldLayout.js';
import { VILLA_EXECUTIVE_JET_GEAR } from './villaExecutiveJetModelDatums.js';
import { groundContact } from './villaGroundContact.js';
import type { VillaFlightState } from './villaFlight.js';

/** The soft wheel and fuselage shadow the SOFTWARE renderer draws instead of a
 * sun shadow map. The patch geometry is a per-airframe measurement: the
 * fuselage ellipse, the wing ellipse and the three tyre contacts. */
export interface JetGroundContactShape {
  /** x, z, half width, half length, strength of the fuselage patch. */
  readonly body: readonly [number, number, number, number, number];
  /** x, z, half span, half chord, strength of the wing patch. */
  readonly wing: readonly [number, number, number, number, number];
  /** The mesh name, so the two aeroplanes never share one. */
  readonly name: string;
}
/** The Skylark's measured patches: an 18.7 m fuselage and a 21.4 m span. */
export const EXECUTIVE_JET_CONTACT: JetGroundContactShape = {
  body: [0, -.12, 2.25, 7.45, .25], wing: [0, .83, 7.2, 1.76, .16], name: 'skylark-ground-contact',
} as const;
/** The Grand Jet's measured patches: a 30.41 m fuselage and a 30.36 m span. */
export const GRAND_JET_CONTACT: JetGroundContactShape = {
  body: [0, 0, 2.30, 12.10, .25], wing: [0, 5.0, 10.2, 5.0, .16], name: 'grandjet-ground-contact',
} as const;

/** Cheap wheel/cabin contact for the SOFTWARE renderer, where no sun shadow map
 * is drawn. Never paint the pad permanently: it must be bare when the jet leaves. */
export function createVillaJetGroundContact(parent:THREE.Object3D,
  gear:readonly {x:number;z:number;r:number}[]=VILLA_EXECUTIVE_JET_GEAR,
  shape:JetGroundContactShape=EXECUTIVE_JET_CONTACT){
  const mesh = groundContact(parent,shape.name,[shape.body,shape.wing,
    ...gear.map(g=>[g.x,g.z,g.r*1.75,g.r*2.3,.63] as const)]);
  const { geometry: geo, material: mat } = mesh;
  mesh.visible = false;
  return {update(s:VillaFlightState,visible:boolean){
    const clearance=Math.max(0,s.y-field.pavementY),fade=Math.max(0,1-clearance/5);
    mesh.visible=visible&&fade>0&&villaAirfieldPavementContains(s.x,s.z);
    if(!mesh.visible)return;
    mesh.position.set(s.x,field.pavementY+.002,s.z);mesh.rotation.y=-s.heading;
    mesh.scale.setScalar(1+clearance*.045);mat.opacity=fade*fade;
  },dispose(){mesh.removeFromParent();geo.dispose();mat.dispose();}};
}
