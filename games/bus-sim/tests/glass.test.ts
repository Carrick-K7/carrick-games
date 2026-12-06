import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildK8Bus, K8_GLASS_OPACITY } from '../src/bus-model';

/**
 * 0.9.x Phase 2-4：玻璃半透明，车里从车外看得见。
 *
 * 做法：从车外正对玻璃打射线，第一层必须是透明玻璃，第二层只能是内饰或另一块玻璃——
 * 玻璃后面不能再有 opaque 挡板（原先的侧窗内壁与前挡背板）。另外盯住绘制单元：静态玻璃
 * 只有一张透明网格，门叶仍是一扇一个网格（玻璃按顶点透明度烘进去），同贴图的贴花并成 5 个。
 */
type BusModel = ReturnType<typeof buildK8Bus>;

function meshes(model: BusModel): THREE.Mesh[] {
  const list: THREE.Mesh[] = [];
  model.root.updateMatrixWorld(true);
  model.root.traverse(object => { if ((object as THREE.Mesh).isMesh) list.push(object as THREE.Mesh); });
  return list;
}

function isInterior(object: THREE.Object3D | null): boolean {
  for (let walk = object; walk; walk = walk.parent) if (walk.userData?.interior === true) return true;
  return false;
}

function rayHits(model: BusModel, origin: THREE.Vector3, direction: THREE.Vector3): THREE.Intersection[] {
  model.root.updateMatrixWorld(true);
  return new THREE.Raycaster(origin, direction).intersectObject(model.root, true);
}

describe('0.9.x Phase 2-4 玻璃半透明', () => {
  for (const quality of ['low', 'medium', 'high'] as const) {
    it(`keeps one transparent static glass mesh and a transparent windshield at ${quality}`, () => {
      const model = buildK8Bus(quality);
      const glass = meshes(model).filter(mesh => mesh.userData.glass === true);
      expect(glass.length, 'static glass meshes').toBe(1);
      const material = glass[0].material as THREE.Material;
      expect(material.transparent).toBe(true);
      expect(material.depthWrite).toBe(false);
      expect(material.opacity).toBeCloseTo(K8_GLASS_OPACITY, 5);
      const windshield = meshes(model).filter(mesh => mesh.userData.windshield === true);
      expect(windshield.length, 'the windshield stays its own audit-tagged mesh').toBe(1);
      expect((windshield[0].material as THREE.Material).transparent).toBe(true);
      // 撤掉的两块挡板不能再出现在模型里。
      expect(meshes(model).some(mesh => mesh.name === '侧窗内壁')).toBe(false);
    });

    it(`shows the cabin through the side windows, the windshield and the rear window at ${quality}`, () => {
      const model = buildK8Bus(quality);
      for (const [label, origin, direction] of [
        // 窗柱在 z = -wallEnd + 1.55·n（左侧）与门间分段内，射线落在两块窗柱正中间。
        ['left side window', new THREE.Vector3(3, 2.0, 0.2), new THREE.Vector3(-1, 0, 0)],
        ['right side window', new THREE.Vector3(-3, 2.0, 0.75), new THREE.Vector3(1, 0, 0)],
        ['windshield', new THREE.Vector3(0.5, 2.0, 8), new THREE.Vector3(0, 0, -1)],
        ['rear window', new THREE.Vector3(0.4, 2.1, -8), new THREE.Vector3(0, 0, 1)],
      ] as const) {
        const hits = rayHits(model, origin, direction);
        expect(hits.length, `${label}: nothing hit`).toBeGreaterThanOrEqual(2);
        const first = hits[0].object as THREE.Mesh;
        expect((first.material as THREE.Material).transparent, `${label}: first layer is opaque`).toBe(true);
        const second = hits[1].object as THREE.Mesh;
        const secondIsGlass = (second.material as THREE.Material).transparent === true;
        expect(secondIsGlass || isInterior(second), `${label}: opaque blocker behind the glass (${second.name})`).toBe(true);
      }
    });

    it(`keeps one mesh per door leaf with the glass alpha baked in at ${quality}`, () => {
      const model = buildK8Bus(quality);
      for (const door of [model.doors.front, model.doors.middle]) {
        for (const leaf of door.userData.leaves as THREE.Group[]) {
          const panels = leaf.children.filter(child => (child as THREE.Mesh).isMesh) as THREE.Mesh[];
          expect(panels.length).toBe(1);
          const colour = panels[0].geometry.getAttribute('color');
          expect(colour.itemSize).toBe(4);
          const alphas = new Set<number>();
          for (let index = 0; index < colour.count; index++) alphas.add(Number(colour.getW(index).toFixed(3)));
          expect(alphas.has(1), 'opaque leaf frame').toBe(true);
          expect(alphas.has(Number(K8_GLASS_OPACITY.toFixed(3))), 'transparent leaf glass').toBe(true);
          expect((panels[0].material as THREE.Material).transparent).toBe(true);
        }
      }
    });

    it(`merges the identical decals so the glass mesh has budget at ${quality}`, () => {
      const model = buildK8Bus(quality);
      const decals = meshes(model).filter(mesh => mesh.userData.decal === true);
      // 8 张贴花（前后路牌、前后车牌、两侧线路字、前后徽标）→ 5 个网格；非 low 档多一张「西部公汽」。
      expect(decals.length).toBe(quality === 'low' ? 5 : 6);
    });
  }
});