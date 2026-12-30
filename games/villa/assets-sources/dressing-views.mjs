/** Sight lines are relative to the vanity slab, and to its two sets of
 * accessories. All framing is shared by the baseline and finished scene. */
export const dressingViews={};
const from=(x,y,z)=>[-22.3+x,4.42+y,.59+z];
function eye(k,a,b,c,x,y,z,fov){
  const name='bureau-'+k;
  if(Object.hasOwn(dressingViews,name))throw Error(name);
  dressingViews[name]={name,position:from(a,b,c),target:from(x,y,z),fov};
}
eye('room',.32,.797,2.47,0,-.145,.125,52);
eye('seat',0,.436,.965,-.56,.05,.103,59);
eye('desk',1.05,.735,1.63,-.22,-.08,.067,56);
eye('passage',2.63,.717,1.36,.74,-.035,.021,53);
eye('edge',-1.113,.09,.842,-1.372,-.026,.371,33);
eye('return',1.86,.095,.363,1.491,-.021,.253,32);
eye('lip',-.823,-.106,.84,-1.356,-.047,.382,32);
eye('safe',-.003,.211,.74,-.4,-.041,.387,35);
const l=-1.12;
const tray=(k,a,b,c,x,y,z,f)=>eye(k,l+a,b,c,l+x,y,z,f);
tray('tray',.236,.361,.635,0,.041,.07,42);
tray('service',-.111,.59,.114,0,.024,.074,36);
tray('pouch',.318,.213,.423,.085,.044,.069,37);
tray('gold',-.003,.112,.346,-.152,.052,.095,32);
tray('scent',-.079,.156,.284,-.18,.095,.035,37);
tray('collar',-.284,.164,.135,-.18,.113,.035,33);
tray('cut',-.311,.069,.19,-.18,.064,.035,39);
tray('shoulder',-.213,.105,.204,-.18,.077,.035,30);
tray('concentrate',-.325,.316,-.078,-.17,.079,.037,35);
tray('cream',.036,.152,.301,-.054,.039,.087,29);
tray('seal',.112,.159,-.128,.005,.041,-.003,28);
tray('rouge',.185,.147,.208,.08,.067,.11,26);
tray('case',.061,.119,.259,.043,.043,.098,26);
tray('chain',.297,.193,.158,.162,.021,.063,31);
const brush=(k,a,b,c,x,y,z,f)=>eye(k,1.35+a,b,-.13+c,1.35+x,y,-.13+z,f);
brush('dressing',-.221,.428,.622,-.114,.073,.064,36);
brush('cup',.153,.214,.357,0,.113,0,38);
brush('hair',-.095,.263,.18,0,.19,0,36);
brush('dome',.148,.271,.065,.019,.198,-.019,31);
brush('ferrule',-.154,.228,-.062,-.028,.158,-.022,31);
brush('fan',.05,.224,-.176,.005,.181,-.034,27);
brush('tufts',.017,.411,.088,0,.175,0,36);
brush('bore',-.081,.273,.165,0,.109,.003,31);
brush('band',.154,.127,.128,0,.091,.019,31);
brush('foot',.132,.047,.16,.012,.026,.014,27);
brush('comb',-.272,.278,.093,-.3,.003,.014,36);
brush('teeth',-.187,.097,.158,-.255,.003,.031,25);
brush('point',-.41,.082,.098,-.369,.003,.031,27);
brush('back',-.38,.128,-.114,-.3,.004,-.006,30);
