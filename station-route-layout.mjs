import {PLATFORM} from './station-layout.mjs';

const rect=(id,x,z,w,d,y)=>({id,x,z,w,d,y});
const point=(x,z,y,label)=>Object.freeze({x,z,y,label});
export const LOWER=.3, UPPER=4.3;
export const TRACK_Z=-24.5;
export const TRAIN_CAR=rect('carriage',-18,-3.3,36,6.6,LOWER);
export const BRIDGE=rect('train-threshold',11.08,-3.9,1.84,.65,LOWER);
export const WALKWAY=rect('platform',7.5,PLATFORM.z,38.5,PLATFORM.d,PLATFORM.y);
export const LOWER_STAIRS={...rect('concrete-stairs',40.4,-21.5,4,9.5,LOWER),rise:4};
export const LOBBY=rect('gate-lobby',39.6,-27.3,7.7,5.85,UPPER);
export const HALL=rect('covered-hall',47.2,-27.3,30.8,5.85,UPPER);
export const FLOOD=rect('flood-basin',78,-27.3,17.45,5.85,UPPER-.95);
export const DOOR_BANK=rect('iron-landing',95.45,-26.35,3.9,3.7,UPPER);
export const COVERS=[51.8,58.2,64.6,71,75.6].map((x,i)=>({id:'cover-'+i,x,z:-26.25,w:2.35,d:1.65,opening:.8}));
export const BLOCKS=[79.4,82.9,86.4,89.9,93.4].map((x,i)=>rect('block-'+(i+1),x-1.01,TRACK_Z-1.17,2.02,2.34,UPPER));
export const ELECTRIC={x:24.4,end:30.4,cycle:5,warn:3.3,on:4.15};
export const WAVE={delay:3,period:8.15,speed:5.85,start:77.8,end:46.2,count:3,spacing:1.08};
export const PUSH_TIME=10, BLOCK_TIME=6, SPARK_TIME=2;
export const POINTS={
  spawn:point(-15.45,-.8,LOWER,'객차 끝'),
  flashlight:point(-12.35,-2.25,LOWER,'손전등'),
  return:point(-15.25,-.8,LOWER,'객차 끝으로 돌아가기'),
  crate:point(8.6,-2,LOWER,'녹색 비상 공구함'),
  trainDoor:point(12,-3.05,LOWER,'비상 출입문'),
  umbrella:point(17.35,-9.05,LOWER,'우산'),
  push:point(42.4,-13.8,LOWER+.74,'길을 막은 구조물'),
  card:point(43.15,-25.85,UPPER,'교통카드'),
  gate:point(47.05,TRACK_Z,UPPER,'개찰구'),
  flood:point(77.2,TRACK_Z,UPPER,'물 건너기'),
  iron:point(97.4,TRACK_Z,UPPER,'철문'),
};

const CORNERS=[[99,TRACK_Z],[108,TRACK_Z],[108,-34.5],[99,-34.5]];
const LANDING_RADIUS=1.42, RISE=1.4, STAIR_WIDTH=2.62;
export const STAIR_LANDINGS=Array.from({length:9},(_,i)=>{
  const [x,z]=CORNERS[i%4];
  return {...rect('landing-'+i,x-LANDING_RADIUS,z-LANDING_RADIUS,LANDING_RADIUS*2,LANDING_RADIUS*2,UPPER+i*RISE),index:i,cx:x,cz:z};
});
export const FLIGHTS=STAIR_LANDINGS.slice(0,-1).map((from,i)=>{
  const to=STAIR_LANDINGS[i+1],dx=Math.sign(to.cx-from.cx),dz=Math.sign(to.cz-from.cz);
  const length=Math.hypot(to.cx-from.cx,to.cz-from.cz),start=LANDING_RADIUS-.02,end=length-LANDING_RADIUS+.02;
  const gap=i===6?null:[length*.52-.47,length*.52+.47];
  const domain=(a,b)=>{
    const x=from.cx+dx*a,z=from.cz+dz*a,ex=from.cx+dx*b,ez=from.cz+dz*b;
    return rect('flight-'+i,Math.min(x,ex)-(dx?0:STAIR_WIDTH/2),Math.min(z,ez)-(dz?0:STAIR_WIDTH/2),
      dx?b-a:STAIR_WIDTH,dz?b-a:STAIR_WIDTH,from.y);
  };
  return {i,from,to,dx,dz,length,start,end,gap,domain:domain(start,end),
    segments:(gap?[[start,gap[0]],[gap[1],end]]:[[start,end]]).map(([a,b])=>({...domain(a,b),flight:i}))};
});
const summit=STAIR_LANDINGS.at(-1);
export const STREET=rect('street',85.5,-27.8,12.15,6.6,summit.y);
export const FINAL=point(96.15,TRACK_Z,summit.y,'출구 앞 잔해');
export const FLOORS=[TRAIN_CAR,BRIDGE,WALKWAY,LOWER_STAIRS,LOBBY,HALL,DOOR_BANK,...BLOCKS,...STAIR_LANDINGS,...FLIGHTS.flatMap(f=>f.segments),STREET];
const DOMAINS=[...FLOORS.filter(f=>f.flight===undefined),FLOOD,...FLIGHTS.map(f=>f.domain)];

export function inside(r,x,z,pad=0){
  return x>=r.x+pad&&x<=r.x+r.w-pad&&z>=r.z+pad&&z<=r.z+r.d-pad;
}
export function heightAt(f,x,z){
  if(f===LOWER_STAIRS)return LOWER+4*Math.min(1,Math.max(0,(-12-z)/9.5));
  if(f.flight===undefined)return f.y;
  const flight=FLIGHTS[f.flight],distance=flightDistance(flight,x,z);
  return flight.from.y+RISE*Math.min(1,Math.max(0,(distance-flight.start)/(flight.end-flight.start)));
}
export function flightDistance(f,x,z){
  return (x-f.from.cx)*f.dx+(z-f.from.cz)*f.dz;
}
export function floorAt(x,z,maxY=Infinity,minY=-Infinity,missing){
  let best;
  for(const floor of FLOORS){
    if(!inside(floor,x,z)||missing?.has(floor.id))continue;
    const y=heightAt(floor,x,z);
    if(y<=maxY&&y>=minY&&(!best||y>best.y))best={...floor,y};
  }
  return best;
}
export function inMap(x,z,y){
  return DOMAINS.some(r=>{
    if(!inside(r,x,z))return false;
    const h=r===FLOOD?UPPER:heightAt(r,x,z);
    return y>=h-1.65&&y<=h+1.65;
  });
}
export function stairProgress(support,x,z){
  if(support?.index!==undefined)return support.index;
  if(support?.flight===undefined)return null;
  const f=FLIGHTS[support.flight];
  return f.i+Math.min(1,Math.max(0,flightDistance(f,x,z)/f.length));
}
export function positionOnStairs(progress){
  const i=Math.min(FLIGHTS.length-1,Math.max(0,Math.floor(progress)));
  const f=FLIGHTS[i],distance=Math.max(0,Math.min(1,progress-i))*f.length;
  const x=f.from.cx+f.dx*distance,z=f.from.cz+f.dz*distance;
  const inGap=f.gap&&distance>f.gap[0]&&distance<f.gap[1];
  const hop=inGap?.35*Math.sin(Math.PI*(distance-f.gap[0])/(f.gap[1]-f.gap[0])):0;
  const y=heightAt({flight:i},x,z)+hop;
  return {x,y,z,angle:Math.atan2(f.dx,f.dz)};
}
