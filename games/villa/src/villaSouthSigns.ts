import * as THREE from 'three';
import { AirportStock } from './villaAirportStock.js';
import { DATA_FONT, UI_FONT } from './villaTypography.js';
import { southHeight, VILLA_CIRCUITS, VILLA_GOLF } from './villaSouth.js';

export function southSigns(root: THREE.Group, paint: THREE.Material) {
  const b = new AirportStock(root, 'south / wayfinding', paint);
  const brass = 0xcfb378,
    post = 0x343e3e;
  function sign(
    x: number,
    z: number,
    yaw: number,
    top: string,
    detail: string,
    width = 6.4,
    y = 2.65,
    height = 1.75,
    bridge = false,
  ) {
    const base = southHeight(x, z);
    b.at(x, base, z, yaw, () => {
      for (const side of [-1, 1]) {
        const px = side * width * (bridge ? 0.496 : 0.38),
          r = bridge ? 0.36 : 0.108;
        b.box(px, y / 2, 0, r, y + 0.07, r, post);
        b.box(px, 0.18, 0, r + 0.13, 0.39, r + 0.175, 0x989988);
      }
      b.box(0, y, 0, width, height, 0.2, 0x173633);
      b.box(0, y - height / 2, 0, width, 0.046, 0.24, brass);
    });
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas');
    canvas.width = bridge ? 1024 : 512;
    canvas.height = Math.round((canvas.width * height) / width);
    const g = canvas.getContext('2d');
    if (!g) return;
    const w = canvas.width,
      h = canvas.height;
    g.fillStyle = '#163530';
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff8e0';
    g.font = '600 ' + Math.floor(h * 0.34) + 'px ' + UI_FONT;
    g.fillText(top, w / 2, h * 0.34, w * 0.92);
    g.fillStyle = '#edce8e';
    g.font = '500 ' + Math.floor(h * 0.184) + 'px ' + DATA_FONT;
    g.fillText(detail, w / 2, h * 0.77, w * 0.92);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height - 0.04),
      new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
    );
    face.name = 'wayfinding / ' + top;
    face.position.set(x + 0.11 * Math.sin(yaw), base + y, z + 0.11 * Math.cos(yaw));
    face.rotation.y = yaw;
    root.add(face);
  }
  sign(23, 257, Math.PI, '赛车场  ↗     高尔夫  ↑', 'CIRCUITS              GOLF  /  18');
  sign(-132, 319, Math.PI / 2, '纽北  ↑    上海国际赛车场  ↖', 'NORDSCHLEIFE        SHANGHAI');
  sign(741, 550, -Math.PI / 2, '南苑高尔夫俱乐部', '18 HOLES   /   PAR 72   /   6492 M');
  for (const c of VILLA_CIRCUITS) {
    const line = c.route[0],
      next = c.route[1],
      yaw = Math.atan2(next.x - line.x, next.z - line.z);
    const text = c.name.toUpperCase() + '   /   ' + (c.metres / 1000).toFixed(3) + ' KM';
    sign(c.entry.x, c.entry.z - 42, Math.PI, c.zh, text, 14, 6.25, 1.7, true);
    sign(
      line.x,
      line.z,
      yaw + Math.PI,
      c.zh + '    /    ' + c.name.toUpperCase(),
      'START      •      FINISH',
      c.width + 6,
      6.6,
      1.8,
      true,
    );
    b.at(line.x, southHeight(line.x, line.z), line.z, yaw, () => {
      const cell = c.width / 28;
      for (let i = 0; i < 28; i++)
        for (let j = 0; j < 2; j++) {
          const dx = (i - 13.5) * cell,
            dz = (j - 0.5) * cell;
          const x = line.x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
            z = line.z - dx * Math.sin(yaw) + dz * Math.cos(yaw);
          b.box(
            dx,
            southHeight(x, z) - southHeight(line.x, line.z) + 0.081,
            dz,
            cell,
            0.014,
            cell,
            (i + j) % 2 ? 0xf2efe4 : 0x22272a,
          );
        }
      b.box(0, 5.33, 0, 3.25, 0.72, 0.22, 0x172022);
      for (let i = -2; i <= 2; i++) b.rod([i * 0.6, 5.32, -0.115], [i * 0.6, 5.32, -0.165], 0.2, 0x6aab67, 16);
    });
  }
  for (const { number, metres, tee, green, par } of VILLA_GOLF) {
    const a = Math.atan2(tee.x - green.x, tee.z - green.z);
    sign(
      tee.x + 6 * Math.cos(a),
      tee.z - 6 * Math.sin(a),
      a,
      String(number).padStart(2, '0') + '   /   PAR ' + par,
      metres + ' M',
      1.7,
      1.02,
      0.74,
    );
  }
  b.finish();
}
