import {clamp,kits} from './world.js?v=2.7.0'

export const sourceName=id=>kits[id]?.name??(id==='frag'?'手雷':id==='drum'?'油桶':'')
export const confirmationDuration=5
const font='Barlow,Arial,"Microsoft YaHei","Noto Sans CJK SC",sans-serif'
const ease=x=>x*x*(3-2*x)

// A brief, open-centred hit indication. Leave the target and post clear.
export function contact(c,x,y,u,head,kill=false){
 if(u<0||u>=1)return
 c.save();c.translate(x,y);c.rotate(Math.PI*.25)
 if(kill)c.scale(1.17,1.17)
 c.globalAlpha*=clamp((1-u)*1.6)*(kill?.94:.8)
 c.fillStyle=head?'#f4dcad':'#f2f3ee'
 c.shadowColor='#091118be';c.shadowBlur=2;c.shadowOffsetY=.6
 const a=kill?8:7,b=a+(kill?7:5),half=kill?1.1:.9
 c.beginPath()
 for(let i=0;i<4;i++){
  c.moveTo(a,-half);c.lineTo(b,-.38);c.lineTo(b,.38);c.lineTo(a,half);c.closePath()
  c.rotate(Math.PI/2)
 }
 c.fill();c.restore()
}

export class Confirmation{
 constructor(){this.reset()}
 reset(){this.at=this.killAt=-10;this.count=this.total=0;this.head=false;this.recent=[]}
 live(t){return this.count>0&&t>=this.at&&t-this.at<confirmationDuration-1e-7}
 register(t,e){
  if(!(e.points>0))return
  if(!this.live(t))this.reset()
  this.at=t;this.count++;this.total+=e.points
  if(e.v){
   this.killAt=t;this.head=e.head
   this.recent.unshift({head:e.head,points:e.points,source:e.source})
   this.recent.length=Math.min(5,this.recent.length)
  }
 }
 draw(c,x,y,t,compact=false,offset=94){
  if(!this.live(t)){this.reset();return}
  const age=t-this.at
  contact(c,x,y,(t-this.killAt)/.15,this.head,true)
  const settle=ease(clamp(age/.155)),label='+'+this.total
  c.save();c.translate(x,y+offset+3*(1-settle))
  c.globalAlpha*=(this.count===1?ease(clamp(age/.065)):1)*(.75+.25*(1-ease(clamp((age-.53)/.41))))*ease(clamp((confirmationDuration-age)/.48))
  c.font='600 '+(compact?19:23)+'px '+font
  c.textBaseline='middle';c.textAlign='center'
  c.shadowColor='#031018';c.shadowOffsetY=1;c.shadowBlur=3
  c.lineWidth=2;c.lineJoin='round';c.strokeStyle='#101b2459'
  c.strokeText(label,0,0);c.fillStyle=age<.18?'#ffedc7':'#f4f3ed';c.fillText(label,0,0)
  c.restore()
 }
}
