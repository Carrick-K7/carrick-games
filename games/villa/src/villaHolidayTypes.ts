import type { VillaPosition } from './villaWorld.js';
import type { VillaView } from './villaScene.js';

export type HolidayKind='golf'|'orchard'|'beds'|'stream'|'pond'|'grill'|'meadow'|'pool';
export interface HolidaySpot extends VillaPosition {
  kind: HolidayKind;
  /** Playable position on dry ground, looking at the activity. */
  yaw:number; pitch?:number; id:number;
}
export type HolidayAction='primary'|'secondary'|'prev'|'next'|'extra';
export interface HolidayBasket {
  fruit:number; vegetables:number; fish:number; meals:number;
}
export interface HolidayHud {
  title:string; detail:string; primary?:string; secondary?:string; prev?:string; next?:string; extra?:string;
  note?:string; value?:number; target?:[number,number];
}
export interface HolidayInput {
  side:number; forward:number; rain:boolean;
}
export type HolidayView=VillaView;
