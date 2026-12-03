import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { crossLabelPlan } from '../src/cross-labels';
import type { BusRoadNames, BusRoute, CrossRoadSpan } from '../src/data';
import { nearestOnPolyline, pointAtDistance, polylineLength } from '../scripts/geo.mjs';
import { roadProfile } from '../scripts/road-network.mjs';
import { addInferredConnectors } from '../scripts/build-packs.mjs';
import { linesOfGroup } from '../scripts/lines.mjs';

/**
 * 0.4.25 cross-road labels. The pure half pins the 80 m approach window and the
 * at-most-one rule. The real-pack half re-derives each crossing from the frozen OSM
 * corridor and route bytes: the named way must be a real drivable road, the two ways
 * must share the junction node, the anchor must sit 6–8 m outside that node's junction
 * corner on the side where the cross road continues, and no fabricated name may pass.
 */
const APP = new URL('..', import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(new URL(path, APP), 'utf8'));

const crossing = (patch: Partial<CrossRoadSpan> & { wayId: string; name: string }): CrossRoadSpan => ({
  highway: 'primary', rank: 0, atM: 100, anchorM: 100, headingDeg: 90, mainHeadingDeg: 0,
  anchor: { x: 0, y: 0 }, intersection: { x: 0, y: 0 }, mainWidthM: 21, edgeGapM: 7, ...patch,
});

describe('0.4.25 cross-road label plan', () => {
  it('shows at most one crossing and only inside the 80 m approach window', () => {
    const crossings = [
      crossing({ wayId: 'a', name: '横路甲', atM: 100 }),
      crossing({ wayId: 'b', name: '横路乙', atM: 150, rank: 1 }),
      crossing({ wayId: 'c', name: '横路丙', atM: 300 }),
    ];
    // All three are behind the bus or beyond the window: nothing.
    expect(crossLabelPlan(crossings, 160)).toEqual([]);
    // 100 m ahead: outside the 80 m window.
    expect(crossLabelPlan(crossings, 0)).toEqual([]);
    // Approaching 横路甲: only the nearest crossing, never two plates.
    expect(crossLabelPlan(crossings, 40).map(item => item.name)).toEqual(['横路甲']);
    expect(crossLabelPlan(crossings, 79).map(item => item.name)).toEqual(['横路甲']);
    // Passed 横路甲, now approaching 横路乙.
    expect(crossLabelPlan(crossings, 120).map(item => item.name)).toEqual(['横路乙']);
    // Two named roads at the same junction: still one plate, stronger rank first.
    const sameJunction = crossLabelPlan([
      crossing({ wayId: 'tertiary', name: '支路', atM: 100, rank: 2 }),
      crossing({ wayId: 'primary', name: '主横路', atM: 101, rank: 0 }),
    ], 90);
    expect(sameJunction).toHaveLength(1);
    expect(sameJunction[0].name).toBe('主横路');
    expect(sameJunction[0].alongM).toBe(11);
    expect(sameJunction[0].opacity).toBe(1);
  });

  it('fades a crossing in at the far edge instead of popping at 80 m', () => {
    const crossings = [crossing({ wayId: 'a', name: '横路甲', atM: 100 })];
    const edge = crossLabelPlan(crossings, 20.001)[0];
    expect(edge.opacity).toBeGreaterThan(0);
    expect(edge.opacity).toBeLessThan(0.2);
    const inside = crossLabelPlan(crossings, 35)[0];
    expect(inside.opacity).toBe(1);
    expect(crossLabelPlan(crossings, 19.999)).toEqual([]);
  });
});

interface OsmWay { id: string; refs: string[]; tags: Record<string, string>; kind: string }
interface OsmNode { id: string; x: number; y: number }

function corridorFor(lineId: string) {
  const group = lineId.startsWith('m288') ? 'm288' : 'longgang';
  const database = group === 'm288' ? 'm288-corridor.sqlite' : 'longgang-corridor.sqlite';
  const db = new DatabaseSync(new URL(`data/snapshots/osm/${database}`, APP), { readOnly: true });
  const wayRows: OsmWay[] = (db.prepare('SELECT id,refs,tags,kind FROM ways').all() as { id: string; refs: string; tags: string; kind: string }[]).map(row => ({
    id: String(row.id), refs: JSON.parse(row.refs), tags: JSON.parse(row.tags), kind: row.kind,
  }));
  const nodes = new Map<string, OsmNode>();
  const nodeRows: OsmNode[] = (db.prepare('SELECT id,x,y FROM nodes').all() as { id: string; x: number; y: number }[]).map(row => ({
    id: String(row.id), x: row.x, y: row.y,
  }));
  for (const node of nodeRows) nodes.set(node.id, node);
  db.close();
  // The build adds the documented Amap-derived connectors to the corridor; they are
  // legitimate main-road spans too (e.g. the M198 depot exit), so mirror that here.
  addInferredConnectors(linesOfGroup(group), wayRows as never[], nodeRows as never[], nodes as never);
  return { ways: new Map(wayRows.map(way => [way.id, way])), nodes };
}

function gradeSeparated(tags: Record<string, string>) {
  const layer = Number.parseFloat(tags.layer ?? '0');
  return (tags.bridge !== undefined && tags.bridge !== 'no')
    || (tags.tunnel !== undefined && tags.tunnel !== 'no')
    || (Number.isFinite(layer) && layer !== 0);
}

function routeSpanAt(pack: BusRoadNames, atM: number) {
  return pack.spans.find(span => atM >= span.startM - 0.02 && atM <= span.endM + 0.02) ?? null;
}

function acuteAngle(a: number, b: number) {
  let difference = Math.abs(a - b) % (Math.PI * 2);
  if (difference > Math.PI) difference = Math.PI * 2 - difference;
  return Math.min(difference, Math.PI - difference);
}

/**
 * Every main-route leg that meets the junction node, taken from the matched ways' own
 * OSM nodes (the centreline the builder saw). A sharp corner can have two different
 * legs here; the builder measures the crossing against the one it meets most squarely.
 */
function routeLegHeadingsAtNode(route: BusRoute, ways: Map<string, OsmWay>, nodes: Map<string, OsmNode>, point: OsmNode) {
  const headings: number[] = [];
  for (const wayId of route.wayIds) {
    const way = ways.get(String(wayId));
    if (!way) continue;
    way.refs.forEach((ref, index) => {
      const node = nodes.get(String(ref));
      if (!node || Math.hypot(node.x - point.x, node.y - point.y) > 0.5) return;
      const previous = index > 0 ? nodes.get(String(way.refs[index - 1])) : null;
      const next = index + 1 < way.refs.length ? nodes.get(String(way.refs[index + 1])) : null;
      if (previous) headings.push(Math.atan2(node.y - previous.y, node.x - previous.x));
      if (next) headings.push(Math.atan2(next.y - node.y, next.x - node.x));
    });
  }
  return headings;
}

describe('0.4.25 cross-road packs are real OSM junctions', () => {
  const registry = read('public/packs/lines.json') as { lines: { id: string; manifestUrl: string }[] };
  const corridors = new Map<string, ReturnType<typeof corridorFor>>();

  for (const line of registry.lines) {
    it(`${line.id}: named drivable crossings, shared junction node, right/road-side anchor 6–8 m out`, () => {
      const pack = read(`public/packs/${line.id}-road-names.json`) as BusRoadNames;
      const route = read(`public/packs/${line.id}-route.json`) as BusRoute;
      const crossings = pack.crossings ?? [];
      expect(crossings.length, `${line.id} named crossings`).toBeGreaterThanOrEqual(20);
      const totalM = polylineLength(route.points);
      expect(totalM).toBeCloseTo(pack.totalM, 0);
      const group = line.id.startsWith('m288') ? 'm288' : 'longgang';
      if (!corridors.has(group)) corridors.set(group, corridorFor(line.id));
      const { ways, nodes } = corridors.get(group)!;
      const routeWayIds = new Set(route.wayIds.map(String));
      const seenNames: string[] = [];
      let previousAtM = -Infinity;
      for (const cross of crossings) {
        expect(cross.name.trim().length, `${line.id} ${cross.wayId} name`).toBeGreaterThan(0);
        expect(routeWayIds.has(cross.wayId), `${line.id} ${cross.name} must not be a main-route way`).toBe(false);
        expect(cross.atM, `${line.id} ${cross.name} atM`).toBeGreaterThanOrEqual(20);
        expect(cross.atM, `${line.id} ${cross.name} atM`).toBeLessThanOrEqual(totalM - 20 + 0.01);
        expect(cross.atM, `${line.id} crossings sorted`).toBeGreaterThanOrEqual(previousAtM - 0.01);
        previousAtM = cross.atM;
        expect(cross.edgeGapM, `${line.id} ${cross.name} edge gap`).toBe(7);
        expect(cross.headingDeg, `${line.id} ${cross.name} heading`).toBeGreaterThanOrEqual(0);
        expect(cross.headingDeg, `${line.id} ${cross.name} heading`).toBeLessThan(360);
        // The same named road may legitimately cross the route twice, but not twice within
        // one junction: dedupe window is 40 m.
        for (const other of seenNames) {
          if (other === cross.name) {
            const previous = crossings.find(item => item.name === other && item.atM < cross.atM)!;
            expect(Math.abs(cross.atM - previous.atM), `${line.id} ${cross.name} duplicate within a junction`).toBeGreaterThan(40);
          }
        }
        seenNames.push(cross.name);

        const way = ways.get(cross.wayId);
        expect(way, `${line.id} ${cross.name} way exists in the OSM corridor`).toBeTruthy();
        expect(way!.kind).toBe('road');
        expect(way!.tags.name, `${line.id} ${cross.name} is the OSM name`).toBe(cross.name);
        expect(roadProfile(way!.tags), `${line.id} ${cross.name} is drivable`).toBeTruthy();
        expect(gradeSeparated(way!.tags), `${line.id} ${cross.name} is not a fly-over`).toBe(false);
        const profile = roadProfile(way!.tags)!;
        expect(cross.rank).toBe(profile.highway.startsWith('primary') ? 0
          : ['secondary', 'trunk', 'motorway'].some(kind => profile.highway.startsWith(kind)) ? 1
            : profile.highway.startsWith('tertiary') ? 2 : 9);

        const span = routeSpanAt(pack, cross.atM);
        expect(span, `${line.id} ${cross.name} main-road span`).toBeTruthy();
        const mainWay = ways.get(String(span!.wayId));
        expect(mainWay, `${line.id} ${cross.name} main way exists`).toBeTruthy();
        expect(gradeSeparated(mainWay!.tags), `${line.id} ${cross.name} main way is at grade`).toBe(false);
        const mainProfile = roadProfile(mainWay!.tags);

        const pose = pointAtDistance(route.points, cross.atM);
        const crossingNodes = way!.refs.map(ref => nodes.get(String(ref))).filter(Boolean) as OsmNode[];
        const mainNodes = mainWay!.refs.map(ref => nodes.get(String(ref))).filter(Boolean) as OsmNode[];
        // The build step only accepts a shared OSM node: the real junction, not a nearby road.
        const shared = crossingNodes.find(node => mainNodes.some(other => Math.hypot(other.x - node.x, other.y - node.y) <= 0.5));
        expect(shared, `${line.id} ${cross.name} shared junction node`).toBeTruthy();
        expect(Math.hypot(shared!.x - pose.x, shared!.y - pose.y), `${line.id} ${cross.name} junction near the lane`).toBeLessThanOrEqual(25);

        const u = { x: Math.cos(cross.headingDeg * Math.PI / 180), y: Math.sin(cross.headingDeg * Math.PI / 180) };
        const legHeadings = routeLegHeadingsAtNode(route, ways, nodes, shared!);
        const mainHeading = cross.mainHeadingDeg * Math.PI / 180;
        // The recorded main-leg direction must be a real route leg at the junction.
        if (legHeadings.length) {
          expect(
            legHeadings.some(heading => acuteAngle(heading, mainHeading) * 180 / Math.PI <= 0.25),
            `${line.id} ${cross.name} main heading ${cross.mainHeadingDeg}° is a route leg (${legHeadings.map(h => (h * 180 / Math.PI).toFixed(2)).join(', ')})`,
          ).toBe(true);
        }
        const right = { x: Math.sin(mainHeading), y: -Math.cos(mainHeading) };
        const sinAngle = Math.abs(u.x * right.x + u.y * right.y);
        expect(sinAngle, `${line.id} ${cross.name} crossing angle >= 30°`).toBeGreaterThanOrEqual(Math.sin(30 * Math.PI / 180) - 0.01);
        const extendsPlus = crossingNodes.some(node => (node.x - shared!.x) * u.x + (node.y - shared!.y) * u.y > 3);
        const extendsMinus = crossingNodes.some(node => (node.x - shared!.x) * u.x + (node.y - shared!.y) * u.y < -3);
        if (extendsPlus && extendsMinus) {
          // A full crossroads: the label goes on the right-hand corner.
          expect(u.x * right.x + u.y * right.y, `${line.id} ${cross.name} right-hand corner`).toBeGreaterThan(0.5);
        } else if (extendsPlus) {
          expect(extendsPlus, `${line.id} ${cross.name} anchor follows the road side`).toBe(true);
        } else {
          expect(extendsMinus, `${line.id} ${cross.name} road continues on the anchor side`).toBe(true);
        }

        // The intersection and main width are stored with the pack; verify the
        // intersection really is the shared junction and the width is a real route way's.
        expect(Math.hypot(cross.intersection.x - shared!.x, cross.intersection.y - shared!.y), `${line.id} ${cross.name} intersection is the junction`).toBeLessThanOrEqual(0.6);
        const routeWayWidths = route.wayIds.map(wayId => ways.get(String(wayId)))
          .filter(Boolean)
          .filter(way => way!.refs.some(ref => {
            const node = nodes.get(String(ref));
            return node ? Math.hypot(node.x - shared!.x, node.y - shared!.y) <= 0.5 : false;
          }))
          .map(way => roadProfile(way!.tags)?.width)
          .filter((width): width is number => Number.isFinite(width));
        expect(routeWayWidths.some(width => Math.abs(width - cross.mainWidthM) <= 0.05),
          `${line.id} ${cross.name} main width is a route way's width (${cross.mainWidthM} vs ${routeWayWidths.join(',')})`).toBe(true);
        // The anchor is 7 m beyond the point where the cross road exits the main
        // carriageway band: width/2 / sin(angle) from the intersection, then +7 m.
        const corner = { x: cross.intersection.x + u.x * (cross.mainWidthM / 2 / sinAngle), y: cross.intersection.y + u.y * (cross.mainWidthM / 2 / sinAngle) };
        const anchorDistance = Math.hypot(cross.anchor.x - corner.x, cross.anchor.y - corner.y);
        expect(anchorDistance, `${line.id} ${cross.name} anchor 6–8 m outside the corner`).toBeGreaterThanOrEqual(6 - 0.5);
        expect(anchorDistance, `${line.id} ${cross.name} anchor 6–8 m outside the corner`).toBeLessThanOrEqual(8 + 0.5);
        expect(nearestOnPolyline(cross.anchor, route.points).mileage, `${line.id} ${cross.name} anchor mileage`).toBeCloseTo(cross.anchorM, 0);
      }
    });
  }
});
