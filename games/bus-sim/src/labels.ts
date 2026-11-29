import * as THREE from 'three';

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

function drawLabel(text: string, width: number, height: number, style: LabelStyle): LabelTexture {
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
  const written = text.length > 22 ? `${text.slice(0, 22)}…` : text;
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

function textureFor(text: string, width: number, height: number, style: LabelStyle) {
  const key = cacheKey(text, width, height, style);
  const cached = textureCache.get(key);
  if (cached) return cached;
  const created = drawLabel(text, width, height, style);
  textureCache.set(key, created.texture);
  return created.texture;
}

export function makeLabel(text: string, width = 12, height = 3, options: Partial<LabelStyle> & { doubleSided?: boolean } = {}) {
  const style: LabelStyle = { ...DEFAULT_STYLE, ...options };
  const texture = textureFor(text, width, height, style);
  const material = new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false, toneMapped: true,
    side: options.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.userData.label = text;
  return { mesh, texture };
}

export function makeLabelSprite(text: string, width = 16, scale = 4, options: Partial<LabelStyle> = {}) {
  const style: LabelStyle = { ...DEFAULT_STYLE, ...options };
  const texture = textureFor(text, width, scale, style);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width, scale, 1);
  sprite.userData.label = text;
  return { sprite, texture };
}

export function disposeLabelTextures() {
  for (const texture of textureCache.values()) texture.dispose();
  textureCache.clear();
}
