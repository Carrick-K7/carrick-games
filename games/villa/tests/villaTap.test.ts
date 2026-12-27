import { describe, expect, it, vi } from 'vitest';
import { villaTap } from '../src/villaTap';

function control(scrollable=false){
  const run=vi.fn(),outside={},label={};
  const button=Object.assign(new EventTarget(),{
    disabled:false,contains:(n:unknown)=>n===label,
    ownerDocument:{elementFromPoint:(x:number)=>x<44?label:outside},
  });
  villaTap(button as unknown as HTMLButtonElement,run,scrollable);
  const send=(type:string,active:number[],changed=1,x=22)=>{
    const e=Object.assign(new Event(type,{cancelable:true}),{
      touches:active.map(identifier=>({identifier,clientX:22,clientY:22})),changedTouches:[{identifier:changed,clientX:x,clientY:22}]
    });
    button.dispatchEvent(e);return e;
  };
  return {send,button,run};
}

describe('Release after a touch drag',()=>{
  it('responds exactly once even if the browser sends no compatibility click',()=>{
    const {send,run}=control();
    expect(send('touchstart',[1]).defaultPrevented).toBe(true);
    expect(run).not.toHaveBeenCalled();
    expect(send('touchend',[]).defaultPrevented).toBe(true);
    send('touchend',[]);
    expect(run).toHaveBeenCalledOnce();
  });
  it('lets the collection tray scroll without committing a long drag inside a button',()=>{
    const {send,run}=control(true);
    expect(send('touchstart',[1]).defaultPrevented).toBe(false);
    expect(send('touchend',[],1,40).defaultPrevented).toBe(true);
    expect(run).not.toHaveBeenCalled();
    send('touchstart',[1]);send('touchend',[],1,24);
    expect(run).toHaveBeenCalledOnce();
  });
  it('discards a cancelled touch, a second finger, a mismatched end and a release outside',()=>{
    const {send,run}=control();
    send('touchstart',[1]);send('touchcancel',[]);send('touchend',[]);
    send('touchstart',[1]);send('touchstart',[1,2],2);send('touchend',[1],2);send('touchend',[]);
    send('touchstart',[1]);send('touchend',[],3);
    send('touchstart',[1]);send('touchend',[],1,98);
    expect(run).not.toHaveBeenCalled();
  });
  it('honours disabled buttons and keeps native click activation for keyboard and mouse',()=>{
    const {send,button,run}=control();
    send('touchstart',[1]);button.disabled=true;send('touchend',[]);send('click',[]);
    expect(run).not.toHaveBeenCalled();
    button.disabled=false;send('click',[]);expect(run).toHaveBeenCalledOnce();
  });
});
