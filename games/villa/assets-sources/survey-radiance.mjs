/** Offline illumination study. Six measured directions per local environment,
 * in the scene's linear colour space, separate from the display pipeline. */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { VILLA_RADIANCE_SITES, VILLA_FACADE_SITES } from '../src/villaRadianceSites.ts';

function prepareStudy() {
  const game=window.owner, owner=game.scene, primary=owner.renderer, main=primary.getContext();
  if(!owner.contactLight || !main.getExtension('EXT_color_buffer_float'))throw Error('Hardware float capture required');
  // Turn off the contribution of the previous survey for this stopped instance.
  if(owner.radiance)owner.radiance.suspendForBake();
  const canvas=document.createElement('canvas');
  const width=680, height=456, resolution=512;
  canvas.width=width; canvas.height=height;
  const gl=canvas.getContext('webgl2',{alpha:false, antialias:false, preserveDrawingBuffer:true});
  if(!gl||!gl.getExtension('EXT_color_buffer_float'))throw Error('No WebGL2 HDR for offline radiance integration');
  gl.getExtension('OES_texture_float_linear');
  const check=stage=>{const error=gl.getError();if(error!==gl.NO_ERROR)throw Error(stage+' '+error);};
  const program=gl.createProgram();
  function compile(kind,source){
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  compile(gl.VERTEX_SHADER,`#version 300 es
    void main() {
      vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
      gl_Position=vec4(2.*p-1.,0.,1.);
    }`);
  compile(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    precision highp int;
    uniform highp samplerCube house;
    uniform vec3 tile;
    uniform float roughness;
    uniform int count;
    out vec4 pixel;
    const float PI=3.141592653589793;
    vec3 decode(vec2 p) {
      vec3 n=vec3(p.x,1.-abs(p.x)-abs(p.y),p.y);
      if(n.y<0.) n.xz=(1.-abs(n.zx))*sign(n.xz);
      return normalize(n);
    }
    float reverseBits(uint bits) {
      bits=(bits<<16u)|(bits>>16u);
      bits=((bits&0x55555555u)<<1u)|((bits&0xAAAAAAAAu)>>1u);
      bits=((bits&0x33333333u)<<2u)|((bits&0xCCCCCCCCu)>>2u);
      bits=((bits&0x0F0F0F0Fu)<<4u)|((bits&0xF0F0F0F0u)>>4u);
      bits=((bits&0x00FF00FFu)<<8u)|((bits&0xFF00FF00u)>>8u);
      return float(bits)*2.3283064365386963e-10;
    }
    void main() {
      vec2 uv=(vec2(gl_FragCoord.x,456.-gl_FragCoord.y)-tile.xy-2.)/tile.z;
      vec3 normal=decode(uv*2.-1.);
      vec3 helper=abs(normal.y)<.96?vec3(0,1,0):vec3(0,0,1);
      vec3 t=normalize(cross(helper,normal)), b=cross(normal,t);
      vec3 energy=vec3(0.);
      float weight=0.;
      float alpha2=pow(roughness,4.);
      if(count==1){
        energy=textureLod(house,normal,.68).rgb;
        weight=1.;
      } else for(int i=0;i<count;i++) {
        // GGX half-vector importance sampling. Pick the source mip from
        // the solid angle represented by each sample, not a fixed blur.
        float a=2.*PI*(float(i)+.5)/float(count);
        float u=reverseBits(uint(i));
        float ct=sqrt((1.-u)/(1.+(alpha2-1.)*u)), st=sqrt(max(0.,1.-ct*ct));
        vec3 h=(t*cos(a)+b*sin(a))*st+normal*ct;
        vec3 l=2.*ct*h-normal;
        float ndl=max(0.,dot(normal,l));
        if(ndl<=0.) continue;
        float d=ct*ct*(alpha2-1.)+1.;
        float pdf=.25*alpha2/(PI*d*d);
        float lod=.5*log2(6.*512.*512./(4.*PI*float(count)*pdf));
        energy+=textureLod(house,l,max(0.,lod)).rgb*ndl;
        weight+=ndl;
      }
      pixel=vec4(log2(vec3(1.)+max(vec3(0.),energy/weight)*48.)/log2(1537.),1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const cube=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP,cube);
  gl.texStorage2D(gl.TEXTURE_CUBE_MAP,10,gl.RGBA16F,resolution,resolution);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.disable(gl.DITHER);
  const target=owner.contactLight.linear.clone();
  target.samples=0;
  target.setSize(resolution,resolution);
  const eye=owner.camera.clone();
  eye.clearViewOffset();eye.fov=90;eye.aspect=1;eye.zoom=1;eye.updateProjectionMatrix();
  const faces=[
    [1,0,0, 0,-1,0], [-1,0,0, 0,-1,0],
    [0,1,0, 0,0,1], [0,-1,0, 0,0,-1],
    [0,0,1, 0,-1,0], [0,0,-1, 0,-1,0],
  ];
  const pixels=new Float32Array(resolution*resolution*4);
  check('allocating HDR cube');
  window.captureRoom=({position,night,lamps})=>{
    const [x,y,z]=position;
    const state=game.state, home=state.home;
    Object.assign(home,{weather:'clear',darkness:+night,rain:0,timeOfDay:night?'night':'day'});
    for(const key of Object.keys(home.lightLevels)){
      home.roomLights[key]=lamps;home.lightLevels[key]=+lamps;
    }
    state.evening=night;state.fireplace=false;state.aquariumOn=false;
    for(const key of Object.keys(state.curtains.closed)){
      state.curtains.closed[key]=false;state.curtains.phase[key]=state.curtains.shade[key]=0;
    }
    home.revision++;
    eye.position.set(x,y,z);
    owner.prepareVisuals(12,state,eye.position);
    // No vehicles, visitors, movable decor, drawn curtains, animals or
    // moving contact meshes. None of these may survive a later move.
    for(const obj of owner.scene.children){
      if(!obj.isLight&&!obj.isMesh&&!obj.isGroup&&!obj.children.length)continue;
      if(/^(villa-(vehicle|pickup|suv|roadster|cabriolet|820rr|pet-|private-plane|executive-jet|grand-jet|elevator|playable-snooker|contact-shadows)|G700|visitor|villa\/collection|linen\/draw|.*\/(contact-shadow|food-plate))/.test(obj.name)) obj.visible=false;
    }
    owner.scene.traverse(o=>{
      if(/^(robot-vacuum|vacuum\/side-brush|Kitchen\/fridge-door|villa-swing-seat|villa-pet-|moving-door|visitor\/)/.test(o.name))o.visible=false;
    });
    primary.shadowMap.needsUpdate=true;
    const peaks=[];
    try{
      primary.setRenderTarget(target);
      for(let i=0;i<6;i++){
        const [a,b,c,u,v,w]=faces[i];
        eye.up.set(u,v,w); eye.lookAt(x+a,y+b,z+c);
        eye.updateMatrixWorld(true);
        const close=owner.furnishings?.closeStock;
        if(close)close.draw(eye,()=>primary.render(owner.scene,eye));
        else primary.render(owner.scene,eye);
        main.readPixels(0,0,resolution,resolution,main.RGBA,main.FLOAT,pixels);
        const error=main.getError();if(error!==main.NO_ERROR)throw Error('HDR readPixels '+error);
        let peak=0, sum=0;
        for(let j=0;j<pixels.length;j+=4){
          peak=Math.max(peak,pixels[j],pixels[j+1],pixels[j+2]);
          sum+=.2126*pixels[j]+.7152*pixels[j+1]+.0722*pixels[j+2];
        }
        if(!Number.isFinite(peak)||!(sum>0))throw Error('Empty or invalid radiance');
        peaks.push([peak,sum/(resolution*resolution)]);
        gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+i,0,0,0,resolution,resolution,gl.RGBA,gl.FLOAT,pixels);check('updating cube');
      }
    } finally {primary.setRenderTarget(null);}
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);check('generating mip');
    gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT);
    for(const [dx,dy,edge,r,n] of [
      [0,0,448,0,1],[452,0,224,.105,256],[452,228,112,.225,512],
      [452,344,56,.42,1024],[452,404,28,.62,2048],[452,436,14,.85,4096]
    ]){
      gl.viewport(dx,height-dy-edge-4,edge+4,edge+4);
      gl.uniform3f(gl.getUniformLocation(program,'tile'),dx,dy,edge);
      gl.uniform1f(gl.getUniformLocation(program,'roughness'),r);
      gl.uniform1i(gl.getUniformLocation(program,'count'),n);
      gl.drawArrays(gl.TRIANGLES,0,3);check('drawing level '+edge);
    }
    const error=gl.getError();if(error!==gl.NO_ERROR)throw Error('GGX '+error);
    return {peaks,png:canvas.toDataURL().split(',')[1]};
  };
  window.endStudy=()=>{target.dispose();gl.deleteTexture(cube);gl.deleteProgram(program);};
}

export async function surveyRadiance(page,out,entry,errors,facadeOnly=false){
  await page.evaluate(prepareStudy);
  const records=[];
  for(const [phase,night,lamps] of [['day',false,false],['night',true,false],['lit',true,true],['garden',false,false]]){
    if(facadeOnly && phase!=='garden')continue;
    const positions=phase==='garden'?VILLA_FACADE_SITES:VILLA_RADIANCE_SITES;
    for(const [i,[room,position]] of positions.entries()){
      const {png,peaks}=await page.evaluate(args=>window.captureRoom(args),{position,night,lamps});
      const bytes=Buffer.from(png,'base64');
      const name=phase+'-'+String(i).padStart(2,'0')+'.png';
      const sha256=createHash('sha256').update(bytes).digest('hex');
      await writeFile(join(out,name),bytes);
      records.push({name,room,position,peaks,sha256});
      console.log(name,room,...peaks.map(([,v])=>v.toFixed(2)));
      assert.deepEqual(errors,[]);
    }
  }
  await page.evaluate(()=>window.endStudy());
  if(facadeOnly){
    const {readFile}=await import('node:fs/promises');
    const prior=JSON.parse(await readFile(join(out,'radiance.json'),'utf8'));
    assert.equal(prior.entry,entry);
    records.unshift(...prior.records.filter(r=>!r.name.startsWith('garden-')));
  }
  await writeFile(join(out,'radiance.json'),JSON.stringify({entry,records},null,1));
}
