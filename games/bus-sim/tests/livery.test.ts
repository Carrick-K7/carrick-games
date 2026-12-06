import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildK8Bus, K8_PLATE, K8_TRUNK_FRONT, K8_TRUNK_RAIL, K8_TRUNK_TEAL, trunkFrontAudit } from '../src/bus-model';

/**
 * 0.4.12: the bus livery is part of the release identity (line name on the front/rear LED and
 * the side decal). Quality rebuilds used to drop it and silently rebrand every line as M288;
 * this guards the built model, not just a stored field.
 *
 * 0.9.x: the plate is a fixed fabricated number (K8_PLATE, 粤B + 5 位数字 + D), never the line
 * name, so switching lines cannot repaint the registration.
 */
describe('K8 bus livery', () => {
  it('records the requested line on the built model', () => {
    const model = buildK8Bus('low', {
      lineName: 'M584',
      destination: '科学馆地铁公交接驳站',
      sideFrom: '观景路中',
      sideTo: '科学馆',
    });
    expect(model.root.userData.livery).toEqual({
      lineName: 'M584',
      destination: '科学馆地铁公交接驳站',
      sideFrom: '观景路中',
      sideTo: '科学馆',
      plate: K8_PLATE,
    });
  });

  it('defaults to the M288 livery and the fabricated plate when no line is passed', () => {
    const model = buildK8Bus('low');
    expect(model.root.userData.livery.lineName).toBe('M288');
    expect(model.root.userData.livery.destination).toBeNull();
    expect(model.root.userData.livery.plate).toBe(K8_PLATE);
    // 大型新能源汽车号牌序号：5 位数字 + 末位 D（编的号段，不对应真实车辆）。
    expect(K8_PLATE).toMatch(/^\d{5}D$/);
  });

  it('keeps the plate independent of the line', () => {
    const m288 = buildK8Bus('low');
    const m198 = buildK8Bus('low', { lineName: 'M198', destination: '上海宾馆西2' });
    expect(m198.root.userData.livery.plate).toBe(m288.root.userData.livery.plate);
    expect(m198.root.userData.livery.lineName).toBe('M198');
  });

  it('still honours an explicit plate override', () => {
    const model = buildK8Bus('low', { lineName: 'M584', plate: '12345D' });
    expect(model.root.userData.livery.plate).toBe('12345D');
  });

  it('keeps the livery across a quality rebuild through buildK8Bus', () => {
    // Scene.setQuality passes the saved livery into buildK8Bus; both qualities must agree.
    const high = buildK8Bus('high', { lineName: 'M198', destination: '上海宾馆西2' });
    const low = buildK8Bus('low', { lineName: 'M198', destination: '上海宾馆西2' });
    expect(high.root.userData.livery).toEqual(low.root.userData.livery);
    expect(high.root.userData.livery.lineName).toBe('M198');
  });
  it('carries no maker or operator mark on the body (Phase 2-5 无商标涂装)', () => {
    // 车身贴花的文字只有两类来源：textPlane 的字面量与模板串。厂标 / 企业名一旦被加回来，这里就会红。
    const source = readFileSync(new URL('../src/bus-model.ts', import.meta.url), 'utf8');
    const texts = [...source.matchAll(/textPlane\(\s*(?:'([^']*)'|`([^`]*)`)/g)].map(match => match[1] ?? match[2]);
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) expect(text, `decal text: ${text}`).not.toMatch(/BYD|比亚迪|西部公汽/);
  });
});

const hex = (colour: number): string => '#' + colour.toString(16).padStart(6, '0');

/** 合并后车壳（paint / 玻璃 / 内饰桶）的顶点色 → 颜色 → 顶点数。 */
function shellColours(model: ReturnType<typeof buildK8Bus>): Map<string, number> {
  const counts = new Map<string, number>();
  model.body.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.merged !== true) return;
    const colour = mesh.geometry.getAttribute('color');
    if (!colour) return;
    for (let index = 0; index < colour.count; index++) {
      const key = '#' + new THREE.Color().setRGB(colour.getX(index), colour.getY(index), colour.getZ(index)).getHexString();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  });
  return counts;
}

/** 从车外打一条射线，取第一层命中。 */
function firstHit(model: ReturnType<typeof buildK8Bus>, origin: [number, number, number], direction: [number, number, number]): THREE.Intersection | null {
  model.root.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction).normalize());
  // 光晕面片、贴花、后视镜不计入（auditExclude），灯实例是灯不是车漆（lamp）。
  const skipped = (object: THREE.Object3D | null): boolean => {
    for (let walk = object; walk; walk = walk.parent) if (walk.userData.auditExclude || walk.userData.lamp) return true;
    return false;
  };
  return ray.intersectObject(model.root, true).find(hit => !skipped(hit.object)) ?? null;
}

/** 命中表面的颜色：合并网格带顶点色（face.a 就是顶点号），其余读材质色。 */
function hitColour(hit: THREE.Intersection | null): string {
  if (!hit) return 'none';
  const mesh = hit.object as THREE.Mesh;
  const colour = mesh.geometry.getAttribute('color');
  if (colour && hit.face) {
    return '#' + new THREE.Color().setRGB(colour.getX(hit.face.a), colour.getY(hit.face.a), colour.getZ(hit.face.a)).getHexString();
  }
  return '#' + (mesh.material as THREE.MeshStandardMaterial).color.getHexString();
}

describe('K8 干线巴士涂装（Phase 2-5 第二步）', () => {
  // 色值由 Wikimedia Commons「Category:BYD K8 buses in Shenzhen」的照片取色推定；车尾没有取到公开照片，尾部是类比推定。
  const teal = hex(K8_TRUNK_TEAL), rail = hex(K8_TRUNK_RAIL), white = '#f3f7f8', dark = '#151c21';

  for (const quality of ['low', 'high'] as const) {
    it('paints the shell teal with a dark window band, a blue rail and a white roof (' + quality + ')', () => {
      const colours = shellColours(buildK8Bus(quality));
      expect(colours.get(teal)).toBeGreaterThan(0);
      expect(colours.get(rail)).toBeGreaterThan(0);
      expect(colours.get(white)).toBeGreaterThan(0);
      expect(colours.get(dark)).toBeGreaterThan(0);
      // 旧蓝白涂装（深蓝裙边 0x0b4f96 / 天蓝细条与城市剪影 0x3d9fd0）不能回来。
      expect(colours.has('#0b4f96')).toBe(false);
      expect(colours.has('#3d9fd0')).toBe(false);
    });

    it('puts the apron, the pinstripe and the forehead on the front face (' + quality + ')', () => {
      const model = buildK8Bus(quality);
      const front = (x: number, y: number) => hitColour(firstHit(model, [x, y, 8], [0, 0, -1]));
      // 中央穹顶：顶 1.27 m；穹顶内青绿，穹顶与前挡开口（1.44 m）之间是黑色窗罩。
      expect(front(0, 1.20)).toBe(teal);
      expect(front(0, 1.26)).toBe(white);
      expect(front(0, 1.35)).toBe(dark);
      expect(firstHit(model, [0, 1.50, 8], [0, 0, -1])?.object.userData.windshield).toBe(true);
      // 谷底在穹顶与翼之间（x = 0.64 m，1.07 m）。
      expect(front(0.64, 1.02)).toBe(teal);
      expect(front(0.64, 1.12)).toBe(dark);
      // 两翼升到车身侧缘（x = 1.15 m 处约 1.61 m）。
      expect(front(1.15, 1.50)).toBe(teal);
      expect(front(1.15, 1.66)).toBe(dark);
      // 路牌上方是蓝色额部。
      expect(front(0, 2.80)).toBe(rail);
    });

    it('keeps the side belt teal, the rail blue and the roof white (' + quality + ')', () => {
      const model = buildK8Bus(quality);
      const side = (y: number) => hitColour(firstHit(model, [3, y, 0], [-1, 0, 0]));
      expect(side(1.30)).toBe(teal);   // 腰带 1.09–1.54
      expect(side(2.63)).toBe(rail);   // 窗上边带 2.58–2.68
      expect(side(2.90)).toBe(white);  // 车顶 2.66–2.98
    });

    it('keeps the rear panel teal with a blue band on top (' + quality + ')', () => {
      const model = buildK8Bus(quality);
      const rear = (y: number) => hitColour(firstHit(model, [0, y, -8], [0, 0, 1]));
      expect(rear(1.47)).toBe(teal);
      expect(rear(2.78)).toBe(rail);
    });
  }

  it('keeps the front boundary as two wings and a central dome below the windshield', () => {
    const audit = trunkFrontAudit();
    expect(audit.domeTopM).toBeCloseTo(K8_TRUNK_FRONT.domeTopM, 3);
    expect(audit.valleyM).toBeCloseTo(K8_TRUNK_FRONT.valleyM, 3);
    expect(audit.wingTopM).toBeCloseTo(K8_TRUNK_FRONT.wingTopM, 3);
    expect(audit.valleyM).toBeLessThan(audit.domeTopM);
    expect(audit.domeTopM).toBeLessThan(audit.windshieldBottomM);
    expect(audit.wingTopM).toBeGreaterThan(audit.domeTopM);
    expect(audit.pinstripeM).toBeCloseTo(0.02, 3);
  });
});
