/** Authoring page only. This exact local helper is fulfilled in memory by the
 * attested Playwright fixture. No SDK export, live hook or three.js copy. */
const assert = (x, why) => { if (!x) throw Error(why); };
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const digest = async a => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)), b => b.toString(16).padStart(2,'0')).join('');
export const faces = [
  { name:'front', look:[0,0,1],  up:[0,1,0],  right:[1,0,0] },
  { name:'right', look:[1,0,0],  up:[0,1,0],  right:[0,0,-1] },
  { name:'left',  look:[-1,0,0], up:[0,1,0],  right:[0,0,1] },
  { name:'up',    look:[0,1,0],  up:[0,0,-1], right:[1,0,0] },
  { name:'down',  look:[0,-1,0], up:[0,0,1],  right:[1,0,0] },
];
const furniture = 'Villa furnishings · oak, linen & terracotta';
// All three authoring tools resolve these exact component paths. The mirror page
// is a standalone attested module, so keep the shared data here, not in the game.
// An opaque chassis and its moving wheel share a material: material identity or
// a prefix like 'pet-feeders/' is never an ownership test.
export const fixedPetSurfaces = [
  ...['living','garden','garage'].map(area => {
    const root=`Villa pet rest furniture/${area}`;
    return {path:[root,`${root}/surface`],material:'villa-companion/coat',glass:false,indoor:area!=='garden'};
  }),
  ...['feeder-powdercoat','feeder-brushed-hardware','feeder-clear-canisters'].map(material => ({
    path:['villa-pet-feeders','pet-feeders/fixtures',`pet-feeders/${material}`], material, glass:material==='feeder-clear-canisters', indoor:false,
  })),
];
export const capturePolicy = {
  // Unknown roots do NOT acquire permission to appear in a permanent reflection.
  // The closed privacy leaves and closed master wardrobe are real geometry.
  staticRoots:['villa-fabric-and-joinery','villa-stair-and-balustrades','villa-mortised-pergola','villa-terraces-and-pool',
    'villa-estate-fence','villa-smart-home',furniture,'Villa garden','villa-driving-course','villa-estate-additions',
    'villa-north-stream','villa-rolling-downs','villa-regional-ground','villa-alpine-retreat','villa-badminton-pavilion','villa-valley-airfield','villa-airport-approach','villa-south-gate','villa-shelter-planting','villa-cultivated-ground',
    'estate-lawn','estate-turf-shoulder','estate-outlying-turf','villa-contact-shadows',
    'villa-landing-library','villa-regional-brook','villa-brook-walk','villa-pasture-blooms'],
  furniture:['Batched villa details','Villa master bedroom','villa-suite-fittings','villa-snooker-table','tea-room/display-wall','bath-doors'],
  fixedPetSurfaces,
  measuredGlass:{master:[2.394,1.274],dressing:[1.416,2.316],ensuite:[4.037,1.217],bath:[1.440,1.340],gym:[2.357,1.857]},
  excluded:'players, live pets/hand-fed dishes/contact shadows, feeder stock/rotors/loose hay/falling grains/servings, aquarium life, drivable vehicles, carried chair/swing, moving gate leaves, vacuum, moving balls/cue, screens, rain, all silver; only the fixed pet beds/perches/hides and empty fitted feeders (including glass) remain alongside the fixed architecture, airport approach and parked civil aircraft',
};

/** Permit the registered empty furnishings themselves, not any contents added
 * below a fixture group now or later. A missing, replaced or ambiguous fixed
 * surface invalidates the authoring capture instead of quietly losing a room. */
export function mirrorPetFurniture(scene) {
  const roots=new Set(), keep=new Set(), excluded=[];
  for(const s of capturePolicy.fixedPetSurfaces) {
    let parent=scene;
    for(const [i,name] of s.path.entries()) {
      const matches=parent.children.filter(o=>o.name===name);
      assert(matches.length===1,`Missing or ambiguous fixed pet furniture: ${s.path.join(' > ')}`);
      const o=matches[0]; keep.add(o); if(i===0)roots.add(o);
      assert(o.visible && !o.userData.animated && !o.animations.length,`Animated/hidden fixed fitting: ${name}`);
      if(i===s.path.length-1) assert(o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh && !o.isSkinnedMesh && !o.morphTargetInfluences &&
        o.geometry?.userData.villaRigidBatch===true && o.geometry.attributes.position.count>=3 && o.material?.visible &&
        o.material.name===s.material && o.material.transparent===s.glass && (s.glass ? o.material.opacity>0 && o.material.opacity<1 : o.castShadow),`Invalid fixed mesh: ${name}`);
      else assert(o.isGroup,`Expected fixed fixture owner: ${name}`);
      parent=o;
    }
  }
  const prune=parent=>{for(const child of parent.children) {if(keep.has(child))prune(child);else excluded.push(child);}};
  for(const root of roots)prune(root);
  return {roots,excluded};
}

/** Local camera right/up/front --> Villa world. This yields -X screen-right
 * for the +Z-facing mirror capture, as does Three's actual camera.lookAt(). */
export function toWorld([x,y,z], axis) { return [-axis[2]*x+axis[0]*z, y, axis[0]*x+axis[2]*z]; }
export function faceLookup(d, core, border) {
  let k=0, front=d[2];
  for(let i=1;i<faces.length;i++) { const v=dot(d,faces[i].look); if(v>front){front=v;k=i;} }
  const c=(core+2*border-1)/2, f=faces[k];
  // readPixels starts at the BOTTOM. A 2px rendered guard band supplies real
  // samples for bilinear footprints either side of a 90-degree face edge.
  return [k,c+core*.5*dot(d,f.right)/front,c+core*.5*dot(d,f.up)/front];
}
export function projectedLookup(u,v,core,border) {
  const x=u+v-1, y=u-v;
  return faceLookup([x,y,Math.max(0,1-Math.abs(x)-Math.abs(y))],core,border);
}
export function opaque(bytes,length) {
  if (bytes.length !== length) return false;
  for (let i=3;i<length;i+=4) if (bytes[i]!==255) return false;
  return true;
}

/** Decode exposure-one Reinhard/sRGB to actual scene radiance before bilinear
 * filtering. Each sample comes from one of FIVE furnished GL views, not art. */
export function projectFaces(raw, core, border, n) {
  const side=core+2*border;
  assert(raw.length===5 && raw.every(b=>opaque(b,side*side*4)), 'Wrong extent or nonopaque GL face');
  const light=Float64Array.from({length:256},(_,i)=>{const s=i/255,c=s<=.04045?s/12.92:((s+.055)/1.055)**2.4;return c/Math.max(1-c,1/64);});
  const encode=E=>{const c=E/(1+E);return 255*(c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055);};
  const rgba=new Uint8ClampedArray(n*n*4);
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const [f,s,t]=projectedLookup((i+.5)/n,(j+.5)/n,core,border), x=Math.floor(s), y=Math.floor(t);
    const p=raw[f], a=4*(y*side+x), fy=t-y, fx=s-x, q=(j*n+i)*4;
    for(let k=0;k<3;k++) rgba[q+k]=encode((1-fy)*((1-fx)*light[p[a+k]]+fx*light[p[a+k+4]])+fy*((1-fx)*light[p[a+k+side*4]]+fx*light[p[a+k+side*4+4]]));
    rgba[q+3]=255;
  }
  return rgba;
}

export function measureGlass(scene, sites, camera) {
  scene.updateMatrixWorld(true);
  const result={}, materials=new Map(), point=camera.position.clone(), normal=point.clone();
  for(const [room,site] of Object.entries(sites)) {
    const ax=site.axis, right=toWorld([1,0,0],ax), lo=[Infinity,Infinity], hi=[-Infinity,-Infinity];
    const found=new Set(); let vertices=0, faceOffset=-Infinity;
    scene.traverseVisible(o=>{
      if(!o.isMesh) return;
      const mats=(Array.isArray(o.material)?o.material:[o.material]).filter(m=>m.userData.villaMirrorRoom===room);
      if(!mats.length) return;
      assert(!Array.isArray(o.material)&&!o.isInstancedMesh, `Unreviewed glass grouping: ${room}`);
      mats.forEach(m=>found.add(m)); const p=o.geometry.getAttribute('position'), n=o.geometry.getAttribute('normal');
      for(let i=0;i<p.count;i++) {
        normal.fromBufferAttribute(n,i).transformDirection(o.matrixWorld);
        if(dot(normal.toArray(),ax)<.97) continue;
        point.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
        const w=point.toArray().map((v,k)=>v-site.eye[k]), t=dot(w,ax);
        if(Math.abs(t)>.13) continue; // exclude the separate little tilted makeup compact in the same material batch
        const v=[dot(w,right),w[1]];
        for(let j=0;j<2;j++) {lo[j]=Math.min(lo[j],v[j]);hi[j]=Math.max(hi[j],v[j]);}
        vertices++; faceOffset=Math.max(faceOffset,t);
      }
    });
    const extent=hi.map((x,i)=>x-lo[i]);
    assert(found.size===1 && vertices>=4 && extent.every((v,i)=>Math.abs(v-capturePolicy.measuredGlass[room][i])<.08)
      && hi.every((v,i)=>Math.abs(v+lo[i])<.08) && faceOffset<=.005, `Wrong mirror site/face: ${room}, width,height=${extent}, offset=${faceOffset}`);
    result[room]={extent:extent.map(v=>+v.toFixed(4)), faceOffset:+faceOffset.toFixed(5), vertices};
    materials.set(room,[...found][0]);
  }
  return { result, materials };
}

export async function startCapture({release, recipe}) {
  const abi=await import(release.entry);
  assert(abi.id==='villa' && abi.version===release.version && abi.apiVersion===1,'Imported Villa ABI disagrees with pinned descriptor');
  const game=new abi.VillaGame({canvas:document.querySelector('canvas'),logicalWidth:640,logicalHeight:400,
    isDarkTheme:()=>false,isZhLang:()=>false,isPixelMode:()=>false,getRecord:()=>null,reportScore(){},requestShellRender(){},assetUrl:p=>release.base+p});
  try {
    await game.prepare(); // intentionally NO start/RAF, simulation advances or input
    const owner=game.scene, scene=owner?.scene, renderer=owner?.renderer;
    assert(scene && renderer && !game.running,'Offline survey needs the actual stopped Villa renderer');
    for(const [handle,keys] of [[owner.groundSwatches,['turf','gravel','timber']],[owner.roomSwatches,['oak','limestone','plaster']]]) {
      const state=await handle?.ready;
      assert(state && keys.every(k=>state[k]==='decoded'),'Refusing to photograph missing/fallback surface samples: '+JSON.stringify(state));
    }
    const survey=await owner.surveyedSun?.ready;
    assert(survey?.sun==='decoded' && survey.contact==='decoded','Missing fixed exterior/room contact fields for mirror survey');
    const daylight=owner.surveyedSun?.room?.map;
    assert(daylight?.isData3DTexture && daylight.image.data?.length>1000,'Furnished room daylight field missing');
    const gl=renderer.getContext(), info=gl.getExtension('WEBGL_debug_renderer_info'), gpu=info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    // Three r185 requests an alpha CHANNEL even for an opaque Villa renderer;
    // its opaque clear and actual per-pixel alpha, not that creation flag, matter.
    assert(gl instanceof WebGL2RenderingContext && /SwiftShader/i.test(gpu) && renderer.getClearAlpha()===1 && renderer.outputColorSpace==='srgb'
      && gl.getParameter(gl.RED_BITS)===8 && gl.getParameter(gl.DEPTH_BITS)>=16,`Unexpected capture GL path: ${gpu}, alpha=${renderer.getClearAlpha()}, output=${renderer.outputColorSpace}`);
    if(owner.roomMirrors) await owner.roomMirrors.ready; // ignored during capture; only the independently baked study needs them
    const panes=measureGlass(scene,recipe.sites,owner.camera), furnitureRoot=scene.getObjectByName(furniture);
    assert(furnitureRoot && capturePolicy.furniture.every(n=>furnitureRoot.children.some(o=>o.name===n)), 'Incomplete fitted furniture roots');
    const southernLand=release.standalone?'south-park':'villa-south-gate';
    for(const name of ['villa-rolling-downs','villa-regional-ground','villa-alpine-retreat','villa-badminton-pavilion','villa-valley-airfield','villa-airport-approach',southernLand]) {
      const landscape=scene.children.find(o=>o.name===name);let faces=0;
      landscape?.traverseVisible(o=>{if(o.isMesh)faces+=o.geometry.index?.count??o.geometry.attributes.position.count;});
      assert(faces>0,'Missing permanent landscape in the room survey: '+name);
    }
    const keepRoots=new Set(capturePolicy.staticRoots), keptDirect=o=>o===owner.sun||o===owner.hemi||o===owner.ambient||(!o.name&&o.isMesh&&o.material===owner.sky);
    const petFurniture=mirrorPetFurniture(scene), exclude=[...petFurniture.excluded];
    for (const [name,parts] of [['villa-landing-library',['landing-library/joinery','landing-library/editions']],
      ['villa-brook-walk',['brook-walk/bedded-joints-and-shoulders','brook-walk/riven-flags','brook-walk/broken-herbaceous-margin']]]) {
      const root=scene.children.find(o=>o.name===name);assert(root && parts.every(p=>root.children.some(o=>o.isMesh&&o.name===p&&o.visible)),`Missing permanent fitting: ${name}`);
      for(const child of root.children)if(!parts.includes(child.name))exclude.push(child);
    }
    const brook=scene.children.find(o=>o.name==='villa-regional-brook');assert(brook?.children.some(n=>n.name.startsWith('brook/valley-')),'Missing extended brook landscape');
    for(const n of brook.children)if(!n.name.startsWith('brook/valley-'))exclude.push(n); // No permanently baked moving flow pattern.
    const meadow=scene.children.find(o=>o.name==='villa-pasture-blooms');
    const crowns=new Set(['west','north','east'].flatMap(p=>['meadowsweet','clary','oat'].map(f=>`pasture-blooms/${p}/${f}`)));
    assert(meadow && scene.getObjectByName('estate-outlying-turf')?.isMesh,'Missing surrounding pasture');
    for(const plant of meadow.children){if(!crowns.delete(plant.name))exclude.push(plant);
      else assert(plant.isInstancedMesh && plant.count>0 && !plant.animations.length && !plant.material.transparent,`Invalid fitted flower field: ${plant.name}`);}
    assert(!crowns.size,'Missing permanently rooted flower fields');
    // Only the permanent range, conifer stock and built court enter the room plates.
    for(const o of scene.getObjectByName('villa-alpine-retreat').children)if(o.name!=='villa-alpine-static')exclude.push(o);
    const practice=scene.getObjectByName('villa-badminton-practice');assert(practice,'Missing mobile practice stock');exclude.push(practice);
    if(release.standalone){
      assert(!scene.getObjectByName('villa-south-gate')&&scene.getObjectByName('villa/collection'),'Unexpected standalone furnishing set');
      keepRoots.add(southernLand);
    } else for(const o of scene.getObjectByName('villa-south-gate').children)if(o.name!=='gate/masonry-and-fittings')exclude.push(o);
    for(const o of scene.children) if(!keptDirect(o)&&!keepRoots.has(o.name)&&!petFurniture.roots.has(o)) exclude.push(o);
    for(const o of furnitureRoot.children) if(!capturePolicy.furniture.includes(o.name)) exclude.push(o);
    // Keep actual road mesh and hardware, but no driving state or transient under it.
    for(const o of scene.getObjectByName('villa-driving-course')?.children??[]) if(o.name!=='garden-road') exclude.push(o);
    const s=game.state;
    Object.assign(s,{seated:null,snookerActive:false,fireplace:false,faucetOn:false,aquariumOn:false,gaming:false,displayLights:false});
    Object.assign(s.bathDoors,{west:false,east:false,progressW:0,progressE:0});
    for(const hinge of Object.values(s.wardrobes.wardrobes)) Object.assign(hinge,{open:false,progress:0});
    s.grillLids.fill(false);
    for(const name of ['west-near','west-far','east-near','east-far']) {
      const o=scene.getObjectByName('bath-door-'+name);
      assert(o?.userData.openFraction===0&&o.position.z===o.userData.closedZ,'Unsealed privacy leaf: '+name);
      let frit=false; o.traverse(child=>{if(child.isMesh&&child.material.name==='bath-door-privacy-frit'&&!child.material.transparent)frit=true;});
      assert(frit,'Missing opaque privacy treatment: '+name);
    }
    // As in actual play, soft CPU GL uses room daylight, cutouts, alpha blending,
    // emissive fittings and the six room slots, not another live shadow pass/IBL.
    assert(owner.lowSpec && !renderer.shadowMap.enabled && !scene.environment,'Expected game software lighting path');
    return { game,owner,scene,renderer,gl,gpu,recipe,panes,exclude,cam:owner.camera.clone(),initialTone:renderer.toneMapping };
  } catch (e) { await game.destroy(); throw e; }
}

function lighting(cap,room,layer,position) {
  const {game,owner,recipe}=cap, s=game.state, home=s.home, dark=layer>=2, lit=(layer&1)!==0;
  Object.assign(home,{timeOfDay:dark?'night':'day',darkness:+dark,weather:'clear',rain:0}); s.evening=dark;
  const lamp=recipe.lights[room]; assert(lamp in home.roomLights && lamp in home.lightLevels, 'Wrong switched lamp: '+room);
  for(const k of Object.keys(home.roomLights)) { home.roomLights[k]=lit&&k===lamp; home.lightLevels[k]=Number(home.roomLights[k]); }
  owner.updateActivities(0,s);
  owner.prepareVisuals(0,s,position); // actual material updates, atmosphere, room-light slots and exposure
  assert((owner.scene.getObjectByName('villa-home-light-slot-0')?.intensity>0)===lit,'Switch did not reach physical room-light slots');
  for(const o of cap.exclude) o.visible=false;
  for(const m of cap.panes.materials.values()) m.visible=false; // opaque backplate/frame remains; never bake another reflection
}

function aim(cap,xyz,look,up,fov,w,h) {
  const {cam,renderer}=cap;
  renderer.setPixelRatio(1); renderer.setSize(w,h,false); renderer.setRenderTarget(null); renderer.setScissorTest(false);
  cam.position.set(...xyz); cam.up.set(...up); cam.lookAt(xyz[0]+look[0],xyz[1]+look[1],xyz[2]+look[2]);
  cam.fov=fov; cam.aspect=w/h; cam.near=.02; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  const real=cam.getWorldDirection(cam.position.clone()).toArray();
  assert(dot(real,look)/Math.hypot(...look)>.99999999, 'Incorrect optical camera basis');
}
function draw(cap) {
  const {gl,owner,renderer,cam}=cap, frame=renderer.info.render.frame;
  owner.drawWorld(cam);
  assert(renderer.info.render.frame>frame && renderer.info.render.calls>0 && renderer.info.render.triangles>100,'No actual furnished WebGL draw');
  const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
  gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  const error=gl.getError(); assert(!error&&!gl.isContextLost(),'Lost/failed mirror readback: '+error);
  return pixels;
}
/** The Villa canvas is cleared opaque, but e.g. material cutouts can write
 * fractional coverage to the default framebuffer's alpha channel. Composite
 * the actual premultiplied game surface over explicit zero incident radiance,
 * exactly as a canvas blit does. Never turn the raw alpha into opaque RGB by
 * ignoring it, unpremultiplying it yourself, or discarding the cutout meshes. */
function matteFrame(cap,raw,w,h) {
  assert(w*h*4===raw.length,'Wrong frame size');
  let partial=0, min=255;for(let i=3;i<raw.length;i+=4) {const a=raw[i];if(a!==255)partial++;min=Math.min(min,a);}
  assert(partial<w*h || min>0,'No opaque room coverage');
  const c=cap.matte??=document.createElement('canvas'); if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  const ctx=c.getContext('2d',{alpha:false,willReadFrequently:true});assert(ctx,'Missing opaque authoring blit');
  ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.drawImage(cap.renderer.domElement,0,0);
  const top=ctx.getImageData(0,0,w,h).data;
  assert(opaque(top,w*h*4),'Incomplete composited face');
  const bottom=new Uint8Array(top.length);for(let y=0;y<h;y++)bottom.set(top.subarray(y*w*4,(y+1)*w*4),(h-y-1)*w*4);
  return {bottom,canvas:c,partial,min};
}
function summary(bytes) {
  let s=0, ss=0; const hist=new Uint32Array(256);
  for(let i=0;i<bytes.length;i+=4){const y=.2126*bytes[i]+.7152*bytes[i+1]+.0722*bytes[i+2];s+=y;ss+=y*y;hist[Math.round(y)]++;}
  const n=bytes.length/4, mean=s/n;
  return {mean:+mean.toFixed(3),sd:+Math.sqrt(ss/n-mean*mean).toFixed(3),levels:hist.reduce((n,x)=>n+Number(x>0),0)};
}
const urlOf=(canvas,format,quality)=>{const s=canvas.toDataURL('image/'+format,quality), prefix='data:image/'+format+';base64,';assert(s.startsWith(prefix),'Browser did not encode '+format);return s.slice(prefix.length);};
// Independent optical audit of the visible IN-GAME silver. Empty or occluded
// geometry, a fixed painted UV, a room mixup, day at night or Y inversion must
// not pass just because the artist could save an attractive frame. The extra
// ID pass and all readbacks below exist only in this offline study.
function auditPane(cap,room,actual) {
  const {cam,renderer,recipe}=cap, m=cap.panes.materials.get(room), {eye,axis,lo,hi}=recipe.sites[room];
  const compile=m.onBeforeCompile, key=m.customProgramCacheKey, k=key.call(m), shader={vertexShader:'',fragmentShader:'',uniforms:{}};
  compile.call(m,shader,renderer);
  const map=shader.uniforms.villaMirrorPlate?.value, weights=shader.uniforms.villaMirrorWeights?.value?.toArray();
  assert(map?.isDataArrayTexture && map.name==='room-radiance/'+room && map.image.depth===4 && weights, 'Wrong or absent installed texture: '+room);
  let mask;
  try {
    m.onBeforeCompile=(s,r)=>{compile.call(m,s,r);s.fragmentShader=s.fragmentShader.replace('#include <dithering_fragment>','#include <dithering_fragment>\n gl_FragColor = vec4(1.,0.,1.,1.);');};
    m.customProgramCacheKey=()=>k+'|offline-mirror-id';m.needsUpdate=true; mask=draw(cap);
  } finally {m.onBeforeCompile=compile;m.customProgramCacheKey=key;m.needsUpdate=true;}
  const w=cap.gl.drawingBufferWidth,h=cap.gl.drawingBufferHeight, pixels=map.image.data, size=map.image.width,
    right=toWorld([1,0,0],axis), origin=cam.position.toArray(), face=cap.panes.result[room].faceOffset,
    plane=eye.map((v,k)=>v+axis[k]*face), at=cam.position.clone();
  const linear=Float64Array.from({length:256},(_,i)=>{const s=i/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;});
  const a=[],b=[];let covered=0;
  for(let y=2;y<h-2;y+=3)for(let x=2;x<w-2;x+=3){
    const j=4*(y*w+x);if(mask[j]<254||mask[j+1]>1||mask[j+2]<254)continue;covered++;
    const d=at.set((x+.5)*2/w-1,(y+.5)*2/h-1,.5).unproject(cam).sub(cam.position).normalize().toArray(), n=dot(d,axis);
    if(n>=-.001)continue;
    const t=dot(plane.map((v,k)=>v-origin[k]),axis)/n, p=origin.map((v,k)=>v+t*d[k]);
    // Stay well inside the flat face and away from anti-aliased trim/compact.
    const q=p.map((v,k)=>v-plane[k]), [width,height]=cap.panes.result[room].extent;
    if(Math.abs(dot(q,right))>width*.45||Math.abs(q[1])>height*.45)continue;
    const r=d.map((v,k)=>v-2*n*axis[k]), start=p.map((v,k)=>Math.max(lo[k]+.0001,Math.min(hi[k]-.0001,v)));
    const exit=Math.min(...r.map((v,k)=>Math.abs(v)<1e-10?Infinity:((v>0?hi:lo)[k]-start[k])/v));
    const hit=start.map((v,k)=>v+exit*r[k]-eye[k]), sx=dot(hit,right),sy=hit[1],len=Math.abs(sx)+Math.abs(sy)+Math.max(0,dot(hit,axis));
    const ix=Math.max(0,Math.min(size-1,Math.floor(size*(.5+.5*(sx+sy)/len)))),iy=Math.max(0,Math.min(size-1,Math.floor(size*(.5+.5*(sx-sy)/len))));
    let predicted=0;
    for(let layer=0;layer<4;layer++)if(weights[layer])for(let k=0;k<3;k++){
      const c=linear[pixels[4*((layer*size+iy)*size+ix)+k]];predicted+=weights[layer]*[.2126,.7152,.0722][k]*c/Math.max(1-c,1/64);
    }
    // Compress highlights before comparing to the real ACES display value.
    a.push((predicted/(1+predicted))**.48); b.push((.2126*actual[j]+.7152*actual[j+1]+.0722*actual[j+2])/255);
  }
  assert(covered*9>w*h*.025 && a.length>400, 'Actual glass is hidden/off camera: '+room);
  const mean=v=>v.reduce((z,x)=>z+x,0)/v.length, A=mean(a),B=mean(b);
  let aa=0,bb=0,ab=0;for(let i=0;i<a.length;i++){aa+=(a[i]-A)**2;bb+=(b[i]-B)**2;ab+=(a[i]-A)*(b[i]-B);}
  const correlation=ab/Math.sqrt(aa*bb),sd=Math.sqrt(bb/b.length);
  assert(correlation>.77 && sd>.014, `Visible ${room} glass does not match its finite room lookup (correlation ${correlation}, sd ${sd})`);
  return {pixels:a.length,visibleFraction:+(covered*9/(w*h)).toFixed(4),glassLuma:+B.toFixed(4),sd:+sd.toFixed(4),correlation:+correlation.toFixed(4)};
}
export function eyeView(cap,room,mode) {
  // Explicit, separate study output; never used as a plate or as its source SHA.
  const {recipe,renderer}=cap, {eye,axis}=recipe.sites[room], from=mode==='source', offset=mode==='left'?-.70:mode==='right'?.70:0;
  const add=toWorld([offset, from?0:.035, from?0:2.08],axis), p=eye.map((v,i)=>v+add[i]);
  lighting(cap,room,mode==='night'?2:1,{x:p[0],y:p[1],z:p[2]});
  if(!from) {
    assert(cap.owner.roomMirrors?.states?.[room]==='decoded',room+' has no installed photograph; rebuild the candidate before the glass study');
    cap.panes.materials.get(room).visible=true;
  }
  renderer.toneMapping=cap.initialTone;
  // From the room camera look towards the actual bed/island, rather than a
  // detail-free patch of plaster straight across a very wide bedroom.
  const target=from?toWorld(room==='master'?[-.80,-.16,1]:[0,-.10,1],axis):eye.map((v,i)=>v-p[i]);
  aim(cap,p,target,[0,1,0],from?80:51,768,480); const matte=matteFrame(cap,draw(cap),768,480);
  const png=urlOf(matte.canvas,'png'); // save BEFORE the optional ID mask draw
  return {png,eye:p,stats:summary(matte.bottom),optics:from?null:auditPane(cap,room,matte.bottom)};
}
export async function captureRoom(cap,room) {
  const {recipe,renderer}=cap, {eye,axis}=recipe.sites[room], {core,border,size:n,quality}=recipe;
  const side=core+2*border, fov=2*Math.atan(side/core)*180/Math.PI, facesSHA256=[], projectedSHA256=[], stats=[];
  const atlas=document.createElement('canvas'); atlas.width=n; atlas.height=4*n;
  const ctx=atlas.getContext('2d'); assert(ctx,'No authoring canvas');
  try {
    for(let layer=0;layer<4;layer++) {
      lighting(cap,room,layer,{x:eye[0],y:eye[1],z:eye[2]});
      renderer.toneMapping=2; // Three.ReinhardToneMapping: E/(1+E). Keep actual lit geometry, not display-mapped ACES pixels.
      renderer.toneMappingExposure=1;
      const raw=[], hashes=[];let partial=0,minAlpha=255;
      for(const face of faces){
        aim(cap,eye,toWorld(face.look,axis),toWorld(face.up,axis),fov,side,side);
        const pixels=draw(cap); assert(cap.gl.drawingBufferWidth===side&&cap.gl.drawingBufferHeight===side,'Wrong capture resolution');
        const matte=matteFrame(cap,pixels,side,side);partial+=matte.partial;minAlpha=Math.min(minAlpha,matte.min);
        raw.push(matte.bottom); hashes.push(await digest(pixels)); // authenticate ORIGINAL pre-composite GL bytes too
      }
      const rgba=projectFaces(raw,core,border,n), data=new ImageData(rgba,n,n);
      ctx.putImageData(data,0,layer*n); facesSHA256.push(hashes); projectedSHA256.push(await digest(rgba)); stats.push({...summary(rgba),partial,minAlpha});
      assert(stats[layer].sd>4 && stats[layer].levels>35, `Blank/underexposed room ${room}/${layer}: ${JSON.stringify(stats[layer])}`);
    }
    assert(stats[2].mean<stats[0].mean && stats[2].mean<stats[3].mean, `Off/night optics did not get darker: ${room} ${JSON.stringify(stats)}`);
    return {room,glass:cap.panes.result[room],facesSHA256,projectedSHA256,stats,encoded:urlOf(atlas,'webp',quality)};
  } finally { atlas.width=atlas.height=0; }
}
