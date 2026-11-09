// The city is a cinematic set, never a second playable floor over the B2 map.
export const ENDING_DURATION=31.5;
export const ENDING_SHOUT_AT=6.7;
export const ENDING_REVEAL_AT=10.2;
export const ENDING_FADE_AT=29.5;
export const OUTDOOR_Y=8.3;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
// These actors belong to the film, never to gameplay collision or combat AI.
export const ENDING_ZOMBIES=Object.freeze([
  {id:101,type:'office',x:5.6,z:-26,exitX:5.6,exitZ:-15.6,endX:7.9,endZ:-7.3,reactAt:10.8,walkAt:12.2,emergeAt:19},
  {id:102,type:'commuter',x:7.8,z:-28,exitX:8,exitZ:-15.6,endX:10.6,endZ:-9.2,reactAt:11.3,walkAt:13,emergeAt:20},
  {id:103,type:'teen',x:21,z:-28,exitX:21,exitZ:-15.6,endX:14.2,endZ:-6.9,reactAt:14.5,walkAt:15.5,emergeAt:22},
  {id:104,type:'worker',x:23.5,z:-24,exitX:23.5,exitZ:-15.6,endX:15.2,endZ:-2.5,reactAt:14.9,walkAt:16,emergeAt:21},
  {id:105,type:'student',x:-6,z:-23,exitX:-6,exitZ:-15.6,endX:3.8,endZ:-5.2,reactAt:12,walkAt:13.4,emergeAt:19.2},
].map(Object.freeze));
export function endingZombieFrame(c,t){
  const a=clamp((t-c.walkAt)/(c.emergeAt-c.walkAt)),b=clamp((t-c.emergeAt)/(ENDING_FADE_AT-c.emergeAt));
  const x=mix(mix(c.x,c.exitX,a),c.endX,b),z=mix(mix(c.z,c.exitZ,a),c.endZ,b);
  const distance=Math.hypot(c.exitX-c.x,c.exitZ-c.z)*a+Math.hypot(c.endX-c.exitX,c.endZ-c.exitZ)*b;
  const alert=smooth((t-c.reactAt)/.8),heading=t<c.emergeAt?Math.atan2(c.exitX-c.x,c.exitZ-c.z):Math.atan2(c.endX-c.exitX,c.endZ-c.exitZ);
  return {id:c.id,type:c.type,x,y:OUTDOOR_Y,z,visible:t>=ENDING_REVEAL_AT,hasSeenPlayer:t>=c.reactAt,
    moving:t>c.walkAt&&t<ENDING_FADE_AT,running:false,angle:mix(c.id%2?1.5:-1.3,heading,alert),
    gait:distance/1.2,roarAge:t>=c.reactAt?t-c.reactAt:10};
}
export function atExitSummit(p){
  return p.hp>0&&p.grounded&&p.y>=8.29&&p.x>-19.25&&p.x<-11.75&&p.z>=-18.08&&p.z<-12.6;
}
export function endingFrame(elapsed,start={x:-15.5,z:-18.05}){
  const t=clamp(elapsed,0,ENDING_DURATION);
  let x=start.x,z=start.z,angle=0;
  if(t<1.2){x=mix(start.x,-15.5,smooth(t/1.2));angle=Math.sign(-15.5-start.x)*Math.PI/2;}
  else if(t<3.8){x=-15.5;z=mix(start.z,-8.2,(t-1.2)/2.6);}
  else if(t<5){const u=(t-3.8)/1.2;x=-15.5+3.7*u*u;z=-8.2+3.7*(2*u-u*u);angle=Math.atan2(u,1-u);}
  else{x=mix(-11.8,10.5,clamp((t-5)/5.2));z=-4.5;angle=mix(Math.PI/2,Math.PI,smooth((t-18)/2));}
  const orbit=smooth((t-3.5)/5.5),running=t<1.2?Math.abs(start.x+15.5)>.04:t<ENDING_REVEAL_AT;
  const yaw=mix(.04,-2.62,orbit),radius=21;
  let shot='escape',camera={position:{x:x+Math.sin(yaw)*radius,y:OUTDOOR_Y+mix(5,5.6,orbit),z:z+Math.cos(yaw)*radius},target:{x:x+mix(0,2,orbit),y:OUTDOOR_Y+1.5,z},fov:48};
  if(t>=17.4){shot='gather';camera={position:{x:19,y:OUTDOOR_Y+8,z:3.5},target:{x:10.2,y:OUTDOOR_Y+1,z:-11},fov:58};}
  else if(t>=14.2){shot='alley-east';camera={position:{x:25.5,y:OUTDOOR_Y+2.2,z:-8.8},target:{x:22.3,y:OUTDOOR_Y+1.05,z:-23},fov:43};}
  else if(t>=ENDING_REVEAL_AT){shot='alley-near';camera={position:{x:8.6,y:OUTDOOR_Y+2,z:-8.4},target:{x:6.6,y:OUTDOOR_Y+1.1,z:-24},fov:43};}
  const shouting=t>=ENDING_SHOUT_AT&&t<8.2;
  return {elapsed:t,x,y:OUTDOOR_Y,z,angle,running,shouting,shot,complete:t>=ENDING_DURATION,
    subtitle:t<3.7?'드디어 탈출했다…':shouting?'야—! 나 살았다!':'',
    fade:smooth((t-ENDING_FADE_AT)/(ENDING_DURATION-ENDING_FADE_AT)),showTitle:t>=ENDING_FADE_AT,
    cutOpacity:Math.max(...[ENDING_REVEAL_AT,14.2,17.4].map(c=>1-smooth(Math.abs(t-c)/.18))),
    cast:ENDING_ZOMBIES.map(c=>endingZombieFrame(c,t)),camera};
}
