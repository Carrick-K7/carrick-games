import { Vector2, WebGLRenderTarget, type Texture } from 'three'

// The air and submerged views have independent near planes and draw
// lists. Keep the last *composited* frame across their changeover. A
// second change midway through a stroke starts from that exact image.
export class Waterline {
  private last?:boolean
  private still?:WebGLRenderTarget
  readonly source={value:null as Texture|null}
  readonly phase={value:new Vector2()}
  reset(){
    this.still?.dispose()
    this.still=undefined
    this.source.value=null
    this.phase.value.set(0,0)
    this.last=undefined
  }
  begin(diving:boolean,elapsed:number,width:number,height:number,
    freeze:(target:WebGLRenderTarget)=>void){
    const phase=this.phase.value
    if(this.last!==undefined&&this.last!==diving){
      if(elapsed>0){
        const next=new WebGLRenderTarget(width,height,{depthBuffer:false})
        try{freeze(next)}catch(error){
          next.dispose()
          this.reset()
          throw error
        }
        this.still?.dispose()
        this.still=next
        this.source.value=next.texture
        phase.set(0,diving?1:-1)
      }else this.reset() // An instantaneous camera cut has no path.
    }else if(this.still){
      // The player's clock can be paused or sped up. Neither the sweep
      // nor the movement of the meniscus depends on simulation speed.
      phase.x+=Math.min(.042,Math.max(0,elapsed))/.417
      if(phase.x>=1)this.reset()
    }
    this.last=diving
  }
}

export const crossingFilm=`
uniform sampler2D priorFrame;
uniform vec2 waterline;
vec3 crossing(vec3 fresh,vec2 uv){
  float t=waterline.x;
  float side=waterline.y;
  if(side==0.)return fresh;
  // A horizontal, mildly rippled meniscus travels bottom to top while
  // diving, top to bottom while surfacing. Limit distortion to the lens.
  float x=uv.x;
  float k=6.217*x-1.319*t;
  float wave=.018*sin(k)+.009*sin(16.81*x+3.13*t)+.004*cos(41.2*x-4.58*t);
  float line=mix(-.241,1.241,t)+wave;
  float y=(uv.y-.5)*side+.5-line;
  float glass=exp(-272.*y*y);
  float reveal=1.-smoothstep(-.173,.173,y);
  vec2 shift=glass*vec2(.0028*cos(k),-.019*side*cos(21.4*y));
  vec3 prior=texture2D(priorFrame,uv+shift).rgb;
  vec3 col=mix(prior,fresh,reveal);
  float wet=glass*.281+.167*exp(-6391.*y*y);
  vec3 filterLight=vec3(.048,.388,.522)*(.42+.58*day);
  col=mix(col,filterLight,wet);
  float rim=exp(-23541.*(y-.021)*(y-.021));
  col+=vec3(.042,.097,.109)*rim*(.369+.631*day);
  return col;
}
`
