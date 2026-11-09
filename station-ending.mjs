// The city is a cinematic set, never a second playable floor over the B2 map.
export const ENDING_DURATION=12;
export const OUTDOOR_Y=8.3;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
export function atExitSummit(p){
  return p.hp>0&&p.grounded&&p.y>=8.29&&p.x>-19.25&&p.x<-11.75&&p.z>=-18.08&&p.z<-12.6;
}
export function endingFrame(elapsed,start={x:-15.5,z:-18.05}){
  const t=clamp(elapsed,0,ENDING_DURATION);
  let x=start.x,z=start.z,angle=0;
  if(t<1.2){x=mix(start.x,-15.5,smooth(t/1.2));angle=Math.sign(-15.5-start.x)*Math.PI/2;}
  else if(t<3.8){x=-15.5;z=mix(start.z,-8.2,(t-1.2)/2.6);}
  else if(t<5){const u=(t-3.8)/1.2;x=-15.5+3.7*u*u;z=-8.2+3.7*(2*u-u*u);angle=Math.atan2(u,1-u);}
  else{x=mix(-11.8,10.5,clamp((t-5)/5.2));z=-4.5;angle=Math.PI/2;}
  const orbit=smooth((t-3.5)/5.5),running=t<1.2?Math.abs(start.x+15.5)>.04:t<10.2;
  const yaw=mix(.04,-2.62,orbit),radius=21;
  return {elapsed:t,x,y:OUTDOOR_Y,z,angle,running,complete:t>=ENDING_DURATION,
    subtitle:t<3.7?'드디어… 밖에 도착했다.':'',fade:smooth((t-10.8)/1.2),
    camera:{position:{x:x+Math.sin(yaw)*radius,y:OUTDOOR_Y+mix(5,5.6,orbit),z:z+Math.cos(yaw)*radius},
      target:{x:x+mix(0,2,orbit),y:OUTDOOR_Y+1.5,z},fov:48}};
}
