import { expect, test } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { villaRegression } from './villaBrowserCases';
import { mountWitness, releaseWitness } from './executiveCockpitWitness';
import { VILLA_AIRFIELD } from '../src/villaAirfieldLayout.js';

/** The nearest ground straight ahead of the visitor: the bottom-centre pixel. */
const FOOT = .97;
/** A tenth of a millimetre: too small to move a pixel, too large to stay on the camera plane. */
const NUDGE = 1e-4;
/** One pixel counts as changed above the largest sub-pixel antialiasing difference a 0.1 mm
 * step produced on the fixed build (30) and below the smallest real defect (51). */
const CHANGED = 40;
/** Turf is the only ground in the valley that is greener than it is blue, and it is never
 * warm, so the apron's yellow stand paint stays outside this test. */
const isTurf = (c: number[]) => c[1] - c[2] > 30 && c[0] - c[1] < 12;
/** Paint on the dark runway asphalt is the only pale thing under the eye there. */
const isGold = (c: number[]) => c[0] > 170 && c[1] > 130 && c[0] - c[2] > 60;
const isPale = (c: number[]) => c[0] > 170 && c[2] > 140;

/** Standing exactly on a grass-grid line or a pavement seam puts a vertex exactly on the
 * camera plane. A rasteriser that mishandles view depth 0 writes a nearer-than-near depth
 * there, so the buried turf covers the pavement and the pavement eats its own paint.
 * Authored grid lines and fixed spawn, seat and stand poses reach that state, so the
 * game's own draw path has to keep the eye off the plane: the picture from a line and the
 * picture a tenth of a millimetre off it must be the same picture. */
villaRegression('the pavement is never buried by the turf, and never eats its own paint', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await mountWitness(page, gameModuleUrl('villa'));
  try {
    const stations = await page.evaluate(({ runway, taxiway }) => {
      const { g, math } = (window as any).sight;
      const scene = g.scene.scene;
      const region = scene.getObjectByName('villa-regional-ground');
      const surface = scene.getObjectByName('villa-valley-airfield');
      const tiles = region.children.filter((c: any) => c.isMesh && /^region\/pasture/.test(c.name));
      const at = new math.Vector3();
      /** The exact authored x of every vertex of `mesh` inside the given world box. */
      const lines = (mesh: any, zLo: number, zHi: number, yLo: number, yHi: number) => {
        const p = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index, n = idx ? idx.count : p.count, s = new Set<number>();
        for (let i = 0; i < n; i++) {
          const k = idx ? idx.getX(i) : i;
          at.fromBufferAttribute(p, k).applyMatrix4(mesh.matrixWorld);
          if (at.z >= zLo && at.z <= zHi && at.y >= yLo && at.y <= yHi) s.add(at.x);
        }
        return [...s].sort((a, b) => a - b);
      };
      const inside = (z: number, r: { minX: number; maxX: number }) => z > r.minX + 20 && z < r.maxX - 20;
      const spread = (list: number[], n: number) => {
        const out: number[] = [];
        for (let i = 0; i < n && list.length; i++) out.push(list[Math.floor(i * (list.length - 1) / Math.max(1, n - 1))]);
        return [...new Set(out)];
      };
      const ray = new math.Raycaster(new math.Vector3(), new math.Vector3(0, -1, 0), 0, 20);
      const painted = (x: number, z: number) => {
        for (let d = 1; d <= 6; d++) {
          ray.ray.origin.set(z + d, 3, x);
          const hit = ray.intersectObject(surface, true)[0];
          if (hit && hit.point.y > .045) return true;
        }
        return false;
      };
      const centre = (r:{minZ:number;maxZ:number})=>(r.minZ+r.maxZ)/2;
      const grassOver = (r:typeof runway) =>
        [...new Set(tiles.flatMap((t:any)=>lines(t,r.minZ-24,r.maxZ+24,-4,1)))].filter(x=>inside(x,r));
      const all:number[]=[];
      surface.traverse((o:any)=>{if(o.isMesh)all.push(...lines(o,259,261,.048,.06));});
      const seams=[...new Set(all)].filter(x=>inside(x,runway)&&painted(centre(runway),x));
      return {
        runwayGrass: spread(grassOver(runway), 8).map(z => [`runway grass line ${z.toFixed(3)}`, z, centre(runway)]),
        taxiwayGrass: spread(grassOver(taxiway), 6).map(z => [`taxiway grass line ${z.toFixed(3)}`, z, centre(taxiway)]),
        paintedSeams: spread(seams, 10).map(z => [`painted runway seam ${z.toFixed(3)}`, z, centre(runway)]),
      };
    }, { runway: VILLA_AIRFIELD.runway, taxiway: VILLA_AIRFIELD.taxiway });
    expect(stations.runwayGrass.length, 'no grass-grid line crosses the runway').toBeGreaterThan(0);
    expect(stations.taxiwayGrass.length, 'no grass-grid line crosses the taxiway').toBeGreaterThan(0);
    expect(stations.paintedSeams.length, 'no runway seam has paint within six metres ahead').toBeGreaterThan(0);
    const poses = [...stations.runwayGrass, ...stations.taxiwayGrass, ...stations.paintedSeams] as [string, number, number][];
    let frame = 0, onPaint = 0;
    for (const [label, x, z] of poses) {
      const shot = await page.evaluate(({ x, z, frame, FOOT, NUDGE, CHANGED }) => {
        const { g, math, draw } = (window as any).sight;
        const pose = (zz: number) => {
          g.state.seated = null; g.state.relaxSeatId = null; g.transition = null;
          g.toast = ''; g.toastUntil = 0; g.toastTarget = ''; g.hudHintShown = true;
          Object.assign(g.motion, { offset: 0, velocity: 0, crouched: false, stance: 0 });
          g.position = { x: zz, y: .04, z }; g.eyeY = .04; g.yaw = -Math.PI/2; g.pitch = 0; g.time = 12 + frame;
          draw();
        };
        const grab = () => {
          const canvas = g.canvas as HTMLCanvasElement;
          const copy = document.createElement('canvas'); copy.width = canvas.width; copy.height = canvas.height;
          const ctx = copy.getContext('2d')!; ctx.drawImage(canvas, 0, 0);
          return ctx.getImageData(0, 0, copy.width, copy.height);
        };
        pose(x);
        const on = grab();
        const at = 4 * (Math.round(on.height * FOOT) * on.width + Math.round(on.width * .5));
        const pixel = [on.data[at], on.data[at + 1], on.data[at + 2]];
        const cam = g.scene.camera;
        const dir = new math.Vector3(0, 1 - 2 * FOOT, .5).unproject(cam).sub(cam.position).normalize();
        const ray = new math.Raycaster(cam.position.clone(), dir, .01, 400);
        const shown = (o: any) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
        const hit = ray.intersectObject(g.scene.scene, true).filter((h: any) => shown(h.object))[0];
        const top = hit ? { name: hit.object.name as string, y: hit.point.y as number } : null;
        pose(x + NUDGE);
        const off = grab();
        let changed = 0, changedFoot = 0;
        const footRow = Math.floor(on.height * .9);
        for (let y = 0; y < on.height; y++) for (let xx = 0; xx < on.width; xx++) {
          const i = 4 * (y * on.width + xx);
          if (Math.max(Math.abs(on.data[i] - off.data[i]), Math.abs(on.data[i + 1] - off.data[i + 1]), Math.abs(on.data[i + 2] - off.data[i + 2])) > CHANGED) {
            changed++; if (y >= footRow) changedFoot++;
          }
        }
        return { pixel, top, changed: changed / (on.width * on.height), changedFoot: changedFoot / (on.width * (on.height - footRow)) };
      }, { x, z, frame, FOOT, NUDGE, CHANGED });
      const top = shot.top ? `${shot.top.name} at y ${shot.top.y.toFixed(3)}` : 'nothing';
      expect(isTurf(shot.pixel), `${label}: turf is drawn over ${top} (pixel ${shot.pixel})`)
        .toBe(!!shot.top && /pasture|downs/.test(shot.top.name));
      if (shot.top && shot.top.y > .045) {
        onPaint++;
        expect((label.startsWith('taxiway') ? isGold : isPale)(shot.pixel), `${label}: the paint at ${top} is not drawn (pixel ${shot.pixel})`).toBe(true);
      }
      expect(shot.changed, `${label}: standing on the line draws a different picture from standing ${NUDGE} m off it (${(shot.changed * 100).toFixed(3)}% of the frame)`)
        .toBeLessThan(.001);
      expect(shot.changedFoot, `${label}: the ground under the visitor changes with a ${NUDGE} m step (${(shot.changedFoot * 100).toFixed(3)}% of the foot band)`)
        .toBeLessThan(.005);
      frame++;
    }
    expect(onPaint, 'no station looked at paint, so the paint assertion was never exercised').toBeGreaterThan(0);
    expect(errors).toEqual([]);
  } finally { await releaseWitness(page); }
});
