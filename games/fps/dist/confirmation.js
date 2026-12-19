import {clamp,kits} from './world.js?v=2.9.1'
export const sourceName=id=>kits[id]?.name??(id==='frag'?'手雷':id==='rpg'?'RPG-7':'')
export const confirmationDuration=.64
const ease=x=>x*x*(3-2*x)

export function contact(c,x,y,u,head){
 if(u<0||u>=1)return
 c.save();c.translate(x,y);c.rotate(Math.PI*.25)
 c.globalAlpha*=clamp((1-u)*1.75)
 c.fillStyle=head?'#fff1d3':'#fcfefa'
 c.shadowColor='#091118';c.shadowBlur=2.3;c.shadowOffsetY=.8
 const a=7+2*ease(u)
 c.beginPath()
 for(let i=0;i<4;i++){
  c.moveTo(a,-1.24);c.lineTo(a+7.5,-.6);c.lineTo(a+7.5,.6);c.lineTo(a,1.24);c.closePath()
  c.rotate(Math.PI/2)
 }
 c.fill();c.restore()
}

// A closing bracket on the axis, followed by one unambiguous seal below
// the target. No names, counters or text. No marker lingers at rest.
export class Confirmation{
 constructor(){this.reset()}
 reset(){this.killAt=-10;this.head=false}
 register(t,e){if(e.v){this.killAt=t;this.head=!!e.head}}
 live(t){return t>=this.killAt&&t-this.killAt<confirmationDuration}
 draw(c,x,y,t){
  if(!this.live(t))return
  const age=t-this.killAt,k=ease(clamp(age/.136)),fade=1-ease(clamp((age-.36)/.28))
  const ink='#221b18',gold=this.head?'#ffe295':'#ffce88'
  c.save();c.translate(x,y)
  if(age<.26){
   c.save();c.globalAlpha*=1-ease(clamp((age-.127)/.133))
   c.shadowColor='#210d0c';c.shadowBlur=3.5;c.fillStyle=this.head?'#ffca61':'#ff7854'
   const a=23-10*k,b=7+3*k
   c.beginPath()
   for(let j=0;j<4;j++){
    c.moveTo(a-b,-b);c.lineTo(a+3.7,0);c.lineTo(a-b,b);c.lineTo(a,0);c.closePath();c.rotate(Math.PI/2)
   }
   c.fill();c.restore()
  }
  c.globalAlpha*=fade
  c.translate(0,46+6*k);const s=1.21-.21*k;c.scale(s,s)
  c.shadowColor='#0a0c10';c.shadowBlur=4;c.shadowOffsetY=1.5
  c.fillStyle=ink;c.beginPath();c.arc(0,0,12.4,0,Math.PI*2);c.fill()
  c.shadowBlur=0;c.shadowOffsetY=0
  c.strokeStyle=gold;c.lineWidth=1.3
  c.beginPath()
  for(let j=0;j<4;j++){
   c.moveTo(-9,-8);c.lineTo(0,-17);c.lineTo(9,-8);c.rotate(Math.PI/2)
  }
  c.stroke()
  const metal=c.createLinearGradient(0,-10,0,10)
  metal.addColorStop(0,'#fffef0');metal.addColorStop(.58,this.head?'#ffdd7e':'#fff1d8');metal.addColorStop(1,gold)
  c.fillStyle=metal;c.beginPath()
  c.moveTo(-8,-1);c.bezierCurveTo(-10,-12,10,-12,8,-1)
  c.lineTo(7,4);c.lineTo(4.5,5);c.lineTo(3.8,9);c.lineTo(-3.8,9);c.lineTo(-4.5,5);c.lineTo(-7,4);c.closePath()
  for(const sign of [-1,1]){
   c.moveTo(sign*6.5,-1.8);c.lineTo(sign*1.3,.1);c.quadraticCurveTo(sign*2,5.4,sign*6,2);c.closePath()
   c.rect(sign*1.45-.41,6.1,.82,3)
  }
  c.moveTo(0,2.2);c.lineTo(1.4,5);c.lineTo(-1.4,5);c.closePath();c.fill('evenodd')
  if(age<.24){
   c.globalAlpha*=1-age/.24;c.fillStyle='#fff6de';c.shadowBlur=5;c.shadowColor=gold
   for(const i of [-1,1]){
    c.beginPath();c.moveTo(i*13,-1.2);c.lineTo(i*(34-11*k),0);c.lineTo(i*13,1.2);c.fill()
   }
  }
  c.restore()
 }
}
