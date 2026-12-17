import * as T from 'three';
import { COLOURS, R } from './geometry';

// Test short reflection rays against actual neighbouring spheres in view
// space. Avoid a cube map render of the room for each of 22 moving balls.
export class BallReflections {
  private centres = Array.from({ length: 22 }, () => new T.Vector3());
  private colours = Array.from({ length: 22 }, () => new T.Color());
  private count = { value: 0 };
  update(meshes: Map<number, T.Mesh>, camera: T.Camera) {
    let n = 0;
    for (const m of meshes.values())
      if (m.visible && !m.userData.collected) {
        this.centres[n].copy(m.position).applyMatrix4(camera.matrixWorldInverse);
        this.colours[n].copy((m.material as T.MeshPhysicalMaterial).color);
        n++;
      }
    this.count.value = n;
  }
  material(value: number) {
    const mat = new T.MeshPhysicalMaterial({
      color: COLOURS[value],
      roughness: 0.175,
      clearcoat: 0.78,
      clearcoatRoughness: 0.115,
      envMapIntensity: value === 0 ? 0.68 : 1.1,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.sphereCenters = { value: this.centres };
      shader.uniforms.sphereColours = { value: this.colours };
      shader.uniforms.activeCount = this.count;
      shader.fragmentShader =
        `
        uniform vec3 sphereCenters[22];
        uniform vec3 sphereColours[22];
        uniform int activeCount;
        ` +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          vec3 ray=reflect(-normalize(vViewPosition),normal);
          float nearDist=.55;
          vec3 ballRef=vec3(0.);
          float fade=0.;
          for(int i=0;i<22;i++){
            if(i>=activeCount)break;
            vec3 delta=sphereCenters[i]+vViewPosition;
            float t=dot(delta,ray);
            if(t<=0. || t>=nearDist) continue;
            vec3 lateral=delta-ray*t;
            float r2=dot(lateral,lateral)/${(R * R).toFixed(10)};
            if(r2>1.)continue;
            nearDist=t;
            ballRef=sphereColours[i]*(.68-.34*r2);
            fade=(1.-smoothstep(.52,1.,r2))*(1.-smoothstep(.18,.55,t));
          }
          float grazing=1.-max(dot(normal,normalize(vViewPosition)),0.);
          outgoingLight=mix(outgoingLight,ballRef,(.095+.31*grazing*grazing)*fade);
          #include <opaque_fragment>`,
        );
    };
    return mat;
  }
}
