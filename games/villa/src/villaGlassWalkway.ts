import {bearer,frameTone,glassJoint,ply,postFoot,printedGlass} from './villaGalleryStock.js';
import type { VillaCloseStock } from './villaCloseStock.js';
import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { fitExteriorGlass } from './villaExteriorBuildEnvelope.js';
import type { VillaCollider } from './villaWorld.js';

/** The covered glass walkway that joins the house's north door to the badminton
 * hall's porch. It is a real structure, not a decal: a slender steel frame
 * carries a laminated glass deck over the mown lawn and a sloping glass canopy
 * above it.
 *
 * Surveyed datum (+Z south, +X east). The house's north wall face stands at
 * z = -18.31 and the hall's north wall face at z = -20.35, so the walkway runs
 * in the 2.015 m gap between them. The deck's west end lands exactly on the
 * hall's flush limestone landing (x = -11.70) and its east end stops just past
 * the north door's east oak reveal, so the doorway itself is never blocked.
 * The walking line is the surveyed z = -19.60 alley the hall's porch already
 * lights, and the deck sits on the estate's existing zero datum: the visitor
 * never steps up or down.
 *
 * The house side carries no post across the 2.9 m north door. That stretch of
 * the edge beam and the canopy beam spans the opening as one member, exactly
 * as the hall's own porch canopy spans 3.06 m without a post, so stepping out
 * of the door is an open doorway and not a stile.
 *
 * The hall side carries no post opposite the doorway either: the brook walk
 * leaves the north door straight north for the footbridge, so a post there
 * would stand in its centre line. That bay spans 2.80 m between the posts at
 * x = -1.20 and x = 1.60, both outside the walk's 2.2 m corridor.
 *
 * Two glasses, as the house itself does. The canopy is the envelope's own
 * solar-control outer ply (a reflective garden field with a dark gasket at
 * every pane edge), so it reads as glass against the sky. The deck is clear
 * laminated glass in the hall's garden-glass convention, so the lawn still
 * shows through the floor. */
export const VILLA_GLASS_WALKWAY = {
  /** Deck footprint: 13.30 m long by 2.015 m wide. */
  deck: { minX: -11.70, maxX: 1.60, minZ: -20.35, maxZ: -18.335 },
  /** The north door's clear opening. No house-side post may stand in it. */
  door: { minX: -1.45, maxX: 1.45 },
  /** Walking surface, 18 mm above the lawn so the glass never z-fights it. */
  deckTop: .018,
  deckGlass: .024,
  /** Steel edge channel under both long edges; its top is the walking surface. */
  edgeBeam: { width: .14, depth: .14 },
  /** Slender square posts, on the two edge lines only. */
  post: { size: .09, footing: -.30 },
  /** Post centre lines: hall side and house side. */
  postZ: { hall: -20.28, house: -18.405 },
  /** Hall side: the same 1.40 m rhythm, less the bay the north door and the
   * brook walk share. No post may stand opposite the doorway or inside the
   * brook walk's 2.2 m corridor (x = 0 +- 1.1) that leaves it for the footbridge. */
  hallPostXs: [1.60, -1.20, -2.60, -4.00, -5.40, -6.80, -8.20, -9.60, -11.00],
  /** House side: the same rhythm, minus the two bays the north door occupies. */
  housePostXs: [1.60, -2.60, -4.00, -5.40, -6.80, -8.20, -9.60, -11.00],
  /** Canopy: glass underside at the west end, 1.5% fall toward the porch. */
  canopy: { west: 2.950, slope: .015, glass: .038, rafter: .09, beam: .14, beamWidth: .10 },
} as const;

/** Glass underside at a given x. The porch canopy's soffit is 3.014 m, so the
 * walkway's west end tucks 26 mm under it and the roof line never steps. */
export function villaGlassWalkwayRoofUnder(x: number): number {
  const c = VILLA_GLASS_WALKWAY.canopy;
  return c.west + (x - VILLA_GLASS_WALKWAY.deck.minX) * c.slope;
}
/** Top of the canopy glass at a given x. */
export function villaGlassWalkwayRoofTop(x: number): number {
  return villaGlassWalkwayRoofUnder(x) + VILLA_GLASS_WALKWAY.canopy.glass;
}
/** The clear height under the canopy at the lowest point of the run: the
 * glass soffit less the rafter and the edge beam, above the walking surface. */
export const VILLA_GLASS_WALKWAY_CLEAR_HEIGHT =
  villaGlassWalkwayRoofUnder(VILLA_GLASS_WALKWAY.deck.minX) - VILLA_GLASS_WALKWAY.canopy.rafter - VILLA_GLASS_WALKWAY.canopy.beam - VILLA_GLASS_WALKWAY.deckTop;
/** The clear width between the two post faces. */
export const VILLA_GLASS_WALKWAY_CLEAR_WIDTH =
  Math.abs(VILLA_GLASS_WALKWAY.postZ.house - VILLA_GLASS_WALKWAY.postZ.hall) - VILLA_GLASS_WALKWAY.post.size;
/** True inside the covered run, deck or canopy. */
export function villaGlassWalkwayContains(x: number, z: number): boolean {
  const d = VILLA_GLASS_WALKWAY.deck;
  return x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ;
}
/** The canopy height over a point, or null outside the covered run. */
export function villaGlassWalkwayRoofAt(x: number, z: number): number | null {
  return villaGlassWalkwayContains(x, z) ? villaGlassWalkwayRoofTop(x) : null;
}

/** Only the posts are solid. The deck is the walking surface and the canopy
 * hangs 2.7 m above it, so neither can ever stop the visitor. */
export const VILLA_GLASS_WALKWAY_COLLIDERS: readonly VillaCollider[] = [
  ...VILLA_GLASS_WALKWAY.hallPostXs.map(x => [x, VILLA_GLASS_WALKWAY.postZ.hall] as const),
  ...VILLA_GLASS_WALKWAY.housePostXs.map(x => [x, VILLA_GLASS_WALKWAY.postZ.house] as const),
].map(([x, z]) => {
  const half = VILLA_GLASS_WALKWAY.post.size / 2;
  return {
    minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half,
    minY: VILLA_GLASS_WALKWAY.post.footing,
    maxY: villaGlassWalkwayRoofUnder(x) - VILLA_GLASS_WALKWAY.canopy.beam,
  } satisfies VillaCollider;
});

type V3 = [number, number, number];
/** A box whose top and bottom follow the canopy fall along x. */
function prism(x0: number, x1: number, z0: number, z1: number, yb0: number, yb1: number, yt0: number, yt1: number) {
  const v: V3[] = [
    [x0, yb0, z0], [x1, yb1, z0], [x1, yt1, z0], [x0, yt0, z0],
    [x0, yb0, z1], [x1, yb1, z1], [x1, yt1, z1], [x0, yt0, z1],
  ];
  const faces = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
  const pos: number[] = [];
  for (const f of faces) {
    const a = v[f[0]!]!, b = v[f[1]!]!, c = v[f[2]!]!, d = v[f[3]!]!;
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv=new Float32Array(pos.length/3*2);
  const along=x1-x0>z1-z0;
  for(let i=0;i<pos.length;i+=3){
    uv[i/3*2]=pos[i+(along?0:2)]!/1.60;
    uv[i/3*2+1]=(pos[i+1]!+pos[i+(along?2:0)]!)/.256;
  }
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  g.computeVertexNormals();
  return frameTone(g);
}
/** The covered walk from the house's north door to the badminton hall. */
export function createVillaGlassWalkway(parent: THREE.Object3D,stock?:VillaCloseStock,
    brush?:(material:THREE.MeshStandardMaterial,depth:number)=>void): { colliders: VillaCollider[] } {
  const W = VILLA_GLASS_WALKWAY, d = W.deck, c = W.canopy;
  const root = new THREE.Group(); root.name = 'villa-glass-walkway'; root.userData = { static: true }; parent.add(root);
  const frame = new VillaModelBuilder(root, 'glass-walkway-frame',stock);
  const steel = villaMaterial(0xb6a38a,.375,.61);
  steel.name='villa/walkway-champagne';
  steel.vertexColors=true;
  steel.userData.villaMilledShadow=true;
  steel.userData.villaPolish=.062;
  brush?.(steel,.86);
  const detail=(fit:(close:boolean)=>void)=>{
    if(stock)stock.model(()=>fit(false),()=>fit(true));
    else fit(false);
  };
  // The canopy uses the house's own insulating glass: a reflective garden field
  // with a dark gasket at every pane edge, so it reads as glass against the sky.
  const canopyGlass = new THREE.MeshStandardMaterial({ color: 0xc6d8d1, roughness: .13, metalness: .15, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide });
  fitExteriorGlass(root, canopyGlass);
  canopyGlass.name = 'villa/glass-walkway-canopy';
  canopyGlass.forceSinglePass = true;
  // Both outward faces have separate depth. Reject rear faces in
  // the material to see a single copy of the transmitted background.
  canopyGlass.side = THREE.DoubleSide;
  printedGlass(canopyGlass,false);
  // The deck is clear laminated glass in the hall's garden-glass convention, so
  // the lawn still reads through the floor.
  const deckGlass = new THREE.MeshStandardMaterial({ color: 0xc6d8d1, roughness: .22, metalness: .11, transparent: true, opacity: .24, side: THREE.DoubleSide, depthWrite: false });
  deckGlass.forceSinglePass = true; deckGlass.name = 'villa/glass-walkway-deck';
  printedGlass(deckGlass,true);
  const beamHalf=W.edgeBeam.width/2;
  const hallEdge = W.postZ.hall, houseEdge = W.postZ.house;
  // The deck panes span the two edge channels; the posts stand on those
  // channels, so no post ever pierces a pane.
  const paneMinZ = hallEdge + beamHalf, paneMaxZ = houseEdge - beamHalf;
  // The canopy covers the full post-to-post width and overhangs the deck edges.
  const canopyMinZ = hallEdge, canopyMaxZ = houseEdge, canopyMidZ = (canopyMinZ + canopyMaxZ) / 2;
  // One rhythm for the whole frame: every transverse bearer and every rafter
  // sits on a post line, so the deck and the canopy share the same bays.
  const bays = [d.minX, ...[...W.hallPostXs].reverse()];
  for (let i = 0; i < bays.length - 1; i++) {
    const x0 = bays[i]!, x1 = bays[i + 1]!;
    // Edge channel, cut at every bay so no single face spans the whole run.
    for(const z of [hallEdge,houseEdge])detail(near=>{
      if(near)bearer(frame,steel,(x0+x1)/2,z,W.deckTop,'x',x1-x0,beamHalf,W.edgeBeam.depth+W.deckTop,0);
      else frame.geometry(prism(x0,x1,z-beamHalf,z+beamHalf,-W.edgeBeam.depth,-W.edgeBeam.depth,W.deckTop,W.deckTop),steel);
    });
    // Two glass deck panes per bay: a cut panel, never one long span.
    const midZ = (paneMinZ + paneMaxZ) / 2;
    const west=x0+(i===0?0:.003),east=x1-(i===bays.length-2?0:.003);
    for(const [lo,hi] of [[paneMinZ,midZ-.003],[midZ+.003,paneMaxZ]]){
      frame.geometry(ply(west,east,lo,hi,W.deckTop-W.deckGlass,W.deckTop-W.deckGlass,W.deckGlass,true),deckGlass);
    }
    detail(near=>{
      glassJoint(frame,steel,(west+east)/2,midZ,W.deckTop,'x',east-west,0,false,near);
      if(i>0)glassJoint(frame,steel,x0,midZ,W.deckTop,'z',paneMaxZ-paneMinZ,0,false,near);
    });
    // The canopy rides the same fall: its two edge beams and two glass panes.
    const r0 = villaGlassWalkwayRoofUnder(x0), r1 = villaGlassWalkwayRoofUnder(x1);
    for (const z of [hallEdge, houseEdge]) {
      detail(near=>{
        if(near)bearer(frame,steel,(x0+x1)/2,z,(r0+r1)/2-c.rafter,'x',x1-x0,c.beamWidth/2,c.beam,c.slope);
        else frame.geometry(prism(x0,x1,z-c.beamWidth/2,z+c.beamWidth/2,r0-c.rafter-c.beam,r1-c.rafter-c.beam,r0-c.rafter,r1-c.rafter),steel);
      });
    }
    for(const [lo,hi] of [[canopyMinZ,canopyMidZ-.003],[canopyMidZ+.003,canopyMaxZ]]){
      frame.geometry(ply(west,east,lo,hi,villaGlassWalkwayRoofUnder(west),villaGlassWalkwayRoofUnder(east),
        c.glass,false),canopyGlass);
    }
    detail(near=>{
      const x=(x0+x1)/2;
      glassJoint(frame,steel,x,canopyMidZ,villaGlassWalkwayRoofTop(x),'x',x1-x0-.038,c.slope,true,near);
      glassJoint(frame,steel,x0,canopyMidZ,villaGlassWalkwayRoofTop(x0),'z',canopyMaxZ-canopyMinZ,c.slope,true,near);
    });
  }
  detail(near=>glassJoint(frame,steel,d.maxX,canopyMidZ,villaGlassWalkwayRoofTop(d.maxX),'z',
    canopyMaxZ-canopyMinZ,c.slope,true,near));
  for (const x of W.hallPostXs) {
    const top = villaGlassWalkwayRoofUnder(x) - c.rafter - c.beam;
    // A square slender post from its footing to the canopy beam.
    detail(near=>postFoot(frame,steel,x,hallEdge,W.post.footing,top,c.slope,W.deckTop,near));
    // The rafter across the run, split so no face is a single long span.
    const r = villaGlassWalkwayRoofUnder(x);
    for (const [z0, z1] of [[canopyMinZ, canopyMidZ], [canopyMidZ, canopyMaxZ]]) {
      detail(near=>{
        if(near)bearer(frame,steel,x,(z0+z1)/2,r,'z',z1-z0,.025,c.rafter,c.slope);
        else frame.geometry(prism(x-.025,x+.025,z0,z1,r-c.rafter,r-c.rafter,r,r),steel);
      });
    }
    // The bearer under the deck panes, welded into the two edge channels.
    frame.geometry(prism(x - .025, x + .025, paneMinZ - .04, paneMaxZ + .04, W.deckTop - W.deckGlass - .05, W.deckTop - W.deckGlass - .05, W.deckTop - W.deckGlass, W.deckTop - W.deckGlass), steel);
  }
  for (const x of W.housePostXs) {
    const top = villaGlassWalkwayRoofUnder(x) - c.rafter - c.beam;
    detail(near=>postFoot(frame,steel,x,houseEdge,W.post.footing,top,c.slope,W.deckTop,near));
  }
  frame.finish();
  return { colliders: [...VILLA_GLASS_WALKWAY_COLLIDERS] };
}
