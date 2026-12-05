import { describe, expect, it, vi } from 'vitest';
import { LandingLibraryDialog } from '../src/villaLandingLibraryDialog.js';
import { VILLA_LANDING_SHELVES } from '../src/villaLandingLibraryData.js';

// Only exercise the modeless-to-modal/native-close-task boundary here. Focus, mobile
// scrolling, E, Use and the actual native close control are inspected in the pinned game.
class NodeDouble extends EventTarget {
  children:NodeDouble[]=[]; parent?:NodeDouble; className=''; method=''; open=false; autofocus=false; lang=''; id=''; textContent='';
  dataset:Record<string,string>={}; attrs=new Map<string,string>();
  constructor(public readonly tag:string,public readonly ownerDocument:Doc){super();}
  append(child:NodeDouble){this.children.push(child);child.parent=this;}
  setAttribute(k:string,v:string){this.attrs.set(k,v);}
  showModal(){this.open=true;}
  close(){this.open=false;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=undefined;}
  all():NodeDouble[]{return [this,...this.children.flatMap(n=>n.all())];}
}
class Doc {createElement(tag:string){return new NodeDouble(tag,this);}}
const mount=()=>{const host=new Doc().createElement('main');return {host,sheet:new LandingLibraryDialog(host as unknown as HTMLElement)};};
describe('local bookshelf visits',()=>{
  for(const s of Object.values(VILLA_LANDING_SHELVES))it.each([false,true])(`${s.name} / one localized list, not another shelf or a permanent HUD (Chinese=%s)`,zh=>{
    const {host,sheet}=mount(),dismiss=vi.fn();expect(host.children.length).toBe(0);expect(sheet.open(s.id,zh,dismiss)).toBe(true);
    const d=host.children[0],all=d.all();expect(d.tag).toBe('dialog');expect(d.lang).toBe(zh?'zh-CN':'en');expect(d.dataset.villaLandingShelf).toBe(s.id);
    const title=all.find(n=>n.tag==='h1')!;expect(d.attrs.get('aria-labelledby')).toBe(title.id);expect(title.textContent).toBe(zh?s.zh:s.name);
    expect(all.filter(n=>n.tag==='ol')).toHaveLength(1);expect(all.filter(n=>n.tag==='li')).toHaveLength(5);expect(all.find(n=>n.tag==='form')?.method).toBe('dialog');
    const buttons=all.filter(n=>n.tag==='button');expect(buttons).toHaveLength(1);expect(buttons[0].autofocus).toBe(true);expect(buttons[0].textContent).toBe(zh?'合上':'Close');
    const list=all.filter(n=>n.tag==='li');for(const [i,b] of s.books.entries()){
      const entry=list[i].all();expect(entry.map(n=>n.textContent)).toContain(zh?b.noteZh:b.note);
      expect(entry.some(n=>n.textContent.includes(zh?b.authorZh:b.author))).toBe(true);
      expect(entry.filter(n=>n.tag==='cite').map(n=>n.textContent)).toEqual(zh?[b.titleZh,b.title]:[b.title,b.titleZh]);
      expect(entry.find(n=>n.lang===(zh?'en':'zh-CN'))?.textContent).toBe(zh?b.title:b.titleZh);
    }
    d.dispatchEvent(new Event('close'));expect(dismiss.mock.calls).toEqual([[true]]);expect(sheet.visible).toBe(false);expect(host.children).toHaveLength(0);sheet.destroy();
  });
  it('reports an unavailable native visit without moving focus or running two callbacks',()=>{
    const {host,sheet}=mount(),done=vi.fn();const fail=vi.spyOn(NodeDouble.prototype,'showModal').mockImplementation(()=>{throw Error('not active');});
    try{expect(sheet.open('landing-shelf-field',false,done)).toBe(false);expect(done.mock.calls).toEqual([[false]]);expect(sheet.visible).toBe(false);expect(host.children).toHaveLength(0);}finally{fail.mockRestore();}
  });
  it('rejects unknown, double, stale and destroyed opens without stealing the next visit',()=>{
    const {host,sheet}=mount(),done=vi.fn();expect(sheet.open('east-hall' as never,false,done)).toBe(false);
    expect(sheet.open('landing-shelf-verse',false,done)).toBe(true);const old=host.children[0];expect(sheet.open('landing-shelf-field',true,done)).toBe(false);
    sheet.close();expect(done).toHaveBeenCalledTimes(1);expect(host.children).toHaveLength(0);
    expect(sheet.open('landing-shelf-field',true,done)).toBe(true);old.dispatchEvent(new Event('close'));expect(sheet.visible).toBe(true);expect(done).toHaveBeenCalledTimes(1);
    const current=host.children[0];sheet.destroy();current.dispatchEvent(new Event('close'));expect(done.mock.calls).toEqual([[false],[false]]);expect(host.children).toHaveLength(0);
    expect(sheet.open('landing-shelf-verse',true,done)).toBe(false);
  });
});
