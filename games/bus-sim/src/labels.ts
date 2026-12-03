import * as THREE from 'three';
import { visibleLabelText } from './label-plan.js';

/**
 * Shared canvas-text label helpers.
 *
 * Textures are cached by (text + geometry + palette) and marked `userData.shared`, so a
 * quality switch that rebuilds chunk/label geometry reuses the same GPU texture instead of
 * disposing and re-uploading it. That is what keeps signs from turning black or losing their
 * texture after switching quality. The cache is owned by the scene and released in dispose().
 */
interface LabelStyle {
  background: string;
  color: string;
  accent: string;
  font: number;
}
interface LabelTexture {
  texture: THREE.CanvasTexture;
  width: number;
  height: number;
}
const textureCache = new Map<string, THREE.CanvasTexture>();
const FONT_FAMILY = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif';
const DEFAULT_STYLE: LabelStyle = { background: 'rgba(7,26,38,.92)', color: '#d9fbff', accent: '#fbbf24', font: 42 };

function cacheKey(text: string, width: number, height: number, style: LabelStyle) {
  return `${text}|${width}x${height}|${style.background}|${style.color}|${style.accent}|${style.font}`;
}

function drawLabel(text: string, width: number, height: number, style: LabelStyle): LabelTexture | null {
  // Never paint a plate whose only readable content would be "…" (or nothing at all).
  // The same policy guards the DOM label layer in label-plan.ts; keeping it here means a
  // truncated source name cannot produce a texture worth uploading either.
  const written = visibleLabelText(text);
  if (!written) return null;
  const canvasWidth = 512;
  const canvasHeight = Math.max(72, Math.round(canvasWidth * height / Math.max(0.01, width)));
  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth; canvas.height = canvasHeight;
  const context = canvas.getContext('2d')!;
  context.fillStyle = style.background; context.fillRect(0, 0, canvasWidth, canvasHeight);
  context.fillStyle = style.accent; context.fillRect(0, 0, Math.max(8, Math.round(canvasWidth * 0.012)), canvasHeight);
  context.fillStyle = style.color;
  context.textAlign = 'left'; context.textBaseline = 'middle';
  const padding = Math.round(canvasWidth * 0.045);
  const available = canvasWidth - padding * 2;
  let fontSize = Math.min(style.font * 2.2, Math.round(canvasHeight * 0.58));
  for (; fontSize > 12; fontSize -= 2) {
    context.font = `600 ${fontSize}px ${FONT_FAMILY}`;
    if (context.measureText(written).width <= available) break;
  }
  context.fillText(written, padding, canvasHeight / 2 + 1);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.userData.shared = true;
  return { texture, width: width, height: height };
}

/**
 * 0.5.1 measurement: how much label work is repeated. A high cache-hit ratio means the
 * stop-sign cost is not text rasterisation but something else (geometry/materials).
 */
const labelStats = { calls: 0, cacheHits: 0, draws: 0, drawMs: 0 };
export function labelStatsSnapshot() {
  return { ...labelStats, drawMs: Math.round(labelStats.drawMs * 1000) / 1000 };
}
export function resetLabelStats() {
  labelStats.calls = 0; labelStats.cacheHits = 0; labelStats.draws = 0; labelStats.drawMs = 0;
}

function textureFor(text: string, width: number, height: number, style: LabelStyle): THREE.CanvasTexture | null {
  const key = cacheKey(text, width, height, style);
  const cached = textureCache.get(key);
  if (cached) { labelStats.cacheHits += 1; return cached; }
  const started = performance.now();
  const created = drawLabel(text, width, height, style);
  labelStats.draws += 1;
  labelStats.drawMs += performance.now() - started;
  if (!created) return null;
  textureCache.set(key, created.texture);
  return created.texture;
}

export function makeLabel(text: string, width = 12, height = 3, options: Partial<LabelStyle> & { doubleSided?: boolean } = {}) {
  labelStats.calls += 1;
  const style: LabelStyle = { ...DEFAULT_STYLE, ...options };
  const texture = textureFor(text, width, height, style);
  const material = new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false, toneMapped: true,
    side: options.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  // The whole plate disappears, including its background and accent bar: an empty sign is
  // still a sign in the frame, which is exactly the 0.4.18 "…" defect.
  mesh.visible = Boolean(texture);
  mesh.userData.label = text;
  return { mesh, texture };
}

export function makeLabelSprite(text: string, width = 16, scale = 4, options: Partial<LabelStyle> = {}) {
  labelStats.calls += 1;
  const style: LabelStyle = { ...DEFAULT_STYLE, ...options };
  const texture = textureFor(text, width, scale, style);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width, scale, 1);
  sprite.visible = Boolean(texture);
  sprite.userData.label = text;
  return { sprite, texture };
}

export function disposeLabelTextures() {
  for (const texture of textureCache.values()) texture.dispose();
  textureCache.clear();
}
