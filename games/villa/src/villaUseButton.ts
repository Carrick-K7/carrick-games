export interface VillaUseButtonState {
  visible: boolean;
  x: number; y: number; radius: number;
  width: number; height: number;
  label: string;
  navigation?: { x:number; y:number; w:number; h:number; label:string; opensPanel:boolean };
}

/** Game-owned native actions above their painted controls. Use keeps its immediate
 * multi-touch semantics; the cabin button is an ordinary, single native activation. */
export function createVillaUseButton(canvas: HTMLCanvasElement, onUse: () => void, onNavigate?:()=>void) {
  const doc = canvas.ownerDocument, view = doc.defaultView;
  const button = doc.createElement('button');
  button.type = 'button'; button.hidden = true; button.setAttribute('data-villa-use', 'true');
  button.style.cssText = 'position:fixed;z-index:30;box-sizing:border-box;border:0;border-radius:50%;padding:0;margin:0;background:transparent;color:transparent;appearance:none;-webkit-appearance:none;touch-action:none;cursor:pointer;outline-offset:2px;';
  let state: VillaUseButtonState | null = null, destroyed = false, suppressClickUntil = 0;
  const contacts = new Set<number>();
  let nav:HTMLButtonElement|null=null;
  const conceal=(el:HTMLButtonElement|null)=>{if(el && !el.hidden){el.hidden=true;el.style.display='none';}};
  const navigate=(event:Event)=>{ event.stopPropagation();if(!destroyed && state?.navigation && !nav?.hidden)onNavigate?.(); };
  const navTouch=(event:Event)=>event.stopPropagation(); // Don't also start the canvas joystick/look or suppress the native click.
  const sync = () => {
    if (destroyed) return;
    const visible=!!state?.visible && canvas.isConnected && !doc.hidden;
    const action=canvas.isConnected && !doc.hidden ? state?.navigation : undefined;
    if (!visible) { conceal(button); contacts.clear(); }
    if (!action) conceal(nav);
    if (!state || (!visible && !action)) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) { conceal(button);conceal(nav);return; }
    const parent = canvas.closest('#gameApp') ?? doc.body;
    let zIndex = 30;
    for (let node: HTMLElement | null = canvas; node && node !== parent && node !== doc.body; node = node.parentElement)
      zIndex = Math.max(zIndex, Number.parseInt(view?.getComputedStyle(node).zIndex ?? '0') || 0);
    const z=String(Math.min(2147483647,zIndex+1)),sx=rect.width/state.width,sy=rect.height/state.height;
    const place=(el:HTMLButtonElement,x:number,y:number,w:number,h:number,label:string)=>{
      if(el.parentNode!==parent)parent.appendChild(el);if(el.hidden){el.hidden=false;el.style.display='block';}
      if(el.getAttribute('aria-label')!==label)el.setAttribute('aria-label',label);
      const css=el.style, set=(k:'left'|'top'|'width'|'height'|'zIndex',v:string)=>{if(css[k]!==v)css[k]=v;};
      set('left',`${rect.left+x*sx}px`);set('top',`${rect.top+y*sy}px`);set('width',`${w*sx}px`);set('height',`${h*sy}px`);set('zIndex',z);
    };
    if(visible)place(button,state.x-state.radius,state.y-state.radius,2*state.radius,2*state.radius,state.label);
    if(action&&onNavigate){
      if(!nav){nav=doc.createElement('button');nav.type='button';nav.hidden=true;nav.setAttribute('data-villa-road-nav','');
        nav.style.cssText='position:fixed;box-sizing:border-box;margin:0;padding:0;border:0;border-radius:8px;background:transparent;appearance:none;cursor:pointer;touch-action:manipulation;outline-offset:2px';
        nav.addEventListener('click',navigate);nav.addEventListener('touchstart',navTouch);nav.addEventListener('touchend',navTouch);nav.addEventListener('keydown',key);}
      if(action.opensPanel && nav.getAttribute('aria-haspopup')!=='dialog')nav.setAttribute('aria-haspopup','dialog');
      else if(!action.opensPanel && nav.getAttribute('aria-haspopup'))nav.removeAttribute('aria-haspopup');
      place(nav,action.x,action.y,action.w,action.h,action.label);
    }
  };
  const touchStart = (event: TouchEvent) => {
    event.preventDefault(); event.stopPropagation();
    const alreadyDown = contacts.size > 0;
    for (const touch of Array.from(event.changedTouches)) contacts.add(touch.identifier);
    suppressClickUntil = Date.now() + 800;
    if (!destroyed && state?.visible && !alreadyDown && contacts.size) onUse();
  };
  const touchEnd = (event: TouchEvent) => {
    event.preventDefault(); event.stopPropagation();
    if (event.type === 'touchcancel') contacts.clear();
    else for (const touch of Array.from(event.changedTouches)) contacts.delete(touch.identifier);
    suppressClickUntil = Date.now() + 800;
  };
  const click = (event: MouseEvent) => {
    event.preventDefault(); event.stopPropagation();
    // Safari compatibility clicks must not immediately undo a touch toggle.
    // Keyboard and assistive activation use detail=0 and remain available.
    if (!destroyed && state?.visible && (event.detail === 0 || Date.now() >= suppressClickUntil)) onUse();
  };
  const key = (event: KeyboardEvent) => {
    // Let the native button synthesize one click, not the game's Space/jump shortcut.
    if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
  };
  const cancel = () => { contacts.clear(); sync(); };
  view?.addEventListener('blur', cancel); doc.addEventListener('visibilitychange', cancel);
  button.addEventListener('touchstart', touchStart, { passive: false });
  button.addEventListener('touchend', touchEnd, { passive: false });
  button.addEventListener('touchcancel', touchEnd, { passive: false });
  button.addEventListener('click', click);
  button.addEventListener('keydown', key); // Keyup must bubble so previously held game keys can be released.
  view?.addEventListener('scroll', sync, true); view?.addEventListener('resize', sync);
  view?.visualViewport?.addEventListener('scroll', sync); view?.visualViewport?.addEventListener('resize', sync);
  return {
    update(next: VillaUseButtonState) { state = next; sync(); },
    hide() { if (state) state = { ...state, visible: false, navigation: undefined }; sync(); },
    destroy() {
      if (destroyed) return;
      destroyed = true; contacts.clear(); button.remove();
      if(nav){nav.removeEventListener('click',navigate);nav.removeEventListener('touchstart',navTouch);nav.removeEventListener('touchend',navTouch);nav.removeEventListener('keydown',key);nav.remove();nav=null;}
      button.removeEventListener('touchstart', touchStart); button.removeEventListener('touchend', touchEnd);
      button.removeEventListener('touchcancel', touchEnd); button.removeEventListener('click', click);
      button.removeEventListener('keydown', key);
      view?.removeEventListener('blur', cancel); doc.removeEventListener('visibilitychange', cancel);
      view?.removeEventListener('scroll', sync, true); view?.removeEventListener('resize', sync);
      view?.visualViewport?.removeEventListener('scroll', sync); view?.visualViewport?.removeEventListener('resize', sync);
    },
  };
}
