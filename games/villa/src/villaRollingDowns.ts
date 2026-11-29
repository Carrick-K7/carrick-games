import * as THREE from 'three';
import { villaAirportApproachEdgeDistance } from './villaAirportApproachLayout.js';
import { downlandSurvey } from './villaDownlandRelief.js';
import { VILLA_ESTATE_BOUNDS } from './villaEstateLayout.js';

const b = VILLA_ESTATE_BOUNDS, cx = (b.minX+b.maxX)/2, cz = (b.minZ+b.maxZ)/2;
const ease = (from: number, to: number, v: number) => {
  const t = Math.max(0,Math.min(1,(v-from)/(to-from))); return t*t*(3-2*t);
};
// The convex meadow encloses not just the fence toe, stream outlets and apron
// plinth, but every straight sightline BETWEEN the garden and the airfield.
const lowMeadow = [[b.minX-4,b.minZ-4],[74,-88],[164,-88],[164,108],[b.maxX+4,b.maxZ+3],[b.minX-4,b.maxZ+3]] as const;
function meadowDistance(x: number, z: number) {
  let nearest = Infinity, inside = true;
  for (let i=0; i<lowMeadow.length; i++) {
    const a=lowMeadow[i]!, e=lowMeadow[(i+1)%lowMeadow.length]!;
    const dx=e[0]-a[0], dz=e[1]-a[1], ax=x-a[0], az=z-a[1];
    if (dx*az-dz*ax<0) inside=false;
    const t=Math.max(0,Math.min(1,(ax*dx+az*dz)/(dx*dx+dz*dz)));
    nearest=Math.min(nearest,(ax-t*dx)**2+(az-t*dz)**2);
  }
  return inside ? 0 : Math.sqrt(nearest);
}
const belowPlane = -1.43;
const gradeCap = (d: number) => .42*d*d/(d+6);
function height(i: number, j: number, survey: (i:number,j:number)=>number) {
  const x=xs[i]!, z=zs[j]!, site=meadowDistance(x,z)-10;
  if (site<=0) return belowPlane;
  // The shoulder build owns the first 12 m beyond the physical road. Another
  // cell diagonal stays low so even interpolated TRIANGLES clear its earthwork.
  const road = villaAirportApproachEdgeDistance(x,z,85)-25;
  if (road<=0) return belowPlane;
  const edge = ease(0,49,Math.min(x+315,365-x,z+267,412-z));
  const h = survey(i,j);
  // Grade-limited splay into the meadow. Fading an already-high back slope
  // with a simple mask would manufacture a steep wall behind the runway.
  const roadInfluence = road<60 ? (h/gradeCap(road))**4*(1-ease(42,60,road)) : 0;
  return belowPlane + edge*h/(1+(h/gradeCap(site))**4+roadInfluence)**.25;
}

function stations(first: number, bands: ReadonlyArray<readonly [end: number, maxSpacing: number]>) {
  const points=[first];
  for (const [end,pitch] of bands) {
    const n=Math.ceil((end-first)/pitch);
    for (let j=1; j<=n; j++) points.push(first+(end-first)*j/n);
    first=end;
  }
  return points;
}
// Metre stations, not a camera-following dome. Broad distant slopes need fewer
// samples; the near faces run continuously down into the existing -1.14 turf.
const xs=stations(-315,[[-205,14],[-100,8.8],[-44,6.5],[cx,8.5],[65,8.5],[162,8],[227,8.5],[365,15]]);
const zs=stations(-267,[[-169,14],[-60,7.5],[cz,8],[166,8],[238,7],[300,10],[412,15]]);
const xMid=xs.indexOf(cx), zMid=zs.indexOf(cz);
// Average linear reflectance of the existing grass photo, multiplied by the
// exterior plane's tint. The plane, not a second coplanar sheet, shows at the toe.
const toe=new THREE.Color(0x536b44).multiply(new THREE.Color(0xaaad8c));
const coolGrass=new THREE.Color(0x627959), ripeGrass=new THREE.Color(0x959f74);
function seed(i: number, j: number) {
  let n=Math.imul(i,374761393)^Math.imul(j,668265263); n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function pasture(x: number, z: number) {
  const ix=Math.floor(x), iz=Math.floor(z), u=ease(0,1,x-ix), v=ease(0,1,z-iz);
  return (1-v)*((1-u)*seed(ix,iz)+u*seed(ix+1,iz)) + v*((1-u)*seed(ix,iz+1)+u*seed(ix+1,iz+1));
}

/** Native scene-owned, opaque land. At its viewing distances a tiled grass
 * photograph reads as a crop checkerboard. Pigment lives on the actual slopes
 * instead: no texture repetition, texture allocation, frame hook or custom shader. */
export function addVillaRollingDowns(parent: THREE.Object3D): THREE.Group {
  const root=new THREE.Group(); root.name='villa-rolling-downs'; parent.add(root);
  const material=new THREE.MeshStandardMaterial({vertexColors:true, roughness:.99, metalness:0});
  material.name='downs / rough meadow grass';
  const nx=xs.length, nz=zs.length, heights=new Float32Array(nx*nz), relief=downlandSurvey(xs,zs);
  for (let j=0; j<nz; j++) for (let i=0; i<nx; i++) heights[j*nx+i]=height(i,j,relief);
  function tile(name: string, left: number, right: number, top: number, bottom: number) {
    const stride=right-left+1, ids=new Int32Array(stride*(bottom-top+1)).fill(-1), cells:number[]=[];
    let count=0;
    const mark=(k:number)=>{if (ids[k]!<0) ids[k]=count++;};
    for (let j=top; j<bottom; j++) for (let i=left; i<right; i++) {
      const k=j*nx+i;
      if (Math.max(heights[k]!,heights[k+1]!,heights[k+nx]!,heights[k+nx+1]!) < -1.20) continue;
      const a=(j-top)*stride+i-left; cells.push(a); mark(a); mark(a+1); mark(a+stride); mark(a+stride+1);
    }
    // Write directly into the final upload arrays; don't expand all the triangle
    // corners or keep a second copy of each attribute on a cold game start.
    const pos=new THREE.Float32BufferAttribute(3*count,3), norm=new THREE.Float32BufferAttribute(3*count,3);
    const rgb=new THREE.Float32BufferAttribute(3*count,3), indices=new Uint16Array(cells.length*6), ink=new THREE.Color();
    for (let j=top; j<=bottom; j++) for (let i=left; i<=right; i++) {
      const id=ids[(j-top)*stride+i-left]!;
      if (id<0) continue;
      const x=xs[i]!, z=zs[j]!, y=heights[j*nx+i]!;
      const l=Math.max(0,i-1), r=Math.min(nx-1,i+1), u=Math.max(0,j-1), d=Math.min(nz-1,j+1);
      // Differentiate the FULL field, not this tile. Its boundary vertices
      // share precisely the same tangent plane and pigment as their neighbours.
      const dx=(heights[j*nx+r]!-heights[j*nx+l]!)/(xs[r]!-xs[l]!);
      const dz=(heights[d*nx+i]!-heights[u*nx+i]!)/(zs[d]!-zs[u]!);
      const inv=1/Math.hypot(dx,1,dz);
      pos.setXYZ(id,x,y,z); norm.setXYZ(id,-dx*inv,inv,-dz*inv);
      // Drainage changes across many metres, not one fleck per blade. Two
      // oblique, aperiodic scales soften the pigment; the actual light comes
      // from the surface normals and the active sky/sun, not painted shadows.
      const moisture=pasture((x-.41*z)/38+.14*Math.sin(z/57),(z+.26*x)/31);
      const seedHeads=pasture((x+.58*z)/17-5.8,(z-.48*x)/13+3.1);
      const dry=.16+.43*moisture+.16*seedHeads+.19*ease(3,21,y)+.10*dx-.05*dz;
      const coat=ease(-.92,4.9,y);
      ink.copy(coolGrass).lerp(ripeGrass,Math.max(0,Math.min(1,dry))).lerp(toe,1-coat); rgb.setXYZ(id,ink.r,ink.g,ink.b);
    }
    for (let n=0; n<cells.length; n++) {
      const k=cells[n]!, a=ids[k]!, b=ids[k+1]!, c=ids[k+stride]!, d=ids[k+stride+1]!;
      const flip=(left+k%stride+top+Math.floor(k/stride))%2, t=6*n;
      indices[t]=a; indices[t+1]=flip ? c : d; indices[t+2]=b; indices[t+3]=flip ? b : a; indices[t+4]=c; indices[t+5]=d;
    }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',pos); g.setAttribute('normal',norm); g.setAttribute('color',rgb);
    g.setIndex(new THREE.BufferAttribute(indices,1)); g.computeBoundingBox(); g.computeBoundingSphere();
    // Each compact quadrant is natively frustum-culled. No camera-dependent
    // index repacking, shadow-map submission, callbacks or per-frame uploads.
    const mesh=new THREE.Mesh(g,material); mesh.name=`downs/${name}`; mesh.matrixAutoUpdate=false;
    mesh.renderOrder=9000; root.add(mesh); // After buildings/cars, before the distant plane and sky.
  }
  tile('north-west',0,xMid,0,zMid); tile('north-east',xMid,nx-1,0,zMid);
  tile('south-west',0,xMid,zMid,nz-1); tile('south-east',xMid,nx-1,zMid,nz-1);
  return root;
}
