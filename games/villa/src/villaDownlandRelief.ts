import { inSouth, southHeight } from './villaSouth.js';
import { brookIndex, excavateBrookValley, VILLA_BROOK_STATIONS } from './villaBrookSurvey.js';
import { brookTriangleY, surveyBrookLand, VILLA_BROOK_TURF, villaBrookTurfHeight } from './villaBrookLandscape.js';
import { VILLA_AIRFIELD, VILLA_APRON_SERVICE_Y, villaAirfieldPavementContains, villaPrivateApronContains, villaPrivateWalkContains } from './villaAirfieldLayout.js';
import { villaAirportApproachContains, villaAirportApproachEdgeDistance, villaAirportRoadbedHeight } from './villaAirportApproachLayout.js';
import { VILLA_ESTATE_BOUNDS as estate, villaEstateContains, villaTerrainGroundHeight, villaTerrainHeight } from './villaEstateLayout.js';

/** A plan of grass-covered folds. Each stroke surveys one long *open* crest:
 * [across-valley coordinate, transverse breadth, relief in metres] at equally
 * spaced stations along X or Z. Strokes lean into one another at the corners;
 * their shoulders and the saddles between them are parts of ONE height field. */
type Section = readonly [across: number, breadth: number, lift: number];
interface Fold { along: 'x' | 'z'; first: number; step: number; lean: number; sections: Section[] }
const folds: Fold[] = [
  // The west foreground shoulder opens into a combe opposite the terrace,
  // reaches back towards the fence further south, then turns away again.
  { along:'z', first:-150, step:48, lean:-.21, sections:[
    [-112,27,0],[-77,25,5],[-83,24,11],[-85,22,7.5],[-65,20,3.8],[-82,25,6],[-68,24,10],[-97,25,8],[-84,29,5],[-118,30,0],
  ] },
  { along:'z', first:-190, step:51, lean:.17, sections:[
    [-182,40,0],[-153,39,12],[-160,40,22],[-141,38,24],[-150,36,21],[-162,35,10],[-125,39,18],[-138,40,23],[-161,45,11],[-150,47,8],[-161,50,0],
  ] },
  { along:'z', first:-194, step:66, lean:-.15, sections:[
    [-229,46,0],[-220,44,21],[-210,39,18],[-229,41,29],[-204,39,15],[-213,43,24],[-175,42,15],[-191,48,0],
  ] },
  // The north shoulder runs obliquely behind the stream, low in its middle;
  // a much broader, skewed divide comes through the opening, not on top of it.
  { along:'x', first:-224, step:43, lean:-.18, sections:[
    [-112,27,0],[-130,28,4],[-108,28,6],[-80,27,9],[-91,24,7],[-105,21,5.8],[-90,24,9],[-116,29,11],[-112,24,6],[-125,29,4],[-119,30,7],[-136,32,0],
  ] },
  { along:'x', first:-250, step:50, lean:.20, sections:[
    [-159,44,0],[-177,41,14],[-153,37,20],[-163,37,26],[-185,44,17],[-153,35,14],[-157,38,24],[-181,47,21],[-160,42,12],[-144,38,14],[-166,42,0],
  ] },
  // On the east the nearest backslopes are BEHIND the airfield. Their long
  // southern limb sweeps west towards the outside of the airport road's bend.
  { along:'z', first:-173, step:47, lean:-.22, sections:[
    [204,32,0],[199,27,8],[197,24,6],[188,21,11],[200,23,8],[189,25,13],[202,27,8],[151,29,7],[144,27,10],[178,33,6],[161,39,0],
  ] },
  { along:'z', first:-207, step:56, lean:.22, sections:[
    [259,45,0],[230,42,13],[242,38,22],[262,40,20],[246,35,19],[257,40,24],[226,37,15],[247,45,21],[218,39,17],[235,45,10],[226,49,0],
  ] },
  // The south view looks across the grain. A low finger projects from the
  // south-west; the high ground behind it moves further away to the east.
  { along:'x', first:-193, step:46, lean:.19, sections:[
    [218,28,0],[229,29,5],[216,25,7],[192,27,11],[219,21,5],[247,22,7],[256,22,9],[219,27,12],[207,29,8],[226,31,5],[238,35,0],
  ] },
  { along:'x', first:-230, step:50, lean:-.19, sections:[
    [272,40,0],[251,40,12],[267,38,17],[279,44,22],[270,34,13],[292,36,19],[309,39,23],[298,45,13],[257,39,16],[275,42,19],[299,46,0],
  ] },
  { along:'x', first:-234, step:70, lean:.13, sections:[
    [333,51,0],[324,49,15],[314,46,22],[345,49,29],[350,46,19],[344,49,25],[318,46,13],[349,52,0],
  ] },
];

/** Uniform cubic B-splines give both the plan and section a continuous tangent
 * and curvature. Evaluate each longitudinal station just once, not again for
 * every vertex across the same fold. The survey is discarded after meshing. */
function section(f: Fold, along: number): Section | undefined {
  const u = (along-f.first)/f.step, last = f.sections.length-1;
  if (u<=-1 || u>=last+1) return;
  const i=Math.floor(u), t=u-i, v=1-t;
  const a=f.sections[Math.max(0,i-1)]!, b=f.sections[Math.max(0,i)]!;
  const c=f.sections[Math.min(last,i+1)]!, d=f.sections[Math.min(last,i+2)]!;
  const wa=v*v*v/6, wb=(4-6*t*t+3*t*t*t)/6, wc=(4-6*v*v+3*v*v*v)/6, wd=t*t*t/6;
  return [wa*a[0]+wb*b[0]+wc*c[0]+wd*d[0], wa*a[1]+wb*b[1]+wc*c[1]+wd*d[1], wa*a[2]+wb*b[2]+wc*c[2]+wd*d[2]];
}
export function downlandSurvey(xs: readonly number[], zs: readonly number[]) {
  const cuts=folds.map(f=>({east:f.along==='x', lean:f.lean, rows:(f.along==='x' ? xs : zs).map(s=>section(f,s))}));
  return (i: number, j: number) => {
    const x=xs[i]!, z=zs[j]!, foot=1.8+.83*Math.sin(x/43+z/57+.84*Math.sin(z/68))+.56*Math.cos(z/33-x/59);
    let relief=0;
    for (const f of cuts) {
      const row=f.rows[f.east ? i : j]; if (!row) continue;
      let s=((f.east ? z : x)-row[0])/row[1];
      if (Math.abs(s)>4.6) continue; // Sub-millimetric tails do not contribute to the skyline.
      s *= 1+f.lean*s/Math.sqrt(1+s*s);
      const h=row[2]*Math.exp(-s*s); relief+=h*h*h;
    }
    // Soft union, not addition: intersecting toes do not fill up their valley
    // or produce a pointed summit. Two shallow sheltered vales bend BETWEEN
    // the longer crests where the road and airfield open onto the downs.
    const east=(x-(222+.035*z+6*Math.sin(z/51-.6)))/17, eastRun=(z-22)/153;
    const south=(z-(263+.094*x+7*Math.sin(x/56-.72)))/19, southRun=(x-32)/147;
    const swale=.54*Math.exp(-east*east-eastRun**4)+.48*Math.exp(-south*south-southRun**4);
    return foot+Math.cbrt(relief)*(1-Math.min(.72,swale));
  };
}

/** Pure height surveys shared by the indexed grass geometry and airborne
 * clearance. Sampling interpolates the very same alternating TRIANGLES; it
 * does not re-evaluate a smooth function between sparse distant stations. */
const cx=(estate.minX+estate.maxX)/2, cz=(estate.minZ+estate.maxZ)/2;
export const easeDowns=(a:number,b:number,v:number)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
function stations(first:number, bands:ReadonlyArray<readonly [number,number]>) {
  const points=[first];
  for(const [end,pitch] of bands){const n=Math.ceil((end-first)/pitch);for(let i=1;i<=n;i++)points.push(first+(end-first)*i/n);first=end;}
  return points;
}
export interface VillaGrassSurvey { xs:number[]; zs:number[]; heights:Float32Array }
function grid(xs:number[], zs:number[], sample:(x:number,z:number,i:number,j:number)=>number):VillaGrassSurvey {
  const heights=new Float32Array(xs.length*zs.length),cut=xs===homeXs?new Uint8Array(heights.length):null;
  for(let j=0;j<zs.length;j++)for(let i=0;i<xs.length;i++){
    const k=j*xs.length+i,raw=sample(xs[i]!,zs[j]!,i,j);
    heights[k]=excavateBrookValley(raw,xs[Math.max(0,i-1)]!,xs[Math.min(xs.length-1,i+1)]!,zs[Math.max(0,j-1)]!,zs[Math.min(zs.length-1,j+1)]!);
    if(cut&&raw-heights[k]!>.001)cut[k]=1;
  }
  if(cut){
    // A conservative fairing pass rounds the shoulder between intersecting
    // tributary slopes. It only removes material, so even a cell straddling
    // the river stays below its bed. Leave uncut crests and their sky intact.
    const nx=xs.length,nz=zs.length;
    for(let pass=0;pass<3;pass++){
      const previous=heights.slice();
      for(let j=1;j<nz-1;j++)for(let i=1;i<nx-1;i++){
        const k=j*nx+i,v=previous[k]!;if(!(cut[k]||cut[k-1]||cut[k+1]||cut[k-nx]||cut[k+nx]))continue;
        const across=(previous[k-1]!+previous[k+1]!+previous[k-nx]!+previous[k+nx]!)*.16;
        const corners=(previous[k-nx-1]!+previous[k-nx+1]!+previous[k+nx-1]!+previous[k+nx+1]!)*.09;
        heights[k]=Math.min(v,across+corners);
      }
    }
  }
  return {xs,zs,heights};
}
const homeXs=stations(-315,[[-205,14],[-100,8.8],[-44,6.5],[cx,7.1],[65,8.5],[162,8],[227,8.5],[365,15]]);
const homeZs=stations(-267,[[-169,14],[-60,7.5],[cz,8],[166,8],[238,7],[300,10],[412,15]]);
// Keep the existing open sightlines across the original east meadow. No
// copied airfield is left there. Farther out its crests pass between the old
// house and the newly distant terminal, as real intervening ground should.
const meadow=[[estate.minX-4,estate.minZ-4],[74,-88],[164,-88],[164,108],[estate.maxX+4,estate.maxZ+3],[estate.minX-4,estate.maxZ+3]];
function meadowDistance(x:number,z:number){
  let nearest=Infinity,inside=true;
  for(let i=0;i<meadow.length;i++){
    const a=meadow[i]!,b=meadow[(i+1)%meadow.length]!,dx=b[0]-a[0],dz=b[1]-a[1],ax=x-a[0],az=z-a[1];
    if(dx*az-dz*ax<0)inside=false;
    const t=Math.max(0,Math.min(1,(ax*dx+az*dz)/(dx*dx+dz*dz)));nearest=Math.min(nearest,(ax-t*dx)**2+(az-t*dz)**2);
  }
  return inside?0:Math.sqrt(nearest);
}
// Blend both overlapping terrain surveys down below the apron / strip.
function estateGrade(x:number,z:number){
  const field=Math.hypot(Math.max(68-x,x-202,0),Math.max(-18-z,z-192,0));
  const strip=Math.hypot(Math.max(85-x,x-2420,0),Math.max(70-z,z-356,0));
  const drive=Math.min(Math.hypot(x-14,Math.max(213-z,0)),Math.hypot(Math.max(0,x-14),z-Math.min(340,291-.26*x)));
  const pad=Math.hypot(Math.max(160-x,x-353,0),Math.max(-16-z,z-49,0));
  return easeDowns(0,113,Math.min(field,strip))*easeDowns(0,58,pad)*easeDowns(11,94,drive);
}
let home:VillaGrassSurvey|undefined, region:VillaGrassSurvey|undefined;
export function villaHomeDownsSurvey():VillaGrassSurvey {
  if(home)return home;
  const relief=downlandSurvey(homeXs,homeZs),gradeCap=(d:number)=>.42*d*d/(d+6);
  return home=grid(homeXs,homeZs,(x,z,i,j)=>{
    const site=meadowDistance(x,z)-10;if(site<=0)return -1.43;
    const road= villaAirportApproachEdgeDistance(x,z,85)-25;if(road<=0)return -1.43;
    const h=relief(i,j), roadInfluence=road<60?(h/gradeCap(road))**4*(1-easeDowns(42,60,road)):0;
    // A low shoulder frames the south avenue without intruding on the runway.
    const shoulder=14*Math.exp(-(((x-101)/32)**2+((z-372)/25)**2));
    return -1.43+shoulder*easeDowns(0,20,412-z)+estateGrade(x,z)*easeDowns(0,49,Math.min(x+315,365-x,z+267,412-z))*h/(1+(h/gradeCap(site))**4+roadInfluence)**.25;
  });
}
/** Safe flight box is INSET from the rendered horizon; it is not a clipping
 * rectangle for scenery. There is at least 3.2 km of land beyond any side. */
export const VILLA_FLIGHT_LAND_BOUNDS={minX:-1200,maxX:4200,minZ:-1050,maxZ:1570} as const;
export const VILLA_REGION_MESH_BOUNDS={minX:-11000,maxX:13800,minZ:-4350,maxZ:4900} as const;
// A few very distant lateral stations carry the valley out of the full flight
// frustum, including an ultra-wide corner (far measures view Z, not radius).
const regionXs=[VILLA_REGION_MESH_BOUNDS.minX,-9200,-7400,-5800,...stations(-4200,[[-750,460],[-330,125],[275,85],[950,33],[1115,23],[1610,45],[2350,300],[3050,350],[3350,165],[3900,190],[4800,470]]),6200,7800,9700,VILLA_REGION_MESH_BOUNDS.maxX];
const regionZs=stations(-4350,[[-1280,400],[-600,120],[-315,55],[100,45],[260,18],[710,56],[4900,355]]);
export function villaRegionalGrassSurvey():VillaGrassSurvey {
  if(region)return region;
  const {runway:r}=VILLA_AIRFIELD;
  const bench={minX:70,maxX:r.maxX+25,minZ:207,maxZ:315};
  return region=grid(regionXs,regionZs,(x,z)=>{
    // A hidden overlap, not a coplanar patch at the edge of the historic turf.
    const apronMargin=Math.max(Math.abs(x-cx),Math.abs(z-cz));
    const beyondHome=easeDowns(350,470,apronMargin);if(!beyondHome)return -1.46;
    const crease=(offset:number,breadth:number,lift:number)=>lift*Math.exp(-((offset/breadth)**2));
    // Two differently meandering ridges on each side of the valley, and a
    // broad cross-grain rise east of the field. These are landforms, not a dome.
    const undulation=4.4+3.7*Math.sin(.0093*x+.003*z)*Math.cos(.0073*z-.0027*x);
    const folds=crease(x-3740,590,104)*Math.exp(-(((z+1935)/516)**2))
      +crease(x-3470-90*Math.cos(z/244),330,91+18*Math.sin(z/192))
      +crease(z+87+46*Math.sin(x/138),66,19+7*Math.sin(x/109))
      +crease(z+390+52*Math.sin(x/194),137,43+21*Math.cos(x/167))
      +crease(z-351+46*Math.sin(x/129),68,21+8*Math.sin(x/119-.7))
      +crease(z-606+62*Math.cos(x/193),118,46+19*Math.cos(x/145))
      +crease(x-1265-54*Math.cos(z/174),106,36+19*Math.cos(z/136))
      +crease(x+461+49*Math.sin(z/177),117,38+13*Math.sin(z/171))
      +crease(z+868-57*Math.cos(x/196),119,38+12*Math.sin(x/196))
      +crease(z-803+47*Math.sin(x/152),107,34+15*Math.cos(x/182))
      +crease(z+1249+58*Math.cos(x/198),154,48+17*Math.sin(x/211));
    // Flatten BOTH threshold approaches, not just the terminal centre. A
    // genuine low meadow continues under the asphalt and the bench earthworks.
    const field=Math.hypot(Math.max(0,bench.minX-x,x-bench.maxX),Math.max(0,bench.minZ-z,z-bench.maxZ));
    const alley=Math.abs(x-(r.minX+r.maxX)/2), final=Math.max(easeDowns(38,193,alley),easeDowns(205,475,Math.max(r.minZ-z,z-r.maxZ)));
    const dist= villaAirportApproachEdgeDistance(x,z,160), verge=easeDowns(32,142,dist);
    const bed=villaAirportRoadbedHeight(x,z,villaTerrainGroundHeight)-.96;
    const low=bed+(undulation+folds*final-bed)*verge;
    const altitude=.25+(low-.25)*easeDowns(0,125,field);
    // A shallow basin under the independent north massif. Do not run a second
    // broad ridge through its close face: a fully fogged meadow otherwise cuts
    // a beige shelf across the lit snow and dark shale at the roof and in flight.
    // The eastern side of the sheltered basin rejoins the north valley
    // divide just beyond the actual end of the snow range (x=776). Keeping
    // the old flat foreland another hundred metres past this shoulder cuts a
    // sightline through all three ridges in the new drainage direction.
    const foot=x>0?1-easeDowns(625,825,x):1-easeDowns(645,908,-x);
    const basin=foot*easeDowns(-909,-752,z)*(1-easeDowns(-310,-151,z));
    const foreland=altitude+( -.58+.31*Math.sin(x/133)-altitude)*basin;
    const natural=-1.46+(foreland+1.46)*beyondHome*estateGrade(x,z);
    // Shape the supporting ground too, leaving clearance for the finer
    // surface and avoiding a deep gully below the southern fairways.
    if(z<=230 || x>=1900 || x<=-9600)return natural;
    const deck=southHeight(x,z)-1.46;
    return Math.min(deck,Math.max(natural,Math.min(26,deck)*easeDowns(395,608,z)));
  });
}
const bracket=(points:number[],v:number)=>{let lo=0,hi=points.length-1;while(lo+1<hi){const m=(lo+hi)>>>1;if(points[m]!<=v)lo=m;else hi=m;}return lo;};
export function villaGrassTriangleHeight({xs,zs,heights:h}:VillaGrassSurvey,x:number,z:number):number {
  if(x<xs[0]!||x>xs[xs.length-1]!||z<zs[0]!||z>zs[zs.length-1]!)return -Infinity;
  const i=bracket(xs,x),j=bracket(zs,z),u=(x-xs[i]!)/(xs[i+1]!-xs[i]!),v=(z-zs[j]!)/(zs[j+1]!-zs[j]!),k=j*xs.length+i;
  const a=h[k]!,b=h[k+1]!,c=h[k+xs.length]!,d=h[k+xs.length+1]!;
  if((i+j)%2)return u+v<=1?a+(b-a)*u+(c-a)*v:d+(b-d)*(1-v)+(c-d)*(1-u);
  return u>=v?a+(b-a)*u+(d-b)*v:a+(d-c)*u+(c-a)*v;
}
export function villaRegionalMeadowHeight(x:number,z:number):number {
  return Math.max(villaBrookTurfHeight(x,z),villaGrassTriangleHeight(villaRegionalGrassSurvey(),x,z));
}
const underlyingGrass=(x:number,z:number)=>Math.max(villaRegionalMeadowHeight(x,z),villaGrassTriangleHeight(villaHomeDownsSurvey(),x,z));
let brookLand:ReturnType<typeof surveyBrookLand>|undefined;
export function villaBrookLandSurvey(){
  if(brookLand)return brookLand;
  const {xs,zs,heights}=villaRegionalGrassSurvey(),nx=xs.length,b=VILLA_BROOK_TURF;
  return brookLand=surveyBrookLand(underlyingGrass,(x0,x1,z0,z1)=>{
    let floor=Infinity;
    for(let j=bracket(zs,z0),je=bracket(zs,z1)+1;j<=je;j++)for(let i=bracket(xs,x0),ie=bracket(xs,x1)+1;i<=ie;i++)floor=Math.min(floor,heights[j*nx+i]!);
    return x0>=b.minX&&x1<=b.maxX&&z0>=b.minZ&&z1<=b.maxZ?Math.max(b.y,floor):floor;
  });
}
/** Exact bed, active banks and grassed slopes, including their shared diagonal.
 * No per-pose resurvey or scan of the entire watercourse. */
export function villaBrookedGroundHeight(x:number,z:number){
  let ground=underlyingGrass(x,z);
  if(x<VILLA_BROOK_STATIONS[0]!.x||x>VILLA_BROOK_STATIONS[VILLA_BROOK_STATIONS.length-1]!.x)return ground;
  const i=brookIndex(x),spine=VILLA_BROOK_STATIONS,s=spine[i]!,t=(x-s.x)/(spine[i+1]!.x-s.x);
  if(Math.abs(z-(s.z+t*(spine[i+1]!.z-s.z)))>390)return ground;
  const land=villaBrookLandSurvey(),a=land[i],b=land[i+1];
  if(a&&b){for(const side of ['north','bed','south'] as const)ground=Math.max(ground,brookTriangleY(a[side],b[side],t,z));}
  else {const local=villaTerrainGroundHeight(x,z);if(local<0)ground=Math.max(ground,local);}
  return ground;
}
/** Wheel/altimeter contact. Houses, decorative trees and the separately owned
 * snow massif are obstacles, not alternative landing surfaces. */
export function villaFlightGroundHeight(x:number,z:number):number {
  if(!Number.isFinite(x)||!Number.isFinite(z))return 0;
  if(z>180&&inSouth(x,z))return villaTerrainHeight(x,z);
  if(villaPrivateApronContains(x,z))return VILLA_APRON_SERVICE_Y;
  if(villaAirfieldPavementContains(x,z)||villaPrivateWalkContains(x,z))return VILLA_AIRFIELD.pavementY;
  if(villaEstateContains(x,z))return villaTerrainHeight(x,z);
  if(villaAirportApproachContains(x,z,0,true))return villaAirportRoadbedHeight(x,z,villaTerrainGroundHeight);
  const onBench=x>=62&&x<350&&z>=(x<214?0:122)&&z<=276||x>=136&&x<=184&&z>=-16&&z<=0?-.02:
    x>=350&&x<=2350&&z>=140&&z<=364?-.03:-Infinity;
  return Math.max(onBench,villaBrookedGroundHeight(x,z));
}
