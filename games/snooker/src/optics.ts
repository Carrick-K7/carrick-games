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
      roughness: 0.18,
      clearcoat: 0.74,
      clearcoatRoughness: 0.105,
      envMapIntensity: value === 0 ? 1.5 : 2.7,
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
        shader.fragmentShader
          .replace(
            '#include <lights_fragment_begin>',
            `
          // Directional fills stand in for diffuse spill. Only the physical
          // rectangular lights and environment should reflect as lamps.
          #undef RE_Direct
          #define RE_Direct(light, pos, n, v, coat, mat, lit) lit.directDiffuse += saturate(dot(n, light.direction)) * light.color * BRDF_Lambert(diffuseColor.rgb)
          #include <lights_fragment_begin>`,
          )
          .replace(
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
          // The environment map contains the lighting rig. Complete its lower
          // hemisphere with a soft green reflection from the actual table.
          float bed=smoothstep(.0,.54,-inverseTransformDirection(ray,viewMatrix).y);
          float bottom=smoothstep(.0,.85,-inverseTransformDirection(normal,viewMatrix).y);
          outgoingLight+=bed*(.55+grazing*grazing)*vec3(.006,.025,.01)
                        +bottom*diffuseColor.rgb*vec3(.063,.102,.067);
          outgoingLight=mix(outgoingLight,ballRef,(.14+.36*grazing*grazing)*fade);
          outgoingLight*=1.-.36*smoothstep(.68,1.,bottom);
          #include <opaque_fragment>`,
          );
    };
    return mat;
  }
}
