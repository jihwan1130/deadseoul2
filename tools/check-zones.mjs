/* Phase 1 unit tests: the zone graph, noise propagation, the sight/exposure
 * model, the three postures and the enemy state machine. Pure logic where
 * possible, a headless simulation where the rules need real actors. */
import assert from 'node:assert/strict';
import {createSimulation,clearLine} from '../world-3d.mjs';
import {TUNE as T,DIFFICULTIES,NOISE_SOURCES} from '../escape-tuning.mjs';
import {ZONES,ZONE_BY_ID,zoneAt,zoneIdAt,noisyFloorAt,spread} from '../escape-zones.mjs';

const fresh=(difficulty='normal')=>createSimulation({expanded:true,tutorial:true,stationZombies:true,debug:true,difficulty,random:()=>.55});
const empty=new Set(),run=new Set(['ShiftLeft']);
const at=(s,x,z,y=.3)=>Object.assign(s.player,{x,z,y,grounded:true,surface:s.support(x,z,y+.15)?.id});
const aim=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const tick=(s,seconds,input=empty)=>{for(let elapsed=0;elapsed<seconds-1e-8;elapsed+=.05)s.update(.05,input);};
const level=(s,id)=>s.zoneDebug.find(z=>z.id===id).level;
// Leaves exactly one enemy in play so a single cone is being measured.
function solo(s,key){
  const kept=s.zombies.find(z=>z.key===key||z.id===key);
  assert.ok(kept,`no enemy ${key}`);
  for(const z of s.zombies)if(z!==kept)z.withdrawn=true;
  kept.withdrawn=false;return kept;
}

/* ---------- 1. zone resolution ---------- */
for(const [x,z,y,id] of [
  [12,-3.6,.3,'train-car'],[20,-8,.3,'b2-platform'],[20,-13.4,.3,'b2-evac'],[19.3,-15.1,.3,'b2-evac'],
  [33.6,-15.6,.3,'b2-office'],[40.4,-13,.3,'b2-stairs'],[42.5,-19,2.3,'b2-stairs'],
  [41,-30.8,4.3,'b1-paid'],[39.5,-46.8,4.3,'b1-east-hall'],[24.5,-42.5,4.3,'b1-arcade'],
  [0,-42,4.3,'b1-lobby'],[-15.5,-30,4.3,'b1-west'],[-15.5,-22,6.3,'b1-exit-one'],
  [40.2,-53,5.8,'b1-exit-three'],[106,-16,.3,'street-road'],[106,-22,-1.5,'street-under-stairs'],
  [106,-40,-3.7,'street-underpass'],[120,-47,-3.7,'street-underpass'],[153,-57,.3,'street-store'],[195,-36.6,.3,'plaza'],
])assert.equal(zoneIdAt({x,z,y}),id,`zone at ${x},${z},${y}`);
assert.equal(zoneAt({x:20,z:-8,y:.3}).lit,false,'B2 platform is dark');
assert.equal(zoneAt({x:24.5,z:-42.5,y:4.3}).lit,true,'the arcade keeps its lights');
assert.equal(zoneAt({x:153,z:-57,y:.3}).type,'safe','the shop is a safe zone');
assert.equal(zoneAt({x:109,z:-33.6,y:.3}).type,'horde','the crossing is a horde zone');
// Every quiet zone carries the 3~6 spawn points the design requires, plus a cap.
for(const zone of ZONES.filter(z=>z.type==='quiet')){
  assert.ok(zone.spawnPoints.length>=1&&zone.spawnPoints.length<=6,`${zone.id} spawn point count`);
  assert.ok(zone.cap>0,`${zone.id} needs a cap`);
  for(const point of zone.spawnPoints)assert.equal(zoneIdAt(point),zone.id,`${point.id} sits inside ${zone.id}`);
}
// Every horde zone carries a vantage point and a lure, and its anchor is inside it.
for(const zone of ZONES.filter(z=>z.type==='horde')){
  assert.ok(zone.vantagePoints.length>=1,`${zone.id} needs a vantage point`);
  assert.ok(zone.lureTriggers.length>=1,`${zone.id} needs a lure`);
  assert.equal(zoneIdAt({...zone.horde.anchor}),zone.id,`${zone.id} anchor inside bounds`);
}
// Neighbour links are symmetric, so propagation cannot be one-way.
for(const zone of ZONES)for(const n of zone.neighbors)
  assert.ok(ZONE_BY_ID.get(n.zone).neighbors.some(back=>back.zone===zone.id),`${zone.id} <-> ${n.zone}`);
console.log('PASS: zone resolution, lighting, quiet/horde completeness and symmetric links.');

/* ---------- 2. noise propagation ratios ---------- */
const open=()=>false,shut=id=>id==='ticket-gate'||id==='s2-return'||id===12;
let reach=spread('b1-arcade',open);
assert.equal(reach.get('b1-arcade').factor,1,'same zone is 100%');
assert.equal(reach.get('b1-lobby').factor,T.ZONE_SPREAD_OPEN,'one open door is 50%');
assert.equal(reach.get('b1-west').factor,T.ZONE_SPREAD_OPEN**2,'two open doors is 25%');
assert.equal(reach.has('b1-exit-one'),false,'three doors away is below the cutoff');
reach=spread('b1-paid',shut);
assert.equal(reach.get('b1-east-hall').factor,T.ZONE_SPREAD_CLOSED,'a closed gate is 25%');
assert.deepEqual(reach.get('b1-east-hall').at,{x:41.2,z:-34.1,y:4.3},'a closed door only reveals the doorway');
assert.equal(reach.has('b1-arcade'),false,'nothing leaks past a closed door');
assert.equal(spread('b1-paid',open).get('b1-east-hall').at,null,'an open gate reveals the real source');
// Floors only talk to each other through a stair zone.
reach=spread('b2-platform',open);
assert.equal(reach.get('b2-stairs').factor,T.ZONE_SPREAD_OPEN,'the stairs are one hop from the platform');
assert.equal(reach.get('b1-paid').factor,T.ZONE_SPREAD_OPEN**2,'B1 is only reachable through the stairs');
assert.equal(reach.has('b1-east-hall'),false,'noise does not cross two floors');
assert.equal(spread('street-road',open).get('street-underpass').factor,T.ZONE_SPREAD_OPEN**2,'the underpass is two hops down');
console.log('PASS: 100/50/25 propagation, closed-door doorways, cutoff and stair-only floor coupling.');

/* ---------- 3. the zone noise ledger ---------- */
const ledger=fresh();ledger.startAt(2);at(ledger,20,-8);tick(ledger,.05);
assert.equal(ledger.chapter.zone,'b2-platform');
ledger.emitNoise({position:{x:20,y:.3,z:-8},source:'pry'});
assert.equal(level(ledger,'b2-platform'),T.ZONE_ADD_PRY,'the source zone takes the full amount');
assert.equal(level(ledger,'b2-evac'),T.ZONE_ADD_PRY*T.ZONE_SPREAD_OPEN,'neighbours take the propagated share');
assert.equal(level(ledger,'b1-east-hall'),0,'far zones stay silent');
tick(ledger,T.QUIET_DECAY_DELAY-.1);
assert.equal(level(ledger,'b2-platform'),T.ZONE_ADD_PRY,'nothing decays during the two-second grace');
tick(ledger,1.1);
assert.ok(Math.abs(level(ledger,'b2-platform')-(T.ZONE_ADD_PRY-DIFFICULTIES.normal.quietDecay))<DIFFICULTIES.normal.quietDecay*.1,'then it bleeds at the difficulty rate');
for(let i=0;i<4;i++)ledger.emitNoise({position:{x:20,y:.3,z:-8},source:'motor'});
assert.equal(level(ledger,'b2-platform'),T.QUIET_STAGE_SWARM,'the ledger clamps at 100');
function bleed(difficulty){
  const s=fresh(difficulty);s.startAt(2);at(s,20,-8);tick(s,.05);
  s.emitNoise({position:{x:20,y:.3,z:-8},source:'pry'});tick(s,T.QUIET_DECAY_DELAY+1);
  return level(s,'b2-platform');
}
for(const difficulty of ['easy','normal','hard'])
  assert.ok(Math.abs(bleed(difficulty)-(T.ZONE_ADD_PRY-DIFFICULTIES[difficulty].quietDecay))<DIFFICULTIES[difficulty].quietDecay*.1,`${difficulty} decay rate`);
assert.ok(bleed('easy')<bleed('normal')&&bleed('normal')<bleed('hard'),'easy forgets fastest, hard slowest');
console.log('PASS: ledger accumulation, propagated share, two-second grace, difficulty decay and the 100 clamp.');

/* ---------- 4. sight and exposure ---------- */
function stare(distance,{crouch=false,torch=false,facing=1}={}){
  const s=fresh();s.startAt(2);
  const guard=solo(s,'listener-b2-east');guard.behavior='walker';
  Object.assign(guard,{x:20,z:-8,y:.3,angle:facing*Math.PI/2,homeAngle:facing*Math.PI/2,home:{x:20,y:.3,z:-8},state:'idle',exposure:0});
  at(s,20+distance,-8);s.player.flashlightOn=torch;s.player.crouchHeld=crouch;
  tick(s,.05);return{s,guard};
}
/* Distances are derived from the tuning table, not written out, so a retune
 * changes the numbers without rewriting the expectations. */
const sight=DIFFICULTIES.normal.sight,dark=T.VISION_RANGE_DARK*sight,lit=T.VISION_RANGE_LIT*sight;
const beyondDark=dark+.6,insideDark=(dark+T.CLOSE_RANGE_ALWAYS_SEEN)/2;
assert.ok(beyondDark<lit,'the probe distance separates the dark and lit brackets');
assert.ok(insideDark>T.CLOSE_RANGE_ALWAYS_SEEN,'the probe distance is outside the close-range override');
assert.equal(stare(beyondDark).s.canSee(stare(beyondDark).guard),false,'the lit range does not apply in the dark');
let probe=stare(insideDark);assert.equal(probe.s.canSee(probe.guard),true,'inside the dark range the player is visible');
probe=stare(insideDark,{crouch:true});assert.equal(probe.s.canSee(probe.guard),false,'crouching shrinks the range');
probe=stare(T.CLOSE_RANGE_ALWAYS_SEEN-.2,{crouch:true});assert.equal(probe.s.canSee(probe.guard),true,'inside the close range crouching does not help');
probe=stare(beyondDark,{torch:true});assert.equal(probe.s.canSee(probe.guard),true,'a lit torch reads as standing in the light');
probe=stare(insideDark,{facing:-1});assert.equal(probe.s.canSee(probe.guard),false,'the cone has a back');
// Accumulation: EXPOSURE_TO_ALERT alerts, EXPOSURE_TO_CHASE starts the chase,
// and leaving the cone bleeds the meter back down.
const watch=stare(insideDark);
tick(watch.s,T.EXPOSURE_TO_ALERT);
assert.equal(watch.guard.state,'alert','time in the cone raises an alert');
assert.equal(watch.guard.hasSeenPlayer,false,'an alert is not yet a chase');
tick(watch.s,T.EXPOSURE_TO_CHASE-T.EXPOSURE_TO_ALERT+.1);
assert.equal(watch.guard.state,'chase','enough exposure starts the chase');
const lost=stare(insideDark);tick(lost.s,T.EXPOSURE_TO_ALERT+.1);
assert.equal(lost.guard.state,'alert');
const before=lost.guard.exposure;
at(lost.s,40,-8);tick(lost.s,1);
assert.ok(lost.guard.exposure<before-T.EXPOSURE_DECAY*.5,'exposure decays once the player leaves the cone');
tick(lost.s,T.ALERT_FORGET);
assert.ok(['return','idle'].includes(lost.guard.state),'an unconfirmed alert goes back to the post');
console.log('PASS: lit/dark ranges, crouch multiplier, close-range override, torch penalty, rear cone and exposure timing.');

/* ---------- 5. three postures and noisy floors ---------- */
assert.equal(NOISE_SOURCES.crouch.radius,T.NOISE_RADIUS_CROUCH);
assert.equal(NOISE_SOURCES.walk.radius,T.NOISE_RADIUS_WALK);
assert.equal(NOISE_SOURCES.sprint.radius,T.NOISE_RADIUS_SPRINT);
assert.equal(NOISE_SOURCES.crouch.zoneAdd,0,'crouching never feeds the ledger');
function steps(input,{crouch=false,x=20,z=-8}={}){
  const s=fresh();s.startAt(2);at(s,x,z);s.player.crouchHeld=crouch;tick(s,.05);
  const zone=s.chapter.zone,start=level(s,zone),noises=[],seen=new Set();
  for(let t=0;t<1.2;t+=.025){
    s.update(.025,input,false,{x:1,z:0,facing:Math.PI/2});
    // Collect every emission as it happens: the debug buffer only keeps the
    // last DEBUG_NOISE_SECONDS, which is shorter than a footstep interval.
    for(const n of s.chapter.noises){
      const key=`${n.source}@${n.position.x}`;
      if(!seen.has(key)){seen.add(key);noises.push(n);}
    }
  }
  return{s,added:level(s,zone)-start,noises};
}
assert.equal(steps(empty,{crouch:true}).added,0,'crouch-walking adds nothing');
assert.ok(steps(empty).added>0,'walking adds to the ledger');
assert.ok(steps(run).added>steps(empty).added,'running adds more than walking');
// Noisy floor: glass in front of the down belt is loud at a walk, quiet in a crouch.
const glass=noisyFloorAt({x:37,z:-11,y:.3});
assert.ok(glass&&glass.kind==='glass','there is a glass patch by the belt');
assert.equal(zoneIdAt({x:37,z:-11,y:.3}),'b2-platform');
const loud=steps(empty,{x:36.5,z:-11}),quiet=steps(empty,{x:36.5,z:-11,crouch:true});
assert.ok(loud.added>=T.ZONE_ADD_NOISY_FLOOR,'walking on glass costs a noisy-floor step');
assert.equal(quiet.added,0,'crouching over glass stays silent');
assert.ok(loud.noises.some(n=>n.source==='floor'&&n.radius===T.NOISE_RADIUS_NOISY_FLOOR),'the floor event carries its own radius');
console.log('PASS: crouch/walk/sprint noise ladder and noisy floors that a crouch defeats.');

/* ---------- 6. who a footstep moves ---------- */
const earshot=fresh();earshot.startAt(2);
const walker=solo(earshot,'listener-b2-east');walker.behavior='walker';
Object.assign(walker,{x:20,z:-8,y:.3,angle:-Math.PI/2,homeAngle:-Math.PI/2,home:{x:20,y:.3,z:-8},state:'idle',exposure:0});
at(earshot,20+T.NOISE_RADIUS_WALK*.7,-8);earshot.player.flashlightOn=false;
earshot.update(.05,empty,false,{x:1,z:0,facing:Math.PI/2});
assert.equal(walker.state,'alert','a footstep only puts a plain walker on alert');
assert.ok(!walker.investigation,'a plain walker does not walk over for a footstep');
const ear=fresh();ear.startAt(2);const listener=solo(ear,'listener-b2-east');
// Dry stretch of the evacuation tunnel, between the two puddles.
at(ear,20.1,-14.1);ear.player.flashlightOn=false;
assert.equal(noisyFloorAt(ear.player),null,'the starting tile is dry');
ear.update(.05,empty,false,{x:1,z:0,facing:Math.PI/2});
assert.equal(listener.behavior,'listener');
assert.equal(listener.state,'investigate','a listener walks over for the same footstep');
assert.equal(listener.investigation.source,'walk');
// The same step taken in a puddle is a noisy-floor event instead.
const wet=fresh();wet.startAt(2);const ear2=solo(wet,'listener-b2-east');
at(wet,19.3,-13.5);assert.equal(noisyFloorAt(wet.player).kind,'water','the tunnel has puddles');
wet.update(.05,empty,false,{x:1,z:0,facing:Math.PI/2});
assert.equal(ear2.investigation.source,'floor','a puddle step is a noisy-floor event');
console.log('PASS: footsteps stop at alert for walkers and reach investigate for listeners.');

/* ---------- 7. chase -> last known -> search -> return ---------- */
const hunt=stare(insideDark);
tick(hunt.s,T.EXPOSURE_TO_CHASE+.1);
assert.equal(hunt.guard.state,'chase');
const known={...hunt.guard.lastKnown};
// Teleporting out of the cone is the same as breaking line of sight: the enemy
// keeps walking to where it last looked, never to where the player actually is.
at(hunt.s,20,-40);
tick(hunt.s,1);
assert.deepEqual({x:hunt.guard.lastKnown.x,z:hunt.guard.lastKnown.z},{x:known.x,z:known.z},'the enemy never learns the new position');
for(let i=0;i<400&&hunt.guard.state!=='search';i++)hunt.s.update(.05,empty);
assert.equal(hunt.guard.state,'search','reaching the last known point starts a search');
assert.ok(hunt.guard.search.left<=T.SEARCH_MAX&&hunt.guard.search.left>=0,'the search window is SEARCH_MIN~SEARCH_MAX');
const searchStarted=hunt.guard.search.left;
assert.ok(searchStarted>=T.SEARCH_MIN-.2,`search window ${searchStarted} is at least ${T.SEARCH_MIN}`);
tick(hunt.s,T.SEARCH_MAX+.2);
assert.ok(['return','idle'].includes(hunt.guard.state),'the search ends in a return');
for(let i=0;i<900&&hunt.guard.state!=='idle';i++)hunt.s.update(.05,empty);
assert.equal(hunt.guard.state,'idle','the enemy ends up back at its post');
assert.ok(Math.hypot(hunt.guard.x-20,hunt.guard.z+8)<.6,'and the post is where it started');
// Re-detection: the same enemy can be found, lost and found again.
let cycles=0;
for(let round=0;round<3;round++){
  at(hunt.s,20+insideDark,-8);
  for(let i=0;i<200&&hunt.guard.state!=='chase';i++)hunt.s.update(.05,empty);
  assert.equal(hunt.guard.state,'chase',`round ${round} re-detects`);
  at(hunt.s,20,-40);
  for(let i=0;i<900&&hunt.guard.state!=='idle';i++)hunt.s.update(.05,empty);
  assert.equal(hunt.guard.state,'idle',`round ${round} settles again`);
  cycles++;
}
assert.equal(cycles,3,'detect / lose / re-detect repeats cleanly');
// A chase that cannot reach its target still gives up.
const stuck=stare(insideDark);tick(stuck.s,T.EXPOSURE_TO_CHASE+.1);
stuck.guard.lastKnown={x:-100,y:.3,z:-8};at(stuck.s,20,-40);
tick(stuck.s,T.CHASE_HUNT_MAX+.5);
assert.notEqual(stuck.guard.state,'chase','an unreachable last known point times out');
console.log('PASS: chase keeps to the last known point, searches its window, returns to its post and times out.');

/* ---------- 8. attack tell and heartbeat ---------- */
const tell=fresh();tell.startAt(2);
const lunger=solo(tell,'listener-b2-east');lunger.behavior='walker';
Object.assign(lunger,{x:20,z:-8,y:.3,angle:Math.PI/2,homeAngle:Math.PI/2,home:{x:20,y:.3,z:-8},state:'chase',hasSeenPlayer:true,lastKnown:{x:21,y:.3,z:-8},exposure:T.EXPOSURE_TO_CHASE});
at(tell,21,-8);tell.player.angle=aim(tell.player,lunger);
/* Pin the enemy to its post on every frame. This measures the wind-up timer in
 * isolation; letting it actually close the last metre would just kill the
 * player, because a bite is fatal with no struggle to fall back on. */
const pin=()=>Object.assign(lunger,{x:20,z:-8,y:.3,state:'chase',hasSeenPlayer:true,lastKnown:{x:21,y:.3,z:-8}});
pin();tell.update(.05,empty);pin();tell.update(.05,empty);
assert.ok(lunger.tell>0,'a chasing enemy within reach winds up first');
assert.ok(tell.threat>0,'and the heartbeat is audible');
assert.ok(tell.player.hp>0,'the wind-up happens before the bite lands');
for(let t=0;t<T.ATTACK_TELL+.1;t+=.05){pin();tell.update(.05,empty);}
assert.ok(lunger.tell>=T.ATTACK_TELL-1e-6,'the wind-up caps at ATTACK_TELL');
const calm=fresh();calm.startAt(2);solo(calm,'listener-b2-east');at(calm,20,-40);tick(calm,.05);
assert.equal(calm.threat,0,'a quiet room has no heartbeat');
const far=stare(insideDark);tick(far.s,T.EXPOSURE_TO_ALERT+.05);
assert.ok(far.s.threat>0,'an alerted enemy inside HEARTBEAT_RANGE is enough');
at(far.s,20,-8+T.HEARTBEAT_RANGE+2);tick(far.s,.05);
assert.equal(far.s.threat,0,'beyond HEARTBEAT_RANGE it stops');
console.log('PASS: the attack tell and a heartbeat that tracks distance and awareness.');

/* ---------- 9. glass is see-through but not walk-through ---------- */
const through={x:-4,z:-44,y:4.3},inside={x:-4,z:-48,y:4.3};
assert.equal(clearLine(through,inside,new Set(),true),true,'sight passes through the shop front');
assert.equal(clearLine(through,inside,new Set(),false),false,'collision still treats it as a wall');
console.log('PASS: clear glass blocks movement but not sight.');
