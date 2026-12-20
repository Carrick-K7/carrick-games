import { inSouth } from './villaSouth.js';
import { drawSouthMap } from './villaSouthMap.js';
import { DATA_FONT, TITLE_FONT, UI_FONT } from './villaTypography.js';
import { VILLA_SCENIC_ROAD } from './villaDriving.js';
import { VILLA_AIRFIELD } from './villaAirfieldLayout.js';
import { VILLA_APRON_CAR_PARK, VILLA_APRON_CAR_PARK_MID, VILLA_APRON_CAR_PARK_NORTH, VILLA_PRIVATE_PROMENADE, VILLA_PRIVATE_STANDS } from './villaPrivateApron.js';
import { VILLA_PRIVATE_TAXI_OUT } from './villaAirfieldLayout.js';
import { drawVillaApronGuide } from './villaApronGuide.js';
import { VILLA_BADMINTON, villaBadmintonContains } from './villaBadmintonLayout.js';
import { VILLA_GLASS_WALKWAY } from './villaGlassWalkway.js';
import { VILLA_AIRPORT_ASPHALT_OUTLINE, VILLA_FLIGHT_MAP_BOUNDS, VILLA_AIRPORT_MAP_BOUNDS } from './villaAirportApproachLayout.js';
import { VILLA_ESTATE_ROAD_PATHS, VILLA_GARAGE_DRIVE } from './villaDrivingCourse.js';
import { VILLA_ELEVATOR } from './villaElevator.js';
import {
  VILLA_EAST_WALL as EAST, VILLA_ESTATE_BOUNDS, VILLA_ESTATE_FIELDS,
  VILLA_GARAGE_EXTENT, VILLA_NORTH_WALL as NORTH, VILLA_POND_BOUNDS,
  VILLA_SOUTH_WALL as SOUTH, VILLA_WEST_WALL as WEST,
} from './villaEstateLayout.js';
import { VILLA_VEGETABLE_BEDS } from './villaGarden.js';
import { VILLA_BATH_SLIDING_LEAVES, type VillaBathDoorState } from './villaBathDoors.js';
import { VILLA_ROAD_SPECS, VILLA_ROAD_VEHICLES } from './villaFleet.js';
import { villaCarNavigationLabel, type VillaCarNavigationDestination } from './villaCarNavigation.js';
import { VILLA_STREAM_BRIDGE, VILLA_STREAM_PATH } from './villaStream.js';
import { VILLA_STREAM_PAVILION } from './villaStreamPavilion.js';
import { VILLA_ESTATE_TREE_RING } from './villaEstateTreeRing.js';
import { VILLA_BROOK_STATIONS, brookIndex } from './villaBrookSurvey.js';
import { VILLA_PASTURE_BLOOM_DRIFTS } from './villaPastureBloomsLayout.js';
import { VILLA_LANDING_SHELVES } from './villaLandingLibraryData.js';
import { BROOK_WALK_ROWS } from './villaBrookWalkLayout.js';
import { POOL, STAIR_HOLE, VILLA_BLOCKS, VILLA_ROOMS, villaFloor, type VillaPosition } from './villaWorld.js';
import type { VillaDrivingState } from './villaDriving.js';
import type { VillaPetsState } from './villaPets.js';

export interface VillaMapButton {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export interface VillaMapDrawOptions {
  zh: boolean;
  dark: boolean;
  compact: boolean;
  touchMode: boolean;
  scale: number;
  mapFloor: number;
  panel: { x: number; y: number; w: number; h: number };
  close: { x: number; y: number; w: number; h: number };
  tabs: readonly VillaMapButton[];
  position: VillaPosition;
  yaw: number;
  apronGuide?:boolean;
  journey?: { destination:VillaCarNavigationDestination; points:readonly {x:number;z:number}[] };
  state: {
    driving: VillaDrivingState;
    pickup: VillaDrivingState;
    suv: VillaDrivingState; roadster?:VillaDrivingState; cabriolet?:VillaDrivingState;
    scooter: { x: number; z: number; yaw: number };
    pets: VillaPetsState;
    bathDoors: VillaBathDoorState;
  };
}

/** Auto-select the Estate & stream overview whenever the visitor stands outside
 * the 1F plan bounds (north stream/bridge, south fields/pond/loop, or far flanks),
 * so the orange position marker is always visible when opening the map. */
export function villaDefaultMapFloor(p: VillaPosition): number {
  const groundWest = Math.min(WEST.outer - 2, POOL.minX - 2);
  const groundEast = VILLA_GARAGE_EXTENT.maxX + 3;
  const northMinZ = NORTH.outer - 2;
  if (p.z >= 24 || p.z < northMinZ || p.x < groundWest || p.x > groundEast || p.y>12 || villaBadmintonContains(p.x,p.z)) return -1;
  return villaFloor(p.y);
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius = 8) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill();
}

function eased(progress: number): number {
  const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  return p * p * (3 - 2 * p);
}

function drawEstateOverview(ctx: CanvasRenderingContext2D, opts: VillaMapDrawOptions) {
  const { zh, dark, compact, scale: s, panel, position, yaw, state } = opts;
  if (position.z>180 && inSouth(position.x,position.z))return drawSouthMap(ctx,opts);
  const estate=VILLA_ESTATE_BOUNDS,r=position.y>12||position.x>220||position.z>210?VILLA_FLIGHT_MAP_BOUNDS:VILLA_AIRPORT_MAP_BOUNDS;
  const regional=opts.journey?.destination==='airport' || position.x>estate.maxX || position.x<estate.minX || position.z>estate.maxZ || position.z<estate.minZ || position.y>12;
  const b=regional?{minX:Math.min(r.minX,position.x-12),maxX:Math.max(r.maxX,position.x+12),minZ:Math.min(r.minZ,position.z-12),maxZ:Math.max(r.maxZ,position.z+12)}
    :{minX:estate.minX-10,maxX:estate.maxX+10,minZ:estate.minZ-7,maxZ:estate.maxZ+9};
  const top = panel.y + (compact ? 57 * s : 133), height = Math.max(20, panel.h - (compact ? 84 * s : 167));
  const scale = Math.min(Math.max(20, panel.w - 36 * s) / (b.maxX - b.minX), height / (b.maxZ - b.minZ));
  const left = panel.x + (panel.w - (b.maxX - b.minX) * scale) / 2;
  const mx = (x: number) => left + (x - b.minX) * scale, mz = (z: number) => top + (z - b.minZ) * scale;
  const rect = (minX: number, maxX: number, minZ: number, maxZ: number, color: string) => {
    ctx.fillStyle = color; ctx.fillRect(mx(minX), mz(minZ), (maxX - minX) * scale, (maxZ - minZ) * scale);
  };
  ctx.save(); ctx.beginPath(); ctx.rect(left, top, (b.maxX - b.minX) * scale, (b.maxZ - b.minZ) * scale); ctx.clip();
  rect(b.minX, b.maxX, b.minZ, b.maxZ, dark ? '#293e31' : '#c5d2b6');
  rect(estate.minX, estate.maxX, estate.minZ, estate.maxZ, dark ? '#344736' : '#dce4ca');
  // Clip the same wetted banks shown in the world to this sheet. Do not stop at the old fence end caps.
  const stations=VILLA_BROOK_STATIONS, first=brookIndex(b.minX), last=Math.min(stations.length-1,brookIndex(b.maxX)+1);
  ctx.fillStyle=dark?'#547b80':'#78a5a5';ctx.beginPath();
  for(let i=first;i<=last;i++){const p=stations[i];const x=mx(p.x),z=mz(p.z-p.halfWidth);if(i===first)ctx.moveTo(x,z);else ctx.lineTo(x,z);}
  for(let i=last;i>=first;i--){const p=stations[i];ctx.lineTo(mx(p.x),mz(p.z+p.halfWidth));}ctx.closePath();ctx.fill();
  for(const p of VILLA_PASTURE_BLOOM_DRIFTS){
    if(p.x+p.rx<b.minX||p.x-p.rx>b.maxX||p.z+p.rx<b.minZ||p.z-p.rx>b.maxZ)continue;
    ctx.fillStyle=p.form==='clary'?(dark?'#8d8192':'#adb0ae'):p.form==='oat'?(dark?'#999572':'#b5b28e'):(dark?'#a4a58c':'#c5c4a6');
    ctx.beginPath();ctx.ellipse(mx(p.x),mz(p.z),p.rx*scale,p.rz*scale,p.angle,0,Math.PI*2);ctx.fill();
  }
  const { terminal, runway, apron, privateApron, taxiway, connectors } = VILLA_AIRFIELD;
  if(regional){
    // On the regional sheet label only the actual road endpoints. Garage, pets
    // and garden labels that would overlap at this scale belong to the home map.
    rect(runway.minX,runway.maxX,runway.minZ,runway.maxZ,dark?'#84978e':'#7a897e');
    const mid=(runway.minZ+runway.maxZ)/2;
    for(let x=runway.minX+6;x<runway.maxX-5;x+=42)rect(x,x+24,mid-.6,mid+.6,dark?'#d5ded7':'#e5e9df');
    const paved=dark?'#7c8a85':'#8f9c93';
    rect(apron.minX,apron.maxX,apron.minZ,apron.maxZ,dark?'#7d8a86':'#96a39b');
    rect(privateApron.minX,privateApron.maxX,privateApron.minZ,privateApron.maxZ,dark?'#839089':'#9aa79e');
    rect(taxiway.minX,taxiway.maxX,taxiway.minZ,taxiway.maxZ,paved);
    for(const c of connectors)rect(c.minX,c.maxX,c.minZ,c.maxZ,paved);
    for(const s of VILLA_PRIVATE_STANDS)rect(s.minX,s.maxX,s.minZ,s.maxZ,dark?'#c3bd99':'#d4cb9c');
    for(const p of [VILLA_APRON_CAR_PARK,VILLA_APRON_CAR_PARK_NORTH,VILLA_APRON_CAR_PARK_MID])rect(p.minX,p.maxX,p.minZ,p.maxZ,dark?'#5d615e':'#72766e');
    // The promenade and the declared taxi-out channels, so the sheet shows how
    // every player stand reaches the parallel taxiway on foot and on wheels.
    rect(VILLA_PRIVATE_PROMENADE.minX,VILLA_PRIVATE_PROMENADE.maxX,VILLA_PRIVATE_PROMENADE.minZ,VILLA_PRIVATE_PROMENADE.maxZ,dark?'#b9ae8d':'#cdc2a1');
    ctx.strokeStyle=dark?'#d9c79a':'#8a6b3c';ctx.lineWidth=Math.max(1,scale*.9);ctx.lineJoin='round';
    for(const path of Object.values(VILLA_PRIVATE_TAXI_OUT)){ctx.beginPath();path.forEach((p,i)=>i?ctx.lineTo(mx(p.x),mz(p.z)):ctx.moveTo(mx(p.x),mz(p.z)));ctx.stroke();}
    rect(terminal.x-terminal.depth/2,terminal.x+terminal.depth/2,terminal.z-terminal.width/2,terminal.z+terminal.width/2,dark?'#bdb6a3':'#decba6');
    ctx.fillStyle=dark?'#c9b58a':'#566454';ctx.beginPath();
    VILLA_AIRPORT_ASPHALT_OUTLINE.forEach((p,i)=>i?ctx.lineTo(mx(p.x),mz(p.z)):ctx.moveTo(mx(p.x),mz(p.z)));ctx.closePath();ctx.fill();
    ctx.font=`600 ${Math.max(11,Math.min(14,12*s))}px ${UI_FONT}`;ctx.fillStyle=dark?'#fff4dc':'#294234';
    ctx.textAlign='left';ctx.fillText(zh?'主屋':'Home',mx(estate.minX),mz(estate.minZ)-6);
    ctx.textAlign='right';ctx.fillText(zh?'私人停机坪':'Private apron',mx(160)-4,mz(60)-9);
    const bar=r===VILLA_FLIGHT_MAP_BOUNDS?200:50;ctx.textAlign='left';ctx.font=`500 ${Math.max(10,11*s)}px ${DATA_FONT}`;
    const bx=left+7,by=top+(b.maxZ-b.minZ)*scale-7;ctx.fillRect(bx,by,bar*scale,2);ctx.fillText(`${bar} m`,bx,by-3);
  } else {
  ctx.strokeStyle = dark ? '#9eab86' : '#bac895'; ctx.lineWidth = Math.max(1, scale * .35);
  for (const radius of [16, 23, 30]) { ctx.beginPath(); ctx.ellipse(mx(14), mz(124), radius * scale, radius * 1.2 * scale, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.strokeStyle = '#626b63'; ctx.lineWidth = VILLA_SCENIC_ROAD.width * scale; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const path of VILLA_ESTATE_ROAD_PATHS) {
    ctx.beginPath(); path.forEach((point, i) => { if (i) ctx.lineTo(mx(point.x), mz(point.z)); else ctx.moveTo(mx(point.x), mz(point.z)); }); ctx.stroke();
  }
  rect(VILLA_GARAGE_EXTENT.minX, VILLA_GARAGE_EXTENT.maxX, VILLA_GARAGE_EXTENT.maxZ, VILLA_GARAGE_EXTENT.maxZ + 3, '#626b63');
  rect(WEST.outer, EAST.outer, NORTH.outer, SOUTH.outer, dark ? '#c2b79c' : '#ece1c9');
  rect(VILLA_GARAGE_EXTENT.minX, VILLA_GARAGE_EXTENT.maxX, VILLA_GARAGE_EXTENT.minZ, VILLA_GARAGE_EXTENT.maxZ, '#aaa58f');
  rect(POOL.minX, POOL.maxX, POOL.minZ, POOL.maxZ, '#75afb6');
  const bridge = VILLA_STREAM_BRIDGE, path = VILLA_STREAM_PATH;
  rect(-path.halfWidth, path.halfWidth, path.minZ, bridge.approachMinZ, '#baae91');
  rect(-path.halfWidth, path.halfWidth, bridge.approachMaxZ, BROOK_WALK_ROWS[0][0], '#baae91');
  ctx.fillStyle=dark?'#a59e89':'#b8ad94';ctx.beginPath();
  BROOK_WALK_ROWS.forEach(([z,left],i)=>i?ctx.lineTo(mx(left),mz(z)):ctx.moveTo(mx(left),mz(z)));
  for(let i=BROOK_WALK_ROWS.length-1;i>=0;i--){const [z,,right]=BROOK_WALK_ROWS[i];ctx.lineTo(mx(right),mz(z));}
  ctx.closePath();ctx.fill();
  rect(bridge.minX, bridge.maxX, bridge.approachMinZ, bridge.approachMaxZ, '#a9825c');
  // The creek-side pavilion and the perimeter tree belt: both are real estate
  // structures, so the plan sheet shows them like any other fixed work.
  const pav = VILLA_STREAM_PAVILION;
  rect(pav.apron.minX, pav.apron.maxX, pav.apron.minZ, pav.apron.maxZ, dark ? '#7c7259' : '#b2a481');
  rect(pav.floor.minX, pav.floor.maxX, pav.floor.minZ, pav.floor.maxZ, dark ? '#a8a087' : '#d5ccb1');
  for (const tree of VILLA_ESTATE_TREE_RING) {
    ctx.fillStyle=dark?'#37522e':'#4d6f37';ctx.beginPath();
    ctx.arc(mx(tree.x),mz(tree.z),Math.max(1.3,2.3*scale),0,Math.PI*2);ctx.fill();
  }
  // The pavilion's name is drawn after the belt's dots, in the label ink and
  // at the label size: the paving colours above would otherwise paint it, and
  // a tree dot could cover it. It stands on the open lawn east of the apron,
  // clear of the northern tree dots, the trail and the water.
  ctx.font = `500 ${Math.min(12 * s, Math.max(9, scale * 4.8))}px ${UI_FONT}`;
  ctx.fillStyle = dark ? '#fff2d9' : '#354a3b';
  ctx.textAlign='left';ctx.fillText(zh?'溪畔亭':'Pavilion',mx(pav.apron.maxX)+4,mz(pav.apron.minZ)+6);ctx.textAlign='center';
  for (const field of VILLA_ESTATE_FIELDS) rect(field.minX, field.maxX, field.minZ, field.maxZ, field.crop === 'lavender' ? '#978ca1' : field.crop === 'corn' ? '#a2aa64' : '#7e9463');
  const pond = VILLA_POND_BOUNDS;
  ctx.fillStyle = '#70a3a4'; ctx.beginPath(); ctx.ellipse(mx((pond.minX + pond.maxX) / 2), mz((pond.minZ + pond.maxZ) / 2), (pond.maxX - pond.minX) * scale / 2, (pond.maxZ - pond.minZ) * scale / 2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.font = `500 ${Math.min(12 * s, Math.max(9, scale * 4.8))}px ${UI_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = dark ? '#fff2d9' : '#354a3b';
  for (const [x, z, en, cn] of [[0, 0, 'Home', '主屋'], [39.6, -6, 'Garage', '车库'], [17, -38, 'North stream', '北侧小溪'], [-17.6, 48, 'Fields', '田地'], [-13, 78, 'Pond', '池塘'], [14, 126, 'Viewpoint', '缓坡观景']] as const) ctx.fillText(zh ? cn : en, mx(x), mz(z), Math.max(34, 20 * scale));
  // The covered glass walk between the north door and the hall's porch.
  const walk=VILLA_GLASS_WALKWAY.deck;
  rect(walk.minX,walk.maxX,walk.minZ,walk.maxZ,dark?'#6d97a8':'#a8c8d2');
  const {bounds:court,centre, courtWidth} = VILLA_BADMINTON;
  rect(court.minX,court.maxX,court.minZ,court.maxZ,dark?'#558275':'#719c8b');
  ctx.fillStyle='#faf2da';ctx.fillRect(mx(centre.x)-.6,mz(centre.z-courtWidth/2),1.2,courtWidth*scale);
  ctx.textAlign='right';ctx.fillStyle=dark?'#fff2d9':'#354a3b';ctx.fillText(zh?'室内羽毛球馆':'Badminton hall',mx(court.maxX),mz(court.minZ)-3);
  }
  const trip=opts.journey;
  if(trip && trip.points.length>1){
    // Same finite wheel route as the autopilot; never draw a beeline through the gate or fields.
    ctx.save();ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();
    trip.points.forEach((v,i)=>i?ctx.lineTo(mx(v.x),mz(v.z)):ctx.moveTo(mx(v.x),mz(v.z)));
    ctx.strokeStyle=dark?'#233a35':'#f5f0db';ctx.lineWidth=4*s;ctx.stroke();
    ctx.strokeStyle=dark?'#aad6bf':'#457365';ctx.lineWidth=2*s;ctx.stroke();
    const end=trip.points[trip.points.length-1]!;ctx.fillStyle='#fff4de';ctx.lineWidth=2*s;
    ctx.beginPath();ctx.arc(mx(end.x),mz(end.z),4*s,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();
  }
  const drawVehicle = (pose: { x: number; z: number; yaw: number }, color: string, width: number, length: number) => {
    ctx.save(); ctx.translate(mx(pose.x), mz(pose.z)); ctx.rotate(-pose.yaw); ctx.fillStyle = color;
    ctx.fillRect(-width * scale / 2, -length * scale / 2, Math.max(3, width * scale), Math.max(4, length * scale)); ctx.restore();
  };
  for (const id of VILLA_ROAD_VEHICLES) {
    const spec = VILLA_ROAD_SPECS[id];
    drawVehicle(spec.getState(state), spec.mapColor, spec.mapWidth, spec.mapLength);
  }
  drawVehicle(state.scooter, '#a42e26', .745, 2.05);
  if (!regional) {
    ctx.fillStyle = dark ? '#ffc49f' : '#7d3028';
    ctx.font = `600 ${11*s}px ${DATA_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('820RR', mx(state.scooter.x) + 5*s, mz(state.scooter.z) + 4*s);
  }
  if(!regional)for (const pet of state.pets.pets) { ctx.fillStyle = '#edd6a0'; ctx.beginPath(); ctx.arc(mx(pet.x), mz(pet.z), 2, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore(); // The whole arrow stays visible even at the edge of a compact chart.
  ctx.save(); ctx.translate(mx(position.x), mz(position.z)); ctx.rotate(-yaw); ctx.fillStyle = '#d1774d'; ctx.strokeStyle = '#fff8e9'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 5.5); ctx.lineTo(0, 2); ctx.lineTo(-5.5, 5.5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.fillStyle = dark ? '#d1d4c0' : '#5b6654'; ctx.font = `${12 * s}px ${UI_FONT}`; ctx.textAlign = 'left';
  ctx.fillText(zh ? '↑ 北 N' : '↑ N', panel.x + 14 * s, top + 17 * s);
  ctx.fillText(zh ? '南 S ↓' : 'S ↓', panel.x + 14 * s, top + 39 * s);
  const legend=trip ? `${zh?'导航路线：':'Route: '}${villaCarNavigationLabel(trip.destination,zh)} · ${zh?'圆圈为终点':'Circle marks arrival'}` : regional?(zh?'车库 → 庄园内路 → 私人停机坪':'Garage → estate drive → private apron'):(zh?'北溪 · 西泳池 · 东车库 · 南田园池塘与环路':'N stream · W pool · E garage · S fields, pond & loop');
  ctx.fillText(legend, panel.x + 8 * s, panel.y + panel.h - 12 * s, panel.w - 16 * s);
}

// Portrait plans have little room for names inside the walls. Pair the room
// numbers with full names below the drawing, in the same order on both floors.
function drawRoomIndex(ctx: CanvasRenderingContext2D, opts: VillaMapDrawOptions,
  rooms: typeof VILLA_ROOMS, start: number, columns: number, rowHeight: number) {
  const { zh, dark, scale: s, panel: p } = opts;
  const column = (p.w - 24 * s) / columns;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  rooms.forEach((room, i) => {
    const x = p.x + 12 * s + i % columns * column, y = start + Math.floor(i / columns) * rowHeight;
    ctx.fillStyle = dark ? '#49594b' : '#d8d0bb';
    ctx.fillRect(x, y, column - 10 * s, s);
    ctx.fillStyle = dark ? '#e2c78c' : '#816238';
    ctx.font = `500 ${13 * s}px ${DATA_FONT}`;
    ctx.fillText(String(i + 1).padStart(2, '0'), x, y + rowHeight / 2);
    ctx.fillStyle = dark ? '#fff5df' : '#344b3f';
    ctx.font = `500 ${14 * s}px ${UI_FONT}`;
    const label = zh ? room.zh : room.name;
    const lines = !zh && column < 180 * s && label.length > 13 ? label.split(/ (?=& )/) : [label];
    lines.forEach((line, j) => ctx.fillText(line, x + 24 * s,
      y + rowHeight / 2 + (j - (lines.length - 1) / 2) * 14 * s, column - 34 * s));
  });
  ctx.restore();
}

export function drawVillaMapPanel(ctx: CanvasRenderingContext2D, width: number, height: number, opts: VillaMapDrawOptions) {
  const { zh, dark, compact, touchMode, scale: s, mapFloor, panel: p, close, tabs, position, yaw, state } = opts;
  ctx.fillStyle = 'rgba(19,27,24,.66)'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = dark ? '#222d28' : '#f4efe4'; rounded(ctx, p.x, p.y, p.w, p.h, 12);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = dark ? '#f5eddf' : '#3e4b40';
  if (!compact) { ctx.font = `600 28px ${TITLE_FONT}`; ctx.fillText(zh ? '家的导览图' : 'Find your way home', p.x + 28, p.y + 42); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${28 * (compact ? s : 1)}px ${UI_FONT}`;
  ctx.fillText('×', close.x + close.w / 2, close.y + close.h / 2);
  for (const tab of tabs) {
    const selected = Number(tab.id) === mapFloor;
    ctx.fillStyle = selected ? (dark ? '#b9c9ad' : '#46614e') : (dark ? '#344039' : '#e2dfd2');
    rounded(ctx, tab.x, tab.y, tab.w, tab.h);
    ctx.fillStyle = selected ? (dark ? '#24342b' : '#ffffff') : (dark ? '#eee5d5' : '#4b5a4c');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `600 ${15 * s}px ${TITLE_FONT}`;
    ctx.fillText(tab.label, tab.x + tab.w / 2, tab.y + tab.h / 2, tab.w - 6 * s);
  }
  ctx.textBaseline = 'alphabetic';
  if (mapFloor === -1) { if(opts.apronGuide)drawVillaApronGuide(ctx,opts);else drawEstateOverview(ctx, opts); return; }

  const shell = { minX: WEST.outer - 2, maxX: EAST.outer + 2, minZ: NORTH.outer - 2, maxZ: SOUTH.outer + 3 };
  const groundWest = Math.min(shell.minX, POOL.minX - 2);
  const groundNorth = Math.min(shell.minZ, VILLA_GARAGE_EXTENT.minZ - 1);
  const range = mapFloor === 0
    ? { x: groundWest, z: groundNorth, w: VILLA_GARAGE_EXTENT.maxX + 3 - groundWest, d: 25 - groundNorth }
    : { x: shell.minX, z: shell.minZ, w: shell.maxX - shell.minX, d: shell.maxZ - shell.minZ };
  const rooms = VILLA_ROOMS.filter(room => room.floor === mapFloor);
  const rows = Math.ceil(rooms.length / 2);
  const scale = Math.min((p.w - (compact ? 24 * s : 50)) / range.w, (p.h - (compact ? 84 * s : 185)) / range.d);
  const extra = p.h - range.d * scale;
  const directory = compact && rooms.length > 1 && extra >= (164 + 29 * rows) * s;
  const left = p.x + (p.w - range.w * scale) / 2;
  const top = p.y + (directory ? 110 * s : compact ? 57 * s + Math.max(0, extra - 84 * s) / 2 : 133);
  if (directory) {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.font = `600 ${21 * s}px ${TITLE_FONT}`;
    ctx.fillText(mapFloor === 0 ? (zh ? '生活与花园' : 'Living & garden') : (zh ? '卧室与阅读' : 'Bedrooms & reading'),
      p.x + 14 * s, top - 16 * s, p.w - 85 * s);
    ctx.restore();
    const space = extra - 164 * s;
    const columns = space >= 35 * s * rooms.length ? 1 : 2;
    const step = Math.min(52 * s, space / (columns === 1 ? rooms.length : rows));
    drawRoomIndex(ctx, opts, rooms, top + range.d * scale + 18 * s, columns, step);
  }
  const mx = (x: number) => left + (x - range.x) * scale;
  const mz = (z: number) => top + (z - range.z) * scale;
  ctx.fillStyle = dark ? '#344736' : '#dce4ca';
  ctx.fillRect(mx(range.x), mz(range.z), range.w * scale, range.d * scale);
  ctx.fillStyle = dark ? '#707466' : '#ebe1ce';
  ctx.fillRect(mx(WEST.inner), mz(NORTH.inner), (EAST.inner - WEST.inner) * scale, (SOUTH.inner - NORTH.inner) * scale);
  if (mapFloor === 0) {
    ctx.fillStyle = '#78b6bc'; ctx.fillRect(mx(POOL.minX), mz(POOL.minZ), (POOL.maxX - POOL.minX) * scale, (POOL.maxZ - POOL.minZ) * scale);
    ctx.fillStyle = '#37505a'; ctx.font = `${12 * s}px ${UI_FONT}`; ctx.fillText(zh ? '泳池' : 'Pool', mx((POOL.minX + POOL.maxX) / 2), mz((POOL.minZ + POOL.maxZ) / 2), 7 * scale);
    ctx.fillStyle = '#e9dfcb'; ctx.fillRect(mx(-1.7), mz(9), 3.4 * scale, 14 * scale);
    ctx.save(); ctx.beginPath(); ctx.rect(mx(range.x), mz(range.z), range.w * scale, range.d * scale); ctx.clip();
    ctx.strokeStyle = '#85897d'; ctx.lineJoin = 'round';
    for (const path of VILLA_ESTATE_ROAD_PATHS) {
      ctx.lineWidth = (path === VILLA_GARAGE_DRIVE ? VILLA_SCENIC_ROAD.drivewayWidth : VILLA_SCENIC_ROAD.width) * scale;
      ctx.beginPath(); path.forEach((point, index) => index ? ctx.lineTo(mx(point.x), mz(point.z)) : ctx.moveTo(mx(point.x), mz(point.z))); ctx.stroke();
    }
    ctx.fillStyle = '#85897d'; ctx.fillRect(mx(29), mz(2), 21.2 * scale, 3 * scale); ctx.restore();
    for (const bed of VILLA_VEGETABLE_BEDS) {
      ctx.fillStyle = '#75634c'; ctx.fillRect(mx(bed.x - bed.w / 2), mz(bed.z - bed.d / 2), bed.w * scale, bed.d * scale);
      ctx.fillStyle = '#a4b475'; ctx.fillRect(mx(bed.x - bed.w / 2) + 1, mz(bed.z - bed.d / 2) + 1, Math.max(1, bed.w * scale - 2), Math.max(1, bed.d * scale - 2));
    }
    ctx.fillStyle = dark ? '#f3e7c4' : '#3c4b3e'; ctx.textAlign = 'center'; ctx.font = `${touchMode ? 10 * s : 12}px ${UI_FONT}`;
    ctx.fillText(zh ? '小伙伴' : 'Pets', mx(-17), mz(13.8), 9 * scale);
    ctx.fillText(zh ? '菜地' : 'Veg beds', mx(-7.9), mz(16), 7 * scale);
    for (const pet of state.pets.pets) {
      if (pet.x < range.x || pet.x > range.x + range.w || pet.z < range.z || pet.z > range.z + range.d) continue;
      ctx.fillStyle = '#ead9a8'; ctx.beginPath(); ctx.arc(mx(pet.x), mz(pet.z), 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = dark ? '#f3e7c4' : '#3c4b3e'; ctx.textAlign = 'center'; ctx.font = `${touchMode ? 10 * s : 12}px ${UI_FONT}`;
    if (!directory) ctx.fillText(zh ? '↓ 南侧田园 · 庭院页查看' : '↓ South estate · see Estate tab', mx(6), mz(23), 25 * scale);
  }
  for (const [i, room] of rooms.entries()) {
    ctx.fillStyle = dark ? '#697465' : '#e8ddc6';
    ctx.fillRect(mx(room.minX) + 1, mz(room.minZ) + 1, (room.maxX - room.minX) * scale - 2, (room.maxZ - room.minZ) * scale - 2);
    ctx.fillStyle = dark ? '#fff6e6' : '#485442'; ctx.textAlign = 'center'; ctx.font = `500 ${touchMode ? 11 * s : 13}px ${UI_FONT}`;
    if (directory) {
      ctx.font = `500 ${12 * s}px ${DATA_FONT}`;
      ctx.fillText(String(i + 1).padStart(2, '0'), mx((room.minX + room.maxX) / 2), mz((room.minZ + room.maxZ) / 2) + 4 * s);
      continue;
    }
    const label = zh ? room.zh.split(' · ')[0] : touchMode ? room.name.split(' ')[0] : room.name.replace(' & workshop', '').replace('Primary', 'Main');
    ctx.fillText(label, mx((room.minX + room.maxX) / 2), mz((room.minZ + room.maxZ) / 2), (room.maxX - room.minX) * scale - 6);
  }
  const floorBase = mapFloor * 3.6;
  // Distinguish load-bearing walls from glazed window bands (skipping 0.32m low sills).
  ctx.fillStyle = dark ? '#8bc4cb' : '#79aeb5';
  for (const b of VILLA_BLOCKS) {
    if (!b.solid || b.material !== 'glass' || b.y < floorBase + 0.5 || b.y > floorBase + 2.6) continue;
    ctx.fillRect(mx(b.x - b.w / 2), mz(b.z - b.d / 2), Math.max(1.2, b.w * scale), Math.max(1.2, b.d * scale));
  }
  ctx.fillStyle = dark ? '#ded8c4' : '#69705c';
  for (const b of VILLA_BLOCKS) {
    if (!b.solid || b.material === 'glass' || b.h < 0.8 || b.y < floorBase + 0.5 || b.y > floorBase + 2.6) continue;
    if (b.material === 'bronze' && Math.max(b.w, b.d) < 0.12) continue;
    ctx.fillRect(mx(b.x - b.w / 2), mz(b.z - b.d / 2), Math.max(1.6, b.w * scale), Math.max(1.6, b.d * scale));
  }
  if (mapFloor === 1) {
    ctx.fillStyle=dark?'#c4a77b':'#967b57';
    for (const s of Object.values(VILLA_LANDING_SHELVES)) {
      ctx.save();ctx.translate(mx(s.x),mz(s.z));ctx.rotate(-s.yaw);
      ctx.fillRect(-s.width*scale/2,-s.depth*scale/2,s.width*scale,Math.max(1.6,s.depth*scale));ctx.restore();
    }
    ctx.font=`500 ${touchMode?10*s:12}px ${UI_FONT}`;ctx.textAlign='center';ctx.fillStyle=dark?'#fff6e6':'#485442';
    ctx.fillText(zh?'书架':'Bookshelves',mx(7.1),mz(6.0),8.7*scale);
    ctx.fillStyle = dark ? '#9ad0d6' : '#5f99a1';
    for (const leaf of VILLA_BATH_SLIDING_LEAVES) {
      const progress = leaf.which === 'west' ? state.bathDoors.progressW : state.bathDoors.progressE;
      const cz = leaf.closedZ - leaf.travel * eased(progress);
      ctx.fillRect(mx(leaf.x - 0.05), mz(cz - leaf.width / 2), Math.max(1.4, 0.1 * scale), Math.max(1.4, leaf.width * scale));
    }
  }
  ctx.fillStyle = dark ? '#c1b38d' : '#baab86';
  ctx.fillRect(mx(STAIR_HOLE.minX + .05), mz(STAIR_HOLE.minZ), (STAIR_HOLE.maxX - STAIR_HOLE.minX - .1) * scale, (STAIR_HOLE.maxZ - STAIR_HOLE.minZ) * scale);
  ctx.strokeStyle = '#695c44'; ctx.lineWidth = 1;
  for (let z = -5.5; z < 0.5; z += 0.5) { ctx.beginPath(); ctx.moveTo(mx(-0.7), mz(z)); ctx.lineTo(mx(3.1), mz(z)); ctx.stroke(); }
  ctx.fillStyle = '#334339'; ctx.font = `bold ${compact ? 11 * s : 18}px ${UI_FONT}`; ctx.fillText(compact ? '↑↓' : '↑ ↓', mx(1.2), mz(-3), 4 * scale);
  if (!compact) { ctx.font = `12px ${UI_FONT}`; ctx.fillText(zh ? '楼梯' : 'Stairs', mx(1.2), mz(1.8)); }
  ctx.fillStyle = dark ? '#c1b38d' : '#b6c6aa';
  ctx.fillRect(mx(VILLA_ELEVATOR.minX), mz(VILLA_ELEVATOR.minZ), (VILLA_ELEVATOR.maxX - VILLA_ELEVATOR.minX) * scale, (VILLA_ELEVATOR.maxZ - VILLA_ELEVATOR.minZ) * scale);
  ctx.fillStyle = '#334339'; ctx.font = `bold ${compact ? 11 * s : 14}px ${UI_FONT}`;
  ctx.fillText('↕', mx(VILLA_ELEVATOR.centerX), mz(VILLA_ELEVATOR.centerZ) + 4);
  if (villaFloor(position.y) === mapFloor && position.x >= range.x && position.x <= range.x + range.w
    && position.z >= range.z && position.z <= range.z + range.d) {
    ctx.save(); ctx.translate(mx(position.x), mz(position.z)); ctx.rotate(-yaw);
    ctx.fillStyle = '#d1774d'; ctx.strokeStyle = '#fff8e9'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  ctx.fillStyle = dark ? '#d1d4c0' : '#5b6654'; ctx.font = `${compact ? 11 * s : 14}px ${UI_FONT}`; ctx.textAlign = 'left';
  const legend = compact ? (zh ? '橙色：你 · ↑↓楼梯 · ↕电梯' : 'Orange: you · ↑↓ stairs · ↕ lift')
    : (zh ? '橙色箭头是你 · ↑↓ 楼梯 · ↕ 电梯：E 呼叫，进入后 1 / 2 / 3 选层 · 地图不传送' : 'Orange: you · ↑↓ stairs · ↕ elevator: E to call, 1 / 2 / 3 inside · Map does not teleport');
  ctx.fillText(legend, p.x + 8 * s, p.y + p.h - (compact ? 8 * s : 21), p.w - 16 * s);
  if (directory) ctx.textAlign = 'right';
  ctx.fillText(zh ? '↑ 北 N' : '↑ N', directory ? p.x + p.w - 14 * s : p.x + 10 * s, top + (directory ? -16 : 18) * s);
  ctx.textAlign = 'left';
}
