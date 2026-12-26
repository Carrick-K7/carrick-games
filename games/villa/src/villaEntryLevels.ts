// The porch and the path into the east wing share the stone mason's datum.
// Bounds are in world coordinates, from the door out to the drive.
export const ENTRY_COURSES = [[-1.96,1.96,9.135,15.05],[1.96,14.5,9.90,12.10]] as const;
export const ENTRY_LEVEL = .030;

function edge(clear:number) {
  const t=Math.max(0,Math.min(1,(clear+.08)/.16));
  return t*t*(3-2*t);
}
export function villaEntryFooting(x:number,z:number){
  if(z<9||z>15.2||x< -15||x>14.6)return 0;
  const step=Math.round((-x-2.5)/1.16);
  let height=step>=0&&step<=10?.043*edge(Math.min(.46-Math.abs(x+2.5+1.16*step),.6-Math.abs(z-11.5))):0;
  for(const [x0,x1,z0,z1] of ENTRY_COURSES)
    height=Math.max(height,ENTRY_LEVEL*edge(Math.min(x-x0,x1-x,z-z0,z1-z)));
  return height;
}
