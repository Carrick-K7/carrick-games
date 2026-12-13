import * as THREE from 'three';

/**
 * A single paper target downrange. Game scale: the shot is a straight ray from the muzzle
 * along the bore, so recoil moves the point of impact. It is not a ballistic model.
 */

export interface ShotResult {
  hit: boolean;
  /** 0 = outside the printed rings, 1..5 = outermost to innermost ring. */
  ring: number;
  point: THREE.Vector3;
}

const TARGET_SIZE = 1.2;
const RING_RADII = [0.56, 0.42, 0.28, 0.14, 0.06];
const MAX_MARKS = 40;
const MARK_RADIUS = 0.022;
const LEG_HEIGHT = 1.5;
const LEG_HALF_SPAN = TARGET_SIZE * 0.42;

function targetTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context not available for the target');
  ctx.fillStyle = '#f4f1e8';
  ctx.fillRect(0, 0, 512, 512);
  const scale = 512 / TARGET_SIZE;
  ctx.lineWidth = 3;
  RING_RADII.forEach((radius, index) => {
    ctx.strokeStyle = index === RING_RADII.length - 1 ? '#b3261e' : '#1c1c1c';
    ctx.fillStyle = index === RING_RADII.length - 1 ? '#b3261e' : 'rgba(0,0,0,0)';
    ctx.beginPath();
    ctx.arc(256, 256, radius * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class RangeTarget {
  readonly group = new THREE.Group();
  shots = 0;
  hits = 0;

  private readonly owned: { dispose(): void }[] = [];
  private readonly marks: THREE.Mesh[] = [];
  private readonly legs: THREE.Mesh[] = [];
  private readonly markGeometry: THREE.CircleGeometry;
  private readonly markMaterial: THREE.MeshBasicMaterial;
  private centre = new THREE.Vector3();

  constructor() {
    this.group.name = 'range-target';
    const texture = targetTexture();
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(TARGET_SIZE, TARGET_SIZE),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, metalness: 0 }),
    );
    face.rotation.y = -Math.PI / 2;
    this.owned.push(texture, face.geometry, face.material as THREE.Material);
    this.group.add(face);

    const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2d2b, roughness: 0.8, metalness: 0.1 });
    const boardGeometry = new THREE.BoxGeometry(0.03, TARGET_SIZE + 0.08, TARGET_SIZE + 0.08);
    const legGeometry = new THREE.BoxGeometry(0.05, LEG_HEIGHT, 0.05);
    this.owned.push(frameMaterial, boardGeometry, legGeometry);
    const board = new THREE.Mesh(boardGeometry, frameMaterial);
    board.position.set(0.02, 0, 0);
    this.group.add(board);
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(legGeometry, frameMaterial);
      leg.position.set(0.03 + 0.025, -LEG_HEIGHT / 2, side * LEG_HALF_SPAN);
      this.legs.push(leg);
      this.group.add(leg);
    }

    this.markGeometry = new THREE.CircleGeometry(MARK_RADIUS, 16);
    this.markMaterial = new THREE.MeshBasicMaterial({ color: 0x141414, toneMapped: false });
    this.owned.push(this.markGeometry, this.markMaterial);
    for (let i = 0; i < MAX_MARKS; i++) {
      const mark = new THREE.Mesh(this.markGeometry, this.markMaterial);
      mark.rotation.y = -Math.PI / 2;
      mark.visible = false;
      this.marks.push(mark);
      this.group.add(mark);
    }
  }

  /** Put the target `distance` metres ahead of the muzzle on the bore axis. */
  place(muzzle: THREE.Vector3, distance: number, floorY: number): void {
    this.centre.set(muzzle.x + distance, muzzle.y, muzzle.z);
    this.group.position.copy(this.centre);
    const height = Math.max(0.2, this.centre.y - floorY);
    for (const leg of this.legs) {
      leg.scale.y = height / LEG_HEIGHT;
      leg.position.y = -height / 2;
    }
  }

  get centrePoint(): THREE.Vector3 {
    return this.centre.clone();
  }

  shoot(origin: THREE.Vector3, direction: THREE.Vector3): ShotResult | null {
    if (direction.x <= 1e-6) return null;
    const t = (this.centre.x - origin.x) / direction.x;
    if (!(t > 0)) return null;
    this.shots++;
    const point = origin.clone().addScaledVector(direction, t);
    const offset = Math.hypot(point.y - this.centre.y, point.z - this.centre.z);
    let ring = 0;
    for (let i = 0; i < RING_RADII.length; i++) {
      if (offset <= RING_RADII[i]) ring = RING_RADII.length - i;
    }
    const hit = ring > 0;
    if (hit) {
      this.hits++;
      const mark = this.marks.find(item => !item.visible) ?? this.marks[this.shots % this.marks.length];
      mark.position.set(point.x - this.centre.x - 0.002, point.y - this.centre.y, point.z - this.centre.z);
      mark.visible = true;
    }
    return { hit, ring, point };
  }

  reset(): void {
    this.shots = 0;
    this.hits = 0;
    for (const mark of this.marks) mark.visible = false;
  }

  get markCount(): number {
    return this.marks.filter(mark => mark.visible).length;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const value of this.owned) value.dispose();
  }
}
