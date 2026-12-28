// The five named landmarks occupy the same lots in every demonstration
// city. Only lot 624 is restaged, using the existing development renderer.
export function skylineViews(suite, lights) {
  const samples=[]
  for(const moment of ['morning','rain']){
    const [time,weather]=lights[moment]
    const shot=(lot,name,eye,aim,fov,progress)=>samples.push({lot,time,weather,id:moment+'-'+name,eye,aim,fov,progress})
    if(suite==='compass'){
      for(const [side,x,z] of [['south',0,1],['east',1,0],['north',0,-1],['west',-1,0]]){
        shot(1,side,[x*66,44,z*66],[0,30,0],59)
        shot(1,side+'-crown',[x*18.37,61.231,z*18.37],[0,56.266,-1.4],47)
      }
    }
    if(suite==='icons'){
      shot(1,'spire',[20.5,37,66],[.08,29,0],57)
      shot(1,'mast',[6.845,62.76,6.891],[0,61.93,-1.4],52)
      shot(1,'sill',[8.418,31.716,6.626],[2.406,29.154,2.165],46)
      shot(1,'lobby',[3.173,1.307,11.057],[.029,1.845,6.455],44)
      shot(2,'twin',[-15.3,34.3,41.946],[0,21,.43],52)
      shot(2,'garden',[3.081,34.96,9.114],[.032,30.526,1.397],42)
      shot(2,'balcony',[1.017,31.54,5.925],[.181,30.482,2.317],43)
      shot(2,'trees',[10.519,43.891,8.131],[4.675,40.213,1.021],46)
      shot(6,'needle',[-23.841,21.547,49.142],[0,22.012,0],51)
      shot(6,'capsule',[9.092,34.373,8.114],[.03,28.988,.06],44)
      shot(6,'radome',[3.897,38.873,4.17],[0,37.408,.12],46)
      shot(6,'landing',[3.451,29.086,7.498],[.087,28.292,3.903],38)
      shot(6,'legs',[3.154,3.287,7.917],[.837,6.571,.644],58)
      shot(5,'opera',[12.473,6.841,19.928],[.247,4.912,0],44)
      shot(5,'foyer',[1.641,1.218,10.817],[.08,1.562,5.812],44)
      shot(5,'side',[-16.187,5.93,1.125],[0,5.526,0],52)
      shot(5,'back',[8.825,8.305,-15.495],[0,4.323,-1.583],45)
      shot(5,'plan',[0,20.11,.8],[0,3.75,0],55)
      shot(5,'seams',[3.29,11.293,7.45],[.929,8.448,3.63],43)
      shot(5,'glass',[-1.253,7.462,9.357],[-.196,6.651,4.914],51)
      shot(7,'store',[8.311,4.964,19.692],[.381,4.391,0],44)
      shot(7,'sign',[7.34,6.872,11.39],[2.123,5.7,6.47],44)
      shot(7,'suitcase',[-2.612,1.152,7.164],[-3.548,.844,5.93],47)
      shot(7,'light',[3.575,1.091,7.648],[3.258,1.034,5.972],41)
      shot(7,'entry',[.802,1.086,8.999],[0,.938,6.427],46)
    }
    if(suite==='vistas'){
      for(const [lot,name,floor,zone] of [
        [1,'foyer',0],[2,'upper',2],[5,'exhibit',0],[5,'art',0,[3.71,0,1.404,.113]],
        [6,'tower',0],[6,'sight',0,[3.712,3.07,1.227,-.918]],
        [7,'shop',0],[7,'cases',0,[3.894,-2.242,.767,1.043]],[7,'rest',1],
      ])samples.push({lot,time,weather,id:moment+'-'+name,cut:[0,floor],zone})
    }
    if(suite==='building'){
      for(const [i,p] of [0,.083,.164,.172,.333,.39,.556,.672,.865,.995].entries())
        shot(624,'build'+i,[10.592,9.837,13.728],[.098,1.61+5.325*p,.212],58,p)
      shot(624,'foundation',[1.414,1.692,5.895],[.143,.514,3.22],48,.08)
      shot(624,'posts',[4.867,7.466,5.939],[1.643,6.474,2.116],42,.46)
      shot(624,'mesh',[.523,7.784,6.373],[2.076,6.059,2.92],39,.56)
      shot(624,'jib',[5.19,15.317,2.374],[1.937,13.276,-2.844],46,.738)
      shot(624,'lattice',[4.835,6.314,-.135],[3.374,6.312,-2.859],44,.873)
    }
  }
  return samples
}
