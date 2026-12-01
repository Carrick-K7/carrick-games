// Frozen line/group registry for the offline bus-sim data pipeline.
//
// Every runtime byte is produced from a frozen Amap snapshot plus the local
// Geofabrik China extract. This file is the single place that names lines,
// directions and corridors; the builder scripts must not hardcode M288.
//
// One entry is one selectable (line, direction) combination. Both directions of a
// line come from the same frozen Amap snapshot, but each direction selects its own
// busline and is matched/rendered independently — nothing is mirrored.
//
// `group` is a shared runtime pack set: entries in the same group share one OSM
// corridor database, one local ENU origin and one 500 m chunk set, so a way that
// several directions run on is built exactly once (see the shared-corridor test).
const M288_LANDMARKS = [
  // Reviewed fixed set. The five underground metro stations (坂田/贝尔路/华为/岗头/竹村)
  // are still listed so the builder can prove they exist in OSM, but they are filtered
  // out as above-ground volumes. The four additions below are real named above-ground
  // OSM buildings spread along the corridor, so M288 keeps >= 5 named landmarks.
  '1342039937', '1336774230', '1336774229', '387362581', '387362587',
  '1444974518', '1337933853', '1183516124', '1343691271',
  '1425709990', '543801117', '720384490', '1016227500',
];

export const LINES = {
  m288: {
    id: 'm288', lineId: 'm288', group: 'm288', name: 'M288',
    direction: 'outbound', directionZh: '去程',
    title: 'Carrick Bus Sim · 深圳 M288',
    subtitle: '坂田旭景佳园总站 → 文澜有轨电车站',
    raw: 'data/snapshots/amap/m288-outbound.raw.json',
    normalized: 'data/snapshots/amap/m288-outbound.normalized.json',
    // The frozen M288 snapshot keeps both directions; select by terminal names.
    select: { startStop: '坂田旭景佳园总站', endStop: '文澜有轨电车站', stops: 31 },
    routeUrl: 'packs/m288-route.json',
    drivingUrl: 'packs/driving.json',
    manifestUrl: 'packs/manifest.json',
    chunkPrefix: 'chunk',
    // The Amap M288 outbound polyline turns around on 坂雪岗大道 at local y=-5255.
    // OSM maps both carriageways but not the median opening, so this connector is
    // derived from the Amap line (the only synthetic road byte in the corridor).
    connectors: [{
      id: 'm288-amap-uturn-1', aWay: '776892286', bWay: '797641303', y: -5255,
      highway: 'service', width: 6, name: '坂雪岗大道掉头（高德线补）',
      note: '高德 M288 去程在此掉头；OSM 缺中央开口连接段，按高德线补 6 m 宽连接段',
    }],
    landmarkIds: M288_LANDMARKS,
  },
  'm288-inbound': {
    id: 'm288-inbound', lineId: 'm288', group: 'm288', name: 'M288',
    direction: 'inbound', directionZh: '回程',
    title: 'Carrick Bus Sim · 深圳 M288',
    subtitle: '文澜有轨电车站 → 坂田旭景佳园总站',
    raw: 'data/snapshots/amap/m288-outbound.raw.json',
    normalized: 'data/snapshots/amap/m288-inbound.normalized.json',
    select: { startStop: '文澜有轨电车站', endStop: '坂田旭景佳园总站', stops: 30 },
    routeUrl: 'packs/m288-inbound-route.json',
    drivingUrl: 'packs/m288-inbound-driving.json',
    manifestUrl: 'packs/m288-inbound-manifest.json',
    chunkPrefix: 'chunk',
    connectors: [],
    landmarkIds: M288_LANDMARKS,
  },
  m198: {
    // 去程 = 从家门口往市区，与 M288 同口径；W11 指定 `平湖任屋村总站 → 上海宾馆西2` 为正向。
    id: 'm198', lineId: 'm198', group: 'longgang', name: 'M198',
    direction: 'outbound', directionZh: '去程',
    title: 'Carrick Bus Sim · 深圳 M198',
    subtitle: '平湖任屋村总站 → 上海宾馆西2',
    raw: 'data/snapshots/amap/m198-outbound.raw.json',
    normalized: 'data/snapshots/amap/m198-outbound.normalized.json',
    // Snapshot direction 1 as frozen: 平湖任屋村总站 → 上海宾馆西2.
    select: { startStop: '平湖任屋村总站', endStop: '上海宾馆西2', stops: 32 },
    routeUrl: 'packs/m198-route.json',
    drivingUrl: 'packs/m198-driving.json',
    manifestUrl: 'packs/m198-manifest.json',
    chunkPrefix: 'lg-chunk',
    // 翠荷街北端 (9060192417) connects to the SOUTHBOUND 平吉大道 carriageway only;
    // the depot exit turn onto the northbound side (9060192429) is missing as a legal
    // movement, which sent the matcher on a ~1.26 km loop out of the terminal.
    connectors: [{
      id: 'm198-depot-exit-link', fromNode: '9060192417', toNode: '9060192429',
      highway: 'service', width: 6, name: '平湖任屋村总站出场连接（高德线补）',
      note: '翠荷街北端与平吉大道北向车道之间 OSM 无可行驶连接，按高德 M198 去程线补 50 m 场站出场连接',
    }],
    landmarkIds: [],
  },
  'm198-inbound': {
    id: 'm198-inbound', lineId: 'm198', group: 'longgang', name: 'M198',
    direction: 'inbound', directionZh: '回程',
    title: 'Carrick Bus Sim · 深圳 M198',
    subtitle: '皇庭广场公交首末站 → 山厦路口',
    raw: 'data/snapshots/amap/m198-outbound.raw.json',
    normalized: 'data/snapshots/amap/m198-inbound.normalized.json',
    // Snapshot direction 0 as frozen: 皇庭广场公交首末站 → 山厦路口.
    select: { startStop: '皇庭广场公交首末站', endStop: '山厦路口', stops: 29 },
    routeUrl: 'packs/m198-inbound-route.json',
    drivingUrl: 'packs/m198-inbound-driving.json',
    manifestUrl: 'packs/m198-inbound-manifest.json',
    chunkPrefix: 'lg-chunk',
    connectors: [],
    landmarkIds: [],
  },
  m584: {
    id: 'm584', lineId: 'm584', group: 'longgang', name: 'M584',
    direction: 'outbound', directionZh: '去程',
    title: 'Carrick Bus Sim · 深圳 M584',
    subtitle: '观景路中 → 科学馆地铁公交接驳站',
    raw: 'data/snapshots/amap/m584-outbound.raw.json',
    normalized: 'data/snapshots/amap/m584-outbound.normalized.json',
    select: { lineIndex: 0, stops: 33 },
    routeUrl: 'packs/m584-route.json',
    drivingUrl: 'packs/m584-driving.json',
    manifestUrl: 'packs/m584-manifest.json',
    chunkPrefix: 'lg-chunk',
    // OSM leaves a 22.3 m gap between two 五和大道 carriageway segments at the
    // 雪岗北路 junction (nodes 6465994787 → 6465994786); the Amap M584 line crosses
    // it. Bridge exactly that gap (22.3 m) instead of letting the matcher U-turn
    // around a 700 m loop.
    connectors: [{
      id: 'm584-wuhe-junction-link', fromNode: '6465994787', toNode: '6465994786',
      highway: 'primary_link', width: 7, name: '五和大道连接段（高德线补）',
      note: 'OSM 五和大道两段间 22.3 m 缺口，按高德 M584 线补连接段，避免绕行 700 m',
    }],
    landmarkIds: [],
  },
  'm584-inbound': {
    id: 'm584-inbound', lineId: 'm584', group: 'longgang', name: 'M584',
    direction: 'inbound', directionZh: '回程',
    title: 'Carrick Bus Sim · 深圳 M584',
    subtitle: '科学馆地铁站 → 观景路中',
    raw: 'data/snapshots/amap/m584-outbound.raw.json',
    normalized: 'data/snapshots/amap/m584-inbound.normalized.json',
    select: { startStop: '科学馆地铁站', endStop: '观景路中', stops: 34 },
    routeUrl: 'packs/m584-inbound-route.json',
    drivingUrl: 'packs/m584-inbound-driving.json',
    manifestUrl: 'packs/m584-inbound-manifest.json',
    chunkPrefix: 'lg-chunk',
    connectors: [],
    landmarkIds: [],
  },
};

export const GROUPS = {
  m288: {
    id: 'm288',
    lines: ['m288', 'm288-inbound'],
    database: 'data/snapshots/osm/m288-corridor.sqlite',
    corridor: { mode: 'bbox' },
    originFrom: 'm288',
    // data/manifest.json records the frozen M288 release inputs; only this group has one.
    versionManifest: true,
    // OSM maps the 5 underground metro stations of the M288 corridor (坂田/贝尔路/华为/岗头/竹村)
    // as `building=train_station, location=underground`; extruding them put 12,017 m² of
    // station block on the bus lane. The corridor skips every underground-only footprint.
    dataQuality: { skipUndergroundBuildings: true },
  },
  longgang: {
    id: 'longgang',
    lines: ['m198', 'm198-inbound', 'm584', 'm584-inbound'],
    database: 'data/snapshots/osm/longgang-corridor.sqlite',
    // A distance-buffered corridor instead of the raw bounding box: the union of the
    // Longgang lines spans ~147 km², and packing that whole box would multiply the
    // chunk count without adding anything visible from the route.
    corridor: { mode: 'buffer', bufferM: 700, cellM: 100 },
    // The Amap M198 schematic inside 鸡公山隧道 runs up to ~121 m from the OSM tunnel
    // alignment (all other corridor points are within 66 m), so this corridor snaps
    // candidates within 150 m. M288 keeps the historical 100 m.
    // OSM maps underground malls/station boxes as `location=underground` buildings. Rendering
    // them as 3 m blocks put 连城新天地一期 on top of the M198 terminal start (and made the
    // loading probe see a roof instead of the carriageway), so this corridor skips them.
    dataQuality: { skipUndergroundBuildings: true },
    matchRadiusM: 150,
    // The sparse Amap tunnel chord sits 100+ m off the OSM tunnel and next to a minor
    // access road, so the tunnel is not always in the top-4 candidates. Keep 8.
    matchCandidates: 8,
    // One nearby residential road can own 8 of the 8 top slots; keep at most 2 edges
    // per way so the tunnel/arterial stays in the candidate set.
    matchPerWay: 2,
    // Keep the group ENU origin on the frozen direction-0 M198 polyline: the origin defines
    // every coordinate in the corridor sqlite and the 500 m chunk keys, so it must not move
    // when the UI renames which direction is 去程.
    originFrom: 'm198-inbound',
  },
};

export function linesOfGroup(groupId) {
  const group = GROUPS[groupId];
  if (!group) throw new Error(`Unknown line group ${groupId}`);
  return group.lines.map(id => LINES[id]);
}

/** Entries of one base line, outbound first. */
export function directionsOfLine(lineId) {
  return Object.values(LINES).filter(line => line.lineId === lineId);
}
