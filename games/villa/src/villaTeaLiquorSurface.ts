import * as THREE from 'three';
import { cupInner, CUP_SIDES } from './villaTeaWare.js';
import { teaDropTime, teaEase, type TeaPulse } from './villaTeaLiquorPhysics.js';

/** Keep the actual recipe as the dye, not the reflected highlight. Use the
 * ordinary forward pass, lights, fog and tone mapping. Without an env map a
 * polished dielectric has no room reflection: model the broad NW daylight
 * opening and the dark timber return as angular lobes, never a white outline. */
export function teaLiquorFinish(name: string, jet=false, smallCup=false) {
  const mat = new THREE.MeshStandardMaterial({ name, transparent: true, roughness: .20, depthWrite: false });
  if(jet)mat.defines!.TEA_JET=1;
  if(smallCup)mat.defines!.TEA_SMALL_CUP=1;
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float teaDepth; varying float vTeaDepth;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTeaDepth = teaDepth;');
    shader.fragmentShader = 'varying float vTeaDepth;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 eyeTea = normalize(vViewPosition);
      vec3 roomRay = inverseTransformDirection(reflect(-eyeTea, normal), viewMatrix);
      float grazing = 1.0 - clamp(dot(eyeTea, normal), 0.0, 1.0);
      float fresnel = .022 + .94 * pow(grazing, 5.0);
      float bearing = dot(roomRay.xz, vec2(-.74,-.673)) / max(.12,length(roomRay.xz));
      float pane = smoothstep(.77,.974,bearing) * smoothstep(-.78,-.22,roomRay.y) * (1.0-smoothstep(.77,.97,roomRay.y));
      float strength = 1.0 - smoothstep(.47,.69,min(diffuse.r,min(diffuse.g,diffuse.b)));
      float daylight = clamp(dot(totalDiffuse / max(diffuse,vec3(.002)),vec3(.2126,.7152,.0722)), .0, 1.30);
      float thickness, opticalPath, card, alpha;
      #ifdef TEA_JET
        // Looking through the curved flank intercepts a shorter chord than
        // looking through the core. Only the side facing the window catches
        // its elongated bright return; the opposite flank stays transmissive.
        float core = pow(1.0-grazing,.68);
        thickness = clamp(vTeaDepth/.0084*(.32+.94*core),.06,1.28);
        opticalPath = .20+.78*thickness;
        // Filter the side return over a fraction of a pixel in a narrow jet.
        // Don't broaden both edges into a white halo or darken its outline.
        pane = smoothstep(.65-min(.14,fwidth(bearing)),.94,bearing) * smoothstep(-.80,-.24,roomRay.y) * (1.0-smoothstep(.77,.97,roomRay.y));
        card = pane * (.10+.51*grazing);
        alpha = .13 + (.24+.44*strength)*core + .24*card + .19*fresnel;
      #elif defined(TEA_SMALL_CUP)
        // Near-vertical porcelain walls keep a deep column almost all
        // the way to the meniscus. The small fan stores the centre and
        // the last wet edge, so recover a curved profile in the fragment.
        thickness = smoothstep(.0013,.0058,vTeaDepth);
        opticalPath = .54+.51*thickness+.24*smoothstep(.005,.019,vTeaDepth);
        card = (.045+.2*pane)*(1.-smoothstep(.0016,.0029,vTeaDepth));
        alpha = .62+.35*thickness;
      #else
        // A wall-thin contact edge sees porcelain; only it, the rolling
        // impact shoulder and truly grazing views get much window radiance.
        // An additive white veil over the whole flat disk turns hongcha pink.
        thickness = clamp(vTeaDepth/(.016*(1.0-.20*grazing)),.04,1.56);
        opticalPath = .24+.78*thickness;
        float edge = 1.0-smoothstep(.0005,.0065,vTeaDepth);
        card = pane*(.008+.26*edge*grazing);
        alpha = .17 + (.32+.45*strength)*smoothstep(.00015,.007,vTeaDepth) + .22*fresnel;
      #endif
      // Temper the strongest extinction bands, not chroma. Lifting them with
      // white instead would turn burnt orange pink and primrose grey again.
      vec3 extinction = -log(max(diffuse,vec3(.002)));
      vec3 dye = exp(-extinction/(1.0+.065*extinction)*opticalPath);
      vec3 transmitted = dye*daylight*mix(.82,.77,strength);
      vec3 woodReturn=vec3(.090,.067,.041)*daylight;
      // Filtered daylight at the sill, not a view-independent white outline.
      vec3 windowReturn=vec3(1.45,1.63,1.64)*daylight;
      outgoingLight=mix(mix(transmitted,woodReturn,fresnel*.76),windowReturn,card)+totalSpecular*(.24+.31*pane);
      diffuseColor.a *= clamp(alpha,.13,.94);
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => jet ? 'villa-room-tea-chord-v3' : smallCup ? 'villa-gongfu-well' : 'villa-room-tea-column-v3';
  return mat;
}
/** A renderer clears uploaded ranges. Reuse the one range as well as the
 * attribute; only the drawn prefix of each staging buffer crosses to GL. */
export function teaBuffer<T extends Float32Array | Uint16Array>(array: T, size: number) {
  const attr = new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage), range = { start: 0, count: 0 };
  return { attr, array, upload(count: number) { range.count = count * size; attr.clearUpdateRanges(); attr.updateRanges.push(range); attr.needsUpdate = true; } };
}
const sections = cupInner.slice(1), rings = sections.map(([r, y]) => Array.from({ length: CUP_SIDES }, (_, i) => {
  const a = i * 2 * Math.PI / CUP_SIDES; return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a));
}));
const shellRadius = (y: number) => {
  for (let i = 1; i < sections.length; i++) {
    const [r, h] = sections[i], [r0, h0] = sections[i - 1];
    if (y <= h) return r0 + (r - r0) * Math.max(0, (y - h0) / (h - h0));
  }
  return sections[sections.length - 1][0];
};
function porcelainBed(x:number,z:number){
  const half=Math.PI/CUP_SIDES,a=Math.atan2(z,x);
  const r=Math.hypot(x,z)*Math.cos(a-(Math.floor(a/(2*half))+.5)*2*half)/Math.cos(half);
  if(r<=sections[0][0])return sections[0][1];
  for(let i=1;i<sections.length;i++){
    const [R,Y]=sections[i],[lo,y]=sections[i-1];if(r<=R)return y+(r-lo)*(Y-y)/(R-lo);
  }
  return .056;
}
const bands = [.10,.20,.33,.49,.67,.82,.92,.971,.989,1];
const across = [-1,-.974,-.87,-.50,0,.50,.87,.974,1];
const sector=2*Math.PI/CUP_SIDES, meridian=Array.from({length:CUP_SIDES/4+1},(_,j)=>[Math.cos(j*sector),Math.sin(j*sector)] as const);
/** Positive half-chord of a 28-sided section at z. */
function chord(r:number,z:number){
  const u=Math.min(1,Math.abs(z)/r), k=Math.min(meridian.length-2,Math.floor(Math.asin(u)/sector));
  const a=meridian[k],b=meridian[k+1];return r*(a[0]+(b[0]-a[0])*(u-a[1])/(b[1]-a[1]));
}
// Each meridian crosses at most three times (the one slight mouth flare),
// plus two cuts at each profile break. Upright: only 28 contour vertices.
const maxCuts = 3 * CUP_SIDES + 2 * sections.length, maxVerts = 1 + maxCuts * bands.length;
export function teaImpactOffset(p: TeaPulse, t: number, x: number, z: number, wetDepth: number) {
  // Slightly elliptical shoulder to the upstream side, not circular decals.
  const d = Math.sqrt(x*x + z*z*1.10);
  if (d > .048 || t < p.start || t > p.last + .55) return 0;
  const retarded = t - d / .24; // ~24 cm/s capillary-gravity wave at λ=22 mm
  const force = teaEase(t, p.start, p.open) * (1 - teaEase(t, p.neck, p.cut + .07));
  const ripple = teaEase(retarded, p.start, p.open) * (1 - teaEase(retarded, p.neck, p.cut + .15));
  const pit = Math.exp(-((d / .0055) ** 2));
  let offset = -.00135 * pit * force + .00048 * (1-pit) * Math.exp(-d/.015) * Math.cos(2*Math.PI*(d/.022 - (t-p.start)*9.5)) * ripple;
  for (let i = 0; i < 3; i++) {
    const a = retarded - teaDropTime(p,i);
    if (a > 0 && a < .19) offset -= .00044 * (1 - .18*i) * Math.sin(45*a) * Math.exp(-19*a - d/.015);
  }
  return offset * (1-teaEase(d,.035,.048)) * Math.min(1, wetDepth / .003);
}
export function teaLiquorSurface(parent: THREE.Object3D, name: string, material: THREE.MeshStandardMaterial) {
  const g = new THREE.BufferGeometry(), pos = teaBuffer(new Float32Array(maxVerts * 3), 3), norm = teaBuffer(new Float32Array(maxVerts * 3), 3);
  const depth = teaBuffer(new Float32Array(maxVerts), 1), idx = teaBuffer(new Uint16Array(maxCuts * (bands.length * 6 - 3)), 1);
  g.setAttribute('position', pos.attr); g.setAttribute('normal', norm.attr); g.setAttribute('teaDepth', depth.attr); g.setIndex(idx.attr); g.setDrawRange(0,0);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,.033,0), .057);
  const mesh = new THREE.Mesh(g,material); mesh.name = name; mesh.renderOrder=1; parent.add(mesh); mesh.visible=false;
  const points = Array.from({length:maxCuts}, () => new THREE.Vector3()), angle = new Float64Array(maxCuts), order: number[] = [];
  const byAngle = (a: number,b: number) => angle[a] - angle[b];
  const levels: number[]=[], spans=new Float64Array(maxCuts), ascending=(a:number,b:number)=>a-b;
  let n=0, cx=0, cy=0, cz=0, c=1, s=0, h=0, lastN=-1;
  let lastVolume=-1,lastPitch=0,lastImpact=-Infinity;
  function cut(a: THREE.Vector3,b: THREE.Vector3) {
    const u = a.y*c-a.z*s-h, v = b.y*c-b.z*s-h;
    if ((u < 0) === (v < 0)) return;
    const p=points[n].lerpVectors(a,b,u/(u-v)); cx+=p.x; cy+=p.y; cz+=p.z; order[n]=n; n++;
  }
  function tilted(wetDepth:number,rise:number){
    // The small final flare at y=.049 is NOT convex: a fan near empty bridges
    // the two sides through a sliver of ceramic. Cut strips at every profile
    // and facet crossing instead. Each triangle now lies in one convex frustum;
    // skip a strip if the last film separates into two real pockets.
    levels.length=n;for(let i=0;i<n;i++)levels[i]=points[i].y;levels.sort(ascending);
    let rows=0,mid=0;
    for(let i=0;i<n;i++){
      const y=levels[i];if(rows && y-levels[rows-1]<1e-9)continue;
      const r=shellRadius(y),span=chord(r,(y*c-h)/s);levels[rows]=y;spans[rows]=span;
      if(span>spans[mid])mid=rows;rows++;
    }
    const cols=across.length, midSlot=mid*cols+Math.floor(cols/2);
    const id=(i:number)=>i===0?midSlot:i===midSlot?0:i; // vertex 0 lies inside the largest wet chord
    let count=0;
    for(let k=0;k<rows;k++){
      const y=levels[k],r=shellRadius(y),z0=THREE.MathUtils.clamp((y*c-h)/s,-r,r);
      for(let j=0;j<cols;j++){
        const i=id(k*cols+j),a=across[j],edge=teaEase(Math.abs(a),.91,1)**2;
        // Keep y fixed within the pottery section. A small shift toward the
        // uphill wall raises the contact line without crossing the glaze.
        const z=Math.max(-r,z0-edge*rise*Math.min(1,s*1.7)/s);
        pos.attr.setXYZ(i,a*(edge?chord(r,z):spans[k]),y,z);
        depth.array[i]=.00022+Math.min(.033,wetDepth,(1-Math.abs(a))*spans[k]*parent.scale.x*1.7,(r-Math.abs(z0))*parent.scale.x*2);
      }
      if(!k)continue;
      const my=(y+levels[k-1])/2;if(Math.abs((my*c-h)/s)>shellRadius(my))continue;
      for(let j=0;j<cols-1;j++){
        const i=(k-1)*cols+j,a=id(i),b=id(i+1),d=id(i+cols),e=id(i+cols+1);
        idx.array[count++]=a;idx.array[count++]=d;idx.array[count++]=e;idx.array[count++]=a;idx.array[count++]=e;idx.array[count++]=b;
      }
    }
    lastN=-1;idx.upload(count);finish(count,rows*cols);
  }
  function update(volume: number, level: number, pitch: number, pulse: TeaPulse | undefined, impactTime: number, hitX: number, hitZ: number) {
    const active = pulse && impactTime >= pulse.start && impactTime < pulse.last+.55;
    const clock = active ? impactTime : -Infinity;
    if (volume===lastVolume && pitch===lastPitch && lastImpact===clock) return;
    lastVolume=volume; lastPitch=pitch; lastImpact=clock;
    mesh.visible=volume>1e-10; if (!mesh.visible) {g.setDrawRange(0,0); return;}
    c=Math.cos(pitch); s=Math.sin(pitch); h=level; n=cx=cy=cz=0;
    for (let r=0;r<rings.length;r++) for(let j=0;j<CUP_SIDES;j++) {
      const a=rings[r][j]; if(r) cut(a,rings[r-1][j]); cut(a,rings[r][(j+1)%CUP_SIDES]);
    }
    if(n<3){mesh.visible=false;g.setDrawRange(0,0);return;}
    const scale=parent.scale.x;
    let low = Infinity;
    for(const [r,y] of sections) low=Math.min(low,y*c-Math.abs(s)*r);
    const wetDepth=Math.max(0,(h-low)*scale), rise=Math.min(.00082,wetDepth*.19) / scale;
    if(s>.12){ tilted(wetDepth,rise);return; }
    cx/=n;cy/=n;cz/=n; order.length=n;
    for(let i=0;i<n;i++){const p=points[i];angle[i]=Math.atan2((p.y-cy)*s+(p.z-cz)*c,p.x-cx);}
    order.sort(byAngle);
    // The fan is centred at the strike point when receiving. Put progressively
    // fewer samples into the quiet outer field; never replace the true contour
    // by an inscribed circle. The impact receiver is upright in both strokes.
    if(pulse && pitch===0){ cx=hitX;cz=hitZ; }
    const write=(i:number,x:number,y:number,z:number,f:number)=>{
      const lift=rise*teaEase(f,.935,1)**2;
      if(lift>0){
        // Climb the sloping wall, rather than raising a horizontal ring through
        // it. At a steep tilt the high-side wall can give two millimetres of
        // gravity-height for one axial millimetre, and the low side can descend.
        const r0=shellRadius(y);let step=Math.min(lift,.056-y), ratio=shellRadius(y+step)/r0;
        let up=step*c-z*(ratio-1)*s;
        if(up<=0){step=Math.max(-lift,.009-y);ratio=shellRadius(y+step)/r0;up=step*c-z*(ratio-1)*s;}
        if(up>0){step*=Math.min(1,lift/up);y+=step;ratio=shellRadius(y)/r0;x*=ratio;z*=ratio;}
      }
      const d=active ? teaImpactOffset(pulse,impactTime,(x-hitX)*scale,(z-hitZ)*scale,wetDepth)*(1-teaEase(f,.74,.94))/scale : 0;
      pos.attr.setXYZ(i,x,Math.max(.009,y+d*c),z-d*s);
      depth.array[i]=.00022+Math.min(.04,Math.max(0,(y+d*c-porcelainBed(x,z))*scale));
    };
    write(0,cx,cy,cz,0);
    for(let k=0;k<bands.length;k++)for(let j=0;j<n;j++){
      const p=points[order[j]], f=bands[k]; write(1+k*n+j,cx+(p.x-cx)*f,cy+(p.y-cy)*f,cz+(p.z-cz)*f,f);
    }
    const count=n*(bands.length*6-3), vertices=1+n*bands.length;
    if(n!==lastN){
      let w=0;
      for(let k=0;k<bands.length;k++)for(let j=0;j<n;j++){
        const a=1+k*n+j,b=1+k*n+(j+1)%n,u=k?a-n:0;
        idx.array[w++]=u;idx.array[w++]=b;idx.array[w++]=a;
        if(k){idx.array[w++]=u;idx.array[w++]=b-n;idx.array[w++]=b;}
      }
      idx.upload(count);lastN=n;
    }
    finish(count,vertices);
  }
  function finish(count:number,vertices:number){
    // Area-weighted normals of just the live triangles (computeVertexNormals
    // includes the unused tail). These give the meniscus its view-dependent lip.
    const xyz=pos.array,nrm=norm.array; nrm.fill(0,0,vertices*3);
    for(let k=0;k<count;k+=3){
      const a=idx.array[k]*3,b=idx.array[k+1]*3,d=idx.array[k+2]*3;
      const ux=xyz[b]-xyz[a],uy=xyz[b+1]-xyz[a+1],uz=xyz[b+2]-xyz[a+2],vx=xyz[d]-xyz[a],vy=xyz[d+1]-xyz[a+1],vz=xyz[d+2]-xyz[a+2];
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
      nrm[a]+=nx;nrm[b]+=nx;nrm[d]+=nx;nrm[a+1]+=ny;nrm[b+1]+=ny;nrm[d+1]+=ny;nrm[a+2]+=nz;nrm[b+2]+=nz;nrm[d+2]+=nz;
    }
    for(let j=0;j<vertices*3;j+=3){
      const len=Math.hypot(nrm[j],nrm[j+1],nrm[j+2]);
      if(len){nrm[j]/=len;nrm[j+1]/=len;nrm[j+2]/=len;}else {nrm[j]=0;nrm[j+1]=c;nrm[j+2]=-s;}
    }
    g.setDrawRange(0,count);pos.upload(vertices);norm.upload(vertices);depth.upload(vertices);
  }
  return {mesh, update};
}
