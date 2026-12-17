import * as T from 'three';
import { R } from './engine';

// A depth-buffered projection of the same scene for devices without WebGL.
// The stationary venue is cached; only balls, guides and cue are redrawn per frame.
type Vertex = {
  x: number;
  y: number;
  z: number;
  w: number;
  u: number;
  v: number;
  light: number;
  gloss: number;
  world: T.Vector3;
  clip: T.Vector4;
};
type Texels = { rgba: Uint8ClampedArray; width: number; height: number };
type Surface = { levels: Texels[]; repeatX: number; repeatY: number; version: number };
export class Software3D {
  canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cache: HTMLCanvasElement;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private key = '';
  private camera!: T.PerspectiveCamera;
  private staticDepth = new Float32Array();
  private textures = new Map<T.Texture, Surface>();
  private matrix = new T.Matrix4();
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.dataset.renderer = 'software-3d';
    this.ctx = this.canvas.getContext('2d')!;
    this.cache = document.createElement('canvas');
  }
  resize(w: number, h: number, dpr: number) {
    this.width = w;
    this.height = h;
    this.dpr = Math.min(dpr, 1.25, Math.sqrt(1_200_000 / (w * h)));
    this.canvas.width = this.cache.width = Math.max(1, Math.round(w * this.dpr));
    this.canvas.height = this.cache.height = Math.max(1, Math.round(h * this.dpr));
    this.key = '';
  }
  private project(v: T.Vector3) {
    const p = v.clone().project(this.camera);
    return { x: ((p.x + 1) * this.width) / 2, y: ((1 - p.y) * this.height) / 2, z: p.z };
  }
  private visible(o: T.Object3D) {
    for (let p: T.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  }
  private dynamic(o: T.Object3D) {
    for (let p: T.Object3D | null = o; p; p = p.parent) if (p.userData.dynamic) return true;
    return false;
  }
  private surface(tex: T.Texture) {
    let s = this.textures.get(tex);
    if (s && s.version === tex.version) return s;
    const image = tex.image as HTMLCanvasElement;
    if (!image?.getContext) return undefined;
    const first = {
      rgba: image.getContext('2d')!.getImageData(0, 0, image.width, image.height).data,
      width: image.width,
      height: image.height,
    };
    const levels: Texels[] = [first];
    let previous = first;
    // Averaged mip levels keep half-millimetre cloth fibres from becoming
    // screen-space speckles, and let rail grain recede naturally at full view.
    while (previous.width > 1 || previous.height > 1) {
      const width = Math.max(1, previous.width >> 1),
        height = Math.max(1, previous.height >> 1),
        rgba = new Uint8ClampedArray(width * height * 4);
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++)
          for (let channel = 0; channel < 4; channel++) {
            let sum = 0;
            for (let dy = 0; dy < 2; dy++)
              for (let dx = 0; dx < 2; dx++)
                sum +=
                  previous.rgba[
                    (Math.min(previous.height - 1, y * 2 + dy) * previous.width +
                      Math.min(previous.width - 1, x * 2 + dx)) *
                      4 +
                      channel
                  ];
            rgba[(y * width + x) * 4 + channel] = sum * 0.25;
          }
      previous = { rgba, width, height };
      levels.push(previous);
    }
    s = { levels, repeatX: tex.repeat.x, repeatY: tex.repeat.y, version: tex.version };
    this.textures.set(tex, s);
    return s;
  }
  private venueSurface(o: T.Object3D) {
    for (let p: T.Object3D | null = o; p; p = p.parent)
      if (p.name === 'competition-venue' || p.name === 'private-room') return true;
    return false;
  }
  private lightAt(
    world: T.Vector3,
    normal: T.Vector3,
    material: T.MeshStandardMaterial,
    venue: boolean,
    fabric: boolean,
  ) {
    if (material instanceof T.MeshBasicMaterial) return { light: 1, gloss: 0 };
    const up = Math.max(0, normal.y),
      side = Math.max(0, normal.z) * 0.7 + Math.max(0, -normal.x) * 0.3;
    const dx = Math.max(0, Math.abs(world.x) - 1.85),
      dz = Math.max(0, Math.abs(world.z) - 0.96);
    const spill = venue ? 0.07 * Math.exp(-(dx * dx + dz * dz) * 0.6) : 0;
    const light = venue
      ? 0.35 + 0.24 * up + 0.06 * side + spill
      : fabric
        ? 0.65 + 0.34 * up + 0.018 * side
        : 0.48 + 0.44 * up + 0.09 * side;
    let gloss = 0;
    if (!fabric && material.roughness < 0.85) {
      const incident = new T.Vector3(-world.x * 0.1, 1, -world.z * 0.16).normalize();
      const halfway = new T.Vector3().subVectors(this.camera.position, world).normalize().add(incident).normalize();
      const strength = (1 - material.roughness) * (venue ? 0.022 : 0.08) + material.metalness * (venue ? 0.05 : 0.12);
      gloss = strength * Math.pow(Math.max(0, normal.dot(halfway)), 12 + (1 - material.roughness) * 110);
    }
    return { light, gloss };
  }
  private textureLevel(tex: Surface, a: Vertex, b: Vertex, v: Vertex, area: number) {
    const aw = (b.y - v.y) / area,
      bw = (v.y - a.y) / area,
      cw = -aw - bw;
    const ay = (v.x - b.x) / area,
      by = (a.x - v.x) / area,
      cy = -ay - by;
    const iw = (a.w + b.w + v.w) / 3,
      uw = (a.u * a.w + b.u * b.w + v.u * v.w) / 3,
      vw = (a.v * a.w + b.v * b.w + v.v * v.w) / 3;
    const dx = aw * a.w + bw * b.w + cw * v.w,
      dy = ay * a.w + by * b.w + cy * v.w;
    const dudx =
      (((aw * a.u * a.w + bw * b.u * b.w + cw * v.u * v.w) * iw - uw * dx) / (iw * iw)) *
      tex.repeatX *
      tex.levels[0].width;
    const dudy =
      (((ay * a.u * a.w + by * b.u * b.w + cy * v.u * v.w) * iw - uw * dy) / (iw * iw)) *
      tex.repeatX *
      tex.levels[0].width;
    const dvdx =
      (((aw * a.v * a.w + bw * b.v * b.w + cw * v.v * v.w) * iw - vw * dx) / (iw * iw)) *
      tex.repeatY *
      tex.levels[0].height;
    const dvdy =
      (((ay * a.v * a.w + by * b.v * b.w + cy * v.v * v.w) * iw - vw * dy) / (iw * iw)) *
      tex.repeatY *
      tex.levels[0].height;
    const footprint = Math.max(Math.hypot(dudx, dvdx), Math.hypot(dudy, dvdy), 1);
    return tex.levels[Math.min(tex.levels.length - 1, Math.max(0, Math.floor(Math.log2(footprint))))];
  }
  private clipNear(vertices: Vertex[], width: number, height: number) {
    if (vertices.every((v) => v.clip.z + v.clip.w >= 0)) return vertices;
    const result: Vertex[] = [];
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i],
        b = vertices[(i + 1) % vertices.length],
        da = a.clip.z + a.clip.w,
        db = b.clip.z + b.clip.w;
      if (da >= 0) result.push(a);
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db),
          clip = a.clip.clone().lerp(b.clip, t),
          world = a.world.clone().lerp(b.world, t),
          inv = 1 / clip.w;
        result.push({
          x: ((clip.x * inv + 1) * width) / 2,
          y: ((1 - clip.y * inv) * height) / 2,
          z: clip.z * inv,
          w: inv,
          u: a.u + (b.u - a.u) * t,
          v: a.v + (b.v - a.v) * t,
          light: a.light + (b.light - a.light) * t,
          gloss: a.gloss + (b.gloss - a.gloss) * t,
          world,
          clip,
        });
      }
    }
    return result;
  }
  private background(scene: T.Scene) {
    const c = this.cache.getContext('2d', { willReadFrequently: true })!,
      w = this.cache.width,
      h = this.cache.height;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const club = scene.userData.venue === 'club',
      g = c.createRadialGradient(
        this.width * 0.5,
        this.height * 0.38,
        20,
        this.width * 0.5,
        this.height * 0.45,
        this.width * 0.78,
      );
    g.addColorStop(0, club ? '#383329' : '#343d38');
    g.addColorStop(0.7, club ? '#29271f' : '#272f2c');
    g.addColorStop(1, club ? '#20221d' : '#202724');
    c.fillStyle = g;
    c.fillRect(0, 0, this.width, this.height);
    // Soft contact shadow beneath the slate and eight legs.
    const shadow = [
      [-2, -0.817, -1.08],
      [2, -0.817, -1.08],
      [2, -0.817, 1.08],
      [-2, -0.817, 1.08],
    ].map((p) => this.project(new T.Vector3(...(p as [number, number, number]))));
    c.save();
    c.shadowColor = '#0007';
    c.shadowBlur = 48;
    c.fillStyle = '#0004';
    c.beginPath();
    shadow.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
    c.fill();
    c.restore();
    const image = c.getImageData(0, 0, w, h),
      pixels = image.data;
    if (this.staticDepth.length !== w * h) this.staticDepth = new Float32Array(w * h);
    const depth = this.staticDepth;
    depth.fill(Infinity);
    this.matrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    const lines: T.Line[] = [];
    const frustum = new T.Frustum().setFromProjectionMatrix(this.matrix);
    const audiences: T.InstancedMesh[] = [];
    scene.traverse((o) => {
      if (!this.visible(o) || this.dynamic(o)) return;
      if (o instanceof T.InstancedMesh) {
        audiences.push(o);
        return;
      }
      if (o instanceof T.Line) {
        lines.push(o);
        return;
      }
      if (!(o instanceof T.Mesh) || o.userData.floor || o.userData.glass || !frustum.intersectsObject(o)) return;
      const material = (Array.isArray(o.material) ? o.material[0] : o.material) as T.MeshStandardMaterial;
      if (!material.visible) return;
      const fabric = material.userData.softwareColor === '#2b7533' || o.name === 'table-cloth' || o.name === 'cushion';
      const venue = this.venueSurface(o),
        floor = o.name === 'venue-floor' || o.name === 'venue-rug';
      const filtered = !venue || material instanceof T.MeshBasicMaterial;
      const colour = material.color.clone().convertLinearToSRGB(),
        tex = material.map ? this.surface(material.map) : undefined,
        opacity = material.opacity;
      const geo = o.geometry,
        positions = geo.getAttribute('position'),
        normals = geo.getAttribute('normal'),
        uv = geo.getAttribute('uv'),
        index = geo.index,
        verts: Vertex[] = [];
      const normalMatrix = new T.Matrix3().getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < positions.count; i++) {
        const world = new T.Vector3().fromBufferAttribute(positions, i).applyMatrix4(o.matrixWorld),
          clip = new T.Vector4(world.x, world.y, world.z, 1).applyMatrix4(this.matrix),
          inv = 1 / clip.w;
        const normal = (normals ? new T.Vector3().fromBufferAttribute(normals, i) : new T.Vector3(0, 1, 0))
          .applyMatrix3(normalMatrix)
          .normalize();
        const lighting = this.lightAt(world, normal, material, venue, fabric);
        verts.push({
          x: ((clip.x * inv + 1) * w) / 2,
          y: ((1 - clip.y * inv) * h) / 2,
          z: clip.z * inv,
          w: inv,
          u: uv ? uv.getX(i) : 0,
          v: uv ? uv.getY(i) : 0,
          ...lighting,
          world,
          clip,
        });
      }
      const count = index ? index.count : positions.count;
      for (let i = 0; i < count; i += 3) {
        const polygon = this.clipNear(
          [
            verts[index ? index.getX(i) : i],
            verts[index ? index.getX(i + 1) : i + 1],
            verts[index ? index.getX(i + 2) : i + 2],
          ],
          w,
          h,
        );
        for (let fan = 1; fan + 1 < polygon.length; fan++) {
          const a = polygon[0],
            b = polygon[fan],
            v = polygon[fan + 1];
          const normal = new T.Vector3()
            .subVectors(b.world, a.world)
            .cross(new T.Vector3().subVectors(v.world, a.world))
            .normalize();
          if (
            material.side !== T.DoubleSide &&
            normal.dot(new T.Vector3().subVectors(this.camera.position, a.world)) <= 0
          )
            continue;
          const area = (b.y - v.y) * (a.x - v.x) + (v.x - b.x) * (a.y - v.y);
          if (Math.abs(area) < 0.001) continue;
          const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, v.x))),
            maxX = Math.min(w - 1, Math.ceil(Math.max(a.x, b.x, v.x)));
          const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, v.y))),
            maxY = Math.min(h - 1, Math.ceil(Math.max(a.y, b.y, v.y)));
          const texels = tex ? this.textureLevel(tex, a, b, v, area) : undefined;
          const edgeA = [a, b, v],
            edgeB = [b, v, a];
          const slopes = edgeA.map((point, i) => (edgeB[i].x - point.x) / (edgeB[i].y - point.y));
          const stepA = (b.y - v.y) / area,
            stepB = (v.y - a.y) / area;
          // Scan only the span inside each triangle. Pocket cut-outs produce
          // long, thin triangles whose bounding boxes cover most of the bed.
          for (let y = minY; y <= maxY; y++) {
            const py = y + 0.5;
            let left = Infinity,
              right = -Infinity;
            for (let edge = 0; edge < 3; edge++) {
              const from = edgeA[edge],
                to = edgeB[edge];
              if (py < Math.min(from.y, to.y) || py > Math.max(from.y, to.y) || from.y === to.y) continue;
              const x = from.x + (py - from.y) * slopes[edge];
              left = Math.min(left, x);
              right = Math.max(right, x);
            }
            const start = Math.max(minX, Math.ceil(left - 0.500001)),
              end = Math.min(maxX, Math.floor(right - 0.499999));
            let aa = ((b.y - v.y) * (start + 0.5 - v.x) + (v.x - b.x) * (py - v.y)) / area;
            let bb = ((v.y - a.y) * (start + 0.5 - v.x) + (a.x - v.x) * (py - v.y)) / area;
            for (let x = start; x <= end; x++, aa += stepA, bb += stepB) {
              const cc = 1 - aa - bb;
              const z = aa * a.z + bb * b.z + cc * v.z,
                di = y * w + x;
              if (z >= depth[di] || z > 1) continue;
              const iw = aa * a.w + bb * b.w + cc * v.w;
              let light = (aa * a.light * a.w + bb * b.light * b.w + cc * v.light * v.w) / iw;
              const gloss = (aa * a.gloss * a.w + bb * b.gloss * b.w + cc * v.gloss * v.w) / iw;
              if (floor) {
                const wx = (aa * a.world.x * a.w + bb * b.world.x * b.w + cc * v.world.x * v.w) / iw,
                  wz = (aa * a.world.z * a.w + bb * b.world.z * b.w + cc * v.world.z * v.w) / iw;
                const dx = Math.max(0, Math.abs(wx) - 1.85),
                  dz = Math.max(0, Math.abs(wz) - 0.96);
                // Broad canopy spill, followed by a soft, world-anchored contact
                // shadow. It stays under the table when the camera orbits.
                light = 0.59 + 0.07 * Math.exp(-(dx * dx + dz * dz) * 0.6);
                const shadowX = Math.max(0, Math.abs(wx) - 1.73),
                  shadowZ = Math.max(0, Math.abs(wz) - 0.77);
                light *= 1 - 0.43 * Math.exp(-(shadowX * shadowX + shadowZ * shadowZ) * 13);
              }
              let rr = 255,
                gg = 255,
                bl = 255,
                alpha = opacity;
              if (tex && texels) {
                let u = ((aa * a.u * a.w + bb * b.u * b.w + cc * v.u * v.w) / iw) * tex.repeatX,
                  t = ((aa * a.v * a.w + bb * b.v * b.w + cc * v.v * v.w) / iw) * tex.repeatY;
                u = ((u % 1) + 1) % 1;
                t = ((t % 1) + 1) % 1;
                if (!filtered) {
                  const tx = Math.min(texels.width - 1, Math.floor(u * texels.width)),
                    ty = Math.min(texels.height - 1, Math.floor((1 - t) * texels.height)),
                    index = (ty * texels.width + tx) * 4;
                  rr = texels.rgba[index];
                  gg = texels.rgba[index + 1];
                  bl = texels.rgba[index + 2];
                  alpha *= texels.rgba[index + 3] / 255;
                } else {
                  const px = u * texels.width - 0.5,
                    py = (1 - t) * texels.height - 0.5,
                    x0 = Math.floor(px),
                    y0 = Math.floor(py),
                    fx = px - x0,
                    fy = py - y0;
                  const tx = (x0 + texels.width) % texels.width,
                    ty = (y0 + texels.height) % texels.height;
                  const nextX = (tx + 1) % texels.width,
                    nextY = (ty + 1) % texels.height;
                  const i00 = (ty * texels.width + tx) * 4,
                    i10 = (ty * texels.width + nextX) * 4,
                    i01 = (nextY * texels.width + tx) * 4,
                    i11 = (nextY * texels.width + nextX) * 4;
                  const data = texels.rgba,
                    w00 = (1 - fx) * (1 - fy),
                    w10 = fx * (1 - fy),
                    w01 = (1 - fx) * fy,
                    w11 = fx * fy;
                  rr = data[i00] * w00 + data[i10] * w10 + data[i01] * w01 + data[i11] * w11;
                  gg = data[i00 + 1] * w00 + data[i10 + 1] * w10 + data[i01 + 1] * w01 + data[i11 + 1] * w11;
                  bl = data[i00 + 2] * w00 + data[i10 + 2] * w10 + data[i01 + 2] * w01 + data[i11 + 2] * w11;
                  alpha *=
                    (data[i00 + 3] * w00 + data[i10 + 3] * w10 + data[i01 + 3] * w01 + data[i11 + 3] * w11) / 255;
                }
              }
              const pi = di * 4;
              pixels[pi] = (rr * colour.r * light + 255 * gloss) * alpha + pixels[pi] * (1 - alpha);
              pixels[pi + 1] = (gg * colour.g * light + 249 * gloss) * alpha + pixels[pi + 1] * (1 - alpha);
              pixels[pi + 2] = (bl * colour.b * light + 237 * gloss) * alpha + pixels[pi + 2] * (1 - alpha);
              if (alpha > 0.5) depth[di] = z;
            }
          }
        }
      }
    });
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (const audience of audiences) this.drawAudience(audience, image, depth);
    c.putImageData(image, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const o of lines) {
      const positions = o.geometry.getAttribute('position'),
        m = o.material as T.LineBasicMaterial;
      c.strokeStyle = m.color.getStyle();
      c.globalAlpha = m.opacity;
      c.lineWidth = 0.8;
      c.beginPath();
      let previous: ReturnType<Software3D['project']> | null = null;
      // Test the entire strand, not just its endpoints: nets must stay behind
      // the slate and pocket bottom when looking down into the opening.
      for (let i = 0; i < positions.count; i++) {
        const p = this.project(new T.Vector3().fromBufferAttribute(positions, i).applyMatrix4(o.matrixWorld));
        if (previous) {
          const steps = Math.min(
            Math.max(w, h) * 2,
            Math.max(1, Math.ceil(Math.max(Math.abs(p.x - previous.x), Math.abs(p.y - previous.y)) * this.dpr)),
          );
          let open = false;
          for (let n = 0; n <= steps; n++) {
            const t = n / steps,
              x = previous.x + (p.x - previous.x) * t,
              y = previous.y + (p.y - previous.y) * t,
              z = previous.z + (p.z - previous.z) * t;
            const xx = Math.floor(x * this.dpr),
              yy = Math.floor(y * this.dpr);
            const visible =
              xx >= 0 && xx < w && yy >= 0 && yy < h && z >= -1 && z <= 1 && z <= depth[yy * w + xx] + 0.0000002;
            if (visible) {
              if (open) c.lineTo(x, y);
              else c.moveTo(x, y);
            }
            open = visible;
          }
        }
        previous = p;
      }
      c.stroke();
      c.globalAlpha = 1;
    }
    const vignette = c.createRadialGradient(
      this.width * 0.5,
      this.height * 0.42,
      this.width * 0.19,
      this.width * 0.5,
      this.height * 0.45,
      this.width * 0.7,
    );
    vignette.addColorStop(0, '#0000');
    vignette.addColorStop(1, '#0001');
    c.fillStyle = vignette;
    c.fillRect(0, 0, this.width, this.height);
  }
  // Project the same seated figures as small depth-tested ellipses in
  // the cached CPU background. Their axes come from the instance matrix.
  private drawAudience(audience: T.InstancedMesh, image: ImageData, depth: Float32Array) {
    const { width, height, data } = image;
    const mat = new T.Matrix4(),
      colour = new T.Color();
    for (let i = 0; i < audience.count; i++) {
      audience.getMatrixAt(i, mat);
      mat.premultiply(audience.matrixWorld).premultiply(this.matrix);
      const m = mat.elements;
      if (m[15] < 0.1) continue;
      const x = (m[12] / m[15] + 1) * width * 0.5,
        y = (1 - m[13] / m[15]) * height * 0.5,
        z = m[14] / m[15];
      const rx = (Math.hypot(m[0], m[4], m[8]) * width * 0.5) / m[15],
        ry = (Math.hypot(m[1], m[5], m[9]) * height * 0.5) / m[15];
      if (x + rx < 0 || x - rx > width || y + ry < 0 || y - ry > height) continue;
      audience.getColorAt(i, colour);
      colour.convertLinearToSRGB();
      for (let v = Math.max(0, Math.ceil(y - ry)); v <= Math.min(height - 1, y + ry); v++)
        for (let u = Math.max(0, Math.ceil(x - rx)); u <= Math.min(width - 1, x + rx); u++) {
          const index = v * width + u;
          const d2 = ((x - u) / rx) ** 2 + ((y - v) / ry) ** 2;
          if (d2 >= 1 || depth[index] < z) continue;
          depth[index] = z;
          const shade = (0.51 + (0.16 * (y - v)) / ry - 0.18 * d2) * 255;
          data[index * 4] = shade * colour.r;
          data[index * 4 + 1] = shade * colour.g;
          data[index * 4 + 2] = shade * colour.b;
        }
    }
  }
  private drawBall(o: T.Mesh) {
    const c = this.ctx,
      world = o.getWorldPosition(new T.Vector3()),
      p = this.project(world),
      right = new T.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).multiplyScalar(R * o.scale.x),
      edge = this.project(world.clone().add(right)),
      r = Math.hypot(edge.x - p.x, edge.y - p.y);
    if (r < 0.15 || p.z > 1 || p.z < 0) return;
    const m = o.material as T.MeshPhysicalMaterial,
      base = m.color.getStyle();
    const ground = this.project(new T.Vector3(world.x, 0.001, world.z));
    if (world.y >= 0) {
      c.save();
      c.translate(ground.x + r * 0.15, ground.y + r * 0.16);
      c.scale(1, 0.46);
      const shade = c.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.35);
      shade.addColorStop(0, '#00100580');
      shade.addColorStop(1, '#00100500');
      c.fillStyle = shade;
      c.fillRect(-r * 1.4, -r * 1.4, r * 2.8, r * 2.8);
      c.restore();
    }
    c.save();
    c.globalAlpha = 1;
    c.fillStyle = base;
    c.beginPath();
    c.arc(p.x, p.y, r, 0, Math.PI * 2);
    c.fill();
    const g = c.createRadialGradient(p.x - r * 0.3, p.y - r * 0.45, r * 0.1, p.x + r * 0.22, p.y + r * 0.24, r * 1.25);
    g.addColorStop(0, '#fff7');
    g.addColorStop(0.21, '#fff1');
    g.addColorStop(0.5, '#0000');
    g.addColorStop(1, '#000c');
    c.fillStyle = g;
    c.fill();
    c.fillStyle = '#fff9';
    c.beginPath();
    c.ellipse(p.x - r * 0.27, p.y - r * 0.49, r * 0.25, r * 0.08, -0.15, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff4';
    c.beginPath();
    c.ellipse(p.x + r * 0.23, p.y - r * 0.5, r * 0.12, r * 0.045, -0.12, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  private drawCue(o: T.Object3D) {
    const localDepth = (x: number) =>
      -o.localToWorld(new T.Vector3(x, 0, 0)).applyMatrix4(this.camera.matrixWorldInverse).z;
    const near = this.camera.near + 0.003,
      tipDepth = localDepth(0),
      buttDepth = localDepth(-1.475);
    if (tipDepth < near && buttDepth < near) return;
    let start = 0,
      end = -1.475;
    if (tipDepth < near) start = (-1.475 * (near - tipDepth)) / (buttDepth - tipDepth);
    if (buttDepth < near) end = (-1.475 * (near - tipDepth)) / (buttDepth - tipDepth);
    const clipped = start !== 0 || end !== -1.475;
    const c = this.ctx,
      to = (x: number, z = 0) => this.project(o.localToWorld(new T.Vector3(x, 0, z))),
      a = to(start),
      b = to(end),
      tipEdge = to(start, 0.00475 + (-start / 1.475) * 0.00995),
      buttEdge = to(end, 0.00475 + (-end / 1.475) * 0.00995),
      ar = Math.hypot(tipEdge.x - a.x, tipEdge.y - a.y),
      br = Math.hypot(buttEdge.x - b.x, buttEdge.y - b.y),
      len = Math.hypot(b.x - a.x, b.y - a.y),
      angle = Math.atan2(b.y - a.y, b.x - a.x);
    if (len < 1) return;
    c.save();
    c.translate(a.x, a.y);
    c.rotate(angle);
    c.beginPath();
    c.moveTo(0, -ar);
    c.lineTo(len, -br);
    c.lineTo(len, br);
    c.lineTo(0, ar);
    c.closePath();
    c.shadowColor = '#0007';
    c.shadowBlur = 4;
    c.shadowOffsetY = 3;
    const g = c.createLinearGradient(0, -br, 0, br);
    g.addColorStop(0, '#89724b');
    g.addColorStop(0.35, '#ddc591');
    g.addColorStop(1, '#a08455');
    c.fillStyle = g;
    c.fill();
    c.shadowColor = 'transparent';
    c.clip();
    c.strokeStyle = '#5d43274c';
    c.lineWidth = 0.5;
    for (let n = -2; n < 3; n++) {
      c.beginPath();
      for (let x = 0; x < len; x += 5) {
        const y = n * 0.5 + Math.sin(x / 40 + n) * 0.3;
        if (x) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.stroke();
    }
    if (!clipped) {
      for (const sign of [-1, 1]) {
        c.beginPath();
        c.moveTo(len * 0.55, sign * br * 0.65);
        c.quadraticCurveTo(len * 0.67, 0, len * 0.78, 0);
        c.lineTo(len, 0);
        c.lineTo(len, sign * br * 1.1);
        c.lineTo(len * 0.72, sign * br * 0.8);
        c.closePath();
        c.fillStyle = '#171914';
        c.fill();
        c.strokeStyle = '#c9b785';
        c.lineWidth = 0.45;
        c.stroke();
      }
      c.beginPath();
      c.moveTo(len * 0.8, 0);
      c.lineTo(len * 0.99, -br * 0.58);
      c.lineTo(len * 0.99, br * 0.58);
      c.closePath();
      c.fillStyle = '#827046';
      c.fill();
    }
    if (start === 0) {
      c.fillStyle = '#ab9b69';
      c.fillRect(0, -ar, Math.max(2, len * 0.008), ar * 2);
      c.fillStyle = '#698895';
      c.fillRect(-1, -ar, 1.5, ar * 2);
    }
    c.restore();
  }
  private drawDynamic(o: T.Object3D) {
    const c = this.ctx;
    if (o instanceof T.Line) {
      const m = o.material as T.LineDashedMaterial,
        p = o.geometry.getAttribute('position');
      c.save();
      c.strokeStyle = m.color.getStyle();
      c.globalAlpha = m.opacity;
      c.lineWidth = 1;
      if (m.isLineDashedMaterial) c.setLineDash([5, 5]);
      c.beginPath();
      for (let i = 0; i < p.count; i++) {
        const v = this.project(new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
        if (i) c.lineTo(v.x, v.y);
        else c.moveTo(v.x, v.y);
      }
      c.stroke();
      c.restore();
    } else if (o instanceof T.Mesh) {
      const m = o.material as T.MeshBasicMaterial,
        positions = o.geometry.getAttribute('position'),
        ind = o.geometry.index;
      c.save();
      c.globalAlpha = m.opacity;
      c.fillStyle = m.color.getStyle();
      c.beginPath();
      for (let i = 0; i < (ind ? ind.count : positions.count); i += 3) {
        for (let j = 0; j < 3; j++) {
          const p = this.project(
            new T.Vector3().fromBufferAttribute(positions, ind ? ind.getX(i + j) : i + j).applyMatrix4(o.matrixWorld),
          );
          if (j) c.lineTo(p.x, p.y);
          else c.moveTo(p.x, p.y);
        }
        c.closePath();
      }
      c.fill();
      c.restore();
    }
  }
  render(scene: T.Scene, camera: T.PerspectiveCamera) {
    this.camera = camera;
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const key =
      scene.userData.venue +
      scene.userData.scoreRevision +
      camera.matrixWorld.elements.join(',') +
      camera.projectionMatrix.elements.join(',');
    if (key !== this.key) {
      this.key = key;
      this.background(scene);
    }
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.cache, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const balls: T.Mesh[] = [];
    let cue: T.Object3D | undefined;
    scene.traverse((o) => {
      if (!this.visible(o) || !this.dynamic(o)) return;
      if (o.userData.kind === 'ball') balls.push(o as T.Mesh);
      else if (o.userData.kind === 'cue') cue = o;
      else if (o.parent?.userData.kind !== 'cue' && !o.userData.skipSoftware) this.drawDynamic(o);
    });
    balls.sort((a, b) => this.project(b.position).z - this.project(a.position).z);
    for (const b of balls) {
      const p = this.project(b.position),
        x = Math.floor(p.x * this.dpr),
        y = Math.floor(p.y * this.dpr);
      if (b.userData.collected && p.z > (this.staticDepth[y * this.cache.width + x] ?? Infinity) + 0.00001) continue;
      this.drawBall(b);
    }
    if (cue) this.drawCue(cue);
  }
  dispose() {
    this.textures.clear();
    this.canvas.width = this.cache.width = 0;
  }
}
