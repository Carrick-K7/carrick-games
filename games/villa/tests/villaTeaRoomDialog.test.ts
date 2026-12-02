import { describe,expect,it,vi } from 'vitest';
import { TeaRoomDialog } from '../src/villaTeaRoomDialog';
import { createTeaRoom,selectTeaRoomLeaf } from '../src/villaTeaRoom';

/** Only the platform's modal/form/close-task boundary is doubled here. No GPU,
 * DOM emulator, clock timers, storage, native dialog polyfill or new library. */
class NodeDouble extends EventTarget {
  children:NodeDouble[]=[];parent:NodeDouble|null=null;id='';htmlFor='';lang='';textContent='';className='';open=false;returnValue='';
  value='';label='';autofocus=false;disabled=false;method='';dataset:Record<string,string>={};attrs=new Map<string,string>();style={setProperty:vi.fn()};
  constructor(readonly tag:string,readonly ownerDocument:DocumentDouble){super();}
  append(...nodes:NodeDouble[]){for(const n of nodes){n.parent=this;this.children.push(n);}}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null;}
  setAttribute(k:string,v:string){this.attrs.set(k,v);}
  showModal(){this.open=true;this.ownerDocument.modals++;}
  close(){this.open=false;} // Browser 'close' is queued, not synchronous with close().
  nativeClose(value:string){this.returnValue=value;this.open=false;this.dispatchEvent(new Event('close'));}
  descendants():NodeDouble[]{return [this,...this.children.flatMap(c=>c.descendants())];}
}
class DocumentDouble {modals=0; createElement(tag:string){return new NodeDouble(tag,this);} }
function make(){const doc=new DocumentDouble(),root=doc.createElement('div'),d=new TeaRoomDialog(root as unknown as HTMLElement);return {doc,root,d};}

describe('cabinet-only native tea selection',()=>{
  it.each([true,false])('uses six real optgroups, an explicitly labelled initial field and readable values (Chinese=%s)',zh=>{
    const {doc,d,root}=make(),s=createTeaRoom(),close=vi.fn(),choose=vi.fn((id:string)=>selectTeaRoomLeaf(s,id));
    expect(root.children).toHaveLength(0);expect(d.open(s,zh,choose,close)).toBe(true);expect(doc.modals).toBe(1);expect(d.visible).toBe(true);
    const album=root.children[0],all=album.descendants(),select=all.find(n=>n.tag==='select')!;
    expect(album.tag).toBe('dialog');expect(album.lang).toBe(zh?'zh-CN':'en');
    expect(album.attrs.get('aria-labelledby')).toBe(all.find(n=>n.tag==='h1')!.id);expect(album.attrs.has('role')).toBe(false);expect(select.autofocus).toBe(true);
    expect(all.find(n=>n.tag==='form')!.method).toBe('dialog');expect(all.find(n=>n.tag==='label')!.htmlFor).toBe(select.id);
    expect(all.filter(n=>n.tag==='optgroup')).toHaveLength(6);expect(all.filter(n=>n.tag==='option')).toHaveLength(18);
    expect(all.some(n=>n.tag==='button'&&n.value==='cancel'&&n.textContent)).toBe(true);
    select.value='junshan-yinzhen';select.dispatchEvent(new Event('change'));expect(s.leaf).toBeNull();
    const words=all.map(n=>n.textContent);expect(words).toContain(zh?'Junshan Silver Needle':'君山银针');expect(words).toContain('85 °C');expect(words).toContain(zh?'65 秒 · 游戏内 13 秒':'65 s · 13 s in game');
    album.nativeClose('take');expect(s.leaf).toBe('junshan-yinzhen');expect(choose).toHaveBeenCalledTimes(1);expect(close).toHaveBeenCalledTimes(1);
    expect(d.visible).toBe(false);expect(root.children).toHaveLength(0);expect(album.returnValue).toBe('');
  });
  it('does not replace a live visit or commit a cancelled, superseded or destroyed visit',()=>{
    const {d,root}=make(),s=createTeaRoom(),choose=vi.fn(),close=vi.fn();expect(d.open(s,false,choose,close)).toBe(true);
    const old=root.children[0];expect(d.open(s,true,choose)).toBe(false);
    // Stop/Home/shell pause fence even a previously submitted native close
    // that has not delivered its delayed event yet.
    old.returnValue='take';old.open=false;d.close();expect(close).toHaveBeenCalledTimes(1);expect(choose).not.toHaveBeenCalled();
    d.open(s,true,choose,close);old.nativeClose('take');expect(d.visible).toBe(true);expect(close).toHaveBeenCalledTimes(1);
    root.children[0].nativeClose('');expect(d.visible).toBe(false);expect(choose).not.toHaveBeenCalled();
    d.open(s,true,choose);const disposed=root.children[0];d.destroy();disposed.nativeClose('take');expect(root.children).toHaveLength(0);expect(choose).not.toHaveBeenCalled();expect(d.open(s,true,choose)).toBe(false);
  });
  it('rejects invalid options, non-idle sessions and a phase change before the queued choice',()=>{
    const {d,root}=make(),s=createTeaRoom(),choose=vi.fn();s.phase='served';expect(d.open(s,false,choose)).toBe(false);s.phase='idle';
    selectTeaRoomLeaf(s,'aged-shoumei');d.open(s,false,choose);
    const edit=root.children[0].descendants().find(n=>n.tag==='select')!;expect(edit.value).toBe('aged-shoumei');
    edit.value='no-such-caddy';edit.dispatchEvent(new Event('change'));expect(root.children[0].descendants().find(n=>n.value==='take')!.disabled).toBe(true);
    root.children[0].nativeClose('take');expect(choose).not.toHaveBeenCalled();
    d.open(s,false,choose);s.phase='steeping';root.children[0].nativeClose('take');expect(choose).not.toHaveBeenCalled();
  });
});
