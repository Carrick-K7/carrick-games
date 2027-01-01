import { floorViews } from './floorViews.mjs'
import { enterAndReturn } from './immersion.mjs'
import { wheelFollow } from './wheelFollow.mjs'
import { wheelViews } from './wheelViews.mjs'
import { pelagicViews } from './pelagicViews.mjs'
import { lagoonViews } from './lagoonViews.mjs'
import { strandViews } from './strandViews.mjs'
import { seaViews } from './seaViews.mjs'
import { farmViews } from './farmViews.mjs'
import { slopeViews, hikeViews, hikerView } from './slopeViews.mjs'
import { hedgeViews } from './hedgeViews.mjs'
import { canopyViews } from './canopyViews.mjs'
import { fieldViews } from './fieldViews.mjs'
import { marineViews } from './marineViews.mjs'
import { flightViews } from './flightViews.mjs'
import { skylineViews } from './skylineViews.mjs'
import { railViews } from './railViews.mjs'
import { fleetViews } from './fleetViews.mjs'
import { quayViews } from './quayViews.mjs'
import { roadViews } from './roadViews.mjs'
import { landmarkViews } from './landmarkViews.mjs'
// Usage (inside the repository browser lock):
// node games/utopia/tests/artCapture.mjs <build directory or offline HTML> <new output> [suite] [width]
// Never updates a reference in the repository. Camera parameters belong to the game.
import { chromium } from 'playwright-core'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { cityView, cityViews, walkView } from './cityViews.mjs'
import { cafeView } from './cafeView.mjs'
import { serviceViews, prepareServices } from './civicViews.mjs'

const [, , input, output, suite = 'cafe', pixels = '1920'] = process.argv
assert(input && output && Number(pixels) > 0)
const base = resolve(input), dest = resolve(output), width = Number(pixels)
const revision = /^live-([0-9a-f]{40})$/.exec(input)?.[1]
const offline = !revision && (await stat(base)).isFile()
const url = revision ? 'https://games.carrick7.com/utopia/' : offline ? pathToFileURL(base).href : 'https://localhost/utopia/'
const lights = { morning: [572, 0], noon: [750, 0], dusk: [1066, 0], rain: [1215, 3] }
const samples = suite === 'city' ? [...cityViews] : []
const storeys = ['floorSun','floorRain','floorDetail'].includes(suite)
if (storeys) samples.push(...floorViews(suite,lights))
if (['icons','vistas','building','compass'].includes(suite)) samples.push(...skylineViews(suite,lights))
if (['airframes','terminal','gates'].includes(suite)) samples.push(...flightViews(suite,lights))
if (['oceanEye','capsule','baskets'].includes(suite)) samples.push(...wheelViews(suite,lights))
if (suite === 'capsule') samples.push(...wheelFollow(lights))
if (['schoolfish','carapace','eagleRay','waterline'].includes(suite)) samples.push(...pelagicViews(suite,lights))
if (['patches','polyps','snell'].includes(suite)) samples.push(...lagoonViews(suite,lights))
if (['breakwaters','beaches','beachcombing','strandContext'].includes(suite)) samples.push(...strandViews(suite,lights))
if (['waves','harbours','wake'].includes(suite)) samples.push(...seaViews(suite,lights))
if (['cottages','crops','harvest'].includes(suite)) samples.push(...farmViews(suite,lights))
if (suite === 'hike') samples.push(...hikeViews())
if (['granite','snowfall','rushes'].includes(suite)) samples.push(...slopeViews(suite,lights))
if (['shrubbery','forestFloor','ecotone'].includes(suite)) samples.push(...hedgeViews(suite,lights))
if (['canopy','specimen','thicket'].includes(suite)) samples.push(...canopyViews(suite,lights))
if (['herbarium','understory','grassland'].includes(suite)) samples.push(...fieldViews(suite,lights))
if (['vessels','ropeway'].includes(suite)) samples.push(...marineViews(suite,lights))
if (['commuter','platforms'].includes(suite)) samples.push(...railViews(suite,lights))
if (['fleet','running','cockpit'].includes(suite)) samples.push(...fleetViews(suite,lights))
if (['foreshore','serviceRoad','corners'].includes(suite)) samples.push(...quayViews(suite,lights))
if (['roads','overpasses','furniture'].includes(suite)) samples.push(...roadViews(suite,lights))
if (['landmarks','brickwork','wharves','joinery'].includes(suite)) samples.push(...landmarkViews(suite,lights))
if (['services','instruments','reading','civicLights','civicBeds'].includes(suite)) samples.push(...serviceViews(suite,lights))
if (suite === 'frontage' || suite === 'entry') {
  const shots=[
    ['door',2057,[3.93,1.185,4.18],[2.668,1.179,2.44],39],
    ['key',2057,[3.329,.954,2.635],[3.043,.947,2.208],33],
    ['lamp',2057,[1.481,1.401,2.68],[2.017,1.42,2.28],37],
    ['box',2057,[2.392,.984,2.746],[2.025,.826,2.227],36],
    ['glass',2057,[.441,1.43,3.867],[1.13,1.197,2.135],45],
    ['boot',2057,[3.403,.633,3.489],[2.526,.402,2.488],32],
    ['overhang',2057,[3.75,1.366,3.617],[2.753,1.798,2.405],42],
    ['balcony',2057,[3.43,3.361,6.45],[1.823,2.956,2.196],41],
    ['flat',2057,[5.22,7.78,5.77],[.34,4.82,-.108],38],
    ['gable',24,[-4.48,8.203,5.884],[-1.661,5.924,.066],41],
    ['compact',24,[-4.081,1.242,4.397],[-2.82,1.315,2.12],53],
    ['mirror',24,[.69,1.342,4.568],[.088,1.123,2.37],44],
    ['terrace',24,[3.485,4.451,9.849],[.24,2.443,1.205],57],
    ['pool',22,[-4.342,1.613,5.74],[-1.64,1.338,2.01],47],
    ['villa',35,[1.45,1.36,4.96],[-.053,1.44,2.68],48],
    ['apex',35,[5.934,7.661,6.893],[.038,4.61,.188],47],
    ['lawn',35,[-3.11,2.646,6.846],[-.613,1.202,2.85],59],
    ['elm',2226,[-1.466,1.3,4.285],[-1.922,1.306,2.121],53],
  ]
  const moments=suite==='entry'?['morning','rain']:['morning','dusk','rain']
  for(const moment of moments){
    const [time,weather]=lights[moment]
    for(const [id,lot,eye,aim,fov] of shots.slice(0,suite==='entry'?7:shots.length))
      samples.push({id:moment+'-'+id,lot,eye,aim,fov,time,weather})
  }
}
if(suite==='house' || suite==='fabrics' || suite==='dogs'){
  // Cameras inside a real, occupied dwelling. The shots use the same
  // entry, lamp switch and furnishing path as a visitor walking in.
  const interiors=[
    ['sofa',2057,1,[2.002,1.117,.278],[.48,.653,-.389],44],
    ['welt',2057,1,[1.132,.815,-.116],[.581,.564,-.416],35],
    ['portraits',2057,1,[1.504,1.32,-.701],[.182,1.331,-.36],37],
    ['table',2057,1,[1.336,1.254,.873],[.54,.645,1.596],46],
    ['orange',2057,1,[.968,.958,1.289],[.571,.722,1.666],33],
    ['lamp',2057,1,[1.971,.971,1.032],[1.91,1.51,.367],39],
    ['rug',2057,1,[1.508,1.579,.695],[1.88,.251,-.396],54],
    ['stairs',2057,1,[2.432,1.136,1.691],[3.312,1.056,-.196],56],
    ['piano',2057,1,[1.467,3.194,-1.867],[1.915,2.677,-2.72],43],
    ['reading',2057,1,[1.561,2.983,-.276],[.497,2.588,.387],42],
    ['chest',2057,1,[1.752,1.185,-2.991],[3.356,.92,-2.482],51],
    ['divider',2057,1,[2.252,1.116,-.74],[1.895,1.047,-1.81],62],
    ['books',2057,1,[2.608,2.779,-1.909],[3.431,2.64,-2.304],44],
    ['vinyl',35,0,[.978,1.511,1.617],[1.408,.936,2.203],48],
    ['screen',22,0,[.272,3.068,-1.944],[-.338,2.728,-2.873],45],
    ['narrow',24,0,[-2.499,1.28,1.679],[-2.455,1.03,-.571],68],
  ]
  const pets=[
    ['puppy',22,0,[-.463,.743,1.313],[-.183,.484,.592],36],
    ['dish',22,0,[-1.229,.619,.662],[-.68,.285,.282],30],
    ['basket',22,0,[.003,.896,-.158],[-.617,.342,-.781],41],
    ['friend',36,1,[1.101,.644,1.582],[1.726,.498,1.046],36],
    ['play',47,0,[-1.186,1.013,1.824],[-1.811,.423,1.007],42],
    ['snack',22,0,[-1.028,.535,.832],[-.563,.397,.282],34,['eat',-.125,1.69,Math.PI,1.38]],
    ['dream',22,0,[-.175,.743,-.13],[-.613,.388,-.784],37,['sleep',-.27,2.76,-Math.PI/2,1.55]],
    ['throw',22,0,[.554,.625,-.554],[-.187,.412,-.663],44,['ball',.16,2.567,Math.PI/2,.83]],
    ['return',22,0,[.165,.567,.12],[-.178,.497,-.523],34,['carry',.16,2.51,-Math.PI/2,.43]],
    ['paws',22,0,[.213,.371,.331],[-.152,.296,.118],27,['stroll',.16,1.86,-Math.PI/2,.38]],
    ['tag',22,0,[-.462,.467,1.105],[-.171,.39,.631],34,['rest',.16,1.42,-Math.PI/2,7.32]],
  ]
  const lineup=suite==='dogs'?pets:suite==='fabrics'?interiors.slice(0,7):interiors
  for(const moment of ['morning','rain']){
    const [time,weather]=lights[moment],lamp=moment==='rain'
    for(const [key,lot,enter,eye,aim,fov,pet] of lineup)
      samples.push({id:moment+'-'+key,time,weather,lamp,lot,enter,eye,aim,fov,pet})
    if(suite==='house')for(const [lot,j,floor] of [[2057,1,0],[2057,1,1],[24,0,0],[35,0,0],[22,0,1]]){
      samples.push({id:[moment,'cut',lot,j,floor].join('-'),time,weather,lamp,lot,cut:[j,floor]})
    }
  }
}
if(['skyline','podiums','belvedere','workplaces','hospitality'].includes(suite)){
  const towers=[[11,32],[8,37],[12,28],[15,22],[13,45],[9,26]]
  const hotels=[[29,18],[10,16],[16,14]]
  for(const moment of ['morning','rain']){
    const [time,weather]=lights[moment]
    if(suite==='hospitality'){
      for(const [lot,title,floor,zone] of [
        [11,'reception',0,[3.77,-.28,1.03,-2.588]],
        [15,'lounge',0,[3.64,.086,.683,.21]],
        [8,'studio',1,[3.75,2.14,.886,1.473]],
        [12,'wheels',1,[3.8,-1.85,.6,1.911]],
        [13,'meeting',2,[3.8,.33,.771,.16]],
        [9,'present',2,[2.618,.341,1.313,-1.674]],
        [10,'checkin',0,[3.33,0,1.39,-2.664]],
        [16,'chair',1,[3.71,1.33,.733,1.943]],
        [29,'beds',1,[3.78,-.182,1.083,-1.752]],
        [10,'blue',1,[2.31,-.592,1.018,-1.184]],
        [16,'brick',1,[3.66,.331,.982,-1.442]],
      ])samples.push({lot,time,weather,id:moment+'-'+title,cut:[0,floor],zone})
      continue
    }
    if(suite==='belvedere'){
      for(const [lot,title,eye,aim,fov] of [
        [11,'arc',[3.674,10.145,4.839],[1.208,9.342,2.743],46],
        [8,'step',[4.991,24.459,4.969],[1.974,21.844,1.184],48],
        [12,'span',[.981,13.437,6.648],[.173,11.474,.269],46],
        [15,'roll',[5.717,11.316,3.009],[1.643,9.455,.391],44],
        [13,'bearing',[3.679,10.243,4.269],[3.181,9.912,3.242],38],
        [13,'lamp',[.861,40.946,5.037],[-.174,39.091,2.685],41],
        [10,'coping',[2.636,17.362,2.486],[1.612,16.339,.947],43],
        [16,'vent',[1.641,14.534,4.861],[1.656,13.167,3.182],46],
        [12,'clamps',[.815,12.68,3.238],[.488,12.331,2.034],44],
        [13,'joint',[4.803,8.672,4.934],[2.211,8.829,3.119],40],
        [9,'terrace',[4.328,14.931,6.824],[1.954,12.77,1.872],46],
        [12,'lobby',[.851,1.353,4.679],[.17,1.19,2.616],42],
        [11,'pilaster',[4.206,1.79,5.347],[2.99,1.037,3.377],50],
        [8,'canopy',[.26,.83,4.624],[.498,1.918,2.746],56],
        [10,'pool',[3.65,18.945,4.659],[.244,16.323,.539],48],
        [16,'clay',[3.162,15.885,4.425],[.549,13.885,.103],49],
        [29,'sea',[2.901,11.727,6.661],[1.453,10.079,2.615],50],
      ])samples.push({id:moment+'-'+title,lot,time,weather,eye,aim,fov})
      continue
    }
    for(const [lot,h] of [...towers,...hotels]){
      const base={lot,time,weather}, id=moment+'-'+lot+'-'
      const guest=hotels.some(t=>t[0]===lot)
      if(suite==='podiums'){
        samples.push({...base,id:id+'entry',eye:[.851,1.457,8.561],aim:[.137,1.772,2.56],fov:49})
        samples.push({...base,id:id+'face',eye:[3.811,3.513,7.269],aim:[1.106,1.675,2.135],fov:49})
      }else if(suite==='skyline'){
        samples.push({...base,id:id+'sum',eye:[h*.474+7,h*1.02,h*.493+9],aim:[0,h*.596,0],fov:57})
        samples.push({...base,id:id+'top',eye:[5.96,h+5.91,7.456],aim:[0,h+.435,.202],fov:52})
        samples.push({...base,id:id+'bay',eye:[4.658,h*.52+1.653,6.998],aim:[.463,h*.52,1.66],fov:46})
      }else{
        for(let f=0;f<(guest?2:3);f++)samples.push({...base,id:id+'floor'+f,cut:[0,f]})
      }
    }
  }
}
if(['market','goods','windows'].includes(suite)){
  const stores=[19,17,18,20,23,27,31,43,54]
  for(const moment of ['morning','rain']){
    const [time,weather]=lights[moment]
    for(const [style,lot] of stores.entries()){
      const opts={lot,weather,time}
      const enter={...opts,enter:0,lamp:moment==='rain'}
      const id=moment+'-'+lot+'-'
      if(suite==='windows'){
        samples.push({...opts,id:id+'walkup',eye:[1.692,1.268,5.376],aim:[.755,1.349,2.451],fov:52})
        samples.push({...opts,id:id+'canvas',eye:[-2.146,2.662,3.986],aim:[-1.558,1.952,2.638],fov:48})
        continue
      }
      const h=[.85,.82,.993,.896,.838,.838,.85,.796,.904][style]
      samples.push({...enter,id:id+'table',eye:[1.389,1.227,.641],aim:[1.77,h,1.371],fov:41})
      samples.push({...enter,id:id+'counter',eye:[-.272,1.337,.27],aim:[.327,h+.153,-.806],fov:39})
      if(suite==='goods')continue
      samples.push({...enter,id:id+'shelf',eye:[1.27,1.455,-.837],aim:[1.906,1.447,-1.802],fov:56})
      samples.push({...enter,id:id+'till',eye:[.679,1.22,.524],aim:[-.987,1.079,-.992],fov:53})
      samples.push({...opts,id:id+'section',cut:[0,0],lamp:moment==='rain'})
    }
  }
}
if(suite==='merchandise'){
  for(const moment of ['morning','rain']){
    const [time,weather]=lights[moment]
    for(const [lot,name,eye,aim,fov] of [
      [17,'turns',[2.176,1.063,1.019],[1.875,.749,1.368],34],
      [18,'tulips',[1.31,1.233,1.022],[1.745,1.062,1.368],36],
      [20,'pages',[-1.952,1.367,1.054],[-1.739,.721,1.368],44],
      [23,'peel',[1.477,1.08,1.004],[1.623,.78,1.361],41],
      [27,'soup',[1.614,1.322,1.088],[1.558,.825,1.361],41],
      [31,'spout',[2.249,1.087,1.274],[1.77,.835,1.361],38],
      [43,'stylus',[2.135,.973,1.04],[1.913,.747,1.333],36],
      [54,'lip',[1.843,.777,.773],[1.75,.887,1.359],37],
    ])samples.push({id:moment+'-'+name,lot,time,weather,enter:0,lamp:moment==='rain',eye,aim,fov})
  }
}
if (suite==='nursery'){
  for(const moment of ['morning','rain']){
    const [time,weather]=lights[moment]
    for(const [id,eye,aim,fov] of [
      ['engine',[-2.508,1.784,-1.847],[-3.148,1.626,-2.089],41],
      ['blocks',[-2.573,1.856,-2.155],[-3.142,1.669,-2.442],34],
      ['handle',[-2.301,1.137,-1.928],[-2.94,.938,-2.16],38],
      ['panel',[-.316,1.32,-.136],[-.763,1.111,-1.197],52],
      ['loft',[1.103,3.046,-1.916],[1.214,2.372,-2.52],45],
    ])samples.push({id:moment+'-'+id,time,weather,lamp:moment==='rain',lot:2198,enter:0,eye,aim,fov})
    samples.push({id:moment+'-family',time,weather,lamp:moment==='rain',lot:2198,cut:[0,0]})
  }
}
if (suite==='supper'){
  for(const meal of [true,false]){
    const approach=meal?[1.541,1.107,.951]:[1.954,1.095,-.063]
    const target=meal?[.524,.715,1.381]:[.571,.825,-.443]
    for(const t of (meal?[.05,.4,.8,1.1,1.5,1.85,2.1,4.6]:[.05,.4,.8,1.075,1.3,3.2])){
      samples.push({id:(meal?'stool':'seat')+'-'+Math.round(t*100),supper:[meal,t],lot:2057,
        time:1095,weather:0,eye:approach,aim:target,fov:meal?58:53})
    }
  }
  samples.push({id:'meal-detail',supper:[true,3],lot:2057,time:1095,weather:0,
    eye:[1.018,1.027,1.28],aim:[.511,.731,1.623],fov:38})
  samples.push({id:'back-detail',supper:[false,3],lot:2057,time:1095,weather:0,
    eye:[1.113,.833,-.962],aim:[.541,.672,-.502],fov:44})
}
if (suite === 'yards') {
  const ground = [
    ['scope',2057,[1.981,3.615,3.621],[2.92,2.926,2.49],34],
    ['flowers',2057,[1.416,3.467,3.41],[.755,2.888,2.511],36],
    ['rack',26,[-1.841,2.883,3.576],[-2.149,2.331,2.511],36],
    ['washing',71,[-2.46,1.17,4.163],[-1.798,.535,3.112],36],
    ['can',63,[-1.51,.65,3.733],[-1.79,.315,3.079],35],
    ['patio',72,[1.462,3.578,2.083],[.562,2.858,1.61],36],
    ['cycle',35,[-1.165,.899,4.065],[-1.794,.396,3.095],29],
    ['spokes',56,[-3.404,2.858,3.579],[-2.98,2.314,2.524],33],
    ['basin',22,[3.248,2.582,6.21],[1.355,.327,3.062],40],
    ['ladder',22,[1.171,1.288,4.914],[2.721,.366,3.112],30],
    ['veranda',22,[3.581,4.57,6.381],[-.494,2.595,.818],50],
    ['seam',2057,[3.785,6.965,2.024],[1.558,4.962,-.89],38],
    ['flue',24,[-1.382,7.571,.053],[-2.552,6.321,-1.64],37],
    ['hip',35,[.275,6.88,.904],[-1.226,4.958,-.834],47],
    ['vent',22,[1.393,6.848,-.896],[-.172,5.059,-2.182],43],
  ]
  for(const moment of ['morning','dusk','rain']){
    const [time,weather]=lights[moment]
    for(const [id,lot,eye,aim,fov] of ground)
      samples.push({id:moment+'-'+id,lot,eye,aim,fov,time,weather})
  }
}
if (suite === 'light' || suite === 'lamps') {
  const byName = key => cityViews.find(v=>v.id.startsWith(key+'-'))
  for (const [name, [time, weather]] of Object.entries(lights)) {
    if (suite === 'lamps' && !['morning','rain'].includes(name)) continue
    for (const [where, shot] of [
      ['cafe', { view: 'door', phase: 'brew', lot: 19 }],
      ['counter', { view: 'counter', phase: 'brew', lot: 19 }],
      ['section', { view: 'section', phase: 'brew', lot: 19 }],
      ['lounge', { lot: 2057, enter: 1 }],
      ['home', byName('S02')],
      ['upstairs', { lot: 2057, cut: [1,1] }],
      ['shop', byName('S04')],
    ]) {
      for (const lamp of [false,true]) samples.push({ ...shot, time, weather, lamp, id: [name,where,lamp?'on':'off'].join('-') })
    }
    if (suite === 'light'){
      for (const key of ['S01','S06','S07','S09','S12','S22']) {
        const shot=byName(key)
        samples.push({ ...shot, time, weather, id: [name,shot.id].join('-') })
      }
    }
  }
}
if (suite === 'portrait') {
  for (const [id,rig,fov] of [
    ['front',[.76,.16,.83,.829],36], ['side',[.262,.812,.754,.794],35],
    ['coat',[.673,-.461,.615,.519],31], ['back',[-.714,.6,.794,.657],39],
    ['shoes',[.451,.545,.164,.123],25],
  ]) samples.push({id:'ma-'+id,track:'portrait',rig,fov,time:700,weather:0,step:0})
}
if (suite === 'showers') {
  for (const [person,time] of [[44,700],[7,492],[38,492]]) {
    for(const [key,rig,fov] of [
      ['carry',[1.807,-1.11,1.682,.863],49], ['silk',[-.495,1.341,2.211,1.271],45],
      ['below',[1.139,.674,1.017,1.287],47], ['grip',[.676,.666,.63,.556],35],
    ]) samples.push({id:'shower-'+person+'-'+key,person,time,track:'showers',rig,fov,weather:3,step:0})
  }
}
if (suite === 'neighbors') {
  const rows=[
    [19,700,.977],[44,700,1.011],[9,700,.964],[23,700,.96],[45,700,1.036],[2,700,1.023],[5,700,.981],[405,492,.95],
    [108,492,.96],[57,492,.983],[38,492,.98],[4,492,.957],[7,492,1.03],[24,492,.984],
  ]
  for(const [person,time,h] of rows) {
    for (const [key,front,side,aim,fov] of [['face',.81,.294,.828,36],['outfit',1.18,-.54,.596,47]]) {
      const id='neighbor-'+person+'-'+key, rig=[front,side,aim*h+.046,aim*h]
      samples.push({id,rig,track:'portrait',person,time,step:0,fov,weather:0})
    }
  }
}
if (suite === 'bedtime') {
  for(const step of [.21,.51,.82,1.02,1.17,1.29,1.42,1.54,1.68,1.76,1.81,1.87,1.93,1.97,2.02,2.07]) {
    samples.push({id:'settling-'+Math.round(100*step),time:1365,weather:0,follow:'马雨桐',lot:2057,tuck:step,bedLamp:true,
      bedRig:[1.91,1.29,.648,.598,-.062,52]})
  }
}
if (suite === 'sleep' || suite === 'portrait') {
  for (const [id,bedRig] of [
    ['foot',[.81,.946,.749,.538,-.086,46]],
    ['side',[.89,.736,-.371,.615,-.316,35]],
    ['face',[.482,1.189,-.189,.704,-.397,41]],
    ['loft',[.439,1.32,.525,.512,-.096,51]],
  ]) for(const bedLamp of [false,true]) {
    samples.push({id:'rest-'+id+(bedLamp?'-on':'-off'),follow:'马雨桐',lot:2057,time:1365,weather:0,bedRig,bedLamp})
  }
  samples.push(cityViews.find(v=>v.id==='S05-bed'))
}
if (suite === 'walk') {
  for(const [track,time,rig] of [['lunch',700,[1.49,.95,.597,.52]],['work',492,[.43,-1.16,.311,.356]]])
    for(let step=0;step<19;step++) samples.push({track,time,weather:0,step,rig,id:track+'-'+String(step).padStart(2,'0')})
}
if (suite === 'service') {
  const scenes = [
    ['pantry', 'fetch', .47], ['board', 'prep', .79], ['board', 'cut', .62],
    ['board', 'plate', .51], ['detail', 'brew', .94], ['counter', 'serve', .28],
    ['tray', 'serve', .51], ['tray', 'serve', .95], ['till', 'serve', .88],
    ['chairs', 'serve', .98], ['section', 'serve', .96], ['door', 'serve', .93],
  ]
  for (const [name, [time, weather]] of [['morning', lights.morning], ['rain', lights.rain]]) {
    for (const [view, order, phase] of scenes)
      samples.push({ id: [name, view, order, Math.round(phase * 100)].join('-'), view, order, phase, time, weather })
  }
}
if (suite === 'casting') {
  for (const [name, eye, aim, fov] of [
    ['blade', [1.3, 1.96, 3.61], [2.98, 2.09, 3.31], 32],
    ['edge', [4.07, 1.91, 4.21], [2.97, 2.13, 3.27], 38],
    ['pavement', [.87, 1.18, 5.72], [1.41, 1.69, 2.46], 54],
  ]) for (const time of [572, 1066, 1215])
    samples.push({ id: name + '-' + time, eye, aim, fov, lot: 19, time, weather: time === 1215 ? 3 : 0 })
}
if (['cafe', 'quick', 'path'].includes(suite)) {
  for (const [name, [time, weather]] of Object.entries(lights)) {
    if (suite !== 'cafe' && name !== 'morning') continue
    const views = suite === 'path' ? ['counter', 'detail', 'section'] : ['door', 'counter', 'detail', 'section', 'aerial', 'mobile']
    for (const view of views) {
      for (const phase of suite === 'path' ? ['approach', 'brew', 'foam', 'idle'] : ['brew']) {
        samples.push({ id: [name, view, phase].join('-'), view: view === 'mobile' ? 'counter' : view, time, weather, phase, mobile: view === 'mobile' })
      }
    }
  }
}
assert(samples.length, 'Unknown suite')
await mkdir(dest)
const browser = await chromium.launch({
  headless: true, channel: process.env.ART_BROWSER || (process.platform === 'win32' ? 'msedge' : undefined),
  args: ['--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
})
try {
  const desktop = { width, height: Math.round(width * 9 / 16) }
  const page = await browser.newPage({ viewport: desktop, deviceScaleFactor: 1 })
  page.setDefaultTimeout(75000)
  const errors = [], rows = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 1200)) })
  const production = new Set()
  const probe=process.argv.includes('--interrupted')&& !revision && !offline ?
    (await import('./materialRecovery.mjs')).recoveryProbe() : null
  await page.route('**/*', r => {
    const u = new URL(r.request().url())
    if (revision) {
      if (u.origin !== 'https://games.carrick7.com') return r.abort()
      if (u.pathname === '/utopia/') return r.continue()
      if (!u.pathname.startsWith('/utopia/releases/') || !u.pathname.includes('/' + revision + '/')) {
        errors.push('Unpinned production request ' + u.pathname)
        return r.abort()
      }
      production.add(u.pathname)
      return r.continue()
    }
    if (offline && u.protocol === 'file:') return r.continue()
    if (offline || u.origin !== 'https://localhost' || !u.pathname.startsWith('/utopia/')) return r.abort()
    const path = resolve(base, u.pathname.slice(8) || 'index.html')
    assert(path.startsWith(base + sep))
    const map=/\/(mapleSurface|kilnSurface|loomSurface|limestone|brick|asphalt|sward|gneiss|backwash)-[^/]+\.png$/.exec(u.pathname)
    if(probe && map)return probe.respond(r,path,map[1])
    return r.fulfill({ path })
  })
  await page.addInitScript(() => {
    let seed = 3159
    Math.random = () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296 }
  })
  await page.goto(url + '?qa=1&quality=2')
  await page.waitForFunction(() => window.game?.first)
  const gpu = await page.evaluate(() => game.gpuName)
  if (storeys || ['services','instruments','civicLights','civicBeds'].includes(suite)) await prepareServices(page)
  console.log(browser.version(), gpu)
  const finish = process.argv.includes('--uniform') ? 'uniform' : process.argv.includes('--roughness') ? 'roughness' : 'original'
  if(suite==='nursery'){
    const home=await page.evaluate(()=>{
      const w=game.world
      w.life.meet(w,w.life.featured(w))
      w.life.advance(w,4)
      return w.people.find(p=>p.age===0)?.home?.id
    })
    assert.equal(home,2198)
  }
  if(await page.evaluate(()=>!!game.display.u.backwash))
    await page.waitForFunction(()=>game.display.u.backwash.value.image?.naturalWidth===2048)
  const mineral = await page.evaluate(() => !!game.display.u.gneiss)
  if (mineral) await page.waitForFunction(() => game.display.u.gneiss.value.image?.naturalWidth === 2048)
  const lawn = await page.evaluate(() => !!game.display.u.sward)
  if (lawn) await page.waitForFunction(() => game.display.u.sward.value.image?.naturalWidth === 2048)
  const street = await page.evaluate(() => !!game.display.u.asphalt)
  if (street) await page.waitForFunction(() => game.display.u.asphalt.value.image?.naturalWidth === 2048)
  const wall = await page.evaluate(() => !!game.display.u.brick)
  if (wall) await page.waitForFunction(() => game.display.u.brick.value.image?.naturalWidth === 2048)
  const stone = await page.evaluate(() => !!game.display.u.limestone)
  if (stone) await page.waitForFunction(() => game.display.u.limestone.value.image?.naturalWidth === 2048)
  const cloth = await page.evaluate(() => !!game.display.u.loomSurface)
  if (cloth) await page.waitForFunction(() => game.display.u.loomSurface.value.image?.naturalWidth === 2048)
  const clay = await page.evaluate(() => !!game.display.u.kilnSurface)
  if (clay) await page.waitForFunction(() => game.display.u.kilnSurface.value.image?.naturalWidth === 2048)
  const layer = await page.evaluate(() => !!game.display.u.mapleSurface)
  if (layer) {
    await page.waitForFunction(() => game.display.u.mapleSurface.value.image?.naturalWidth)
    const dimensions = await page.evaluate(mode => {
      const tex = game.display.u.mapleSurface.value, img = tex.image
      const width = img.naturalWidth, height = img.naturalHeight
      if (mode !== 'original') {
        // Keep the shader and base colour identical. Only replace data in
        // this isolated page, never generate or overwrite an app asset.
        const canvas = document.createElement('canvas')
        Object.assign(canvas, { width, height })
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0)
        const pixels = ctx.getImageData(0, 0, width, height)
        for (let i = 0; i < pixels.data.length; i += 4) {
          if (mode === 'uniform') pixels.data[i] = 111
          pixels.data[i + 1] = pixels.data[i + 2] = 128
        }
        ctx.putImageData(pixels, 0, 0)
        tex.image = canvas
        tex.needsUpdate = true
      }
      return [width, height]
    }, finish)
    assert.deepEqual(dimensions, [2048, 1024])
  } else assert.equal(finish, 'original')
  if(probe)await probe.verify(page)
  const native = process.argv.includes('--native')
  const resize = async () => page.evaluate(full => {
    const d = game.display
    d.resize()
    if (!full || (game.canvas.width === innerWidth && game.canvas.height === innerHeight)) return
    // Diagnostic 1:1 raster above the player's normal pixel cap. Keep
    // post-processing texels, shadows and the mirror in the correct space.
    const x = innerWidth, y = innerHeight
    d.r.setSize(x, y, false)
    d.target.setSize(x, y)
    d.glow.setSize(Math.ceil(x / 4), Math.ceil(y / 4))
    const fraction=d.refraction?.target ? .875 : .54
    d.reflection.setSize(Math.ceil(x * fraction), Math.ceil(y * fraction))
    d.fx.pixel.value.set(1 / x, 1 / y)
  }, native)
  if (native) await resize()
  let mobile = false, stage = 0
  for (const s of samples) {
    if(s.stage>stage){
      const result=await page.evaluate(()=>{
        const before=game.world.lots.length
        const message=game.expandCity(true)
        return {message,stage:game.world.era.stage,balance:game.world.money.balance,added:game.world.lots.length-before}
      })
      assert.equal(result.stage,s.stage,result.message)
      assert(result.added>0)
      assert.equal(result.balance,s.stage===1?320000:0)
      stage=s.stage
      if(native)await resize()
    }
    if (!!s.mobile !== mobile) {
      mobile = !!s.mobile
      await page.setViewportSize(mobile ? { width: 390, height: 844 } : desktop)
      await resize()
    }
    if (s.welcome) {
      await page.goto(url + '?qa=welcome')
      await page.locator('#welcome #enter').waitFor()
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: join(dest, s.id + '.png'), animations: 'disabled' })
      assert.deepEqual(errors, [])
      rows.push({ id: s.id, size: [desktop.width, desktop.height] })
      continue
    }
    const row = await page.evaluate(s.under!==undefined ? enterAndReturn : s.hike ? hikerView : s.track ? walkView : s.view ? cafeView : cityView, s)
    if (typeof s.lamp === 'boolean') assert.equal(row.lamp, s.lamp)
    if (s.bedRig) assert.equal(row.lamp,s.bedLamp)
    assert.equal(row.time, s.time)
    assert.equal(row.weather, s.weather)
    if (native) assert.deepEqual(row.size, mobile ? [390, 844] : [desktop.width, desktop.height])
    assert(row.calls > 0 && row.triangles > 0)
    await page.screenshot({ path: join(dest, s.id + '.png'), animations: 'disabled' })
    assert.deepEqual(errors, [])
    rows.push({ id: s.id, ...row })
    console.log(s.id, row.size, row.stage, row.calls, row.triangles)
  }
  if (revision) {
    assert([...production].some(path => path.endsWith('.js')), 'No immutable game script')
    if (mineral) assert([...production].some(path => path.includes('gneiss-')), 'Missing mineral map')
    if (lawn) assert([...production].some(path => path.includes('sward-')), 'Missing meadow surface')
    if (street) assert([...production].some(path => path.includes('asphalt-')), 'Missing basalt aggregate')
    if (wall) assert([...production].some(path => path.includes('brick-')), 'Missing campus clay')
    if (stone) assert([...production].some(path => path.includes('limestone-')), 'Missing architectural stone')
    if (cloth) assert([...production].some(path => path.includes('loomSurface-')), 'Missing upholstery')
    if (clay) assert([...production].some(path => path.includes('kilnSurface-')), 'Missing kiln map')
    if (layer) assert([...production].some(path => path.includes('mapleSurface-')), 'Missing maple map')
  }
  const report = { browser: browser.version(), gpu, offline, native, layer, finish, revision, production: [...production], rows }
  await writeFile(join(dest, 'frames.json'), JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
