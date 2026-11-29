// Ordinary standing eyes inside the original estate. The first pair follows the
// southern crest out towards the new gate; the four horizons share the original
// day/weather/lighting fixtures. Airport arrivals beyond the old boundary are
// inspected separately and cannot masquerade as an old/new same-site pair.
export const downlandViews = [
  ['south-gate-approach',15.6,0,142,14,162.3,.012],
  ['south-gate-drawn',1.0,0,152.7,13.8,162.3,.013],
  ['south-gate-crossing',14,0,157,14,181,.007],
  ['south-gate-joinery',3.8,0,159.3,7.0,162.3,.103],
  ['downs-west-terrace',-18,7.2,5.7,-113,6,.010],
  ['downs-north-walk',-4,0,-52,-30,-139,.045],
  ['downs-east-airport',23.8,7.2,3.2,111,9,-.002],
  ['downs-south-lookout',14,0,127,39,191,.018],
  ['downs-west-walk',-37.5,0,-13,-95,0,.021],
];
// Not valid/supported in 1.16.1. Specify the stationary vehicle base in the
// tenth field, then seat the real driver through the ordinary controller.
export const airportJourneyViews = [
  ['gate-driver-out',14,0,138,14,165,-.035,'car',0,[14,138,0]],
  ['gate-driver-through',14,0,155.8,14,180,-.035,'car',0,[14,155.8,0]],
  ['airport-road-curve',53,0,195,90,188,-.035,'pickup',0,[53,195,Math.PI/2]],
  ['airport-road-arrival',110,0,105,110,67,-.035,'suv',0,[110,105,Math.PI]],
  ['airport-dropoff',104,0,75,110,58,.037],
  ['gate-homebound',14.2,0,170,14,155,-.035,'suv',0,[14.2,170,Math.PI]],
];
