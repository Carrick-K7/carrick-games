import { waterScenes } from './marineViews.mjs'

// Use fixed world cameras for both builds, including the boat passes.
// A cut from a follow camera could hide a wake jumping off the transom.
export function seaViews(suite,lights){
  const frames=[]
  for(const slot of ['morning','rain']){
    function add(id,eye,aim,fov,elapsed=15,exposure=lights[slot]){
      const [time,weather]=exposure
      frames.push({id:slot+'-'+id,time,weather,elapsed,eye,aim,fov})
    }
    function follow(i,id,eye,aim,fov){
      const [,t,x,z,a]=waterScenes[i]
      const frame=([u,v,w])=>[x+u*Math.cos(a)+w*Math.sin(a),-.85+v,z-u*Math.sin(a)+w*Math.cos(a)]
      add(id,frame(eye),frame(aim),fov,t)
    }
    if(suite==='waves'){
      const pool=(id,lot,eye,aim,fov,elapsed,exposure=lights[slot])=>{
        const [time,weather]=exposure
        frames.push({id:slot+'-'+id,lot,time,weather,elapsed,eye,aim,fov})
      }
      pool('tiles',22,[1.36,2.588,3.81],[1.35,.35,3.05],48,5.36)
      pool('lip',2003,[.07,1.038,4.012],[2.38,.31,2.993],46,5.36)
      if(slot==='morning'){
        pool('shade',32,[1.668,2.732,3.901],[1.48,.32,3.08],44,5.36,[545,0])
        pool('turn',22,[1.36,2.588,3.81],[1.35,.35,3.05],48,5.93)
      }
      add('bay',[123.2,70.8,314.8],[39.6,-1.2,27.1],47)
      add('shelf',[99,38.743,248.64],[107,-.92,221.42],43)
      add('ripples',[91.428,.094,230.559],[94.218,-.996,224.11],47)
      add('lagoon',[98,5.765,253],[95,-2.866,249],52)
      add('sand',[91.646,1.614,219.34],[94.592,-.781,224.237],45)
      add('foam',[95.684,1.993,225.276],[97.325,-.743,222.228],51)
      add('offshore',[35.569,.177,280.046],[33.183,-.264,241.279],61)
      add('rock',[-227.673,3.984,11.245],[-211.793,-.27,22.15],48)
      add('cove',[-183.559,11.71,54.678],[-198.357,-.764,40.423],47)
      add('shoreline',[-191.14,1.626,36.263],[-198.04,-.682,38.05],54)
      add('canal',[53.741,4.311,-388.241],[60,-.983,-440.22],58)
      add('river',[58.724,18.004,-428.152],[64.331,-1.117,-419.55],44)
      add('horizon',[147,1.69,266],[85,-.26,304],58)
      // Look down the reflected solar direction as well as along the horizon.
      // The lower patch crosses shallow water. The second is offshore.
      if(slot==='morning'){
        add('midday',[95,3.13,233],[95,-.87,235.225],37,14.33,[720,0])
        add('amber',[95,3.13,270],[82.883,-.87,272.375],42,14.33,[1062,0])
        add('highSun',[116,37.13,252],[116,-.87,273.125],34,14.33,[720,0])
        add('lowSun',[116,37.13,252],[.835,-.87,274.566],37,14.33,[1062,0])
      }
      add('underSun',[168,1.512,271],[156,-.118,391],45,15,slot==='morning'?lights.noon:[750,1])
      add('sunset',[84,1.138,275],[31,-.132,284],47,15,slot==='morning'?lights.dusk:[1066,3])
      add('weather',[93.494,.438,225.585],[97.758,-.786,227.771],46,17.3,slot==='morning'?[756,1]:[756,3])
      if(slot==='morning')add('clearing',[93.494,.438,225.585],[97.758,-.786,227.771],46,17.3,[756,4])
      add('clear',[93.494,.438,225.585],[97.758,-.786,227.771],46,17.3,slot==='morning'?[756,0]:[756,2])
    }
    if(suite==='harbours'){
      add('havens',[32.846,35.53,26.712],[31,.39,-19.238],53)
      add('highway',[332.841,8.648,-450.904],[317.325,1.71,-473.465],48)
      add('stay',[328.949,.273,-464.566],[330.322,-.538,-472.769],53)
      add('pile',[330.261,1.246,-468.468],[330.01,-.681,-473.154],39)
      add('girders',[326.532,-.119,-465.049],[312.073,.862,-468.413],54)
      add('gate',[34.595,1.771,-2.521],[17.433,-.483,-6.722],51)
      add('concrete',[19.747,1.238,2.076],[12.926,-.449,-.871],51)
      add('bend',[29.347,1.047,31.372],[40.231,1.626,14.181],53)
      add('terminal',[-176.545,4.644,-44.968],[-161.537,-.535,-17.264],48)
      add('cargo',[-166.618,.49,-45.83],[-162.591,-.839,-41.519],52)
      add('island',[-262,1.626,55.402],[-270.44,-.182,64.511],48,30)
      add('down',[-118.067,1.498,81.633],[-115.272,-.62,75.715],45,75)
      add('pier',[-112.747,1.143,81.736],[-109.588,-.843,76.864],42,75)
      for(let i=0;i<5;i++)add('reflection'+i,[29.636+.58*i,.153,42.052],[15.393,.153,-9.52],49,71+i*.081)
    }
    if(suite==='wake'){
      follow(0,'sail',[-10.68,7.84,5.37],[-3.323,.026,.122],57)
      follow(0,'bow',[2.77,1.838,4.761],[1.351,.139,.199],54)
      follow(1,'riverboat',[-7.827,3.49,-3.352],[-.87,.243,0],52)
      follow(2,'berthed',[-12.31,6.84,10.44],[-3.11,.259,.277],44)
      follow(3,'freight',[-24.395,19.132,-11.16],[-6.879,.936,.343],56)
      follow(3,'stern',[-9.634,3.843,4.663],[-5.311,.279,.531],52)
      follow(3,'stem',[9.658,3.047,4.715],[4.261,.636,0],45)
      follow(6,'ferry',[-15.24,9.66,8.337],[-3.451,.129,0],57)
      follow(6,'tunnels',[-7.347,3.188,.125],[-2.379,.313,.028],51)
      follow(6,'ports',[-4.063,.921,4.373],[-2.613,.09,.558],54)
      follow(7,'barge',[-8.176,4.864,-6.133],[-1.15,.771,0],53)
      follow(8,'sort',[-10.72,6.39,7.11],[-2.668,.141,.131],46)
      for(const t of [48,50,53,56,60,62,64,66])
        add('turn'+t,[-255.03,13.721,57.77],[-265.54,-.51,60.521],58,t)
    }
  }
  return frames
}
