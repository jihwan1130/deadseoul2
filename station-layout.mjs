// Shared world-space architecture for rendering, support, collision and navigation.
// X: along the carriage, Y: height, -Z: towards the escalators.
export const PLATFORM=Object.freeze({x:-24,z:-12.1,w:76,d:8.3,y:.3});
export const LOWER_LANDING=Object.freeze({x:36.4,z:-15.1,w:8,d:3,y:.3});
export const UPPER_LANDING=Object.freeze({x:36.4,z:-26.1,w:8,d:3,y:4.3});
export const ESCALATORS=Object.freeze({x:36.4,z:-23.1,w:8,d:8,y:.3,rise:4,
  lanes:Object.freeze([{id:'escalator-down',x:36.8,w:3,centerX:38.3,sign:'하행'},
    {id:'escalator-up',x:41,w:3,centerX:42.5,sign:'상행'}].map(Object.freeze)),
  rails:Object.freeze([{x:36.6,w:.4},{x:40.4,w:1.2},{x:44.2,w:.4}].map(Object.freeze))});
// Ground velocity is shared by people, enemies and the moving tread edges.
export const ESCALATOR_BELT_SPEED=5.3;
export function escalatorLaneAt(p){
  if(p.z<ESCALATORS.z||p.z>ESCALATORS.z+ESCALATORS.d||Math.abs(p.y-escalatorHeight(p.z))>.2)return null;
  return ESCALATORS.lanes.find(l=>p.x>=l.x&&p.x<=l.x+l.w)??null;
}
export function escalatorVelocity(p){
  const lane=escalatorLaneAt(p);return !lane||p.grounded===false?0:lane.id==='escalator-down'?ESCALATOR_BELT_SPEED:-ESCALATOR_BELT_SPEED;
}
export function escalatorAllowsStep(from,to){
  const lane=escalatorLaneAt(from)??escalatorLaneAt(to);
  return !lane||Math.abs(to.z-from.z)<.00001||(lane.id==='escalator-down'?to.z>=from.z:to.z<=from.z);
}
export const SCREEN_Z=-3.7;
export const SCREEN_SEGMENTS=Object.freeze([[-24,-12.95],[-11.05,-.95],[.95,11.05],[12.95,52]].map(Object.freeze));
export const PLATFORM_BENCHES=Object.freeze([-19,-8,24,32,48]);
// These piles live in the non-walkable gap OUTSIDE both the carriage and platform.
// No piece, including rotated corners, crosses the carriage boundary at Z=-3.47.
export const EXIT_DEBRIS=Object.freeze([-12,0].flatMap(x=>[
  {doorX:x,x:x-.42,z:-3.63,w:1.02,h:.95,d:.24,y:.3,roll:-.12},
  {doorX:x,x:x+.43,z:-3.64,w:.9,h:1.3,d:.22,y:.3,roll:.15},
  {doorX:x,x:x-.1,z:-3.63,w:1.45,h:.38,d:.24,y:1.22,roll:-.28},
  {doorX:x,x:x+.15,z:-3.62,w:1.55,h:.13,d:.22,y:1.88,roll:.31},
].map(Object.freeze)));
export function escalatorHeight(z){return ESCALATORS.y+Math.max(0,Math.min(1,(-15.1-z)/ESCALATORS.d))*ESCALATORS.rise;}
export function inTurnArea({x,z}){return x>=35.8&&x<=45&&((z>=-15.1&&z<=-8)||(z>=-26.1&&z<=-23.1));}
