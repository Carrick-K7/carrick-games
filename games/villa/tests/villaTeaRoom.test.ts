import { describe, expect, it } from 'vitest';
import { TEA_COLLECTION, TEA_FAMILIES, teaLeaf, teaSteepSeconds } from '../src/villaTeaCollection';
import { advanceTeaRoom, createTeaRoom, interactTeaRoom, selectTeaRoomLeaf, teaRoomFeedback, teaRoomPrompt, TEA_DRINK_SECONDS, TEA_POUR_SECONDS } from '../src/villaTeaRoom';
import { advanceVillaTea, createVillaTea, interactVillaTea } from '../src/villaTea';

describe('the indoor tea room’s six-family cabinet',()=>{
  it('contains three distinct named origins in each processing family, not six coloured variants',()=>{
    expect(Object.keys(TEA_FAMILIES)).toEqual(['green','white','yellow','oolong','black','dark']);
    for(const family of Object.keys(TEA_FAMILIES))expect(TEA_COLLECTION.filter(t=>t.family===family)).toHaveLength(3);
    for(const key of ['id','name','zh','dry','liquor','colour'] as const) expect(new Set(TEA_COLLECTION.map(t=>t[key])).size).toBe(18);
    expect(TEA_COLLECTION.map(t=>t.zh)).toEqual(expect.arrayContaining(['明前西湖龙井','福鼎白毫银针','君山银针','武夷大红袍','桐木金骏眉','勐海熟普洱']));
    expect(new Set(TEA_COLLECTION.map(t=>t.celsius)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(TEA_COLLECTION.map(t=>t.form)).size).toBe(8);
    expect(teaLeaf('constructor')).toBeUndefined(); expect(teaLeaf(null)).toBeUndefined();
    for(const t of TEA_COLLECTION){expect(t.origin).toBeTruthy();expect(t.originZh).toBeTruthy();expect(teaSteepSeconds(t)*5).toBe(t.seconds);}
  });
  it.each(TEA_COLLECTION)('requires selecting, wetting, decanting then drinking $zh in separate, non-repeatable actions',t=>{
    const s=createTeaRoom(),legacy=createVillaTea();
    expect(interactTeaRoom(s)).toBe('select');expect(selectTeaRoomLeaf(s,'bogus')).toBe(false);
    expect(selectTeaRoomLeaf(s,t.id)).toBe(true);expect(selectTeaRoomLeaf(s,t.id)).toBe(false);
    expect(teaRoomPrompt(s,'tea-service').name).toContain(t.name);expect(teaRoomPrompt(s,'tea-service').zh).toContain(t.zh);
    expect(interactTeaRoom(s)).toBe('brew');expect(teaRoomFeedback(s,'brew',false)).toContain(String(t.celsius));
    const seconds=teaSteepSeconds(t);advanceTeaRoom(s,seconds-.25);
    expect(s.phase).toBe('steeping');const held={...s};
    for(const bad of [0,-1,NaN,Infinity])expect(advanceTeaRoom(s,bad)).toBe(false);
    expect(selectTeaRoomLeaf(s,'xihu-longjing')).toBe(false);expect(interactTeaRoom(s)).toBe('busy');expect(s).toEqual(held);
    expect(teaRoomPrompt(s,'tea-service').zh).toContain('1 秒');advanceTeaRoom(s,.25);expect(s.phase).toBe('infused');
    expect(advanceTeaRoom(s,10000)).toBe(false);expect(selectTeaRoomLeaf(s,'wuyi-dahongpao')).toBe(false);
    expect(interactTeaRoom(s)).toBe('pour');advanceTeaRoom(s,TEA_POUR_SECONDS/2);expect(interactTeaRoom(s)).toBe('busy');advanceTeaRoom(s,200);
    expect(s.phase).toBe('served');expect(advanceTeaRoom(s,10000)).toBe(false);
    expect(teaRoomFeedback(s,'pour',true)).toContain(t.liquorZh);expect(teaRoomPrompt(s,'tea-service').name).toContain(t.name);
    expect(interactTeaRoom(s)).toBe('drink');advanceTeaRoom(s,TEA_DRINK_SECONDS/2);expect(interactTeaRoom(s)).toBe('busy');advanceTeaRoom(s,TEA_DRINK_SECONDS/2);
    expect(s).toEqual(createTeaRoom());expect(legacy).toEqual(createVillaTea());
  });
  it('keeps fresh sessions independent of each other and the 10-second living bar',()=>{
    const a=createTeaRoom(),b=createTeaRoom(),bar=createVillaTea();selectTeaRoomLeaf(a,'fenghuang-milanxiang');interactTeaRoom(a);interactVillaTea(bar);
    advanceTeaRoom(a,4);advanceVillaTea(bar,4);expect(a.phase).toBe('infused');expect(bar.phase).toBe('brewing');expect(b).toEqual(createTeaRoom());
    advanceVillaTea(bar,6);expect(bar.phase).toBe('ready');expect(a.phase).toBe('infused');
  });
});
