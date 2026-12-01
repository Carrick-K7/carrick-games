import { VILLA_AIRFIELD, VILLA_AIRFIELD_OFFSET_X } from '../src/villaAirfieldLayout.ts';
// This historical matched-camera series must keep its original look direction.
// The moved field itself has reachable terminal/apron views in downland-views.
const oldTerminalX=VILLA_AIRFIELD.terminal.x-VILLA_AIRFIELD_OFFSET_X;
// Same reachable body/driver eyes before and after the cabin + perimeter work.
// A ninth field is ordinary free look relative to the car's own seated heading.
export const alpineViews = [
  ['sedan-road-eye',32.4,0,-2.6,32.4,4,-.035,'car'],
  ['pickup-road-eye',37.7,0,-2.6,37.7,4,-.035,'pickup'],
  ['suv-road-eye',46.9,0,-2.6,46.9,4,-.035,'suv'],
  ['sedan-passenger-dash',32.4,0,-2.6,32.4,4,-.26,'car',-.71],
  ['pickup-passenger-dash',37.7,0,-2.6,37.7,4,-.28,'pickup',-.77],
  ['suv-passenger-dash',46.9,0,-2.6,46.9,4,-.27,'suv',-.70],
  ['sedan-passenger-seat',32.4,0,-2.6,32.4,4,-.31,'car',-1.94],
  ['pickup-passenger-seat',37.7,0,-2.6,37.7,4,-.32,'pickup',-1.98],
  ['suv-passenger-seat',46.9,0,-2.6,46.9,4,-.32,'suv',-1.95],
  ['east-airfield-walk',54.8,0,13.4,oldTerminalX-1,9,.077], ['east-airfield-terrace',23.8,7.2,3.2,oldTerminalX+1,9,-.004],
  ['west-lakeshore',-37.5,0,-13,-95,0,.055], ['west-lake-terrace',-18,7.2,5.7,-113,6,.005],
  ['north-alpine-pass',-4,0,-52,-30,-139,.12], ['south-valley',13,0,152,7,216,.072],
  ['south-road-lookout',14,0,127,-46,173,.015],
  ['lake-stone-viaduct',-37.8,0,70,-82,79,.065], ['east-apron-oblique',58.4,0,-12.7,oldTerminalX-8.6,9.4,.062],
  ['south-road-bend',11,0,156,-7,181,.00],
];
