import { expect,it } from 'vitest';
import { cardTotal, finishHolidayHole, newCard, nextHole, openHolidayBook, saveHolidayBook, scoreSummary, VILLA_HOLIDAY_KEY } from '../src/villaHolidayBook';
import { VILLA_GOLF } from '../src/villaSouth';

it('restores the basket, season and only the holes already completed, keeps a personal best',()=>{
  const db=new Map<string,string>([['carrick:villa:house-clock:v1','unchanged']]);
  const store={getItem:(k:string)=>db.get(k)??null,setItem:(k:string,v:string)=>{db.set(k,v);}};
  const b=openHolidayBook(store);
  b.basket.fruit=5;b.basket.meals=2;b.garden.season=2;
  const scores=newCard();scores[17]=3;finishHolidayHole(b,scores,18);
  expect(b.next).toBe(1);expect(saveHolidayBook(b,store)).toBe(true);
  const restored=openHolidayBook(store);
  expect(restored.basket).toEqual(b.basket);expect(restored.garden.season).toBe(2);
  expect(restored.current).toEqual(scores);
  expect(scoreSummary(scores)).toEqual({strokes:3,par:4,played:1,relative:-1});
  const even=VILLA_GOLF.map(h=>h.par);
  expect(nextHole(even,18)).toBe(0);finishHolidayHole(restored,even,17);
  const over=even.map(n=>n+1);finishHolidayHole(restored,over,18);
  expect(restored.rounds).toBe(2);expect(cardTotal(restored.best)).toBe(72);
  expect(restored.last).toEqual(over);expect(restored.current).toEqual(newCard());
  expect(saveHolidayBook(restored,store)).toBe(true);
  expect(openHolidayBook(store).best).toEqual(even);
  expect([...db.keys()]).toEqual(['carrick:villa:house-clock:v1',VILLA_HOLIDAY_KEY]);
  expect(db.get('carrick:villa:house-clock:v1')).toBe('unchanged');
});
it('isolates unavailable storage, invalid cards and oversized or hostile values',()=>{
  const over=Array(18).fill(44);
  const b=openHolidayBook({getItem:()=>JSON.stringify({v:1,current:over,best:over,last:[],rounds:-4,next:20,
    basket:{fish:-1,fruit:200,vegetables:'6',meals:3}}),setItem(){}});
  expect(b.next).toBe(1);expect(b.rounds).toBe(0);expect(b.current).toEqual(newCard());expect(b.best).toEqual(newCard());
  expect(b.basket).toEqual({fruit:0,fish:0,vegetables:0,meals:3});
  expect(saveHolidayBook(b,null)).toBe(false);
  expect(saveHolidayBook(b,{getItem:()=>null,setItem(){throw Error('quota');}})).toBe(false);
  expect(b.basket.meals).toBe(3);expect(b.saved).toBe(false);
  for(const raw of ['{',null,'x'.repeat(50000),JSON.stringify({v:8})]){
    expect(openHolidayBook({getItem:()=>raw,setItem(){}}).current).toEqual(newCard());
  }
});
