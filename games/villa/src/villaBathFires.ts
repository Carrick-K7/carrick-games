import * as THREE from 'three';

// Linear gains over the measured #b9d1c2 iron glaze, including its first
// translucent undercoat. These are not three uncalibrated sRGB multipliers.
const slip = new THREE.Color(0xb9d1c2);
function tint(srgb:number){
  const c = new THREE.Color(srgb);
  return [c.r/slip.r,c.g/slip.g,c.b/slip.b] as const;
}

/** The suite pairs ivory mineral with champagne nickel. The east bath
 * carries the green from its wall into a colder, grey-green counter. */
export const BATH_FIRES = {
  suite:{
    wall:tint(0xe4d7bf), body:tint(0xeee7d9), pool:tint(0xd8c6a7),
    stone:0xd8d2c5, stoneTint:0xf6edda, metal:0xc6ab88, brush:.266,
  },
  east:{
    wall:tint(0xb6cfc2), body:tint(0xd2e5df), pool:tint(0x83afa6),
    stone:0x909e97, stoneTint:0xb5cbbe, metal:0xadb5b4, brush:.25,
  },
} as const;
export type BathFire = keyof typeof BATH_FIRES;
