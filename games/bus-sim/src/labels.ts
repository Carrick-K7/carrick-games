import * as THREE from 'three';

export function makeLabel(text: string, width = 12, height = 3, { background = 'rgba(7,26,38,.92)', color = '#d9fbff', accent = '#fbbf24', font = 42 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = Math.round(768 * height / width);
  const context = canvas.getContext('2d')!;
  context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = accent; context.fillRect(0, 0, 10, canvas.height);
  context.fillStyle = color; context.font = `600 ${font}px sans-serif`; context.textBaseline = 'middle';
  const clipped = text.length > 18 ? `${text.slice(0, 18)}…` : text;
  context.fillText(clipped, 28, canvas.height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthTest: true }));
  return { mesh, texture };
}

export function makeLabelSprite(text: string, width = 16, scale = 4, { background = 'rgba(7,26,38,.9)', color = '#e8fbff', accent = '#fbbf24' } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 768; canvas.height = Math.round(768 * scale / width);
  const context = canvas.getContext('2d')!;
  context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = accent; context.fillRect(0, 0, 10, canvas.height);
  context.fillStyle = color; context.font = '600 46px sans-serif'; context.textBaseline = 'middle';
  context.fillText(text.length > 18 ? `${text.slice(0, 18)}…` : text, 28, canvas.height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(material); sprite.scale.set(width, scale, 1);
  return { sprite, texture };
}
