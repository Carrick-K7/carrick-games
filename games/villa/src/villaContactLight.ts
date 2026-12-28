import * as THREE from 'three';
import { VILLA_RAIN_LIGHT } from './villaRainLight.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

// Keep the entire directional camera on the same grid of world-space rays
// as its focus follows the visitor. The 4 m steps in world X/Z are not an
// integral number of texels in the oblique sun frame.
export function alignVillaSunGrid(sun: THREE.DirectionalLight) {
  const camera = sun.shadow.camera, half = 34;
  const size = sun.shadow.mapSize;
  const basis = new THREE.Matrix4().lookAt(sun.position, sun.target.position, camera.up);
  const shift = (axis: number, samples: number) => {
    const centre = new THREE.Vector3().setFromMatrixColumn(basis, axis).dot(sun.target.position);
    const step = 2 * half / samples;
    return Math.round(centre / step) * step - centre;
  };
  const dx = shift(0, size.x), dy = shift(1, size.y);
  Object.assign(camera, { left: dx - half, right: dx + half, top: dy + half, bottom: dy - half });
  camera.updateProjectionMatrix();
}

// Keep one consistent eye for all three passes. A view may have an off-centre
// frustum (the cockpit, seated views, and a cropped inspection camera).
const vertexShader = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const horizons = /* glsl */`
  varying vec2 vUv;
  uniform sampler2D depthView;
  uniform vec2 pixel;
  uniform vec4 lens;
  uniform vec2 rangeMF;
  float linearDepth(vec2 uv) {
    float d = texture2D(depthView, uv).r;
    return rangeMF.x / max(.000001, 1.0 - d * rangeMF.y);
  }
  vec3 positionAt(vec2 uv) {
    return vec3((uv * 2. - 1. + lens.zw) * lens.xy, -1.) * linearDepth(uv);
  }
  // On a silhouette choose the tangent that continues our surface. Test
  // perspective-linear depth at the next texel before accepting a neighbour.
  vec3 tangentAt(vec3 p, vec2 stepUV) {
    vec3 a = positionAt(vUv-stepUV), b = positionAt(vUv+stepUV);
    float da = abs(-2./a.z - 1./linearDepth(vUv-2.*stepUV) + 1./p.z);
    float db = abs(-2./b.z - 1./linearDepth(vUv+2.*stepUV) + 1./p.z);
    return da < db ? p-a : b-p;
  }
  void main() {
    vec3 p = positionAt(vUv);
    float z = -p.z;
    if (z > 48.) { gl_FragColor=vec4(0.,z,0.,1.); return; }
    vec3 dx = tangentAt(p, vec2(pixel.x,0.));
    vec3 dy = tangentAt(p, vec2(0.,pixel.y));
    vec3 n = cross(dx,dy);
    n *= inversesqrt(max(1.e-26, dot(n,n)));
    // The radius grows gently with distance. At close quarters it still
    // resolves a saucer, while at standing height it reaches under a seat.
    float radius = min(1.08, .21+.189*z);
    float span = clamp(.5*radius/(z*pixel.y*lens.y), 3., 224.);
    float sum = 0.;
    // Screen lattice, stable when paused, interleaved over a narrow angle.
    const float turn = 6.28318530718/8.;
    float jitter = fract(52.982 * fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))));
    float angle = turn * jitter;
    vec2 ray = vec2(cos(angle),sin(angle));
    for(int j = 0; j < 8; ++j) {
      float horizon = 0.;
      for(int i = 0; i < 6; ++i) {
        float u = (float(i)+.35+.59*jitter)/6.;
        vec2 tap = vUv + floor(ray*(1.35+span*u*u)+.5)*pixel;
        vec2 edge = min(tap,1.-tap);
        if (min(edge.x,edge.y)<0.) break;
        vec3 delta = positionAt(tap) - p;
        float d2 = max(1.e-9,dot(delta,delta));
        float h = max(dot(n,delta)*inversesqrt(d2)-.043,0.);
        // Cosine-weighted visible cap. Unrelated depths across a silhouette
        // and grazing samples from the reference plane contribute nothing.
        float falloff = max(1.-d2/(radius*radius),0.);
        horizon = max(horizon,h*falloff*falloff);
      }
      sum += horizon;
      ray = mat2(.70710678,.70710678,-.70710678,.70710678)*ray;
    }
    float visibilityLoss = (sum/8.)*(1.-smoothstep(19.,48.,z));
    gl_FragColor=vec4(visibilityLoss,z,0.,1.);
  }`;

const finish = /* glsl */`
  varying vec2 vUv;
  uniform sampler2D picture;
  uniform sampler2D contacts;
  uniform vec2 pixel;
  ${VILLA_RAIN_LIGHT}
  void main() {
    vec4 original=texture2D(picture,vUv);
    vec3 inLight = max(original.rgb,vec3(0.));
    if(wetPass && original.a>1.006)inLight=wetResolve(inLight,min(1.,original.a-1.));
    vec2 centre = texture2D(contacts,vUv).rg;
    if (centre.y<48.) {
      // Bilateral reconstruction in metres. Do not pull darkness across the
      // edge of a car, a window bar or the narrow gap behind a cushion.
      float sum = 0., weight = 0.;
      for (int j = -2; j<=2; ++j) for (int i = -2; i<=2; ++i) {
        vec2 k = vec2(float(i),float(j));
        vec2 sampleAO = texture2D(contacts,vUv+k*pixel).rg;
        float separation = abs(sampleAO.y-centre.y)/(.0017+.004*centre.y);
        float w = exp2(-.34*dot(k,k) - 1.5*separation);
        weight += w;
        sum += sampleAO.x*w;
      }
      float lost = clamp(sum/weight,0.,.88);
      // Only attenuate reflected light. Keep glowing lamps and hot highlights.
      float bright = max(max(inLight.r,inLight.g),inLight.b);
      // Deep slat gaps sit close to the ACES toe already. Preserve detail
      // there rather than driving a second occlusion term into display black.
      float energy = lost * smoothstep(.016,.080,bright) * (1.-smoothstep(.85,3.,bright));
      inLight *= exp2(-vec3(2.42,2.52,2.62)*energy);
    }
    gl_FragColor = vec4(inLight,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Feature test multisampled floating-point colour + depth. WPE, software
 * renderers and constrained hardware can retain their direct render path. */
export function supportsVillaContactLight(gl: WebGL2RenderingContext) {
  if (!gl.getExtension('EXT_color_buffer_float') || !gl.getInternalformatParameter) return false;
  const allowsFour = (format: number) =>
    gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES)?.includes(4) === true;
  return allowsFour(gl.RGBA16F) && allowsFour(gl.DEPTH_COMPONENT24);
}

export class VillaContactLight {
  private readonly depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  private readonly linear = new THREE.WebGLRenderTarget(1,1,{
    type:THREE.HalfFloatType, samples:4, depthTexture:this.depth,
    minFilter:THREE.NearestFilter, magFilter:THREE.NearestFilter,
  });
  private readonly occlusion = new THREE.WebGLRenderTarget(1,1,{
    format:THREE.RGFormat, type:THREE.HalfFloatType, depthBuffer:false,
    minFilter:THREE.NearestFilter, magFilter:THREE.NearestFilter,
  });
  private readonly pixel = new THREE.Vector2();
  private readonly lens = new THREE.Vector4();
  private readonly range = new THREE.Vector2();
  private readonly horizon = new THREE.Color();
  private readonly zenith = new THREE.Color();
  private readonly up = new THREE.Vector3();
  private readonly wet = {value:false};
  private readonly horizonPass = new THREE.ShaderMaterial({
    name:'villa/near-horizons', uniforms:{
      pixel:{value:this.pixel}, lens:{value:this.lens}, rangeMF:{value:this.range}, depthView:{value:this.depth},
    },
    vertexShader, fragmentShader:horizons, depthTest:false, depthWrite:false, toneMapped:false, blending:THREE.NoBlending,
  });
  private readonly finishPass = new THREE.ShaderMaterial({
    name:'villa/contact-light', uniforms:{
      pixel:{value:this.pixel}, picture:{value:this.linear.texture}, contacts:{value:this.occlusion.texture},
      lens:{value:this.lens}, rangeMF:{value:this.range}, depthView:{value:this.depth},
      wetHorizon:{value:this.horizon},wetZenith:{value:this.zenith},
      wetUp:{value:this.up},wetPass:this.wet,
    },
    vertexShader, fragmentShader:finish, depthTest:false, depthWrite:false, blending:THREE.NoBlending,
  });
  private readonly quad = new FullScreenQuad(this.horizonPass);

  draw(renderer: THREE.WebGLRenderer, eye: THREE.PerspectiveCamera, drawScene: () => void, rainSky?: { horizon: THREE.Color, top: THREE.Color }) {
    const {width,height} = renderer.domElement;
    this.linear.setSize(width,height);
    this.occlusion.setSize(width,height);
    this.pixel.set(1/width,1/height);
    const p = eye.projectionMatrix.elements;
    this.lens.set(1/p[0],1/p[5],p[8],p[9]);
    this.range.set(eye.near,1-eye.near/eye.far);
    const reset=renderer.info.autoReset;
    try {
      renderer.setRenderTarget(this.linear);
      drawScene();
      this.wet.value=!!rainSky;
      if(rainSky){
        this.horizon.copy(rainSky.horizon);
        this.zenith.copy(rainSky.top);
        this.up.setFromMatrixColumn(eye.matrixWorldInverse,1).normalize();
      }
      renderer.info.autoReset=false;
      renderer.setRenderTarget(this.occlusion);
      this.quad.material=this.horizonPass;
      this.quad.render(renderer);
      renderer.setRenderTarget(null);
      this.quad.material=this.finishPass;
      this.quad.render(renderer);
    } finally {
      renderer.setRenderTarget(null);
      renderer.info.autoReset=reset;
      this.wet.value=false;
    }
  }

  dispose() {
    this.linear.dispose(); this.occlusion.dispose();
    this.quad.dispose(); this.horizonPass.dispose(); this.finishPass.dispose();
  }
}
