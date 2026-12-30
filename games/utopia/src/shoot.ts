import { BufferGeometry, DoubleSide, Float32BufferAttribute, ShaderMaterial, Vector3 } from 'three'
import { cos, sin, TAU } from './math.ts'
import { custom } from './kit.ts'

export const point = (x:number,y:number,z:number) => new Vector3(x,y,z)
export const polar = (o:Vector3,a:number,r:number,y:number) =>
  point(o.x+r*cos(a),o.y+y,o.z+r*sin(a))

// One two-sided opaque program per display. Share the live clock, light
// atlas and reflection uniforms with the rest of that display.
const materials=new WeakMap<ShaderMaterial,ShaderMaterial>()
function leaves(parent:ShaderMaterial){
  const known=materials.get(parent)
  if(known)return known
  const {uniforms,vertexShader,fragmentShader}=parent
  const surface=new ShaderMaterial({
    defines:{UTOPIA_CROPS:1},uniforms,vertexShader,fragmentShader,side:DoubleSide,
  })
  materials.set(parent,surface)
  const release=()=>{
    parent.removeEventListener('dispose',release)
    materials.delete(parent)
    surface.dispose()
  }
  parent.addEventListener('dispose',release)
  return surface
}

// A stem, an ear and an ovary all have axial sections. Keep the two
// poles exact: the next stem and every calyx start at an existing vertex.
export class Shoot {
  private p:number[]=[]
  private u:number[]=[]
  private faces:number[]=[]
  private panels:number[]=[]
  constructor(readonly detail:number) {}
  private node(v:Vector3,kind:number,value:number){
    this.u.push(kind,value)
    this.p.push(v.x,v.y,v.z)
    return this.p.length/3-1
  }
  solid(a:Vector3,b:Vector3,kind:number,radius:number,sections:number[][],sides:number,rib=0){
    const axis=b.clone().sub(a).normalize()
    const i=point(0,1,0)
    if(Math.abs(axis.y)>.914)i.set(0,0,1)
    i.cross(axis).normalize()
    const j=axis.clone().cross(i)
    const foot=this.node(a,kind,.35)
    let start=foot
    for(const [row,[h,r,light]] of sections.entries()){
      const center=a.clone().lerp(b,h)
      start=this.p.length/3
      for(let n=0;n<sides;n++){
        const t=TAU*n/sides
        const d=radius*r*(1+rib*cos(5*t))
        const q=center.clone().addScaledVector(i,d*cos(t)).addScaledVector(j,d*sin(t))
        const k=this.node(q,kind,light)
        const l=start+(n+1)%sides
        if(row)this.faces.push(k-sides,l-sides,k,k,l-sides,l)
        else this.faces.push(foot,l,k)
      }
    }
    const end=this.node(b,kind,1)
    for(let n=0;n<sides;n++)this.faces.push(start+n,start+(n+1)%sides,end)
  }
  stem(a:Vector3,b:Vector3,r:number,kind=0){
    const rows=this.detail===0?[[.5,1,.71]]:[[.009,1,.49],[.991,.76,.862]]
    this.solid(a,b,kind,r,rows,[3,3,6][this.detail])
  }
  bud(a:Vector3,b:Vector3,r:number,kind:number,large=false){
    const rows=this.detail===0?[[.47,1,.72]]:this.detail===1?
      [[.233,.871,.63],[.69,.91,.803]]:
      large?[[.038,.449,.43],[.143,.785,.62],[.294,.953,.84],[.53,1,.917],
        [.743,.923,.856],[.916,.721,.721],[.991,.413,.63]]:
        [[.163,.726,.569],[.414,1,.873],[.715,.881,.838],[.931,.424,.713]]
    this.solid(a,b,kind,r,rows,large?[4,7,20][this.detail]:[3,4,6][this.detail],large?.062:.018)
  }
  // The raised ridge tapers with the leaf. Draw the same thin sheet
  // from either side and orient the normal in the fragment shader.
  blade(o:Vector3,a:number,reach:number,h:number,w:number,arch:number,kind=1,curl=0){
    const rows=this.detail===2?7:this.detail===1?3:2
    const width=this.detail===2?4:2
    const root=this.node(o,kind,.32)
    for(let s=1;s<rows;s++){
      const t=s/rows,theta=a+t*curl*.73
      const rim=Math.sin(Math.PI*t)**.74
      const d=reach*t*(1-.647*curl*t*t*t)
      const center=polar(o,a,d,t*h+arch*4*t*(1-t))
      const span=w*rim*(.61+.77*t)
      for(let i=0;i<=width;i++){
        const q=i*2/width-1
        const wave=sin(t*13+q*1.33+a)
        const side=q*span*(1+.116*wave*Math.abs(q))
        const crease=span*(q===0?.151:.42*q*q*curl+.137*q*wave)
        const v=polar(center,theta+Math.PI/2,side,crease)
        const k=this.node(v,kind,q===0?.996:.17+.422*t+.137*wave)
        if(!i)continue
        const b=k-width-1
        if(s===1)this.panels.push(root,k,k-1)
        else this.panels.push(b-1,b,k,b-1,k,k-1)
      }
    }
    const tip=polar(o,a,reach*(1-.647*curl),h)
    const k=this.node(tip,kind,.714)
    for(let j=0;j<width;j++)this.panels.push(k,k-width-1+j,k-width+j)
  }
  // A leaf has a single stem attachment, a raised rib and one rounded tip.
  // Its azimuth stays within its own sector. Taper and crimp the margin
  // tangentially so it cannot cut across the next concentric whorl.
  wrapper(a:number,slot:number,count:number,level:number,center:number,span:number,scale:number,arc:number){
    const skirt=level<0
    const along=skirt?[2,4,8][this.detail]:[4,6,12][this.detail]
    const across=skirt?[2,6,10][this.detail]:[4,6,12][this.detail]
    const offset=.0014*(slot+.5)/count
    const root=skirt ? .004+offset : center-span*scale+offset
    const start=this.node(point(0,root,0),11,.996)
    const reach=.379+.019*sin(3.2*a+.46)
    const sector=Math.PI/count
    for(let j=1;j<=along;j++){
      const t=j/along
      const width=Math.pow(sin(Math.PI*t),.45)
      const sides=j===along?0:across
      for(let i=0;i<=sides;i++){
        const u=sides?i*2/sides-1:0
        const q=u*(.78+.22*Math.abs(u))
        const ruffle=.53*sin(t*24+a+3.1*q)+.47*sin(17*t-4.3*q-a)
        const lip=q*q*width
        const vein=width*Math.exp(-58*q*q)
        const spread=q*sector*width*(.937+.04*ruffle)
        const yaw=a+spread+.019*sin(4*t+a)*width
        let radius:number,y:number
        if(skirt){
          radius=reach*(t+.109*sin(Math.PI*t))*(1+.054*ruffle*lip)
          y=root+(.063+.018*cos(2*a))*t*t+.009*width+.006*vein+lip*(.019+.009*ruffle)
        }else{
          // Vary the curl along the surface, keeping the underside
          // anchored below the next layer. Rim ripples stay shallow.
          const theta=arc*t+.055*lip*ruffle
          const size=scale*(1+.021*vein+.012*lip*ruffle)
          radius=.283*size*sin(theta)
          y=center-span*size*cos(theta)+offset
        }
        const k=this.node(point(cos(yaw)*radius,y,sin(yaw)*radius),11,.996-.966*Math.abs(q))
        if(!sides){
          for(let h=0;h<across;h++)this.panels.push(k,k-across-1+h,k-across+h)
        }else if(i){
          const prev=k-across-1
          if(j===1)this.panels.push(start,k,k-1)
          else this.panels.push(prev-1,prev,k,prev-1,k,k-1)
        }
      }
    }
  }
  finish(label:string){
    const g=new BufferGeometry()
    // Closed stems and fruit first, then one copy of each folded blade.
    g.setAttribute('position',new Float32BufferAttribute(this.p,3))
    g.setAttribute('uv',new Float32BufferAttribute(this.u,2))
    g.setIndex(this.faces.concat(this.panels))
    g.computeVertexNormals()
    g.name=label
    return custom(g,leaves)
  }
}
