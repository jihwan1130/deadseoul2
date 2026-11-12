// Fixture positions drive actual spotlights and a rounded visibility envelope.
// There are no rectangular dark masks; lit pools overlap with soft falloff.
import {SHOPS,EXIT_BRANCHES,EXIT_LANDINGS} from './station-expansion.mjs';
export const LIGHT_SOURCES=Object.freeze([
  {id:'t-west',room:'train',x:-15,y:3.15,z:0,rx:4.8,rz:3.8,kind:'faulty',seed:1,color:'#b5c9bd'},
  {id:'t-dead',room:'train',x:-11,y:3.15,z:0,rx:4.8,rz:3.8,kind:'off',seed:2,color:'#b5c9bd'},
  {id:'t-start',room:'train',x:-6,y:3.15,z:0,rx:5.4,rz:4.2,kind:'live',seed:3,color:'#c4d8c5'},
  {id:'t-middle',room:'train',x:0,y:3.15,z:0,rx:5.4,rz:4.2,kind:'live',seed:4,color:'#d7cfad'},
  {id:'t-east',room:'train',x:6,y:3.15,z:0,rx:5.4,rz:4.2,kind:'live',seed:5,color:'#b7d4cd'},
  {id:'t-broken',room:'train',x:14,y:3.15,z:.1,rx:5.4,rz:4,kind:'faulty',seed:6,color:'#d0d9b4'},
  {id:'s-west',room:'station',x:-18,y:3.8,z:-7.8,rx:5.8,rz:5.3,kind:'live',seed:7,color:'#d2c4a3'},
  {id:'s-broken-west',room:'station',x:-10,y:3.8,z:-7.8,rx:5.8,rz:5.3,kind:'faulty',seed:8,color:'#b6d0cb'},
  {id:'s-dead',room:'station',x:-5,y:3.8,z:-8,rx:5.8,rz:5.3,kind:'off',seed:9,color:'#b6d0cb'},
  {id:'s-middle',room:'station',x:0,y:3.8,z:-7.8,rx:6.8,rz:5.8,kind:'live',seed:10,color:'#bedbd4'},
  {id:'s-east',room:'station',x:6,y:3.8,z:-8.3,rx:5.8,rz:5.3,kind:'live',seed:11,color:'#d6cca8'},
  {id:'s-broken-east',room:'station',x:12,y:3.8,z:-7,rx:5.8,rz:5.3,kind:'faulty',seed:12,color:'#a8d0c9'},
  {id:'s-end',room:'station',x:19,y:3.8,z:-8,rx:5.8,rz:5.3,kind:'live',seed:13,color:'#d8c5a1'},
  ...[27,35,44,50].map((x,i)=>({id:`s-extension-${i}`,room:'station',hall:true,x,y:3.8,z:-8,rx:5.8,rz:5.3,kind:'live',seed:14+i,color:'#bed4c7'})),
  {id:'s-turn',room:'station',x:40.4,y:3.8,z:-13.5,rx:5,rz:5,kind:'live',seed:19,color:'#c4d5c3'},
  {id:'s-escalator',room:'station',x:40.4,y:5.8,z:-19.1,floorY:2.3,rx:5,rz:5,kind:'live',seed:20,color:'#c4d5c3'},
  {id:'s-upper',room:'station',x:40.4,y:7.8,z:-24.6,floorY:4.3,rx:5,rz:5,kind:'live',seed:21,color:'#c4d5c3'},
  ...[-17,-7,3,13,23,33,42].map((x,i)=>({id:`b1-aisle-${i}`,room:'station',x,y:7.7,z:-42.1,floorY:4.3,rx:7,rz:5,kind:'live',seed:30+i,color:'#c8d7c6'})),
  ...SHOPS.map((s,i)=>({id:`b1-shop-${i}`,room:'station',x:s.x+s.w/2,y:7.6,z:s.z+s.d/2,floorY:4.3,rx:6,rz:4,kind:'live',seed:40+i,color:'#d6cfb4'})),
  ...[{x:37.2,z:-29.8},{x:-15.5,z:-30}].map((p,i)=>({id:`b1-link-${i}`,room:'station',...p,y:7.7,floorY:4.3,rx:7,rz:6,kind:'live',seed:50+i,color:'#c8d7c6'})),
  {id:'b1-locker-front',room:'station',x:32.4,z:-26.9,y:7.7,floorY:4.3,rx:5,rz:4,kind:'live',seed:53,color:'#c8d7c6'},
  ...EXIT_BRANCHES.map((f,i)=>({id:`exit-stairs-${i}`,room:'station',x:f.x+f.w/2,z:f.z+f.d/2,y:f.y+f.rise/2+3.4,floorY:f.y+f.rise/2,rx:6,rz:6,kind:'live',seed:54+i,color:'#ccd7c0'})),
  ...EXIT_LANDINGS.filter(f=>f.id!=='exit-outside').map((f,i)=>({id:`exit-landing-${i}`,room:'station',x:f.x+f.w/2,z:f.z+f.d/2,y:f.y+3.4,floorY:f.y,rx:5,rz:5,kind:'live',seed:58+i,color:'#ccd7c0'})),
].map(l=>Object.freeze({...l,kind:l.id==='t-middle'?'faulty':'live'})));
export const BLACKOUT_ZONES=Object.freeze(LIGHT_SOURCES.filter(l=>l.kind!=='live'));
export const SIGHT=Object.freeze({range:5.6,fadeStart:4,near:.75,nearFade:1.5,outerCos:Math.cos(Math.PI/3),innerCos:Math.cos(Math.PI/6)});
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const fract=x=>x-Math.floor(x);
export function lampPower(l,time=0){
  if(l.room==='train'&&l.kind!=='live')return 0;
  if(l.kind==='off')return 0;
  if(l.kind==='live')return 1;
  const phase=((time+l.seed*.71)%10.7+10.7)%10.7;
  const burst=smooth(5.7,6.05,phase)*(1-smooth(8.45,8.7,phase));
  const noise=fract(Math.sin(Math.floor(time*9)+l.seed*17.17)*43758.5453);
  return .012+.988*burst*(noise<.3?.025:noise<.5?.3:1);
}
export function illuminationAt(x,z,time=0,hallPower=true,trainPower=true){
  let light=0;const room=z>=-3.5?'train':'station';
  for(const l of LIGHT_SOURCES){if(l.room!==room||(l.hall&&!hallPower)||(l.room==='train'&&!trainPower))continue;
    const r2=((x-l.x)/l.rx)**2+((z-l.z)/l.rz)**2;
    light+=lampPower(l,time)*Math.exp(-3.4*r2)*(1-smooth(.75,1.25,Math.sqrt(r2)))*1.35;
  }
  return Math.min(1,light);
}
export function darknessAt(x,z,time=0,hallPower=true,trainPower=true){return 1-smooth(.025,.32,illuminationAt(x,z,time,hallPower,trainPower));}
export function sightAt(x,z,player,time=0,hallPower=true,trainPower=true){
  const dx=x-player.x,dz=z-player.z,d=Math.hypot(dx,dz);
  const dot=(dx*Math.sin(player.angle)+dz*Math.cos(player.angle))/Math.max(d,.00001);
  const cone=smooth(SIGHT.outerCos,SIGHT.innerCos,dot)*(1-smooth(SIGHT.fadeStart,SIGHT.range,d));
  const close=.65*(1-smooth(SIGHT.near,SIGHT.nearFade,d));
  return .018+.982*(1-darknessAt(x,z,time,hallPower,trainPower)*(1-Math.max(cone,close)*(player.flashlightOn===false?0:1)));
}
// Shared fixture data keeps the CPU and GPU visibility fields in agreement.
const gl=n=>Number(n).toFixed(6);
export const LIGHTING_SHADER=`
uniform vec2 uSightDirection;
uniform float uFlashlightOn;
uniform float uLampPower[${LIGHT_SOURCES.length}];
float blackoutAt(vec2 p){
  float light=0.0;
  ${LIGHT_SOURCES.map((l,i)=>`{
    if(${l.room==='train'?'p.y>=-3.5':'p.y< -3.5'}){
      vec2 offset=(p-vec2(${gl(l.x)},${gl(l.z)}))/vec2(${gl(l.rx)},${gl(l.rz)});
      float r2=dot(offset,offset);
      light+=uLampPower[${i}]*exp(-3.4*r2)*(1.0-smoothstep(0.75,1.25,sqrt(r2)))*1.35;
    }
  }`).join('\n')}
  return 1.0-smoothstep(0.025,0.32,min(1.0,light));
}
float sightVisibility(vec2 p){
  vec2 delta=p-uRoomPlayer;
  float d=length(delta);
  float alignment=dot(delta/max(d,0.00001),uSightDirection);
  float cone=smoothstep(${gl(SIGHT.outerCos)},${gl(SIGHT.innerCos)},alignment)*(1.0-smoothstep(${gl(SIGHT.fadeStart)},${gl(SIGHT.range)},d));
  float closeGlow=0.65*(1.0-smoothstep(${gl(SIGHT.near)},${gl(SIGHT.nearFade)},d));
  return 0.018+0.982*(1.0-blackoutAt(p)*(1.0-max(cone,closeGlow)*uFlashlightOn));
}
`;
