// Stage the stock vehicles in a single lane on the original street. Only
// the transient capture pose changes. Runtime shaders and visibility rules
// remain active, as do the other vehicles and the animated surroundings.
export function fleetViews(suite,lights) {
  const all=[],origin=[-76.47,.108,-77.44]
  const point=a=>a.map((p,i)=>origin[i]+p)
  for(const moment of ['morning','rain']){
    const [time,weather]=lights[moment]
    const view=(model,name,eye,aim,fov,options={})=>all.push({time,weather,id:moment+'-'+name,
      vehicle:{model,origin,...options},eye:point(eye),aim:point(aim),fov})
    if(suite==='fleet'){
      for(const [kind,l] of [2.21,2.3,4.46,3.14,2.41,2.16,1.66,2.34,2.69,2.73,3.41,4.42,2.58,3.26].entries()){
        const u=l*.5,h=[2,3,10,11,13].includes(kind)?1.522:.984
        view(kind,'fleet-'+kind,[u+.942,h,-1.09-u*.563],[.155,h*.467,0],45)
      }
      view(-1,'coupe',[1.496,.607,-1.395],[.073,.318,0],41)
      view(-1,'tail',[-1.626,.489,.825],[-.46,.314,.119],40,{braking:true})
      view(-1,'curb',[.985,.126,-1.283],[.267,.198,-.405],43)
      view(-1,'glass',[.71,.889,-.706],[-.123,.522,-.133],46)
      view(-1,'parked',[-1.792,1.737,-1.731],[-.044,.315,-.143],41)
      view(-1,'wheel',[.783,.297,-.867],[.531,.156,-.419],45,{steer:-.218})
      view(-1,'rolling',[.556,.185,-.85],[.53,.164,-.419],51,{distance:.118})
      view(-1,'hub',[.577,.168,-.648],[.533,.169,-.436],34)
    }
    if(suite==='running'){
      view(0,'alloy',[1.119,.335,-1.133],[.712,.217,-.527],42)
      view(4,'lug',[.703,.199,-.787],[.751,.208,-.565],36)
      view(5,'brake',[.544,.177,-.837],[.594,.168,-.543],31)
      view(6,'tread',[-.493,.239,-.976],[-.538,.193,-.493],50)
      view(1,'taxi',[.281,1.399,-1.121],[0,1.123,0],51)
      view(0,'projector',[1.399,.562,-.422],[1.122,.512,-.31],38)
      view(2,'saloon',[1.532,1.061,-1.469],[.073,1.03,-.114],54)
      view(11,'upper',[.963,1.727,1.196],[-.263,1.627,.193],49)
      view(13,'bus-seat',[-1.173,.988,-1.213],[-.723,.972,.048],41)
      view(9,'camper',[-1.91,1.228,1.311],[-.735,.708,.071],49)
      view(2,'door',[.725,.736,1.986],[1.643,.668,.623],47)
      view(11,'bus',[3.501,1.496,-.731],[2.168,1.122,0],51)
      view(13,'ac',[-1.374,1.951,-.637],[-.569,1.433,0],37)
      for(const [view,coldAt] of [['lift',7.57],['tray',8],['handoff',8.564]]){
        all.push({time,weather,id:moment+'-'+view,coldAt,
          eye:[387.366,1.061,-262.538],aim:[386.123,.752,-263.374],fov:48})
      }
      view(10,'motor',[1.071,2.211,.233],[.652,1.594,.233],37)
      view(10,'cooler',[2.225,1.984,-.949],[.837,1.473,-.041],43)
      view(10,'fresh',[-2.88,1.067,-.707],[-1.667,1.033,-.081],53)
      view(10,'fridge',[-2.871,1.229,1.925],[-.669,.919,.05],47)
      view(10,'latch',[-2.134,.981,.512],[-1.746,.896,.229],48)
      view(3,'fold',[-2.069,1.038,-1.093],[-.885,1.106,-.585],55)
      for(const response of ['health','police','fire'])
        view(12,response,[-1.951,1.363,-2.01],[-.166,.695,0],52,{response})
    }
    if(suite==='cockpit'){
      for(const [name,steer,braking] of [['straight',0,false],['corner',.285,false],['pedal',-.209,true]]){
        all.push({id:moment+'-'+name,time,weather,drive:true,steer,braking})
      }
      for(const [name,eye,aim,fov] of [
        ['dials',[.267,.654,.005],[.519,.578,.016],41],
        ['rim',[.241,.681,-.082],[.417,.602,-.101],39],
        ['controls',[.319,.558,.106],[.407,.572,.063],42],
        ['air',[.317,.673,.216],[.497,.532,.191],37],
        ['bolster',[.295,.784,-.241],[-.031,.596,.211],54],
        ['doorsill',[.188,.641,-.108],[.181,.497,-.377],56],
        ['mirror',[.229,.743,-.39],[.694,.631,-.527],32],
      ])view(-1,name,eye,aim,fov,{pilot:true})
    }
  }
  return all
}
