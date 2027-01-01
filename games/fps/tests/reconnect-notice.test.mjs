import assert from 'node:assert/strict'
import {statusLine} from '../dist/ui.js?v=2.22.64'

const pending=new Map()
let now=0
const clock={
 setTimeout(fn,duration){pending.set(fn,now+duration);return fn},
 clearTimeout(fn){pending.delete(fn)}
}
function advance(ms){
 now+=ms
 for(const [fn,due] of pending)if(due<=now){pending.delete(fn);fn()}
}
const host={
 hidden:true,children:[],
 set textContent(text){this.replaceChildren(text)},
 replaceChildren(...items){this.children=items}
}
const {note,offer,dismiss}=statusLine(host,clock)
const retry={title:'重新连接'}
const message='战场连接中断'
note('声音已开启')
offer(message,retry)
assert.equal(pending.size,0)
advance(60000)
assert.deepEqual(host.children,[message,retry])
assert.equal(host.hidden,false)
note('声音已关闭')
assert.deepEqual(host.children,['声音已关闭'])
advance(2000)
assert.equal(host.hidden,false)
advance(100)
assert.equal(host.children[1],retry)
assert.equal(host.hidden,false)
note('即将进入武器库',850)
dismiss()
assert.equal(pending.size,0)
advance(30000)
assert.equal(host.hidden,true)
assert.deepEqual(host.children,[])
note('第一回合',2300)
advance(2000)
note('激光已开启',850)
advance(849)
assert.equal(host.hidden,false)
assert.deepEqual(host.children,['激光已开启'])
advance(1)
assert.equal(host.hidden,true)
assert.equal(pending.size,0)
offer(message,retry)
dismiss()
assert.equal(host.hidden,true)
assert.deepEqual(host.children,[])
