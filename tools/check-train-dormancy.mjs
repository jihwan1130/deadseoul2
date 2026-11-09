import assert from 'node:assert/strict';
import {createSimulation,canOccupy,moveActor} from '../world-3d.mjs';
import {insideTrain,TRAIN_ZOMBIE_REST_SPOTS,TRAIN_CHASE_MULTIPLIER} from '../train-zombie.mjs';
const step=(s,n=120)=>{for(let i=0;i<n;i++)s.update(1/120,new Set());};
for(const [index,roll] of [0,1,2].map(i=>[i,(i+.3)/3])){
  let calls=0;const s=createSimulation({doorsLocked:false,random:()=>{calls++;return roll;}});
  Object.assign(s.player,{x:12,z:-5,y:.3});s.update(.01,new Set());
  assert.equal(s.zombie.dormant,true);assert.equal(s.chasing,false);
  const frozen=JSON.stringify(s.zombie),sampled=calls;s.drainEvents();step(s,600);
  assert.equal(JSON.stringify(s.zombie),frozen,'no off-train physics, animation clocks, paths, or AI changes');
  assert.equal(calls,sampled,'random choice only at departure');assert.ok(!s.drainEvents().some(e=>e.type.startsWith('zombie-')),'no off-train audio');
  Object.assign(s.player,{x:12,z:-2,y:.3});s.update(.01,new Set());
  assert.equal(s.zombie.dormant,false);assert.equal(s.zombie.x,TRAIN_ZOMBIE_REST_SPOTS[index].x);assert.equal(s.zombie.z,TRAIN_ZOMBIE_REST_SPOTS[index].z);
  assert.equal(s.zombie.moving,false);assert.equal(s.zombie.leap,null);assert.equal(s.zombie.path.length,0);
  assert.equal(canOccupy(s.zombie,s.zombie.x,s.zombie.z,false),true,'rest position is a clear aisle');
  Object.assign(s.player,{x:12,z:-5});s.update(.01,new Set());s.zombie.hp=0;Object.assign(s.player,{x:12,z:-2});s.update(.01,new Set());assert.equal(s.zombie.hp,0,'never resurrect a killed actor');
}
const s=createSimulation({doorsLocked:false});Object.assign(s.player,{x:0,z:0});Object.assign(s.zombie,{x:5,z:0});
step(s,12);assert.ok(s.zombie.speed>1.8&&s.zombie.speed<=1.35*TRAIN_CHASE_MULTIPLIER+.001,'actual pursuit speed is 1.4 times the previous speed');
Object.assign(s.player,{x:12,z:-3.1});Object.assign(s.zombie,{x:12,z:-2.5,hasSeenPlayer:true,alerted:true,lastKnown:{x:12,z:-8}});step(s,60);
assert.ok(insideTrain(s.zombie),'a train zombie cannot leave the carriage through its open doorway');
assert.equal(s.zombies.length,1);
console.log('PASS: outside dormancy, frozen clocks and pathfinding, silent departure, three safe random return points, no resurrection, carriage-only movement, 1.4× pursuit.');
