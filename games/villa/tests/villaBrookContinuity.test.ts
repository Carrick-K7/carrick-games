import * as THREE from 'three';
import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import { VILLA_BROOK_HOME as core,VILLA_BROOK_STATIONS as river,brookIndex,brookMix as mix,brookRim,villaBrookBankClearance } from '../src/villaBrookSurvey.js';
import { VILLA_BROOK_TURF } from '../src/villaBrookLandscape.js';
import { createVillaBrookTurfGeometry } from '../src/villaBrookTurf.js';
import { addVillaBrookReaches } from '../src/villaBrookReaches.js';
import { VILLA_FLIGHT_LAND_BOUNDS as box,VILLA_REGION_MESH_BOUNDS as horizon,villaBrookLandSurvey,villaFlightGroundHeight } from '../src/villaDownlandRelief.js';
import { createVillaStreamModel } from '../src/villaStreamModel.js';
import { addVillaRegionalGround,addVillaRollingDowns,villaExposedMeadowFinish } from '../src/villaRollingDowns.js';
import { createVillaFenceBankGeometry } from '../src/villaFenceBank.js';
import { createVillaTerrainGeometry } from '../src/villaTerrainModel.js';
import { VILLA_AIRPORT_APPROACH_STATIONS,villaApproachOffset } from '../src/villaAirportApproachLayout.js';
import { VILLA_AIRFIELD,VILLA_PRIVATE_WALK } from '../src/villaAirfieldLayout.js';
import { VILLA_FLIGHT_SCENIC } from '../src/villaFlightRoute.js';
import { villaAlpineSurfaceHeight } from '../src/villaAlpineRetreatRange.js';

type Mesh=THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
const scene=new THREE.Group(),ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),origin=new THREE.Vector3();
let near:ReturnType<typeof createVillaStreamModel>,reaches:THREE.Group,water:Mesh[],ground:Mesh[],grass:Mesh[],turf:Mesh,legacy:Mesh[];
const audit=(...v:unknown[])=>{if(process.env.VILLA_BROOK_AUDIT)console.info(...v);};
function channel(x:number){const i=brookIndex(x),s=river[i]!,b=river[i+1]!,t=(x-s.x)/(b.x-s.x);return {z:mix(s.z,b.z,t),w:mix(s.halfWidth,b.halfWidth,t),y:mix(s.level,b.level,t),i,t};}
const hits=(meshes:THREE.Object3D[],x:number,z:number)=>{ray.set(origin.set(x,360,z),down);return ray.intersectObjects(meshes,false);};
const height=(meshes:THREE.Object3D[],x:number,z:number)=>hits(meshes,x,z)[0]?.point.y??-Infinity;
beforeAll(()=>{
  near=createVillaStreamModel(scene);reaches=addVillaBrookReaches(scene,near.water);const meshes=reaches.children as Mesh[];
  water=meshes.filter(m=>m.name.startsWith('brook/water'));ground=meshes.filter(m=>m.name.startsWith('brook/valley'));
  const old=near.root.getObjectByName('villa-stream-basin-and-banks') as Mesh;
  const m=new THREE.MeshStandardMaterial();turf=new THREE.Mesh(createVillaBrookTurfGeometry(),m);
  const lawn=new THREE.Mesh(createVillaTerrainGeometry('shared'),m),fence=new THREE.Mesh(createVillaFenceBankGeometry(),m);scene.add(turf,lawn,fence);
  grass=[turf,lawn,fence,...addVillaRollingDowns(scene).children as Mesh[],...addVillaRegionalGround(scene).children as Mesh[]];
  legacy=[old];near.root.traverse(o=>{if(o instanceof THREE.Mesh&&o!==old&&o!==near.water)legacy.push(o as Mesh);});scene.updateMatrixWorld(true);
});
afterAll(()=>{const mats=new Set<THREE.Material>();scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();mats.add(o.material);}});for(const m of mats){(m as Mesh['material']).normalMap?.dispose();m.dispose();}scene.clear();});

describe('North brook through the estate holes, grazed valleys and county horizon',()=>{
  it('carves the actual grass layers UNDER the continuous bed, including original mouths, tile boundaries and points between sections',()=>{
    let leastDepth=Infinity,bedError=0,cover=Infinity,rays=0;
    const xs=[-43.999,-44.001,65.999,66.001,-42.219,64.218,-40.01,62.01,-55.2,83.1,-83.6,161.7,-329.001,-328.999,350.999,351.001,-344.002,330.998,767.009,1352.001];
    const rows=river.filter((s,i)=>(i<core.start||i>core.end)&&i%8===0);for(const s of rows){const k=river.indexOf(s);if(k+1<river.length)xs.push(mix(s.x,river[k+1]!.x,.413));}
    for(const x of xs){const s=channel(x),nearby=x>=river[core.start]!.x&&x<=river[core.end]!.x;
      const wet=nearby?[near.water]:water,bottom=nearby?[legacy[0]!]:ground;
      for(const f of [-.83,0,.64]){const z=s.z+f*s.w,level=height(wet,x,z),bed=height(bottom,x,z);
        expect(level,`water ${x},${z}`).toBeCloseTo(s.y,3);expect(bed,`bed ${x},${z}`).toBeGreaterThan(-60);
        const d=level-bed;leastDepth=Math.min(leastDepth,d);expect(d).toBeGreaterThan(.056);
        const native=height(grass,x,z);cover=Math.min(cover,bed-native);expect(native,`exposed grass ${x},${z}`).toBeLessThan(bed-.055);
        expect(villaAlpineSurfaceHeight(x,z)??-Infinity).toBeLessThan(bed-.05);
        bedError=Math.max(bedError,Math.abs(villaFlightGroundHeight(x,z)-bed));rays++;
      }
      for(const side of [-1,1]){expect(height(wet,x,s.z+side*(s.w+.032))).toBe(-Infinity);expect(height(bottom,x,s.z+side*(s.w+.25))).toBeGreaterThan(s.y+.002);}
    }
    expect(bedError).toBeLessThan(.001);audit('vertical rays',{rays,leastDepth,cover,bedError});
  });
  it('agrees on opposing dry banks, thalweg and floodplain triangle heights, with a buried seam, not an upright apron',()=>{
    const sections=villaBrookLandSurvey();let minimum=Infinity,maximum=-Infinity,wide=0,tight=0,positiveBars=0,negativeBars=0,worst=0;
    for(let i=1;i+1<river.length;i+=5){const a=sections[i],b=sections[i+1];if(!a||!b)continue;
      const s=river[i]!,f=.37,x=mix(s.x,river[i+1]!.x,f),width=2*s.tx*s.halfWidth;minimum=Math.min(minimum,width);maximum=Math.max(maximum,width);
      if(s.tx<.72)tight++;if(width>9)wide++;if(s.bar>.38){positiveBars++;expect(s.south).toBeGreaterThan(s.north);expect(a.bed[5]!.z).toBeLessThan(s.z);}
      if(s.bar<-.38){negativeBars++;expect(s.north).toBeGreaterThan(s.south);expect(a.bed[5]!.z).toBeGreaterThan(s.z);}
      for(const side of ['north','south'] as const){const arow=a[side],brow=b[side],k=side==='north'?0:arow.length-1;
        const edgeZ=mix(arow[k]!.z,brow[k]!.z,f),edgeY=mix(arow[k]!.y,brow[k]!.y,f);
        expect(height(grass,x,edgeZ),`exposed terrain hem ${x} ${side}`).toBeGreaterThan(edgeY+.045);
        for(const j of [1,3]){const z=mix(mix(arow[j]!.z,brow[j]!.z,f),mix(arow[j+1]!.z,brow[j+1]!.z,f),.41);
          worst=Math.max(worst,Math.abs(villaFlightGroundHeight(x,z)-Math.max(height(ground,x,z),height(grass,x,z))));}
      }
    }
    expect(worst).toBeLessThan(.002);expect(maximum/minimum).toBeGreaterThan(3.8);expect(Math.min(tight,wide,positiveBars,negativeBars)).toBeGreaterThan(4);audit('floodplain',{minimum,maximum,tight,wide,positiveBars,negativeBars,worst});
  });
  it('keeps full road lanes, terminal, boarding and both runway thresholds on the dry side of the measured bank rims',()=>{
    let road=Infinity,field=Infinity;
    for(const s of VILLA_AIRPORT_APPROACH_STATIONS)for(const side of [-1,0,1]){const p=villaApproachOffset(s,side*(s.half+3));road=Math.min(road,villaBrookBankClearance(p.x,p.z));}
    for(const parcel of [VILLA_AIRFIELD.runway,VILLA_AIRFIELD.apron,VILLA_AIRFIELD.privateApron,VILLA_AIRFIELD.taxiway,...VILLA_AIRFIELD.connectors])for(let x=parcel.minX-7;x<=parcel.maxX+8;x+=2)for(let z=parcel.minZ-16;z<=parcel.maxZ+17;z+=4)field=Math.min(field,villaBrookBankClearance(x,z));
    for(const p of [VILLA_AIRFIELD.terminal,...VILLA_PRIVATE_WALK])field=Math.min(field,villaBrookBankClearance(p.x,p.z));
    expect(road).toBeGreaterThan(75);expect(field).toBeGreaterThan(78);
    for(const s of river.filter((_,i)=>i%17===0)){expect(villaBrookBankClearance(s.x,s.z)).toBeLessThan(-1);for(const side of [-1,1])expect(Math.abs(villaBrookBankClearance(s.x,brookRim(s,side)))).toBeLessThan(1e-7);}
    audit('grass clearance',{road,field});
  });
  it('uses the real period, downstream texture frame, and measured water column, not a second repeating world-space blue material',()=>{
    const chart=near.water.geometry,finish=near.water.material,shore=chart.getAttribute('uv'),program={...THREE.ShaderLib.standard,uniforms:{}};
    finish.onBeforeCompile(program as Parameters<typeof finish.onBeforeCompile>[0],{} as THREE.WebGLRenderer);
    expect(program.vertexShader).toContain('villaMeasuredDepth = brookDepth');expect(program.fragmentShader).toContain('column = villaMeasuredDepth');expect(program.fragmentShader).toContain('villaAlong(ripple, normalize(villaSection.xy))');
    const phase=(program.uniforms as Record<string,{value:THREE.Vector4}>).villaWaterPhase!.value,pixels=finish.normalMap!.version;
    let vertices=0,seams=0;const shared=new Map<string,number[]>();
    for(const mesh of water){expect(mesh.material).toBe(finish);const g=mesh.geometry,p=g.getAttribute('position'),uv=g.getAttribute('uv'),fr=g.getAttribute('waterSection'),d=g.getAttribute('brookDepth');
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),i=brookIndex(x),s=[river[i]!,river[i+1]!].sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0]!,z=p.getZ(j),across=z-s.z;
        expect(Math.hypot(fr.getX(j),fr.getY(j))).toBeCloseTo(1,6);expect(uv.getX(j)).toBeCloseTo(s.arc+s.tz*across,2);expect(uv.getY(j)).toBeCloseTo(s.tx*across,3);
        const col=j%5;if(col===0||col===4){expect(d.getX(j)).toBe(0);expect(fr.getZ(j)).toBe(col===0?-1:1);}
        else expect(d.getX(j)).toBeGreaterThan(.15);
        if(j<5||j>=p.count-5){const key=`${x}/${col}`,face=[p.getY(j),z,uv.getX(j),uv.getY(j),fr.getX(j),fr.getY(j),fr.getW(j),d.getX(j)];if(shared.has(key)){expect(face).toEqual(shared.get(key));seams++;}else shared.set(key,face);
          if((s===river[core.start]||s===river[core.end])&&(col===0||col===4)){const k=(s===river[core.start]?0:shore.count-2)+(col===4?1:0);expect(uv.getX(j)).toBe(shore.getX(k));expect(uv.getY(j)).toBe(shore.getY(k));}
        }vertices++;
      }
    }
    expect(seams).toBe(5*(water.length-2));near.update(2,.6);const before=phase.toArray();near.update(2,.6);expect(phase.toArray()).toEqual(before);near.update(2.125,.6);expect(phase.toArray()).not.toEqual(before);expect(finish.normalMap!.version).toBe(pixels);audit('chart',{vertices,seams});
  });
  it('shows the continuation above the real landscape from a crossing, both banks, a roof and the normal touring circuit in both directions',()=>{
    const sources=[...legacy,...grass,...ground,...water,near.water];const points:[string,number,number,number,number[],number[]][]=[
      ['bridge',0,1.73,-38,[-45,-49,-53,-61,-69,-85],[67,72,79,85,94,104]],
      ['north bank',-4.6,1.65,-44.2,[-45,-48,-52,-60,-75],[67,72,83,92,98]],
      // The south bank station stands just east of the bridge. The meandering
      // course now carries the creek's westward continuation behind the
      // bridge's own railing from further east, so the eye has to stand near
      // the bridge to see the brook leave the property in BOTH directions.
      ['south bank',12,1.65,-33,[-45,-53,-60,-69],[67,72,78,83,103]],
      ['roof',-16.5,8.85,-11.7,[-45,-54,-62,-84,-107],[67,76,89,110,129]],
    ];
    for(const [i,xs] of [[3,[-150,-75,98,145,240,330]],[6,[160,230,360,490,680,800,900]]] as const){const v=VILLA_FLIGHT_SCENIC[i]!;points.push([`flight leg ${i}`,v.x,v.y+1.875,v.z,[...xs.slice(0,3)],[...xs.slice(3)]]);}
    for(const [label,x,y,z,left,right] of points){const counts=[left,right].map(list=>list.filter(east=>{
      const p=channel(east),target=new THREE.Vector3(east,p.y,p.z);ray.set(origin.set(x,y,z),target.clone().sub(origin).normalize());const top=ray.intersectObjects(sources,false)[0];return top&&water.includes(top.object as Mesh);
    }).length);expect(Math.min(...counts),label+' lacks a visible reach').toBeGreaterThan(0);audit('visible',label,counts);}
  });
  it('leaves the actual upland grass visible at the former dark sawtooth and crescent pixels',()=>{
    const layers=[...grass,...ground];
    // Posed standing and rooftop cameras from the native 640 × 359 software
    // raster. A high-reaching floodplain once put dark underlay-coloured
    // triangles ON these sunlit hills, notably at (480,163) and (179,187).
    const views=[{eye:[-31.9,1.65,-36.25],to:[-73,-.20,-43],pixels:[[421,166],[446,169],[480,163],[486,162],[534,140],[355,157],[345,160]]},
      {eye:[-9.8,8.85,-15.8],to:[-50,7.8,-105],pixels:[[14,198],[42,201],[57,191],[93,200],[179,187],[184,191],[208,182]]}];
    for(const v of views){const camera=new THREE.PerspectiveCamera(64,1168/657,.065,1020);camera.position.fromArray(v.eye);camera.lookAt(new THREE.Vector3().fromArray(v.to));camera.updateMatrixWorld();
      for(const [u,w] of v.pixels){ray.setFromCamera(new THREE.Vector2(2*(u+.5)/640-1,1-2*(w+.5)/359),camera);const front=ray.intersectObjects(layers,false)[0];
        expect(front?.object.name,`floodplain climbed the hillside at ${u},${w}`).toBe('downs/north-west');
        const m=front!.object as Mesh,g=m.geometry,face=front!.face!,ids=[face.a,face.b,face.c],bary=new THREE.Vector3();
        const vs=ids.map(k=>new THREE.Vector3().fromBufferAttribute(g.attributes.position!,k));THREE.Triangle.getBarycoord(front!.point,vs[0]!,vs[1]!,vs[2]!,bary);
        const weighted=(attr:string)=>ids.reduce((out,k,j)=>out.addScaledVector(new THREE.Vector3().fromBufferAttribute(g.attributes[attr]!,k),bary.getComponent(j)),new THREE.Vector3());
        const color=new THREE.Color(),normal=new THREE.Vector3(),p=front!.point;expect(villaExposedMeadowFinish(p.x,p.z,color,normal)).toBeCloseTo(p.y,4);
        expect(weighted('color').distanceTo(new THREE.Vector3(color.r,color.g,color.b))).toBeLessThan(.00001);expect(weighted('normal').normalize().dot(normal)).toBeGreaterThan(.99999);}}
  });
  it('extends beyond the far CORNERS of even an ultrawide flight frustum anywhere inside the legal box; budgets native indexed sectors',()=>{
    const far=3300,vertical=Math.tan(68*Math.PI/360),corner=far*Math.hypot(1,vertical,vertical*32/9),freeEye=2;
    expect(river[0]!.x).toBe(horizon.minX);expect(river.at(-1)!.x).toBe(horizon.maxX);
    const gaps=[box.minX-river[0]!.x,river.at(-1)!.x-box.maxX];for(const d of gaps)expect(d-freeEye).toBeGreaterThan(corner+500);
    let tris=0,bytes=0;expect(reaches.children.length).toBeLessThanOrEqual(20);
    for(const m of reaches.children as Mesh[]){expect(m.frustumCulled&&!m.matrixAutoUpdate&&!m.castShadow).toBe(true);expect(m.onBeforeRender).toBe(THREE.Mesh.prototype.onBeforeRender);const g=m.geometry;
      expect(g.index!.array).toBeInstanceOf(Uint16Array);tris+=g.index!.count/3;bytes+=g.index!.array.byteLength;
      for(const a of Object.values(g.attributes)){bytes+=a.array.byteLength;expect(Array.from(a.array).every(Number.isFinite)).toBe(true);}}
    expect(tris).toBeLessThan(26_000);expect(bytes).toBeLessThan(720*1024);
    const tu=turf.geometry.getAttribute('uv'),tp=turf.geometry.getAttribute('position');for(let i=0;i<tp.count;i+=17){expect(tu.getX(i)).toBeCloseTo((tp.getX(i)-VILLA_BROOK_TURF.minX)/2.5,4);expect(tu.getY(i)).toBeCloseTo((VILLA_BROOK_TURF.maxZ-tp.getZ(i))/2.5,4);}
    audit('budget and horizon',{tris,bytes,meshes:reaches.children.length,gaps,corner,arcKm:(river.at(-1)!.arc-river[0]!.arc)/1000,turfTris:turf.geometry.index!.count/3});
  });
});
