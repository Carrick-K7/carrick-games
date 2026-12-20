import * as T from 'three';
import { COLOURS, R, W, H } from './geometry';

// Test short reflection rays against actual neighbouring spheres in view
// space. Avoid a cube map render of the room for each of 22 moving balls.
export class BallReflections {
  private centres = Array.from({ length: 22 }, () => new T.Vector3());
  private colours = Array.from({ length: 22 }, () => new T.Color());
  private count = { value: 0 };
  private lamp = { value: 2.53 };
  update(meshes: Map<number, T.Mesh>, camera: T.Camera, lampHeight = 2.53) {
    this.lamp.value = lampHeight;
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
      roughness: 0.23,
      clearcoat: 0.32,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.55,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.sphereCenters = { value: this.centres };
      shader.uniforms.sphereColours = { value: this.colours };
      shader.uniforms.activeCount = this.count;
      shader.uniforms.lampHeight = this.lamp;
      shader.fragmentShader =
        `
        uniform vec3 sphereCenters[22];
        uniform vec3 sphereColours[22];
        uniform int activeCount;
        uniform float lampHeight;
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
          vec3 worldRay=inverseTransformDirection(ray,viewMatrix);
          vec3 pos=cameraPosition-inverseTransformDirection(vViewPosition,viewMatrix)*length(vViewPosition);
          float grazing=1.-saturate(dot(normal,normalize(vViewPosition)));
          float fresnel=.044+.69*pow(grazing,5.);
          // Project the reflection back to the rig. The two banks and three
          // diffuser sections shift across the ball as it moves on the bed.
          vec2 lamp=abs(pos.xz+worldRay.xz*(lampHeight-pos.y)/max(worldRay.y,.1));
          vec2 panel=vec2(min(lamp.x,abs(lamp.x-1.12)),abs(lamp.y-.34));
          vec2 edge=max(vec2(.024),min(fwidth(panel)*.7,vec2(.4)));
          vec2 lit=1.-smoothstep(vec2(.532,.176)-edge,vec2(.532,.176)+edge,panel);
          float highlight=lit.x*lit.y*smoothstep(.1,.35,worldRay.y);
          // A soft rail line separates the reflected cloth from the room.
          vec2 table=abs(pos.xz-worldRay.xz*pos.y/min(worldRay.y,-.002));
          vec2 border=table-vec2(${W / 2},${H / 2});
          float bed=(1.-smoothstep(-.06,.04,max(border.x,border.y)))*(1.-smoothstep(-.04,.0,worldRay.y));
          float rim=exp(-abs(worldRay.y-.085)*17.);
          vec3 reflected=mix(vec3(.048,.061,.071)+rim*vec3(.28,.26,.21), vec3(.045,.29,.132),bed);
          reflected+=vec3(1.,.98,.91)*highlight*20.;
          float nearDist=.55;
          float occlusion=0.;
          float fade=0.;
          for(int i=0;i<22;i++){
            if(i>=activeCount)break;
            vec3 delta=sphereCenters[i]+vViewPosition;
            float d=length(delta);
            float occluder=saturate(dot(delta,normal)/max(d,.001));
            occlusion+=occluder*(1.-smoothstep(.026,.080,d));
            float t=dot(delta,ray);
            if(t<=0. || t>=nearDist) continue;
            vec3 lateral=delta-ray*t;
            float r2=dot(lateral,lateral)/${(R * R).toFixed(10)};
            if(r2>1.)continue;
            nearDist=t;
            vec3 otherNormal=normalize(-lateral-ray*sqrt(1.-r2)*${R});
            float up=inverseTransformDirection(otherNormal,viewMatrix).y;
            vec3 other=sphereColours[i]*(.24+.94*smoothstep(-.8,.66,up));
            fade=(1.-smoothstep(.82,1.,r2))*(1.-smoothstep(.18,.55,t));
            reflected=mix(reflected,other,fade);
          }
          float foot=smoothstep(.0,.014,max(pos.y,.0));
          outgoingLight*=.96-.38*min(occlusion,1.);
          outgoingLight=mix(outgoingLight,reflected,fresnel);
          outgoingLight*=.32+.68*foot;
          #include <opaque_fragment>`,
          );
    };
    return mat;
  }
}
