import {TRAIN} from './world-3d.mjs';

// Visibility is local to the current room. It has no explored/permanent reveal.
export const ROOM_BOUNDS=Object.freeze({minX:-18.18,maxX:18.18,minZ:TRAIN.rear-.12,maxZ:TRAIN.front+.12});
export function roomAt(x,z){const b=ROOM_BOUNDS;return x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ?'train':'station';}
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function wallProximity(player){
  const b=ROOM_BOUNDS;let x=Math.max(b.minX,Math.min(b.maxX,player.x)),z=Math.max(b.minZ,Math.min(b.maxZ,player.z));
  if(roomAt(player.x,player.z)==='train'){
    const sides=[{d:player.x-b.minX,x:b.minX,z:player.z},{d:b.maxX-player.x,x:b.maxX,z:player.z},{d:player.z-b.minZ,x:player.x,z:b.minZ},{d:b.maxZ-player.z,x:player.x,z:b.maxZ}].sort((a,b)=>a.d-b.d);
    ({x,z}=sides[0]);
  }
  return{x,z,distance:Math.hypot(player.x-x,player.z-z)};
}
export function visibilityAt(x,z,player){
  if(roomAt(x,z)===roomAt(player.x,player.z))return 1;
  const wall=wallProximity(player);
  return .24*(1-smooth(.25,.95,wall.distance))*(1-smooth(.2,1.65,Math.hypot(x-wall.x,z-wall.z)));
}
// Shared shader code applies to architecture, emissive fixtures and characters.
// A hidden room remains black even when a lit mesh faces the camera.
export const ROOM_SHADER=`
uniform vec2 uRoomPlayer;
uniform vec4 uRoomBounds;
uniform float uActiveRoom;
uniform float uPeekPass;
varying vec3 vRoomPosition;
float roomVisibility(vec2 p){
  vec2 lo=uRoomBounds.xy,hi=uRoomBounds.zw;
  bool inTrain=p.x>=lo.x&&p.x<=hi.x&&p.y>=lo.y&&p.y<=hi.y;
  if((uActiveRoom<0.5&&inTrain)||(uActiveRoom>=0.5&&!inTrain))return 1.0;
  vec2 boundary=clamp(uRoomPlayer,lo,hi);
  if(uActiveRoom<0.5){
    vec4 d=vec4(uRoomPlayer.x-lo.x,hi.x-uRoomPlayer.x,uRoomPlayer.y-lo.y,hi.y-uRoomPlayer.y);
    float nearest=min(min(d.x,d.y),min(d.z,d.w));
    if(nearest==d.x)boundary=vec2(lo.x,uRoomPlayer.y);
    else if(nearest==d.y)boundary=vec2(hi.x,uRoomPlayer.y);
    else if(nearest==d.z)boundary=vec2(uRoomPlayer.x,lo.y);
    else boundary=vec2(uRoomPlayer.x,hi.y);
  }
  return 0.24*(1.0-smoothstep(0.25,0.95,distance(uRoomPlayer,boundary)))*(1.0-smoothstep(0.2,1.65,distance(p,boundary)));
}
`;
