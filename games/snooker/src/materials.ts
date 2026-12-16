// Procedural, physical-scale surfaces: no external images or loading dependency.
export function clothCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!,
    image = c.createImageData(256, 256);
  let seed = 1947;
  // At the table's eight repeats per metre each texel is about half a
  // millimetre. Keep the directional wool nap below a visible woven grid.
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const fibre = ((seed >>> 24) / 255 - 0.5) * 3.2;
      const nap = Math.sin((y * Math.PI) / 16 + Math.sin((x * Math.PI) / 32) * 0.35) * 0.45;
      const variation = Math.sin((x * Math.PI) / 128) * Math.sin((y * Math.PI) / 64) * 0.35;
      const n = fibre + nap + variation,
        i = (y * 256 + x) * 4;
      image.data[i] = 47 + n * 0.65;
      image.data[i + 1] = 123 + n;
      image.data[i + 2] = 65 + n * 0.7;
      image.data[i + 3] = 255;
    }
  c.putImageData(image, 0, 0);
  return canvas;
}
export function woodCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const c = canvas.getContext('2d')!,
    image = c.createImageData(1024, 256);
  let seed = 2187;
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 1024; x++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const bend = Math.sin(x * 0.009 + y * 0.012) * 3 + Math.sin(x * 0.024) * 0.6;
      const grain = Math.sin((y + bend) * 0.17) * 2.4 + Math.sin((y + bend) * 0.61) * 0.7;
      const pore = Math.pow(Math.max(0, Math.sin((y + bend) * 0.73)), 14) * 1.8;
      const n = grain - pore + ((seed >>> 24) / 255 - 0.5) * 1.3,
        i = (y * 1024 + x) * 4;
      for (let k = 0; k < 3; k++) image.data[i + k] = [73, 43, 31][k] + n;
      image.data[i + 3] = 255;
    }
  c.putImageData(image, 0, 0);
  return canvas;
}
export function cueCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 2048;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#cfb37b';
  c.fillRect(0, 0, 256, 2048);
  for (let n = 0; n < 75; n++) {
    c.strokeStyle = n % 4 ? '#7e60383d' : '#f4db9c50';
    c.lineWidth = n % 5 ? 0.7 : 1.2;
    c.beginPath();
    for (let y = 0; y <= 2048; y += 12) {
      const x = n * 3.6 + Math.sin(y / (105 + n * 2) + n) * (3 + (n % 4));
      if (y) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.stroke();
  }
  // Four hand-spliced ebony points, with fine maple veneers and olivewood faces.
  for (let n = 0; n < 4; n++) {
    const x = n * 64 + 32;
    c.beginPath();
    c.moveTo(x, 1120 + (n % 2) * 45);
    c.quadraticCurveTo(x - 18, 1310, x - 33, 1550);
    c.lineTo(x - 33, 2048);
    c.lineTo(x + 33, 2048);
    c.lineTo(x + 33, 1550);
    c.quadraticCurveTo(x + 18, 1310, x, 1120 + (n % 2) * 45);
    c.fillStyle = '#10120f';
    c.fill();
    c.lineWidth = 2.2;
    c.strokeStyle = '#dbc58d';
    c.stroke();
    c.beginPath();
    c.moveTo(x, 1605);
    c.lineTo(x - 18, 1925);
    c.lineTo(x - 18, 2010);
    c.lineTo(x + 18, 2010);
    c.lineTo(x + 18, 1925);
    c.closePath();
    c.fillStyle = '#867343';
    c.fill();
    c.strokeStyle = '#241e1580';
    c.lineWidth = 1;
    for (let j = -12; j < 15; j += 5) {
      c.beginPath();
      c.moveTo(x + j * 0.25, 1730);
      c.lineTo(x + j, 2000);
      c.stroke();
    }
  }
  c.fillStyle = '#b0a078';
  c.fillRect(0, 1998, 256, 3);
  c.fillStyle = '#131612';
  c.fillRect(0, 2018, 256, 30);
  return canvas;
}

// Quiet, repeatable grain for room surfaces; dimensions are tiled in metres.
export function venueCanvas(kind: 'walnut' | 'carpet' | 'leather' | 'stone', tone?: readonly number[]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!,
    image = c.createImageData(256, 256);
  const base = tone ?? { walnut: [79, 59, 42], carpet: [78, 84, 79], leather: [69, 48, 33], stone: [53, 58, 55] }[kind];
  let seed = 7183;
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const noise = (seed >>> 24) / 255 - 0.5;
      const grain =
        kind === 'walnut'
          ? Math.sin(y * 0.12 + Math.sin(x * 0.015) * 1.1) * 2.3 + Math.sin(y * 0.031 + x * 0.003) * 1.8
          : kind === 'carpet'
            ? Math.sin((x * Math.PI) / 32) * Math.sin((y * Math.PI) / 16) * 0.6
            : kind === 'stone'
              ? Math.pow(Math.max(0, Math.sin(y * 0.033 + x * 0.016 + Math.sin(x * 0.025) * 0.8)), 18) * 7
              : 0;
      const n = noise * (kind === 'carpet' ? 3.5 : kind === 'leather' ? 3 : 2) + grain,
        i = (y * 256 + x) * 4;
      for (let k = 0; k < 3; k++) image.data[i + k] = base[k] + n;
      image.data[i + 3] = 255;
    }
  c.putImageData(image, 0, 0);
  return canvas;
}

// Printed fabric between the raised bronze ribs behind the competition table.
// One repeat spans two metres. The edges share the same deep blue undercoat.
export function arenaCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#101c2b';
  c.fillRect(0, 0, 640, 512);
  for (const x of [160, 480]) {
    const glow = c.createRadialGradient(x, 458, 0, x, 458, 300);
    glow.addColorStop(0, '#306073');
    glow.addColorStop(1, '#193e5500');
    c.fillStyle = glow;
    c.fillRect(0, 0, 640, 512);
    for (let i = 0; i < 11; i++) {
      c.beginPath();
      c.arc(x, 388, 82 + i * 7, Math.PI * 0.1, Math.PI * 1.9);
      c.strokeStyle = i === 10 ? '#cdb68f80' : '#85b4bf38';
      c.lineWidth = i === 10 ? 2 : 1;
      c.stroke();
    }
  }
  for (let x = 0; x < 640; x += 6) {
    c.fillStyle = '#02081828';
    c.fillRect(x, 0, 2, 512);
  }
  return canvas;
}
