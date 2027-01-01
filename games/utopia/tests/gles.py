"""Compile and link the GLSL ES 3 shader pairs in Mesa. Does not require a browser."""
import ctypes as c
import json
import os
import subprocess
from pathlib import Path

os.environ.setdefault("EGL_PLATFORM","surfaceless")
EGL=c.CDLL("libEGL.so.1")
try:
    GL=c.CDLL("libGLESv2.so.2")
except OSError:
    # Some Mesa/GLVND installations expose the same entry points via libGL.
    # EGL still creates an ES 3 context and we compile the same ES 3.00 sources.
    GL=c.CDLL("libGL.so.1")
P,I,S,U=c.c_void_p,c.c_int,c.c_char_p,c.c_uint
def fn(lib,name,result,*args):
    f=getattr(lib,name)
    f.restype=result
    f.argtypes=args
    return f

def ints(*a):
    return (I*len(a))(*a)

dpy=fn(EGL,"eglGetDisplay",P,P)(None)
assert fn(EGL,"eglInitialize",I,P,P,P)(dpy,None,None)
assert fn(EGL,"eglBindAPI",I,U)(0x30A0)
cfg=P()
n=I()
assert fn(EGL,"eglChooseConfig",I,P,P,P,I,P)(
    dpy,ints(0x3033,1,0x3040,0x40,0x3038),c.byref(cfg),1,c.byref(n)) and n.value
ctx=fn(EGL,"eglCreateContext",P,P,P,P,P)(dpy,cfg,None,ints(0x3098,3,0x3038))
assert ctx and fn(EGL,"eglMakeCurrent",I,P,P,P,P)(dpy,None,None,ctx)
print(fn(GL,"glGetString",S,U)(0x1F02).decode())
sources=json.loads(subprocess.check_output(
    ["node","--experimental-transform-types","--input-type=module","-e","import { boughVert, boughFrag, fieldVert } from './src/treeShade.ts';import * as sh from './src/shaders.ts';import * as rooms from './src/sectionShaders.ts';import { paneVert, paneFrag } from './src/transitGlass.ts';import { steamVert, steamFrag } from './src/cafeSteam.ts';console.log(JSON.stringify({...sh,...rooms,boughVert,boughFrag,fieldVert,paneVert,paneFrag,steamVert,steamFrag}))"],
    cwd=Path(__file__).resolve().parents[1]))
precision="""#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec3 cameraPosition;
uniform mat4 viewMatrix;
#define texture2D texture
"""
vert=precision+"""#define attribute in
#define varying out
uniform mat4 projectionMatrix, modelMatrix;
in vec3 position, normal;
in vec2 uv;
in mat4 instanceMatrix;
"""
frag=precision+"""#define varying in
layout(location=0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
"""

def verify(name,kind,obj,query):
    ok=I()
    fn(GL,"glGet"+kind+"iv",None,U,U,P)(obj,query,c.byref(ok))
    if not ok.value:
        log=c.create_string_buffer(8192)
        fn(GL,"glGet"+kind+"InfoLog",None,U,I,P,P)(obj,len(log),None,log)
        raise RuntimeError(name+" "+log.value.decode())

sources["cropFrag"]="#define UTOPIA_CROPS 1\n"+sources["frag"]
for v,f in (("boughVert","boughFrag"),("fieldVert","boughFrag"),("vert","cropFrag"),("paneVert","paneFrag"),("steamVert","steamFrag"),("vert","frag"),("reefVert","reefFrag"),("reefVert","reefDepth"),("skyVert","skyFrag"),("skyVert","reefSkyFrag"),("waterVert","waterFrag"),
            ("passVert","blurFrag"),("passVert","postFrag"),("roomVert","roomFrag"),("roomScreen","roomPost")):
    prog=fn(GL,"glCreateProgram",U)()
    for stage,k,prefix in ((0x8B31,v,vert),(0x8B30,f,frag)):
        sh=fn(GL,"glCreateShader",U,U)(stage)
        code=S((prefix+sources[k]).encode())
        fn(GL,"glShaderSource",None,U,I,P,P)(sh,1,c.byref(code),None)
        fn(GL,"glCompileShader",None,U)(sh)
        verify(k,"Shader",sh,0x8B81)
        fn(GL,"glAttachShader",None,U,U)(prog,sh)
        fn(GL,"glDeleteShader",None,U)(sh)
    fn(GL,"glLinkProgram",None,U)(prog)
    verify(f,"Program",prog,0x8B82)
    fn(GL,"glDeleteProgram",None,U)(prog)
    print("PASS",v,f)
fn(EGL,"eglMakeCurrent",I,P,P,P,P)(dpy,None,None,None)
fn(EGL,"eglDestroyContext",I,P,P)(dpy,ctx)
fn(EGL,"eglTerminate",I,P)(dpy)

