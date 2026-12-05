/**
 * 0.8.x A: 深圳常见建筑立面的程序化贴图（不新增几何，只换材质贴图）。
 * 四类：老旧住宅（马赛克/小窗/空调）、塔楼（玻璃幕墙竖线条）、厂房（铁皮带肋）、
 * 沿街商铺（一二层店面/卷帘门/招牌框/雨棚 + 上部住宅）。
 * 图集 2×2，单格 512px；建筑墙面 UV 落到某一格即可。所有绘制确定、无外部资产。
 */
export type FacadeKind = 'old-residential' | 'tower' | 'factory' | 'shop';

export const FACADE_KINDS: FacadeKind[] = ['old-residential', 'tower', 'factory', 'shop'];

export const FACADE_LABELS: Record<FacadeKind, string> = {
  'old-residential': '老旧住宅 · 马赛克小窗 + 空调',
  tower: '塔楼 · 玻璃幕墙竖线条',
  factory: '厂房仓储 · 铁皮带肋 + 卷帘门',
  shop: '沿街商铺 · 店面/招牌/雨棚',
};

const CELL = 512;
export const FACADE_ATLAS_SIZE = CELL * 2;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function fill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
}

function windowPane(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, lit: boolean, r: () => number) {
  // 0.8.x: per-window ±8% glass brightness + a horizontal reflection band so panes
  // read as glass, not holes. Deterministic via the seeded rng.
  const base = lit ? [200, 186, 138] : [45, 59, 64];
  const delta = 1 + (r() - .5) * .16;
  ctx.fillStyle = `rgb(${Math.round(base[0] * delta)},${Math.round(base[1] * delta)},${Math.round(base[2] * delta)})`;
  ctx.fillRect(x, y, w, h);
  // 横向反光带（上 30% 一条冷色高光）
  const bandY = y + h * .24 + r() * h * .14;
  const grad = ctx.createLinearGradient(x, bandY, x + w, bandY + h * .16);
  grad.addColorStop(0, 'rgba(190,215,222,.14)');
  grad.addColorStop(.55, `rgba(210,230,236,${(.16 + r() * .10).toFixed(2)})`);
  grad.addColorStop(1, 'rgba(170,200,210,.06)');
  ctx.fillStyle = grad; ctx.fillRect(x + 1, bandY, w - 2, Math.max(2, h * .16));
  ctx.fillStyle = lit ? 'rgba(255,244,210,.35)' : 'rgba(120,150,160,.16)';
  ctx.fillRect(x + 1, y + 1, Math.max(1, w * .4), Math.max(1, h * .28));
  ctx.strokeStyle = 'rgba(30,36,38,.55)'; ctx.lineWidth = 1;
  ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
  if (r() < .18) { ctx.fillStyle = 'rgba(20,26,28,.30)'; ctx.fillRect(x, y + h * .55, w, h * .45); }
}

function acUnit(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  ctx.fillStyle = '#b9b4a8'; ctx.fillRect(x, y, w, w * .62);
  ctx.strokeStyle = 'rgba(60,60,56,.55)'; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, w - 1, w * .62 - 1);
  ctx.strokeStyle = 'rgba(80,80,74,.45)';
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + 2, y + 2 + i * (w * .62 - 4) / 4); ctx.lineTo(x + w - 3, y + 2 + i * (w * .62 - 4) / 4); ctx.stroke(); }
}

function drawOldResidential(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = rng(0x51ab);
  fill(ctx, x, y, w, h, '#c9c1b0');
  // 马赛克/瓷砖小块色差
  for (let row = 0; row < 40; row++) for (let col = 0; col < 16; col++) {
    const shade = 0.86 + r() * 0.18;
    ctx.fillStyle = `rgba(150,140,124,${(1 - shade) * .5})`;
    ctx.fillRect(x + col * w / 16, y + row * h / 40, w / 16, h / 40);
  }
  // 楼层带
  const floors = 7;
  for (let f = 0; f < floors; f++) {
    const fy = y + 20 + f * (h - 30) / floors;
    fill(ctx, x, fy, w, 3, 'rgba(120,112,98,.35)');
    fill(ctx, x, fy + 3, w, 1, 'rgba(255,255,255,.25)');
  }
  // 小窗 + 空调
  for (let f = 0; f < floors; f++) {
    const fy = y + 26 + f * (h - 30) / floors;
    for (let c = 0; c < 6; c++) {
      const wx = x + 18 + c * (w - 36) / 6;
      windowPane(ctx, wx, fy + 8, (w - 36) / 6 - 12, 30, r() < .15, r);
      if (r() < .45) acUnit(ctx, wx + 4, fy + 42, 22);
    }
    // 空调冷凝管/横管
    ctx.strokeStyle = 'rgba(80,82,74,.28)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 8, fy + 56); ctx.lineTo(x + w - 8, fy + 56); ctx.stroke();
  }
  // 雨棚/阳台栏杆点缀
  for (let f = 1; f < floors; f += 2) {
    const fy = y + 20 + f * (h - 30) / floors;
    fill(ctx, x + 12, fy + 2, w - 24, 4, 'rgba(96,92,84,.45)');
  }
  // 女儿墙/檐口：顶部深色细带 + 一条亮线，屋顶不再像被切掉的白盒子
  fill(ctx, x, y, w, 7, '#6e685e');
  fill(ctx, x, y + 7, w, 2, 'rgba(255,255,255,.30)');
  // 污渍
  for (let i = 0; i < 12; i++) { ctx.fillStyle = 'rgba(70,66,58,.08)'; ctx.fillRect(x + r() * w, y + r() * h, 3 + r() * 16, 12 + r() * 60); }
}

function drawTower(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = rng(0x7c3e);
  fill(ctx, x, y, w, h, '#93a7b0');
  // 玻璃幕墙：大面 + 竖挺 + 层间线
  const cols = 10, rows = 18;
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const gx = x + col * w / cols, gy = y + row * h / rows;
    const blue = 0.55 + r() * .25;
    ctx.fillStyle = `rgba(${46 + blue * 30},${84 + blue * 40},${96 + blue * 46},1)`;
    ctx.fillRect(gx + 2, gy + 2, w / cols - 4, h / rows - 4);
    if (r() < .14) { ctx.fillStyle = 'rgba(220,235,240,.28)'; ctx.fillRect(gx + 2, gy + 2, w / cols - 4, h / rows * .4); }
  }
  // 竖挺
  for (let col = 0; col <= cols; col++) fill(ctx, x + col * w / cols - 1, y, 2, h, 'rgba(58,70,76,.75)');
  // 层间线
  for (let row = 0; row <= rows; row++) fill(ctx, x, y + row * h / rows - 1, w, 2, 'rgba(70,84,90,.55)');
  // 顶部/底部设备带 + 女儿墙檐口
  fill(ctx, x, y, w, 18, '#6e7f86'); fill(ctx, x, y + h - 24, w, 24, '#6b7c83');
  fill(ctx, x, y, w, 6, '#56666c'); fill(ctx, x, y + 6, w, 2, 'rgba(255,255,255,.28)');
  // 竖向反光条
  fill(ctx, x + w * .18, y + 20, 3, h - 48, 'rgba(255,255,255,.10)');
  fill(ctx, x + w * .72, y + 20, 2, h - 48, 'rgba(255,255,255,.08)');
}

function drawFactory(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = rng(0x9d2f);
  fill(ctx, x, y, w, h, '#b7b2a6');
  // 铁皮带肋（竖肋 + 高光/阴影）
  const ribs = 34;
  for (let i = 0; i < ribs; i++) {
    const rx = x + i * w / ribs;
    fill(ctx, rx, y, 1, h, 'rgba(92,92,86,.45)');
    fill(ctx, rx + 1, y, 1, h, 'rgba(255,255,255,.22)');
  }
  // 檐口 + 勒脚（檐口深色细带充当女儿墙）
  fill(ctx, x, y, w, 14, '#8a877d'); fill(ctx, x, y, w, 7, '#6b675e');
  fill(ctx, x, y + 7, w, 2, 'rgba(255,255,255,.26)');
  fill(ctx, x, y + h - 18, w, 18, '#8f8b80');
  // 卷帘门两樘 + 装卸口
  const doors = [{ dx: x + w * .14, dw: w * .30 }, { dx: x + w * .58, dw: w * .30 }];
  for (const d of doors) {
    fill(ctx, d.dx, y + h * .52, d.dw, h * .42, '#8f948e');
    for (let k = 0; k < 14; k++) fill(ctx, d.dx, y + h * .52 + k * h * .03, d.dw, 2, 'rgba(60,64,60,.35)');
    fill(ctx, d.dx, y + h * .47, d.dw, 8, '#5f6a66');
    fill(ctx, d.dx + 4, y + h * .50, d.dw - 8, 3, 'rgba(255,255,255,.25)');
    fill(ctx, d.dx, y + h * .94, d.dw, 6, '#6f6a60');
  }
  // 高窗/通风口
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = 'rgba(60,74,78,.55)'; ctx.fillRect(x + 18 + i * (w - 36) / 6, y + h * .18, (w - 36) / 6 - 12, 18);
    ctx.strokeStyle = 'rgba(90,96,94,.6)'; ctx.lineWidth = 1; ctx.strokeRect(x + 18 + i * (w - 36) / 6 + .5, y + h * .18 + .5, (w - 36) / 6 - 13, 17);
  }
  // 锈迹/雨水
  for (let i = 0; i < 10; i++) { ctx.fillStyle = 'rgba(110,82,58,.10)'; ctx.fillRect(x + r() * w, y + h * .3 + r() * h * .6, 2 + r() * 8, 10 + r() * 40); }
}

function drawShop(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = rng(0x3b77);
  // 上部住宅
  fill(ctx, x, y, w, h * .58, '#c4bcac');
  for (let f = 0; f < 4; f++) {
    const fy = y + 12 + f * (h * .58 - 20) / 4;
    for (let c = 0; c < 5; c++) windowPane(ctx, x + 14 + c * (w - 28) / 5, fy + 6, (w - 28) / 5 - 10, 24, r() < .2, r);
    fill(ctx, x, fy + (h * .58 - 20) / 4 - 3, w, 2, 'rgba(120,112,98,.3)');
  }
  // 店面层（一二层）
  fill(ctx, x, y + h * .58, w, h * .42, '#9c9488');
  fill(ctx, x, y + h * .58, w, 6, 'rgba(70,66,60,.5)');
  // 店面按开间分段：4–6 m 一开间，玻璃/卷帘门/招牌框交替，连续几栋才有街道感
  const bays = Math.max(3, Math.round(w / 58)), bw = (w - 24) / bays;
  for (let i = 0; i < bays; i++) {
    const bx = x + 12 + i * bw;
    const shutter = i % 3 === 1;
    if (shutter) {
      fill(ctx, bx, y + h * .64, bw - 8, h * .32, '#a9a398');
      for (let k = 0; k < 12; k++) fill(ctx, bx, y + h * .64 + k * h * .026, bw - 8, 2, 'rgba(70,68,62,.35)');
    } else {
      fill(ctx, bx, y + h * .64, bw - 8, h * .32, '#2f3d42');
      fill(ctx, bx + 2, y + h * .65, bw - 12, h * .30, 'rgba(140,170,180,.20)');
      fill(ctx, bx + 2, y + h * .78, bw - 12, 2, 'rgba(255,255,255,.20)');
    }
    // 招牌框
    fill(ctx, bx - 1, y + h * .58 + 8, bw - 6, 16, '#5a554c');
    fill(ctx, bx + 3, y + h * .58 + 12, bw - 14, 8, 'rgba(230,226,214,.18)');
    // 雨棚
    fill(ctx, bx - 2, y + h * .635, bw - 4, 6, i % 2 ? '#7c8a86' : '#8d7d6d');
    // 空调外机
    if (i % 2 === 0) acUnit(ctx, bx + 8, y + h * .90, 18);
  }
  // 台阶/勒脚 + 女儿墙檐口
  fill(ctx, x, y + h - 8, w, 8, '#7c786f');
  fill(ctx, x, y, w, 5, '#6e685e'); fill(ctx, x, y + 5, w, 2, 'rgba(255,255,255,.26)');
}

export function drawFacadePanels(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const kinds = FACADE_KINDS;
  const cw = w / 2, ch = h / 2;
  drawOldResidential(ctx, x, y, cw, ch);
  drawTower(ctx, x + cw, y, cw, ch);
  drawFactory(ctx, x, y + ch, cw, ch);
  drawShop(ctx, x + cw, y + ch, cw, ch);
  void kinds;
}

export function createFacadeAtlas(): HTMLCanvasElement {
  if (typeof document === 'undefined') throw new Error('facades: document required');
  const canvas = document.createElement('canvas');
  canvas.width = FACADE_ATLAS_SIZE; canvas.height = FACADE_ATLAS_SIZE;
  const ctx = canvas.getContext('2d')!;
  drawFacadePanels(ctx, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function createFacadeCanvas(kind: FacadeKind, width = 512, height = 512): HTMLCanvasElement {
  if (typeof document === 'undefined') throw new Error('facades: document required');
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  drawFacadeCloseup(canvas, kind);
  return canvas;
}

/** 单类立面直接铺满画布（特写/样张用）。 */
export function drawFacadeCloseup(canvas: HTMLCanvasElement, kind: FacadeKind) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width, h = canvas.height;
  if (kind === 'old-residential') drawOldResidential(ctx, 0, 0, w, h);
  else if (kind === 'tower') drawTower(ctx, 0, 0, w, h);
  else if (kind === 'factory') drawFactory(ctx, 0, 0, w, h);
  else drawShop(ctx, 0, 0, w, h);
}

/**
 * 0.8.x A v2: variant + distance LOD helpers.
 * - The near layer uses a 2×2 atlas of four variants per kind (different draw scale +
 *   a tint wash) so adjacent buildings no longer repeat the identical window grid.
 * - The far base layer uses one sparse canvas per kind: the design is drawn ~1.7× larger
 *   so a distant facade reads as a few large windows instead of a moiré grid.
 */
export const FACADE_VARIANTS = 4;

export function createFacadeAtlasFor(kind: FacadeKind, size = 512): HTMLCanvasElement {
  if (typeof document === 'undefined') throw new Error('facades: document required');
  const canvas = document.createElement('canvas');
  canvas.width = size * 2; canvas.height = size * 2;
  const ctx = canvas.getContext('2d')!;
  for (let variant = 0; variant < FACADE_VARIANTS; variant++) {
    const tile = createFacadeVariant(kind, variant, size, size);
    ctx.drawImage(tile, (variant % 2) * size, Math.floor(variant / 2) * size);
  }
  return canvas;
}

export function createFacadeVariant(kind: FacadeKind, variant: number, width = 512, height = 512): HTMLCanvasElement {
  if (typeof document === 'undefined') throw new Error('facades: document required');
  const base = createFacadeCanvas(kind, width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const scales = [1, 1.14, 0.88, 1.28];
  const scale = scales[variant % scales.length];
  ctx.drawImage(base, (width - width * scale) / 2, (height - height * scale) / 2, width * scale, height * scale);
  const tints = ['rgba(0,0,0,0)', 'rgba(28,38,52,.18)', 'rgba(122,94,64,.16)', 'rgba(18,24,26,.14)'];
  const tint = tints[variant % tints.length];
  if (tint !== 'rgba(0,0,0,0)') { ctx.fillStyle = tint; ctx.fillRect(0, 0, width, height); }
  return canvas;
}

/** Far LOD: fewer, larger windows; used by the base (worker) building batches. */
export function createFacadeSparse(kind: FacadeKind, width = 512, height = 512): HTMLCanvasElement {
  if (typeof document === 'undefined') throw new Error('facades: document required');
  const base = createFacadeCanvas(kind, width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const scale = 1.7;
  ctx.drawImage(base, (width - width * scale) / 2, (height - height * scale) / 2, width * scale, height * scale);
  ctx.fillStyle = 'rgba(20,26,28,.10)'; ctx.fillRect(0, 0, width, height);
  return canvas;
}
