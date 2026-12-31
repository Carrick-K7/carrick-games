// Fixed world-space views. Macro positions follow the original sand
// triangles, even when inspecting the build from before the strand pass.
export function strandViews(suite,lights){
  // Keep the perpendicular specimen views intact. The comparison build
  // predates the shells and has only dark sand in some of those close-ups.
  // Sight along the strand from a fixed offset at every specimen, including
  // the waterline as an independent landmark on both builds.
  if (suite === 'strandContext') {
    return strandViews('beachcombing', lights).map((shot) => {
      const [x, y, z] = shot.aim
      const distance = Math.hypot(...shot.eye.map((v, i) => v - shot.aim[i]))
      const reach = Math.max(.295, distance * 1.25)
      const side = x < 150 ? -1 : 1
      return {
        ...shot,
        id: shot.id + '-shore',
        eye: [x + side * .94 * reach, y + .44 * reach, z - .34 * reach],
        aim: [x, y + .18 * reach, z],
        fov: 54,
      }
    })
  }
  const frames=[]
  for(const slot of ['morning','rain']){
    function view(id,eye,aim,fov,elapsed=15,exposure=lights[slot]){
      const [time,weather]=exposure
      frames.push({id:slot+'-'+id,time,weather,elapsed,eye,aim,fov})
    }
    if(suite==='breakwaters'){
      view('banks',[1.48,41.93,76.57],[28.78,.12,12.85],54)
      view('bays',[32.36,5.467,43.41],[43.197,.31,25.95],48)
      view('river',[28.03,.243,45.02],[17.14,-.37,25.874],61)
      view('face',[-9.304,.16,57.308],[-16.105,-.523,54.644],51)
      view('tide',[-13.397,-.331,55.689],[-14.861,-.68,54.843],47)
      view('surge',[-13.397,-.331,55.689],[-14.861,-.68,54.843],47,20.036)
      view('casting',[-15.247,-.139,55.307],[-15.115,-.243,54.882],42)
      view('barrel',[-14.918,-.27,55.031],[-15.079,-.23,54.907],45)
      view('bolt',[-15.25,-.111,55.012],[-15.175,-.18,54.875],41)
      view('cherry',[39.66,.293,33.742],[41.154,-.21,33.173],52)
      view('ring',[40.713,-.161,32.893],[41.117,-.261,33.167],44)
      view('foot',[42.242,.966,34.858],[42.292,.183,29.448],56)
      view('cap',[42.181,.689,34.512],[41.351,.319,33.292],43)
      view('bead',[41.135,.368,37.119],[41.353,.288,36.365],52)
      view('walk',[-18.32,.957,52.837],[-28.348,.519,53.44],64)
      view('bend',[9.607,2.122,55.813],[7.451,.102,54.316],45)
      view('ocean',[-87.354,1.904,58.696],[-85.347,-.087,54.353],54)
      view('port',[-102.681,-.035,57.063],[-106.845,-.538,54.148],50)
    }
    if(suite==='beaches'){
      view('south',[112.835,68.391,297.594],[148,.572,190.69],49)
      view('coast',[203.173,6.829,230.368],[158.519,.116,215.596],45)
      view('footprints',[168,1.163,217.81],[169.425,-.273,222.097],54)
      view('streaks',[120.62,1.118,225.704],[131.26,-.48,222.53],44)
      view('dry',[177.884,.632,213.36],[177.727,.02,214.113],45)
      view('grains',[177.884,.198,213.36],[177.846,.02,213.426],40)
      view('bevel',[173.138,1.349,220.619],[170.612,-.144,221.655],46)
      view('shelf',[167.313,.693,223.454],[170.584,-.311,221.72],43)
      view('wrack',[189.823,.242,224.451],[189.035,-.183,223.332],50)
      view('wet',[128.083,-.163,223.659],[129.22,-.453,223.055],41)
      view('swash',[130.07,-.047,224.279],[129.238,-.695,223.6],47)
      view('rising',[130.07,-.047,224.279],[129.238,-.695,223.6],47,18.416)
      view('light',[92.146,.802,220.629],[93.486,-.76,224.34],51,15,slot==='rain'?[750,2]:lights.noon)
      view('dusk',[174.199,.96,220.569],[160.883,-.74,219.613],47,15,slot==='rain'?[1066,3]:lights.dusk)
      view('east',[243.731,1.127,197.452],[231.482,-.129,210.581],49)
      view('west',[43.57,1.362,198.45],[47.611,.162,186.76],51)
    }
    if(suite==='beachcombing'){
      view('drift',[189.949,.684,224.553],[189.045,-.191,223.356],47)
      view('pile',[189.376,.239,223.87],[189.056,-.18,223.353],46)
      view('dollar',[76.276,.077,219.816],[76.2512,-.0466,219.7184],43)
      view('star',[93.112,.352,222.922],[93.087,-.142,222.629],47)
      view('rib',[91.766,.125,222.03],[91.836,.018,221.948],43)
      view('spiral',[177.797,-.156,223.215],[177.797,-.295,223.173],44)
      view('coral',[130.775,-.346,223.039],[130.863,-.461,222.839],46)
      view('tip',[93.412,.083,222.484],[93.287,-.032,222.319],42)
      view('stone',[131.312,-.372,222.971],[131.221,-.507,222.826],39)
      view('grain',[104.517,-.028,224.198],[104.567,-.19,224.094],42)
      view('blades',[189.461,.221,222.948],[189.416,-.021,222.778],44)
      view('kelp',[93.069,.011,223.026],[93.051,-.217,222.866],47)
      view('branch',[188.496,.222,223.115],[188.459,-.013,222.831],46)
      view('end',[188.181,.098,222.951],[188.313,-.013,222.821],38)
      view('log',[197.577,.122,222.763],[197.594,-.182,222.518],46)
      view('line',[188.736,.086,224.079],[189.216,-.177,223.37],54)
    }
  }
  return frames
}
