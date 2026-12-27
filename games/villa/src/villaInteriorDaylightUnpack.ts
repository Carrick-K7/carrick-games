import { roomGrid as g } from './villaInteriorDaylightGrid.js';

/** Count-bounded records, not general-purpose asset decompression. Distances
 * count samples so the stored little-endian words are platform-independent. */
export function unpackRoomBand(base64: string, size: number, bytes: 1 | 2) {
  const s = atob(base64), raw = new Uint16Array(size);
  let i = 0, out = 0;
  while (i < s.length) {
    const tag = s.charCodeAt(i++), copy = tag >= 128, n = (tag & 127) + (copy ? 3 : 1);
    if (out + n > size || i + (copy ? 2 : n * bytes) > s.length) throw new Error('Invalid room daylight packet');
    if (copy) {
      const back = s.charCodeAt(i) + s.charCodeAt(i + 1) * 256; i += 2;
      if (!back || back > out) throw new Error('Invalid room daylight distance');
      for (let j = 0; j < n; j++, out++) raw[out] = raw[out - back]!;
    } else {
      for (let j = 0; j < n; j++) {
        const low = s.charCodeAt(i++);
        raw[out++] = low + (bytes === 2 ? s.charCodeAt(i++) * 256 : 0);
      }
    }
  }
  if (out !== size) throw new Error('Incomplete room daylight field');
  return raw;
}

/** Beams have door- and mullion-sized edges; bounced light varies much more
 * slowly. Reconstruct its two broad coefficients ONCE into the beam texture.
 * No second sampler, cross-storey bleed, or ongoing ray tests. */
export function expandRoomField(beam: string, broad: string) {
  const s = g.returnStep, nx = 1 + Math.ceil((g.nx-1)/s), nz = 1 + Math.ceil((g.nz-1)/s);
  const field = unpackRoomBand(beam, g.nx*g.nz*2*g.layers, 1), back = unpackRoomBand(broad, nx*nz*2*g.layers, 2);
  // The sparse indirect probes are on the slanted solar grid. At a partition
  // adjacent slices can alternately land in a dark room and a bright one.
  // Filter only the broad return, at fixed world x/z, before quantising it.
  // No mixing across slabs or between the directional and indirect channels.
  const step = (g.high - g.low) / ((g.layers - 1) * g.pitch * s);
  function sample(x:number,z:number,k:number,shift:number) {
    const u=Math.max(0,Math.min(nx-1,x)), v=Math.max(0,Math.min(nz-1,z));
    const x0=Math.floor(u), z0=Math.floor(v), a=u-x0, b=v-z0;
    const i=(k*nz+z0)*nx+x0, j=i+(x0+1<nx?1:0), d=z0+1<nz?nx:0;
    return ((back[i]>>shift&31)*(1-a)+(back[j]>>shift&31)*a)*(1-b)
      + ((back[i+d]>>shift&31)*(1-a)+(back[j+d]>>shift&31)*a)*b;
  }
  const dx = -g.dx * step, dz = -g.dz * step;
  let i = 0;
  for (let k = 0; k < 2*g.layers; k++) {
    const layer = k % g.layers, lo = layer === 0 ? 0 : -1, hi = layer === g.layers-1 ? 0 : 1;
    const filtered = (x:number, z:number, bits:number) => Math.round(.25 * (
      sample(x + dx*lo, z + dz*lo, k + lo, bits) +
      sample(x, z, k, bits) * 2 +
      sample(x + dx*hi, z + dz*hi, k + hi, bits)
    ));
    for (let z = 0; z < g.nz; z++) for (let x = 0; x < g.nx; x++, i++) {
      const sky = filtered(x/s, z/s, 5), bounce = filtered(x/s, z/s, 0);
      field[i] = field[i]! << 11 | sky << 6 | bounce << 1 | 1;
    }
  }
  return field;
}
