/** A touch following a drag may have no compatibility click. A native
 * button still supports keyboard activation, accessibility tools, pen and
 * mouse. For one finger, consume the touch pair and commit on release in
 * the original button. Sliding off the button or cancelling never fires. */
export function villaTap(button:HTMLButtonElement,activate:()=>void){
  let finger:number|null=null;
  button.addEventListener('click',()=>{if(!button.disabled)activate();});
  button.addEventListener('touchstart',e=>{
    if(!e.cancelable||button.disabled)return;
    e.preventDefault();
    finger=e.touches.length===1?e.touches[0].identifier:null;
  },{passive:false});
  button.addEventListener('touchcancel',()=>{finger=null;});
  button.addEventListener('touchend',e=>{
    const id=finger;finger=null;
    if(id===null)return;
    if(e.cancelable)e.preventDefault();
    if(button.disabled||e.touches.length)return;
    const t=Array.from(e.changedTouches).find(p=>p.identifier===id);
    if(!t)return;
    const hit=button.ownerDocument.elementFromPoint(t.clientX,t.clientY);
    if(hit&&button.contains(hit))activate();
  },{passive:false});
}
