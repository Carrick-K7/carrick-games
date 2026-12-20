import * as T from 'three';
import { H, W } from './geometry';
import { bridgeSeat, type CuePose } from './stroke';

const up = new T.Vector3(0, 1, 0);
function link(mesh: T.Mesh, start: T.Vector3, end: T.Vector3) {
  const d = end.clone().sub(start);
  mesh.position.lerpVectors(start, end, 0.5);
  mesh.scale.y = d.length();
  mesh.quaternion.setFromUnitVectors(up, d.normalize());
}

// A cast brass saddle, splayed feet with polymer pads and a turned ferrule.
// Model the head in millimetres. Its notch and feet retain their proportions
// as the rest changes from a low cross to a raised spider.
export class MechanicalRest extends T.Group {
  seat?: ReturnType<typeof bridgeSeat> & { skew: number };
  private saddle = new T.Group();
  private handle = new T.Group();
  private legs: { sign: number; knee: T.Mesh; arm: T.Mesh; shin: T.Mesh; foot: T.Group }[] = [];
  constructor(map: T.Texture, contactShadow: T.Material) {
    super();
    this.name = 'mechanical-rest';
    this.userData.dynamic = true;
    this.userData.kind = 'rest';
    this.add(this.saddle, this.handle);
    const brass = new T.MeshStandardMaterial({
      color: 0xd9a453,
      metalness: 0.76,
      roughness: 0.24,
      envMapIntensity: 1.35,
    });
    const bronze = new T.MeshStandardMaterial({ color: 0x976239, metalness: 0.72, roughness: 0.32 });
    const pads = new T.MeshStandardMaterial({ color: 0x292526, roughness: 0.54 });
    const wood = new T.MeshStandardMaterial({ map, color: 0xc69a66, roughness: 0.42 });
    const piece = (parent: T.Object3D, g: T.BufferGeometry, m: T.Material) => {
      const o = new T.Mesh(g, m);
      parent.add(o);
      o.castShadow = true;
      o.userData.skipSoftware = true;
      return o;
    };
    const arch = new T.Shape();
    arch.moveTo(-5, -3);
    arch.bezierCurveTo(-9, 1, -18, 10, -17, 15);
    arch.bezierCurveTo(-16, 19, -12, 19, -10, 16);
    arch.lineTo(-6, 10);
    arch.bezierCurveTo(-3, 8.2, 3, 8.2, 6, 10);
    arch.lineTo(10, 16);
    arch.bezierCurveTo(12, 19, 16, 19, 17, 15);
    arch.bezierCurveTo(18, 10, 9, 1, 5, -3);
    arch.quadraticCurveTo(0, -6, -5, -3);
    const fork = new T.ExtrudeGeometry(arch, {
      depth: 4,
      bevelSegments: 4,
      bevelThickness: 1.3,
      bevelSize: 1.15,
      curveSegments: 10,
    });
    fork
      .translate(0, 0, -2)
      .scale(0.001, 0.001, 0.001)
      .rotateY(Math.PI / 2);
    piece(this.saddle, fork, brass).name = 'rest-saddle';
    const joint = new T.SphereGeometry(0.0032, 18, 12);
    const rod = new T.CylinderGeometry(0.003, 0.0027, 1, 18);
    for (const sign of [-1, 1]) {
      const foot = new T.Group();
      this.add(foot);
      const shoe = new T.LatheGeometry(
        [
          [0, 0],
          [3.2, 0],
          [4, 0.7],
          [4, 2.6],
          [3.4, 3.3],
          [0, 3.3],
        ].map(([r, y]) => new T.Vector2(r * 0.001, y * 0.001)),
        24,
      );
      piece(foot, shoe, pads).name = 'rest-pad';
      const contact = piece(foot, new T.PlaneGeometry(0.016, 0.016), contactShadow);
      contact.rotation.x = -Math.PI / 2;
      contact.position.y = 0.0006;
      contact.castShadow = false;
      piece(foot, new T.CylinderGeometry(0.0034, 0.004, 0.0025, 24), brass).position.y = 0.004;
      this.legs.push({
        sign,
        foot,
        knee: piece(this, joint, brass),
        arm: piece(this, rod, brass),
        shin: piece(this, rod, brass),
      });
      piece(this.saddle, new T.SphereGeometry(0.0034, 18, 12), pads).position.set(0, 0.016, sign * 0.014);
    }
    const lathe = (parent: T.Group, material: T.Material, points: number[][]) => {
      const g = new T.LatheGeometry(
        points.map(([r, y]) => new T.Vector2(r * 0.001, y * 0.001)),
        32,
      );
      return piece(parent, g, material);
    };
    const boss = lathe(this.saddle, brass, [
      [0, -2],
      [5, -2],
      [5, 3],
      [4.7, 4],
      [3, 4.7],
      [0, 4.7],
    ]);
    boss.rotation.z = -Math.PI / 2;
    const pin = lathe(this.saddle, bronze, [
      [0, 4.6],
      [2.1, 4.6],
      [1.8, 5],
      [0, 5],
    ]);
    pin.rotation.z = -Math.PI / 2;
    const collar = lathe(this.handle, brass, [
      [4, 0],
      [4, 6],
      [5.6, 9],
      [5.6, 13],
      [5, 14],
      [6.7, 20],
      [6.7, 32],
      [7.3, 33],
      [7.3, 35],
      [6.7, 36],
    ]);
    collar.name = 'rest-socket';
    piece(this.handle, new T.CylinderGeometry(0.0069, 0.0069, 0.0016, 24), bronze).position.y = 0.029;
    const shaft = piece(this.handle, new T.CylinderGeometry(0.012, 0.0067, 1.474, 32), wood);
    const uv = shaft.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    shaft.position.y = 0.773;
    piece(this.handle, new T.CylinderGeometry(0.012, 0.012, 0.008, 24), pads).position.y = 1.514;
  }

  place(p: CuePose, angle: number) {
    this.seat = { ...bridgeSeat(p), skew: p.skew };
    const { x, y, hub, spread, raised } = this.seat;
    this.position.set(x - W / 2, 0, y - H / 2);
    this.rotation.y = -angle;
    this.saddle.position.y = this.handle.position.y = hub;
    this.handle.quaternion.setFromUnitVectors(
      up,
      new T.Vector3(-1, Math.min(0.05, 0.018 + hub * 0.5), p.skew).normalize(),
    );
    for (const { sign, foot, knee, arm, shin } of this.legs) {
      const z = spread * sign;
      foot.position.z = z;
      const joint = knee.position;
      joint.set(0, raised ? hub - 0.013 : hub * 0.58 + 0.002, raised ? z * 0.85 : z * 0.5);
      link(arm, new T.Vector3(0, hub, 0), joint);
      link(shin, joint, new T.Vector3(0, 0.004, z));
    }
  }
}
