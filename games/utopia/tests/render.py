# Rasterize the game's meshes with its own shaders in a surfaceless OpenGL context.
# Includes the reflection camera, moving surface, real shoreline lookup and boat tracks. No HUD.
import base64,json,moderngl as gl,numpy as np,sys
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
ctx=gl.create_standalone_context(backend='egl')
def run(name):
 d=json.load(open('shots/'+name+'.json'))
 W,H=d['width'],d['height']
 vert='#version 330\nin vec3 position, normal;in vec2 uv;in mat4 instanceMatrix;uniform mat4 projectionMatrix,modelMatrix,viewMatrix;uniform vec3 cameraPosition;\n'
 frag='#version 330\nuniform vec3 cameraPosition;out vec4 color;\n'
 f32=lambda a:np.array(a,'f4').tobytes()
 def prog(v,f):
  v=v.replace('attribute','in').replace('varying','out')
  f=f.replace('varying','in').replace('texture2D','texture').replace('gl_FragColor','color').replace('highp ','')
  return ctx.program(vertex_shader=vert+v,fragment_shader=frag+f)
 sh=d['shaders']
 diving=d.get('diving',False)
 mat=prog(sh['reefVert'],sh['reefFrag']) if diving else prog(sh['vert'],sh['frag'])
 # As in the WebGL display, a folded leaf uses its own fragment path.
 surfaces=[mat]
 if any(m.get('leaf') for m in d['meshes']):
  surfaces.append(prog(sh['vert'],'#define UTOPIA_CROPS 1\n'+sh['frag']))
 shadow=prog('uniform mat4 lightPV; void main(){gl_Position=lightPV*instanceMatrix*vec4(position,1.);}', 'void main(){color=vec4(1.);}')
 back=prog('out vec3 ray;uniform mat4 inv;void main(){gl_Position=vec4(position,1.);ray=(inv*vec4(position.xy,1.,1.)).xyz;}',sh['reefSkyFrag' if diving else 'skyFrag'])
 water=prog(sh['waterVert'],sh['waterFrag'])
 post=prog(sh['passVert'],sh['postFrag'])
 blur=prog(sh['passVert'],sh['blurFrag'])
 vis=ctx.texture((W,H),4)
 output=ctx.simple_framebuffer((W,H),4)
 zbuf=ctx.depth_texture((W,H));zbuf.compare_func=''
 target=ctx.framebuffer([vis],zbuf)
 glow=ctx.texture((W//4,H//4),4);glf=ctx.framebuffer([glow])
 dep=ctx.depth_texture((3072,3072));dep.compare_func='<=';dep.repeat_x=dep.repeat_y=False
 dep.filter=(gl.LINEAR,gl.LINEAR)
 lf=ctx.framebuffer(depth_attachment=dep)
 from sign_atlas import atlas as sheet
 tex=sheet(d['labels'])
 signs=ctx.texture(tex.size,1,tex.transpose(Image.Transpose.FLIP_TOP_BOTTOM).tobytes());signs.swizzle='RRRR';signs.build_mipmaps()
 noise=ctx.texture((256,256),1,np.random.default_rng(3201).integers(256,size=65536,dtype='u1').tobytes());noise.build_mipmaps()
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
 rock=Image.open(Path(__file__).resolve().parents[1]/'src'/'limestone.png')
 stone=ctx.texture(rock.size,3,rock.tobytes(),alignment=1)
 stone.build_mipmaps()
 stone.use(13)
 earth=Image.open(Path(__file__).resolve().parents[1]/'src'/'brick.png')
 brick=ctx.texture(earth.size,3,earth.tobytes(),alignment=1)
 brick.build_mipmaps()
 brick.use(14)
 rockbed=Image.open(Path(__file__).resolve().parents[1]/'src'/'asphalt.png')
 asphalt=ctx.texture(rockbed.size,3,rockbed.tobytes(),alignment=1)
 asphalt.build_mipmaps()
 asphalt.use(15)
 turf=Image.open(Path(__file__).resolve().parents[1]/'src'/'sward.png')
 sward=ctx.texture(turf.size,3,turf.tobytes(),alignment=1)
 sward.build_mipmaps()
 sward.use(5)
 ore=Image.open(Path(__file__).resolve().parents[1]/'src'/'gneiss.png')
 gneiss=ctx.texture(ore.size,3,ore.tobytes(),alignment=1)
 gneiss.build_mipmaps()
 gneiss.use(3)
 grainbed=Image.open(Path(__file__).resolve().parents[1]/'src'/'backwash.png')
 sand=ctx.texture(grainbed.size,3,grainbed.tobytes(),alignment=1)
 sand.build_mipmaps()
 sand.use(4)
 clay=Image.open(Path(__file__).resolve().parents[1]/'src'/'kilnSurface.png')
 kiln=ctx.texture(clay.size,3,clay.tobytes(),alignment=1)
 kiln.build_mipmaps()
 kiln.use(11)
 elev=np.sin((d['hour']-6)*np.pi/12)
 day=np.clip((elev+.16)/.38,0.,1.)
 day=day*day*(3.-2.*day)
 rain=d['rain']
 dusk=np.exp(-((elev-.05)/.28)**2)*(1.-.83*rain)
 rgb=lambda c:np.array([(c>>16)&255,(c>>8)&255,c&255])/255.
 mix=lambda a,b,t:a+(b-a)*t
 haze=mix(mix(mix(rgb(0x395584),rgb(0xd9eff4),day),rgb(0xffb172),dusk*.86),rgb(0xb5cbd5 if day>.5 else 0x33476a),rain*.76)
 sky=mix(mix(mix(rgb(0x0e193d),rgb(0x59b3e8),day),rgb(0x766caa),dusk*.56),haze,rain*.65)
 coast=ctx.texture((2048,2048),4,Path('shots/coast.raw').read_bytes() if name!='catalog' else None)
 coast.repeat_x=coast.repeat_y=False
 coast.build_mipmaps()
 coast.filter=(gl.LINEAR_MIPMAP_LINEAR,gl.LINEAR)
 mirror=ctx.texture((int(W*.875),int(H*.875)),4)
 mirror.repeat_x=mirror.repeat_y=False
 mirror.filter=(gl.LINEAR,gl.LINEAR)
 mz=ctx.depth_texture(mirror.size);mz.compare_func=''
 mz.filter=(gl.NEAREST,gl.NEAREST)
 mb=ctx.framebuffer([mirror],mz)
 bent=ctx.texture((2048,2048),4)
 bd=ctx.depth_texture(bent.size);bd.compare_func=''
 bd.filter=(gl.NEAREST,gl.NEAREST)
 bb=ctx.framebuffer([bent],bd)
 inv=np.array(d['m']).reshape(4,4).T;inv[:3,3]=0
 inv=np.linalg.inv(np.array(d['proj']).reshape(4,4).T@inv).T
 I=np.eye(4)
 uniforms={'projectionMatrix':d['proj'],'viewMatrix':d['m'],'cameraPosition':d['eye'],'modelMatrix':I,'mirrorPV':I,'inv':inv,'day':day,'hour':float(d['hour']),'dusk':0.,'rain':0.,'wet':0.,'sun':d['sun'],'time':0.,'haze':[.85,.935,.956] if day else [.223,.33,.51],'topSky':[.35,.7,.91] if day else [.055,.098,.24],'lightPV':d['pv'],'px':1./3072,'terrace':2. if d['inside'] else 0.,'subject':[0,0,0,0],'grain':0,'signs':1,'depthMap':2,'reflection':0,'refl':0.,'level':2.,'dof':1.,'street':float(d['fp']),'focus':float(d['focus']),'vista':float(d['focus']),'pixel':[1./W,1./H],'src':3,'zbuf':4,'blurred':5}
 uniforms.update(nearClip=d.get('nearClip',.16),jets=d.get('jets',[0.]*8),mirrorPV=d['mirrorPV'],coast=6,traffic=d['traffic'],reflection=7,refl=1.,capture=0.,time=d['t'],rain=rain,wet=rain,dusk=dusk,topSky=sky,haze=haze)
 # Catalog cells have no active room and no perspective wet road.
 uniforms.update(petPatch=d['petPatch'],roomWindow=d.get('roomWindow',[0]*4),roomSun=d.get('roomSun',[0]*4),roomFrame=d.get('roomFrame',[0,0,1,0]), roomExtent=d.get('roomExtent',[0]*4),
                 roomBulbs=d.get('roomBulbs',[0]*24), wetUp=d.get('wetUp',[0,1,0]),
                 wetLens=d.get('wetLens',[0,0]), terrace=d.get('terrace',uniforms['terrace']))
 uniforms.update(contactDepth=10,contactPV=d.get('contactPV',I),contactParams=d.get('contactParams',[0]*4))
 uniforms['maple']=8
 uniforms['mapleSurface']=9
 uniforms['kilnSurface']=11
 uniforms['loomSurface']=12
 uniforms.update(mirrorStep=[0.]*4,mirrorDepth=8,mirrorClip=d.get('mirrorClip',[.16,2100.]),bedColour=9,bedDepth=10,
   field=d.get('field',[0.]*4),bedParams=d.get('bedParams',[0.]*4))
 uniforms['limestone']=13
 uniforms['brick']=14
 uniforms['asphalt']=15
 uniforms['sward']=5
 uniforms['gneiss']=3
 uniforms['backwash']=4
 uniforms['sandEye']=d['eye']
 # A still has no previous frame. Limb and tail silhouettes in the
 # dynamic atlas use the same vertex deformation as the colour image.
 uniforms.update(priorFrame=0,waterline=[0,0])
 swim=None
 if diving:
  swim=prog(sh['reefVert'],sh['reefDepth'])
  swim['viewMatrix'].write(f32(np.eye(4)))
  swim['projectionMatrix'].write(f32(uniforms['contactPV']))
  if 'time' in swim:swim['time'].value=uniforms['time']
 for pr in [shadow,*surfaces,back,water,post,blur]:
  for key,val in uniforms.items():
   if key not in pr:continue
   if isinstance(val,(np.ndarray,list)):pr[key].write(f32(val))
   else:pr[key].value=val
  for key in pr:
   if isinstance(pr[key],gl.Uniform) and key not in uniforms:raise KeyError('Missing shader uniform '+key)
 noise.use(0);signs.use(1)
 # A string carries a little-endian float buffer. Keep the decimal input
 # readable for direct comparisons with earlier offscreen captures.
 def attribute(v):
  return np.frombuffer(base64.b64decode(v,validate=True),dtype='<f4') if isinstance(v,str) else v
 data={key:[ctx.buffer(f32(attribute(b))) for b in entry] for key,entry in d['geo'].items()}
 for m in d['meshes']:
  for key in ('mat','col','fx'):m[key]=attribute(m[key])
  count=len(m['mat'])//16
  if (len(m['mat']),len(m['col']),len(m['fx']))!=(16*count,3*count,4*count):raise ValueError('Bad instance count')
 # Both colour and depth see a folded crop leaf from either side.
 class Leaf:
  def __init__(self,array):
   self.array=array
  def render(self,instances):
   ctx.disable(gl.CULL_FACE)
   try:self.array.render(instances=instances)
   finally:ctx.enable(gl.CULL_FACE)
 packets=[]
 for m in d['meshes']:
  p,n,uv=data[m['kind']]
  attrs=[(p,'3f','position'),(ctx.buffer(f32(m['mat'])),'16f/i','instanceMatrix')]
  solid=ctx.vertex_array(shadow,attrs)
  attrs.extend([(n,'3f','normal'),(uv,'2f','uv'),(ctx.buffer(f32(m['col'])),'3f/i','tint'),(ctx.buffer(f32(m['fx'])),'4f/i','fx')])
  if swim is not None and not m['static']:
   solid.release()
   solid=ctx.vertex_array(swim,[block for block in attrs if block[2] in swim])
  visible=ctx.vertex_array(surfaces[1] if m.get('leaf') else mat,attrs)
  if m.get('leaf'):
   solid,visible=Leaf(solid),Leaf(visible)
  packets.append((solid,visible,len(m['mat'])//16,m['show'],m['static']))
 lf.use();lf.clear();ctx.enable(gl.DEPTH_TEST|gl.CULL_FACE)
 for va,_,cnt,_,stat in packets:
  if stat:va.render(instances=cnt)
 # Use the same split depth tiles and projection as the game.
 params=uniforms['contactParams']
 tile=round(1/params[0]) if params[3] else 1
 local=ctx.depth_texture((tile*2,tile))
 local.compare_func=''
 local.filter=(gl.NEAREST,gl.NEAREST)
 local.repeat_x=local.repeat_y=False
 atlas=ctx.framebuffer(depth_attachment=local)
 atlas.use()
 atlas.clear()
 if params[3]:
  shadow['lightPV'].write(f32(uniforms['contactPV']))
  for layer in [0,1]:
   if layer==0 and d.get('enclosed'):continue
   atlas.viewport=(layer*tile,0,tile,tile)
   for va,_,cnt,_,stat in packets:
    if stat==(layer==0):va.render(instances=cnt)
 local.use(10)
 dep.use(2);coast.use(6)
 if name=='catalog':
  target.use()
  target.clear(0,0,0,0)
  for _,va,cnt,show,_ in packets:
   if show:va.render(instances=cnt)
  image=Image.frombytes('RGBA',(W,H),target.read(components=4,alignment=1)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
  image.resize((1344,1536),Image.Resampling.LANCZOS).save('shots/catalog.webp',quality=93,method=6)
  image.thumbnail((700,700))
  image.save('shots/check.png')
  return
 xy=np.array([[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]],'f4')
 q=ctx.buffer(f32(np.c_[xy,np.zeros(6)]));uv=ctx.buffer(f32(xy*.5+.5))
 def horizon(view):
  m=np.array(view).reshape(4,4).T
  m[:3,3]=0
  inv=np.linalg.inv(np.array(d['proj']).reshape(4,4).T@m).T
  back['inv'].write(f32(inv))
  ctx.disable(gl.DEPTH_TEST)
  ctx.vertex_array(back,[(q,'3f','position')]).render()
  ctx.enable(gl.DEPTH_TEST)
 if not diving:
  mb.use();mb.clear()
  horizon(d['reflectionView'])
  for surface in surfaces:
   surface['viewMatrix'].write(f32(d['reflectionView']))
   surface['cameraPosition'].write(f32(d['reflectionEye']))
   surface['capture'].value=1.
  for m,(_,va,cnt,show,_) in zip(d['meshes'],packets):
   if m['reflect']:va.render(instances=cnt)
  for surface in surfaces:
   surface['capture'].value=0.
   surface['viewMatrix'].write(f32(d['m']))
   surface['cameraPosition'].write(f32(d['eye']))
  if d.get('bedParams',[0.]*4)[3]>0:
   bb.use();bb.clear()
   for surface in surfaces:
    surface['capture'].value=-1.
    surface['viewMatrix'].write(f32(d['bedView']))
    surface['projectionMatrix'].write(f32(d['bedProj']))
    surface['cameraPosition'].write(f32(d['bedEye']))
   for m,(_,va,cnt,show,_) in zip(d['meshes'],packets,strict=True):
    if m['below']:va.render(instances=cnt)
   for surface in surfaces:
    surface['capture'].value=0.
    surface['viewMatrix'].write(f32(d['m']))
    surface['projectionMatrix'].write(f32(d['proj']))
    surface['cameraPosition'].write(f32(d['eye']))
 mirror.use(7);mz.use(8);bent.use(9);bd.use(10)
 target.use();target.clear()
 horizon(d['m'])
 if not diving:
  water['modelMatrix'].write(f32([1,0,0,0,0,1,0,0,0,0,1,0,0,-.87,0,1]))
  p=ctx.buffer(Path('shots/water.raw').read_bytes())
  ctx.vertex_array(water,[(p,'3f','position')]).render()
 maple.use(8);coat.use(9);local.use(10)
 for _,va,cnt,show,_ in packets:
  if show:va.render(instances=cnt)
 ctx.disable(gl.DEPTH_TEST|gl.CULL_FACE)
 vis.use(3);zbuf.use(4)
 glf.use();ctx.vertex_array(blur,[(q,'3f','position'),(uv,'2f','uv')]).render()
 glow.use(5);output.use()
 ctx.vertex_array(post,[(q,'3f','position'),(uv,'2f','uv')]).render()
 img=Image.frombytes('RGB',(W,H),output.read(components=3)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
 img.save('shots/'+name+'.jpg',quality=93)
 print(name,flush=True)
for f in sys.argv[1:]:run(f)
