// Procedural, physical-scale surfaces: no external images or loading dependency.
export function clothCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!,
    image = c.createImageData(256, 256);
  let seed = 1947;
  // Low contrast, aperiodic fibres avoid moiré when the table recedes.
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = ((seed >>> 24) / 255 - 0.5) * 6,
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
  // Growth rings cut across a tapered ash shaft. Projecting the grain
  // through the cylinder makes the narrow chevrons meet around the seam.
  const pixels = c.createImageData(256, 2048);
  let seed = 367;
  for (let y = 0; y < 2048; y++) {
    const mm = y * 0.715;
    const radius = 4.8 + 0.0068 * mm;
    const drift = mm * 0.036 + 0.23 * Math.sin(mm * 0.058) + 0.1 * Math.sin(mm * 0.16);
    for (let x = 0; x < 256; x++) {
      const phi = (x * Math.PI) / 128;
      const depth = drift + radius * Math.cos(phi + 0.22);
      const phase = depth * 0.79 + 0.066 * Math.sin(depth * 2.1) + 0.022 * Math.sin(phi * 22 + mm * 0.065);
      const band = phase - Math.floor(phase);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const pore = Math.sin(phi * 91 + mm * 0.082 + Math.sin(phi * 7 + mm * 0.23) * 0.7);
      const fiber = Math.max(0, 1 - Math.abs(band - 0.2) * 6);
      const grain =
        7 * Math.sin(band * 6.28) -
        fiber * (24 + pore * 12) -
        5 * Math.max(0, pore) ** 7 +
        ((seed >>> 24) / 255 - 0.5) * 8;
      const i = (y * 256 + x) * 4;
      pixels.data[i] = 211 + grain;
      pixels.data[i + 1] = 174 + grain * 1.16;
      pixels.data[i + 2] = 119 + grain * 1.24;
      pixels.data[i + 3] = 255;
    }
  }
  c.putImageData(pixels, 0, 0);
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
