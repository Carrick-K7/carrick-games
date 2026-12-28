// One 512 × 128 cell per name with a 16px vertical gutter. Reorder cells
// in the texture only. Existing instances continue to address the same id.
import * as T from 'three'

export function grid(total:number) {
  if(!Number.isInteger(total)||total<=0||total>256)throw new RangeError('sign count '+total)
  const columns=total>128?8:4
  return { columns, width:512*columns, height:4096 }
}

export function atlas(labels: string[]) {
  const {columns,width,height}=grid(labels.length)
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const g=canvas.getContext('2d')!
  g.fillStyle='#fff'
  g.font='bold 78px "Microsoft YaHei","Noto Sans CJK SC",sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  labels.forEach((t,i)=>{
    g.save()
    g.translate(512*(i%columns)+256,128*Math.floor(i/columns)+16)
    g.scale(1,.75)
    g.fillText(t,0,61,464)
    g.restore()
  })
  const tex=new T.CanvasTexture(canvas)
  tex.anisotropy=8
  return tex
}

export const atlasShader=`
vec2 labelUV(float id,float count,vec2 uv){
  float columns=count>128.?8.:4.;
  return vec2((mod(id,columns)+uv.x)/columns,
              1.-(floor(id/columns)+.125+.75*(1.-uv.y))/32.);
}
`
