import assert from 'node:assert/strict';
import {createSimulation,NOTICE,FLASHLIGHT,floorAt} from '../world-3d.mjs';
import {HIDING_SPOTS,HIDE_SECONDS,SECTIONS} from '../station-rules.mjs';
import {CARD_PICKUP} from '../station-expansion.mjs';
import {ESCALATORS,escalatorVelocity,escalatorAllowsStep} from '../station-layout.mjs';
const keys=(...codes)=>new Set(codes),step=(s,n,input=keys())=>{for(let t=0;t<n-1e-8;t+=1/120)s.update(1/120,input);};
const guide=createSimulation({tutorial:true});assert.equal(guide.tutorial.hintTarget,null);
Object.assign(guide.player,{x:-9.31,z:0});step(guide,.1,keys('KeyD'));assert.equal(guide.tutorial.hintTarget,'notice');
Object.assign(guide.player,NOTICE);guide.interact();assert.equal(guide.tutorial.hintTarget,null);
Object.assign(guide.player,{x:4.29,z:0});step(guide,.1,keys('KeyD'));assert.equal(guide.tutorial.hintTarget,'flashlight');
Object.assign(guide.player,{x:FLASHLIGHT.x,z:-1.3});guide.interact();assert.equal(guide.tutorial.hintTarget,null);
const speech=guide.tutorial.dialogue.text;guide.drainEvents();assert.equal(guide.jump(),false);assert.equal(guide.tutorial.dialogue.text,speech);assert.deepEqual(guide.drainEvents(),[],'jump has neither motion nor warning');
function hidingGame(){
  const s=createSimulation({stationZombies:true});s.zombie.hp=0;
  const p=HIDING_SPOTS[0];Object.assign(s.player,{x:p.x,z:p.z+1.1,y:p.y,surface:'platform'});
  const guard=s.zombies.find(z=>z.section===SECTIONS.before);Object.assign(guard,{x:2,z:-8,hurt:0,hasSeenPlayer:true,alerted:true});
  return{s,p,guard};
}
const calm=createSimulation({stationZombies:true});calm.zombie.hp=0;
Object.assign(calm.player,{x:0,z:-10.35,y:.3});calm.interact();assert.equal(calm.player.hiding.wasChased,false);
step(calm,.8);assert.ok(calm.zombies.every(z=>!z.hasSeenPlayer),'open doors do not expose the occupant');calm.interact();
assert.equal(calm.player.hp,100);assert.equal(calm.death,null,'an unpursued player may immediately leave');
assert.ok(calm.zombies.slice(1).every(z=>!z.withdrawn),'calm hiding does not remove unrelated enemies');
const early=hidingGame();assert.equal(early.s.interact(),true);step(early.s,HIDE_SECONDS-.1);assert.equal(early.s.player.hiding.safe,false);
early.s.interact();assert.equal(early.s.player.hp,0);assert.equal(early.s.death.reason,'early-hide-exit');assert.equal(early.guard.withdrawn,false,'leaving early does not remove enemies');
const safe=hidingGame(),origin={x:safe.s.player.x,z:safe.s.player.z};safe.s.interact();step(safe.s,.8);
assert.equal(safe.s.player.x,safe.p.x);assert.equal(safe.s.player.z,safe.p.z,'body actually enters the cabinet');
assert.equal(safe.s.player.hiding.progress,1);const age=safe.s.player.hiding.elapsed;safe.s.update(.05,keys(),true);assert.equal(safe.s.player.hiding.elapsed,age,'inventory pause cannot satisfy the timer');
step(safe.s,HIDE_SECONDS-.8);assert.equal(safe.s.player.hiding.safe,true);assert.equal(safe.guard.hideSearch.phase,'return');assert.equal(safe.s.chasing,false);
assert.ok(!/\d/.test(safe.s.interactionHint),'no visible countdown');
assert.ok(Math.hypot(safe.guard.x-2,safe.guard.z+8)>.2,'pursuer physically searches in front');
step(safe.s,20);assert.equal(safe.guard.withdrawn,true);
assert.ok(Math.hypot(safe.guard.x-safe.guard.home.x,safe.guard.z-safe.guard.home.z)<.35,'walks back instead of teleporting');
safe.s.interact();assert.equal(safe.s.player.hp,100);assert.deepEqual({x:safe.s.player.x,z:safe.s.player.z},origin);step(safe.s,.2);assert.equal(safe.guard.withdrawn,true,'safe exit does not immediately restart the same trigger');
Object.assign(safe.s.player,{x:32,z:-8});step(safe.s,.02);assert.equal(safe.guard.withdrawn,false,'crossing the next dead line reactivates fixed enemies');
const card=createSimulation({stationZombies:true});card.zombie.hp=0;card.zombies.forEach(z=>z.hurt=100);
Object.assign(card.player,{x:CARD_PICKUP.x,z:-26.95,y:4.3,surface:'b1-paid'});card.interact();assert.equal(card.inventory.transitCard,1);assert.equal(card.player.hidden,null);
Object.assign(card.player,{x:32.4,z:-26.95});card.interact();assert.equal(card.player.hidden,'b1-card-box');step(card,HIDE_SECONDS);assert.equal(card.player.z,-28.1);assert.equal(card.player.hiding.safe,true);
card.interact();assert.equal(card.player.hp,100);assert.equal(card.inventory.transitCard,1,'card is separate from the hiding locker');
for(const lane of ESCALATORS.lanes){
  const s=createSimulation({stationZombies:true});s.zombie.hp=0;const z=s.zombies.find(z=>z.section===SECTIONS.before);s.zombies.filter(a=>a!==z).forEach(a=>a.hp=0);
  const y=floorAt(lane.centerX,-18).y;Object.assign(s.player,{x:lane.centerX-.6,z:-18,y,surface:lane.id});
  Object.assign(z,{x:lane.centerX+.6,z:-18,y,hurt:100,hasSeenPlayer:false,alerted:false});
  const speed=escalatorVelocity(s.player);step(s,.1);assert.ok(Math.abs(s.player.z-z.z)<1e-8,'identical passive transport for player and zombie');assert.ok(Math.abs(s.player.z-(-18+speed*.1))<1e-8);
  assert.equal(escalatorAllowsStep({x:lane.centerX,z:-18,y},{x:lane.centerX,z:-18-Math.sign(speed)*.25,y}),false,'navigation cannot walk against an unbeatable belt');
}
const route=createSimulation();Object.assign(route.player,{x:42.5,z:-25,y:4.3,surface:'landing'});
Object.assign(route.zombie,{region:'station',section:SECTIONS.before,x:38.3,z:-17,y:floorAt(38.3,-17).y,hasSeenPlayer:true,alerted:true,dormant:false});
let usedUp=false;for(let t=0;t<45&&route.zombie.z> -24;t+=1/120){route.update(1/120,keys());if(route.zombie.x>41&&route.zombie.z< -15.2&&route.zombie.z> -23.1)usedUp=true;}
assert.ok(usedUp&&route.zombie.z< -23.1,'zombie rides down, walks around and uses the up lane to reach B1');
console.log('PASS: hints only after exit attempts, silent no-jump, real cabinet entry, 3.4s fatal/3.5s safe hiding, boundary return/reactivation, card locker, identical belts and directed zombie escalator navigation.');
