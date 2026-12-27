import * as THREE from 'three';
import { createCarriedTea, takeTea, advanceCarriedTea, sipTea, putAwayTea } from '../src/villaPocketTea';
import { createVillaTea } from '../src/villaTea';
import { LARGE_CUP_RATIO } from '../src/villaTeaRoom';
import { describe, expect, it } from 'vitest';
import { cupOffsets, cupRatio, gongfuStrokes, gongfuView } from '../src/villaGongfu';
import { GONGFU_WARE as dimensions } from '../src/villaGongfuWare';
import { createTeaService, TEA_BEARINGS } from '../src/villaTeaService';
import { advanceTeaRoom, createTeaRoom, GONGFU_POUR, HOUSE_DANCONG, interactTeaRoom, selectTeaRoomLeaf, tableSteepSeconds, teaRoomPrompt } from '../src/villaTeaRoom';

describe('Chaozhou gongfu at the low table',()=>{
  it('reserves half of the broad pot for a refill and clears it after six cups, including a carried third cup',()=>{
    const s=createTeaRoom(), hand=createCarriedTea(), bar=createVillaTea();
    expect(selectTeaRoomLeaf(s,HOUSE_DANCONG,false,true)).toBe(false);
    expect(selectTeaRoomLeaf(s,HOUSE_DANCONG,true)).toBe(true);
    expect(selectTeaRoomLeaf(s,HOUSE_DANCONG,true,true)).toBe(true);
    expect(interactTeaRoom(s)).toBe('brew');advanceTeaRoom(s,10);
    for(let round=0;round<2;round++) {
      expect(s.phase).toBe('infused');
      expect(advanceTeaRoom(s,99)).toBe(false);
      expect(interactTeaRoom(s)).toBe('pour');
      advanceTeaRoom(s,3.87);
      expect(teaRoomPrompt(s,'tea-service').zh).toContain(round?'点兵':'巡城');
      for(let i=0;i<3;i++)expect(cupRatio(4.2,i,true)).toBe(1);
      advanceTeaRoom(s,.35);
      expect(s.phase).toBe(round?'pouring':'served');
      advanceTeaRoom(s,2);
      for(let i=0;i<3;i++){
        expect(teaRoomPrompt(s,'tea-service').zh).toContain((round*3+i+1)+'/6');
        expect(selectTeaRoomLeaf(s,'xihu-longjing')).toBe(false);
        if(i===2){
          expect(takeTea(hand,bar,s,'room')).toBe(true);
          expect(hand.fill).toBe(LARGE_CUP_RATIO);
          advanceCarriedTea(hand,1);
          for(let k=0;k<3;k++){
            expect(sipTea(hand)).toBe(true);
            expect(advanceCarriedTea(hand,2)).toBe(k===2);
            expect(hand.fill).toBeCloseTo(LARGE_CUP_RATIO*(2-k)/3,8);
          }
          putAwayTea(hand,bar,s);
        }else { expect(interactTeaRoom(s)).toBe('drink');advanceTeaRoom(s,3); }
      }
      if(!round)expect(teaRoomPrompt(s,'tea-service').zh).toContain('续茶');
    }
    expect(s).toEqual(createTeaRoom());
    expect(hand).toEqual(createCarriedTea());
  });

  it('offers all three oolongs, retains the gaiwan and waits for a deliberate pour',()=>{
    const s=createTeaRoom();
    expect(selectTeaRoomLeaf(s,'xihu-longjing',true)).toBe(false);
    for(const id of ['anxi-tieguanyin','wuyi-dahongpao',HOUSE_DANCONG]){
      expect(selectTeaRoomLeaf(s,id,true)).toBe(true);
      expect(s.gongfu).toBe(0);
      expect(selectTeaRoomLeaf(s,id)).toBe(true);
      expect(s.gongfu).toBeUndefined();
    }
    expect(selectTeaRoomLeaf(s,HOUSE_DANCONG,true)).toBe(true);
    expect(interactTeaRoom(s)).toBe('brew');
    expect(tableSteepSeconds(s)).toBe(10);
    const eye={x:-17.68,y:0,z:-14.56,yaw:0,pitch:-.45,eyeHeight:1.65};
    for(const [time,word] of [[.8,'热罐'],[2,'温杯'],[3.8,'乌龙'],[5,'高冲'],[8,'茶香']] as const){
      advanceTeaRoom(s,time-s.elapsed);
      expect(teaRoomPrompt(s,'tea-service').zh).toContain(word);
      expect(interactTeaRoom(s)).toBe('busy');
      expect(gongfuView(s,eye,1.7,true).fov).toBe(43);
      expect(gongfuView(s,eye,.46,false)).toBe(eye);
    }
    advanceTeaRoom(s,180);
    expect(s.phase).toBe('infused');
    expect(gongfuView(s,eye,.46,true)).toBe(eye);
    expect(advanceTeaRoom(s,10)).toBe(false);
    expect(interactTeaRoom(s)).toBe('pour');
    expect(teaRoomPrompt(s,'tea-service').zh).toContain('巡城');
    advanceTeaRoom(s,4);
    expect(teaRoomPrompt(s,'tea-service').zh).toContain('点兵');
    advanceTeaRoom(s,GONGFU_POUR);
    for(let i=0;i<3;i++){
      expect(s.gongfu).toBe(i);
      expect(s.phase).toBe('served');
      expect(interactTeaRoom(s)).toBe('drink');
      advanceTeaRoom(s,100);
    }
    expect(s).toEqual(createTeaRoom());
  });

  it('apportions two rounds and a final drop to each guest regardless of frame rate',()=>{
    for(const step of [1/144,1/30,.09,.267]){
      for(let i=0;i<3;i++){
        let last=0;
        for(let t=0;t<GONGFU_POUR;t+=step){
          const fill=cupRatio(t,i);
          expect(fill>=last && fill<=1).toBe(true);
          last=fill;
        }
        expect(last).toBeCloseTo(1,9);
        expect(cupRatio(3.68,i)).toBeCloseTo(.98,9);
        expect(cupRatio(2,i)).toBeCloseTo(.49,9);
      }
    }
    for(let i=0;i<3;i++){
      const [x,z]=cupOffsets[i], [u,v]=cupOffsets[(i+1)%3];
      expect(Math.hypot(x-u,z-v)).toBeGreaterThan(2*dimensions.cupRadius+.002);
    }
  });

  it('keeps each lid seated when switching the parked pot into service',()=>{
    const scene=new THREE.Scene(), service=createTeaService(scene);
    const at=(name:string)=>scene.getObjectByName('gongfu/'+name)!;
    for(const [largePot,secondRound,elapsed] of [[false,false,1],[true,false,.75],[true,true,4.28],[false,false,4.28]] as const) {
      service.update({leaf:HOUSE_DANCONG,gongfu:0,largePot,secondRound,phase:'pouring',elapsed});
      for(const [body,cover] of [['mengchen','lid'],['large-pot','large-lid']]){
        expect(at(cover).quaternion.angleTo(at(body).quaternion)).toBeLessThan(1e-6);
      }
    }
  });

  it('follows the moving outlet, fills real porcelain in order, and stows the spare set',()=>{
    const scene=new THREE.Scene(), service=createTeaService(scene), s=createTeaRoom();
    const at=(name:string)=>scene.getObjectByName('gongfu/'+name)!;
    const stream=at('stream'), bead=at('last-drop'), pot=at('mengchen'), kettle=at('yushu');
    const tip=(from:THREE.Object3D,offset:number[]|readonly number[])=>new THREE.Vector3().fromArray(offset).applyQuaternion(from.quaternion).add(from.position);
    selectTeaRoomLeaf(s,HOUSE_DANCONG,true);interactTeaRoom(s);
    s.elapsed=5.1;service.update(s);
    expect(service.root.visible).toBe(false);
    expect(stream.visible).toBe(true);
    const spout=tip(kettle,dimensions.kettleTip);
    expect(tip(stream,[0,stream.scale.y/2,0]).distanceTo(spout)).toBeLessThan(1e-6);
    expect(spout.y-pot.position.y).toBeGreaterThan(.21);
    expect(Math.abs(spout.x-pot.position.x)).toBeGreaterThan(dimensions.potRadius*.55);
    expect(Math.abs(spout.x-pot.position.x)).toBeLessThan(dimensions.potRadius);
    advanceTeaRoom(s,100);interactTeaRoom(s);
    for(const stroke of gongfuStrokes){
      s.elapsed=stroke.start+stroke.duration/2;
      service.update(s);
      const mouth=tip(pot,dimensions.potTip), place=at('cup-'+(stroke.cup+1)).position;
      expect(Math.hypot(mouth.x-place.x,mouth.z-place.z)).toBeLessThan(1e-6);
      expect(mouth.y-place.y-dimensions.cupHeight).toBeLessThan(.04);
      expect(bead.visible).toBe(stroke.drop);
      expect(stream.visible).toBe(!stroke.drop);
      if(stroke.drop)expect(bead.position.y).toBeLessThan(mouth.y);
      else expect(tip(stream,[0,stream.scale.y/2,0]).distanceTo(mouth)).toBeLessThan(1e-6);
    }
    advanceTeaRoom(s,30); service.update(s);
    expect(pot.position.toArray()).toEqual([...TEA_BEARINGS.bowlRest]);
    s.carried=true; service.update(s);
    expect(at('cup-1').visible).toBe(false);
    expect(at('cup-2').visible).toBe(true);
    service.update({phase:'idle',elapsed:0,leaf:'xihu-longjing'});
    expect(service.root.visible).toBe(true);
    expect(at('tea-boat').visible).toBe(false);
  });
});
