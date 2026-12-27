/** A touch following a drag may have no compatibility click. A native
 * button still supports keyboard activation, accessibility tools, pen and
 * mouse. For one finger, consume the touch pair and commit on release in
 * the original button. Sliding off the button or cancelling never fires. */
export function villaTap(button:HTMLButtonElement,activate:()=>void,scrollable=false){
  let finger:number|null=null,origin:Touch|undefined;
  button.addEventListener('click',()=>{if(!button.disabled)activate();});
  button.addEventListener('touchstart',e=>{
    if(!e.cancelable||button.disabled)return;
    // In a tray, let the browser start a pan. Suppress just the synthetic
    // click on release. A drag across a large swatch is never a selection.
    if(!scrollable)e.preventDefault();
    origin=e.touches.length===1?e.touches[0]:undefined;
    finger=origin?.identifier??null;
  },{passive:false});
  button.addEventListener('touchcancel',()=>{finger=null;});
  button.addEventListener('touchend',e=>{
    const id=finger;finger=null;
    if(id===null)return;
    if(e.cancelable)e.preventDefault();
    if(button.disabled||e.touches.length)return;
    const t=Array.from(e.changedTouches).find(p=>p.identifier===id);
    if(!t||scrollable&&origin&&Math.hypot(t.clientX-origin.clientX,t.clientY-origin.clientY)>10)return;
    const hit=button.ownerDocument.elementFromPoint(t.clientX,t.clientY);
    if(hit&&button.contains(hit))activate();
  },{passive:false});
}
