# Render a production orthographic scene using a headless EGL context.
import base64,json,moderngl as gl,numpy as np,sys,gc
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
ctx=gl.create_standalone_context(backend='egl')
def render(name):
 d=json.load(open('shots/room-'+name+'.json'))
 W,H=d['width'],d['height']
 vert='#version 330\nin vec3 position, normal;in vec2 uv;in mat4 instanceMatrix;uniform mat4 projectionMatrix,modelMatrix,viewMatrix;\n'
 frag='#version 330\nuniform mat4 viewMatrix;out vec4 color;\n'
 f32=lambda a:np.array(a,'f4').tobytes()
 def prog(v,f):
  v=v.replace('attribute','in').replace('varying','out')
  f=f.replace('precision highp float;', '').replace('varying','in').replace('texture2D','texture').replace('gl_FragColor','color').replace('highp ','')
  return ctx.program(vertex_shader=vert+v,fragment_shader=frag+f)
 sh=d['shaders']
 mat=prog(sh['roomVert'],sh['roomFrag'])
 shadow=prog('uniform mat4 lightPV; void main(){gl_Position=lightPV*instanceMatrix*vec4(position,1.);}', 'void main(){color=vec4(1.);}')
 post=prog(sh['roomScreen'],sh['roomPost'])
 vis=ctx.texture((W,H),4)
 output=ctx.simple_framebuffer((W,H),4)
 zbuf=ctx.depth_texture((W,H));zbuf.compare_func=''
 target=ctx.framebuffer([vis],zbuf)
 resolution=round(1/d['pixelSize'])
 dep=ctx.depth_texture((resolution,resolution));dep.compare_func='<=';dep.repeat_x=dep.repeat_y=False
 dep.filter=(gl.LINEAR,gl.LINEAR)
 lf=ctx.framebuffer(depth_attachment=dep)
 tex=Image.new('L',(512,128*len(d['labels'])))
 draw=ImageDraw.Draw(tex)
 font=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',77,index=2)
 for i,label in enumerate(d['labels']):
  draw.text((256,i*128+62),label,255,font=font,anchor='mm',stroke_width=1)
 signs=ctx.texture(tex.size,1,tex.transpose(Image.Transpose.FLIP_TOP_BOTTOM).tobytes());signs.swizzle='RRRR';signs.build_mipmaps()
 board=json.loads((Path(__file__).resolve().parents[1]/'src'/'maple.json').read_text())
 maple=ctx.texture((board['size'],board['size']),1,base64.b64decode(board['red']))
 maple.build_mipmaps()
 maple.use(8)
 surface=Image.open(Path(__file__).resolve().parents[1]/'src'/'mapleSurface.png')
 coat=ctx.texture(surface.size,3,surface.tobytes(),alignment=1)
 coat.build_mipmaps()
 coat.use(9)
 linen=Image.open(Path(__file__).resolve().parents[1]/'src'/'loomSurface.png')
 yarn=ctx.texture(linen.size,3,linen.tobytes(),alignment=1)
 yarn.build_mipmaps()
 yarn.use(12)
 d.update({'maple':8,'mapleSurface':9,'loomSurface':12,'signs':1,'shade':2,'src':0,'zbuf':3})
 for pr in [shadow,mat,post]:
  for key in pr:
   if not isinstance(pr[key],gl.Uniform):continue
   if isinstance(d[key],list):pr[key].write(f32(d[key]))
   else:pr[key].value=d[key]
 signs.use(1)
 data={key:[ctx.buffer(f32(b)) for b in entry] for key,entry in d['geo'].items()}
 packets=[]
 for m in d['meshes']:
  p,n,uv=data[m['kind']]
  attrs=[(p,'3f','position'),(ctx.buffer(f32(m['mat'])),'16f/i','instanceMatrix')]
  solid=ctx.vertex_array(shadow,attrs)
  attrs.extend([(n,'3f','normal'),(uv,'2f','uv'),(ctx.buffer(f32(m['col'])),'3f/i','tint'),(ctx.buffer(f32(m['fx'])),'4f/i','fx')])
  packets.append((solid,ctx.vertex_array(mat,attrs),len(m['mat'])//16,m['shadow']))
 lf.use();lf.clear();ctx.enable(gl.DEPTH_TEST|gl.CULL_FACE)
 for va,_,cnt,stat in packets:
  if stat:va.render(instances=cnt)
 dep.use(2)
 target.use();target.clear(0,0,0,0)
 for _,va,cnt,_ in packets: va.render(instances=cnt)
 vis.use(0);zbuf.use(3)
 uv=ctx.buffer(f32([0,0,1,0,1,1,0,0,1,1,0,1]))
 pos=ctx.buffer(f32([-1,-1,0,1,-1,0,1,1,0,-1,-1,0,1,1,0,-1,1,0]))
 plane=ctx.vertex_array(post,[(pos,'3f','position'),(uv,'2f','uv')])
 ctx.disable(gl.DEPTH_TEST)
 output.use();output.clear();plane.render()
 frame=Image.frombytes('RGB',(W,H),output.read(components=3,alignment=1)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
 frame.save('shots/room-'+name+'.jpg',quality=96,subsampling=0)
 print(name,flush=True)
for name in sys.argv[1:]:
 render(name)
 gc.collect()
