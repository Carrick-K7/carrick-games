/** The two benches are symmetric about the floor axis. Look past each
 * support to the seat and inspect the surrounding group from bed and glass. */
export const bayViews={};
for(const guest of [false,true]){
  const suite=guest?'guest':'master';
  const w=guest?2.4:2;
  const bench=[guest?-15.7:-18.3,guest?-17.15:5.3];
  const chair=guest?[-8.2,-16.2]:[-12.2,4.85];
  const table=guest?[-10.5,-12.2]:[-11.35,6.65];
  const carpet=guest?[-10.5,-11.35]:[-10.7,6.1];
  function frame(key,position,target,fov){
    const name='resting-'+suite+'-'+key;
    if(Object.hasOwn(bayViews,name))throw Error(name);
    const rise=([x,y,z])=>[x,y+3.6,z];
    bayViews[name]={name,position:rise(position),target:rise(target),fov};
  }
  const view=([x,z])=>(name,a,b,c,u,v,t,lens)=>
    frame(name,[x+a,b,z+c],[x+u,v,z+t],lens);
  const eye=view(bench),cut=w*.37;
  eye('bench',-.82,1.263,1.892,0,.342,.02,48);
  eye('window',1.693,.852,1.31,.24,.396,-.042,47);
  eye('seat',.084,1.382,.384,-.128,.509,0,52);
  eye('end',w/2+.569,.344,.106,cut,.326,.069,37);
  eye('bow',-w/2-.407,.24,.203,-cut,.194,.038,35);
  eye('spring',w/2+.166,.198,.42,cut,.302,.112,29);
  eye('sole',-cut+.203,.067,.461,-cut,guest?.028:.047,.202,27);
  eye('stretcher',-.247,.148,.752,-.047,.256,.02,32);
  eye('pin',w/2+.146,.302,.131,cut+.065,.274,0,18);
  eye('slip',-.306,.387,.624,-.59,.385,.241,21);
  eye('gusset',w/2+.183,.541,.612,w/2-.035,.447,.226,29);
  eye('cord',-.033,.558,.453,-.125,.498,.26,21);
  eye('curve',-w/2-.174,.604,.291,-w/2+.081,.49,.212,20);
  const neck=guest?.2607:0;
  eye('tuft',neck+.127,.686,.139,neck,.525,.015,28);
  eye('depression',neck+.239,.582,-.063,neck,.52,0,19);
  eye('cross',-w/2-.18,.597,.167,.276,.49,.034,29);
  const ch=view(chair),angle=guest?1:-1;
  ch('arm',.71,1.053,-.891*angle,.053,.602,.013,56);
  ch('facing',.319,.656,-.551*angle,.184,.515,-.179,32);
  const desk=view(table);
  desk('tea',-.814,1.153,.676,-.051,.472,.006,51);
  desk('grain',.303,.916,-.041,.227,.43,.074,41);
  desk('apron',-.963,.421,-.731,-.22,.392,-.317,46);
  const rug=view(carpet);
  const half=guest?1.794:1.994;
  rug('border',-1.273,.378,-half+.473,-1.472,.016,-half+.114,29);
  rug('selvedge',-2.296,.407,-half+.409,-2.591,.026,-half+.097,33);
  if(guest){
    frame('bed',[-20.92,1.106,-12.61],[-14.7,.75,-15.82],57);
    frame('balcony',[-14.407,1.594,-17.784],[-11.88,.671,-12.83],62);
  }else{
    frame('bed',[-18.014,1.08,3.42],[-13.297,.738,6.567],61);
    frame('balcony',[-7.737,1.583,9.668],[-11.493,.727,6.076],66);
  }
}
