"""Compare the moving water mesh and filtered normal to the boat waterline."""
import json
from pathlib import Path
import subprocess

import moderngl as gl
import numpy as np


# Use the real grid attributes as input. Pair grid vertices on either side
# of a recentering step so every pair represents the same world position.
fixture = r"""
import { waterGrid, sea } from './src/water.ts'
import { waterLine, spectrumShader } from './src/waterSpectrum.ts'
import { waterVert, waterFrag } from './src/shaders.ts'
const times=[0,15,47.125,287.32,560,1801,3600]
for(let i=0;i<=60;i++)times.push(97.57+i/60)
const mesh=waterGrid().attributes.position
const row=Math.sqrt(mesh.count),mid=(row-1)/2
const cell=.375,epsilon=.00025
const groups=[]
for(const [ix,iz,axis] of [[244,602,0],[-436,-97,1],[880,-1253,0],[-579,94,1]]){
  const eye=[ix*cell,1.38,iz*cell]
  eye[2*axis]+=.5*cell
  const samples=[[],[]]
  const span=[]
  for(let j=-70;j<=70;j+=10)for(let i=-70;i<=70;i+=10){
    for(const side of [0,1]){
      const index=(mid+j-axis*side)*row+mid+i-(1-axis)*side
      samples[side].push(mesh.getX(index),mesh.getY(index),mesh.getZ(index))
    }
    span.push([(ix+i)*cell,(iz+j)*cell])
  }
  const expected=times.map(t=>span.map(([x,z])=>{
    const q=.001
    const dx=(waterLine(t,x+q,z)-waterLine(t,x-q,z))/(2*q)
    const dz=(waterLine(t,x,z+q)-waterLine(t,x,z-q))/(2*q)
    return [x,waterLine(t,x,z)-.02,z,dx,dz]
  }))
  groups.push({eye,axis,samples,expected})
}
if(!waterFrag.includes(spectrumShader))throw Error('missing production wave normals')
console.log(JSON.stringify({groups,times,epsilon,sea,waterVert,spectrumShader}))
"""
data = json.loads(subprocess.check_output(
    ['node', '--experimental-transform-types', '--input-type=module', '-e', fixture],
    cwd=Path(__file__).resolve().parents[1]))
code = """#version 330
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
uniform vec3 cameraPosition;
in vec3 position;
out vec2 filtered;
out vec2 distant;
out vec2 closeUp;
""" + data['waterVert'].replace('varying vec3 P;', 'out vec3 P;').replace(
    'void main(){', data['spectrumShader'] + '\nvoid main(){').replace(
    'gl_Position=', '''
 filtered=waveGradient(P.xz,.01,0.);
 distant=waveGradient(P.xz,2.,1.);
 closeUp=waveGradient(P.xz,.01,1.);
 gl_Position=''')
context = gl.create_standalone_context(backend='egl')
context.simple_framebuffer((1,1)).use()
programme = context.program(vertex_shader=code, varyings=['P','filtered','distant','closeUp'])
for matrix in ['projectionMatrix','viewMatrix','modelMatrix']:
    mat = np.identity(4,dtype='f4')
    if matrix == 'modelMatrix':
        mat[3,1] = data['sea']
    if matrix in programme:
        programme[matrix].write(mat.tobytes())
height = gradient = difference = detail = step = 0.
count = 0
for group in data['groups']:
    eye = group['eye']
    n = len(group['samples'][0])//3
    buf = context.buffer(reserve=n*9*4)
    readings = []
    for side, samples in enumerate(group['samples']):
        positions = context.buffer(np.asarray(samples, dtype='f4').tobytes())
        vao = context.vertex_array(programme, [(positions,'3f','position')])
        position = eye.copy()
        position[2*group['axis']] += (2*side-1)*data['epsilon']
        programme['cameraPosition'].value = position
        frames = []
        for t in data['times']:
            programme['time'].value = t
            vao.transform(buf, mode=gl.POINTS, vertices=n)
            frames.append(np.frombuffer(buf.read(),dtype='f4').reshape(n,9))
        readings.append(np.stack(frames))
        vao.release()
        positions.release()
    buf.release()
    actual = np.stack(readings)
    count += 2*n*len(data['times'])
    expected = np.asarray(group['expected'])
    assert np.isfinite(actual).all()
    assert np.max(np.abs(actual[:,:,:,[0,2]]-expected[:,:,[0,2]])) == 0
    difference = max(difference, float(np.abs(actual[0]-actual[1]).max()))
    height = max(height, float(np.abs(actual[:,:,:,1]-expected[:,:,1]).max()))
    gradient = max(gradient, float(np.abs(actual[:,:,:,3:5]-expected[:,:,3:5]).max()))
    assert np.max(np.abs(actual[:,:,:,3:5]-actual[:,:,:,5:7])) < 1e-7
    detail = max(detail, float(np.abs(actual[:,:,:,3:5]-actual[:,:,:,7:9]).max()))
    step = max(step, float(np.max(np.abs(np.diff(actual[:,-61:,:,1],axis=1)))))
print('Wave samples',count,'height',height,'pitch',gradient,'recenter',difference,
      'fine ripples',detail,'60Hz step',step)
assert count == 122400
assert height < .00005 and gradient < .00002 and difference < 1e-7
assert detail > .05 and .0005 < step < .0015
print('PASS rendered swell, CPU draft, filtered normal and recentered sea grid')
