// Public boarding points on 179 / 179A / 179B, in metres on the SG grid.
// Centre, heading, approach board, OSM stop node and one-way bay / shelter.
// These centres are estimates from the pole, outline and road together.
// Preserve db.stops for timetables, saved places and discrepancy reports.
export const campusBays={
 '27321':[-14303.1,652.8,-.671,'BLK 949   •   PIONEER ROAD NORTH',410472178,1552341141],
 '27281':[-14707.8,476.9,-.702,'NTU   •   HALL 1',410467789,1523908694],
 '27291':[-14855.65,255.45,.105,'NTU   •   OPP HALL 6',410467792,1568133401],
 '27311':[-14955.5,128.34,-1.236,'NTU   •   HALL 2   •   STUDENTS WALK',410467816,537466758],
 '27061':[-15153.8,10.1,-2.112,'NTU   •   SCHOOL OF ART, DESIGN AND MEDIA',3865151069,1568133427],
 '27221':[-15746.04,424.7,3.095,'NTU   •   CIVIL AND ENVIRONMENTAL ENGINEERING',410467814,1568133417],
 '27231':[-15667.96,874.2,3.063,'NTU   •   WEE KIM WEE SCHOOL',410467797,1568133408],
 '27241':[-15384.2,1100.44,1.35,'NTU   •   SPMS   •   MAPLE RESIDENCES',410467809,1568133406],
 '27251':[-15171.8,982.06,.865,'NTU   •   ACADEMIC BUILDING SOUTH',410467804,1568133405],
 '27261':[-14814.35,693.19,1.007,'NTU   •   HALL 4',410467801,1568133399],
 '27329':[-14258.35,661.76,2.457,'BLK 840   •   PIONEER ROAD NORTH',9721941993,1552341140]
}

// These five mapped roofs were imported as solid multi-storey buildings.
// They now have walkable platforms, columns, benches and roofs in kerb-art.
// Keep the source polygons addressable for the geometry and source audits.
export const coveredPlatforms=new Map([
 [119981,['27221',1497836019]],[120478,['27231',1523908689]],
 [120480,['27241',1523908691]],[121934,['27251',1568133429]],
 [121938,['27311',1568134613]]
])

// Opposing one-way alignments pass the library (ways 644275185,
// 644963490, 699889825, 699889826, 1498112811). Sample their common
// separator from both sides, keeping the lowered crossing at 8403834273.
// Widths under a metre are interpreted as a painted buffer. There are no
// published LTA stripe geometries on this section of the campus road.
export function libraryBuffer(roads,paint){
 const north=[...roads[73042][5],...roads[76751][5].slice(2)]
 const south=[...roads[103519][5],...roads[140785][5].slice(2),...roads[103520][5].slice(2)]
 const height=(points,x)=>{
  for(let j=2;j<points.length;j+=2){
   const a=points[j-2],b=points[j]
   if((x-a)*(x-b)>0)continue
   return points[j-1]+(points[j+1]-points[j-1])*(x-a)/(b-a)
  }
 }
 let prev
 for(let x=-15606;x<=-15447;x++){
  const l=height(north,x),r=height(south,x)
  if(l==null||r==null)continue
  const z=(l+r)*.5,w=Math.max(.19,(r-l)*.5-2.02)
  const section=[x,z,w]
  if(prev)paint(prev,section)
  prev=section
 }
}
