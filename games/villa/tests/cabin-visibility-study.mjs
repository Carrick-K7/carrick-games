// Inspection only. Give credit for the actual fixed cabin and its instruments,
// not for the steering wheel, an open door or mountains through the windscreen.
// This ID pass never supplies the published comparison pictures, only their mask.
export function cabinVisibilityStudy({driver,width,height}) {
  const g=window.__auditGame,owner=g.scene,world=owner.scene,cam=owner.camera,r=owner.renderer;
  const roots={car:['vehicle-cabin','vehicle-driver-instruments','vehicle-dual-phone-chargers'],pickup:['pickup-cabin'],suv:['suv-cabin']}[driver];
  if(!roots||g.state.seated!==driver)throw Error('ID study requires the real occupied cabin');
  const keepers=new Set();for(const name of roots){const root=world.getObjectByName(name);if(!root)throw Error('Missing real cabin '+name);root.traverse(o=>{if(o.isMesh)keepers.add(o);});}
  let plain;world.traverse(o=>{if(o.isMesh&&o.material?.isMeshBasicMaterial)plain=o.material.constructor;});
  if(!plain||!keepers.size)throw Error('Missing cutout materials');
  const old=[r.domElement.width,r.domElement.height],shadows=r.shadowMap.enabled,dirty=r.shadowMap.needsUpdate,bg=world.background,fog=world.fog,environment=world.environment;
  const undo=[],masks=new Map(),key=(m,white)=>m.side+':'+(+white)+':'+m.depthWrite;
  try{r.setSize(width,height,false);r.shadowMap.enabled=false;world.fog=null;world.environment=null;
    // Three's ordinary frustum/depth tests still apply. Keep every opaque world
    // occluder; transmitting panes and non-depth overlays cannot claim new trim.
    world.traverse(o=>{if(!o.isMesh&&!o.isLine&&!o.isPoints)return;const material=o.material;
      if(Array.isArray(material)||material.transparent&&!material.depthWrite||o.renderOrder===10000||o.isLine||o.isPoints){const visible=o.visible;undo.push(()=>{o.visible=visible});o.visible=false;return;}
      const selected=keepers.has(o),id=key(material,selected);let m=masks.get(id);
      if(!m){m=new plain({color:selected?0xffffff:0x000000,side:material.side,depthWrite:material.depthWrite,toneMapped:false,fog:false});masks.set(id,m);}
      undo.push(()=>{o.material=material});o.material=m;
    });
    world.background=world.getObjectByName('estate-lawn').material.color.clone().set(0); // A color clear, not a stand-in for depth.
    r.render(world,cam);const out=document.createElement('canvas');out.width=width;out.height=height;out.getContext('2d').drawImage(r.domElement,0,0);
    return out.toDataURL('image/png');
  }finally{for(const restore of undo.reverse())restore();for(const m of masks.values())m.dispose();world.environment=environment;world.fog=fog;world.background=bg;r.shadowMap.enabled=shadows;r.shadowMap.needsUpdate=dirty;r.setSize(old[0],old[1],false);}
}
