import assert from 'node:assert/strict';
import {createSimulation,LEVEL,canOccupy} from '../world-3d.mjs';
import {atExitSummit,endingFrame,ENDING_DURATION,ENDING_SHOUT_AT,ENDING_REVEAL_AT,ENDING_ZOMBIES} from '../station-ending.mjs';
const sim=createSimulation({doorsLocked:false}),keys=new Set(['KeyW','KeyA','Space','KeyC','ShiftLeft']);
sim.zombie.hp=0;
Object.assign(sim.player,{x:-15.5,z:-18.04,y:8.3,grounded:true});
sim.update(.01,new Set());assert.ok(sim.ending);assert.equal(sim.ending.complete,false);
for(const action of ['jump','attack','interact','toggleFlashlight','searchCorpse'])assert.equal(sim[action](),false,action+' is locked');
for(const action of ['useItem','discardItem','craft'])assert.equal(sim[action]('water'),false);
const hp=sim.player.hp,thirst=sim.player.thirst;
const before=sim.ending.elapsed;sim.update(.05,keys,true);assert.equal(sim.ending.elapsed,before,'pause does not advance cinematic');
for(let i=0;i<ENDING_DURATION*120+2;i++)sim.update(1/120,keys);
assert.ok(sim.ending.complete);assert.equal(sim.player.x,10.5);assert.equal(sim.player.z,-4.5);assert.equal(sim.player.y,8.3);
assert.equal(sim.player.hp,hp);assert.equal(sim.player.thirst,thirst);assert.equal(sim.player.moving,false);
assert.equal(sim.zombies.length,1);
const events=sim.drainEvents();assert.equal(events.filter(e=>e.type==='station-escape').length,1);
assert.equal(events.filter(e=>e.type==='ending-shout').length,1);assert.equal(events.filter(e=>e.type==='ending-reveal').length,1);assert.equal(events.filter(e=>e.type==='ending-heard').length,ENDING_ZOMBIES.length);
assert.ok(endingFrame(ENDING_SHOUT_AT).shouting);assert.ok(endingFrame(ENDING_REVEAL_AT-.01).cast.every(z=>!z.visible));
assert.equal(endingFrame(11).shot,'alley-near');assert.equal(endingFrame(15).shot,'alley-east');assert.equal(endingFrame(24).shot,'gather');
for(const c of ENDING_ZOMBIES){
  const hidden=endingFrame(c.reactAt-.01).cast.find(z=>z.id===c.id),near=endingFrame(29).cast.find(z=>z.id===c.id);
  assert.equal(hidden.moving,false,'wait for shout recognition before moving');
  assert.ok(Math.hypot(near.x-10.5,near.z+4.5)<Math.hypot(c.x-10.5,c.z+4.5)-8,'gather toward the protagonist');
  assert.ok(Math.hypot(near.x-10.5,near.z+4.5)>2,'cut before a contact attack');
}
sim.update(.05,keys);assert.equal(sim.drainEvents().length,0,'completion fires once');
assert.ok(!LEVEL.floors.some(f=>f.id==='outdoor-cinematic'),'background never overlays playable B2 physics');
assert.equal(canOccupy({y:.3,grounded:true},-15.5,0,false),true,'train remains walkable under background');
assert.equal(atExitSummit({hp:100,grounded:true,x:40.4,z:-57.8,y:7.3}),false,'fake exit never starts ending');
assert.equal(atExitSummit({hp:100,grounded:false,x:-15.5,z:-17.8,y:8.4}),false,'midair is not a summit arrival');
for(const t of [1.2,3.8,5,10.2]){
  const a=endingFrame(t-.001),b=endingFrame(t+.001);assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.02,'continuous route at '+t);
}
for(let t=1.2;t<ENDING_REVEAL_AT;t+=.05){const f=endingFrame(t);assert.ok(Math.hypot(f.camera.position.x-f.x,f.camera.position.z-f.z)>20,'orbit never crosses above the player');}
for(const x of [-19.2,-11.8]){const a=endingFrame(.6,{x,z:-18.04}),b=endingFrame(1.2,{x,z:-18.04});assert.equal(a.running,true,'off-center arrival uses running animation');assert.equal(b.x,-15.5,'align behind the open door before running out');}
sim.reset();assert.equal(sim.ending,null);assert.equal(sim.stationProgress.stationEscaped,false);
console.log('PASS: summit trigger, automatic outdoor route, all input locks, safe B2 layering, no extra actors, completion once, reset.');
