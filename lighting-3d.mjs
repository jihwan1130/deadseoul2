// These world-space patches affect architecture, actors and emissive fixtures
// equally. Lit areas stay visible even when the observer stands in darkness.
export const BLACKOUT_ZONES=Object.freeze([
  {id:'train-west',room:'train',minX:-18.2,maxX:-9,minZ:-3.6,maxZ:3.6},
  {id:'train-east',room:'train',minX:7.5,maxX:18.2,minZ:-3.6,maxZ:3.6},
  {id:'platform-west',room:'station',minX:-14,maxX:-4,minZ:-12.1,maxZ:-3.7},
  {id:'platform-east',room:'station',minX:8,maxX:22.2,minZ:-12.1,maxZ:-3.7},
].map(Object.freeze));
export const SIGHT=Object.freeze({range:5.6,fadeStart:4.1,near:.6,nearFade:1.05,outerCos:Math.cos(Math.PI/4),innerCos:Math.cos(Math.PI/6),edge:.6});
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function darknessAt(x,z){
  let darkness=0;
  for(const b of BLACKOUT_ZONES){const edge=Math.min(x-b.minX,b.maxX-x,z-b.minZ,b.maxZ-z);darkness=Math.max(darkness,smooth(0,SIGHT.edge,edge));}
  return darkness;
}
export function sightAt(x,z,player){
  const dx=x-player.x,dz=z-player.z,d=Math.hypot(dx,dz);
  const dot=(dx*Math.sin(player.angle)+dz*Math.cos(player.angle))/Math.max(d,.00001);
  const cone=smooth(SIGHT.outerCos,SIGHT.innerCos,dot)*(1-smooth(SIGHT.fadeStart,SIGHT.range,d));
  const close=.65*(1-smooth(SIGHT.near,SIGHT.nearFade,d));
  return 1-darknessAt(x,z)*(1-Math.max(cone,close));
}
// The constants are emitted from the same zone data used for disabled lamps
// and CPU inspection. The shader never dims a lit patch based on observer state.
const gl=n=>Number(n).toFixed(6);
export const LIGHTING_SHADER=`
uniform vec2 uSightDirection;
float blackoutAt(vec2 p){
  float darkness=0.0;
  ${BLACKOUT_ZONES.map(b=>`{
    vec2 edge=min(p-vec2(${gl(b.minX)},${gl(b.minZ)}),vec2(${gl(b.maxX)},${gl(b.maxZ)})-p);
    darkness=max(darkness,smoothstep(0.0,${gl(SIGHT.edge)},min(edge.x,edge.y)));
  }`).join('\n')}
  return darkness;
}
float sightVisibility(vec2 p){
  vec2 delta=p-uRoomPlayer;
  float d=length(delta);
  float alignment=dot(delta/max(d,0.00001),uSightDirection);
  float cone=smoothstep(${gl(SIGHT.outerCos)},${gl(SIGHT.innerCos)},alignment)*(1.0-smoothstep(${gl(SIGHT.fadeStart)},${gl(SIGHT.range)},d));
  float closeGlow=0.65*(1.0-smoothstep(${gl(SIGHT.near)},${gl(SIGHT.nearFade)},d));
  return 1.0-blackoutAt(p)*(1.0-max(cone,closeGlow));
}
`;
