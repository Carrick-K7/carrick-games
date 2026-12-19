const styles={
 assault:{aggression:.77,pace:1.12,flank:.65,hold:.72,accuracy:1.10,reaction:.24},
 flank:{aggression:.61,pace:1.06,flank:1.5,hold:.86,accuracy:1.06,reaction:.30},
 anchor:{aggression:.39,pace:.91,flank:.80,hold:1.38,accuracy:.86,reaction:.35},
 skirmish:{aggression:.57,pace:1.03,flank:1.15,hold:.94,accuracy:1.02,reaction:.28}
};
export function newPersonality(random=Math.random){
 const keys=Object.keys(styles),style=keys[Math.floor(random()*keys.length)],base=styles[style];
 return{style,...base,aggression:Math.max(.25,Math.min(.94,base.aggression+(random()-.5)*.22)),pace:base.pace*(.92+random()*.16),accuracy:base.accuracy*(1.05+random()*.22),reaction:base.reaction+.18+random()*.26,burst:2+Math.floor(random()*4),pause:.38+random()*.65,routeSpan:8+random()*10};
}
export function reactionDelay(personality,random=Math.random){return personality.reaction+random()*.18;}
