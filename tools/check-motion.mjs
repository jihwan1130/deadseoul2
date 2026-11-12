import assert from 'node:assert/strict';
import {LEG,footCycle,gaitPose,solveLeg,jumpPose,reaction,MOTION} from '../character-motion.mjs';
import {createSimulation} from '../world-3d.mjs';
const eps=1e-5;
for(const zombie of [false,true])for(const run of [0,.5,1])for(let i=0;i<400;i++){
  const phase=i/400,pose=gaitPose(phase,1,run,zombie);
  if(run===0)assert.ok(pose.feet.some(f=>f.contact),'walking always has a supporting foot');
  for(const foot of pose.feet){
    const joint=solveLeg(foot.y-(pose.hip-LEG.hipOffset),foot.z);
    assert.ok(joint.knee>=0&&joint.knee<2.8,'knees bend anatomically instead of backwards');
    const y=pose.hip-LEG.hipOffset-LEG.upper*Math.cos(joint.hip)-LEG.lower*Math.cos(joint.hip+joint.knee);
    const z=-LEG.upper*Math.sin(joint.hip)-LEG.lower*Math.sin(joint.hip+joint.knee);
    assert.ok(Math.hypot(y-foot.y,z-foot.z)<.018,'actual articulated leg reaches the intended sole position');
    const low=y-.052*Math.cos(foot.pitch)-Math.sin(Math.abs(foot.pitch))*(foot.pitch>=0?.205:.095);
    assert.ok(low>-.018,'sole cannot sink through the ground during a stride');
    if(foot.contact)assert.ok(low<.025,'stance foot stays close to the floor');
  }
  const f=footCycle(phase,run,zombie),next=footCycle(phase+eps,run,zombie);
  if(f.contact&&next.contact){const advance=(zombie?MOTION.zombieCycle+(MOTION.zombieRunCycle-MOTION.zombieCycle)*run:MOTION.walkCycle+(MOTION.runCycle-MOTION.walkCycle)*run)*eps;assert.ok(Math.abs(next.z-f.z+advance)<1e-8,'stance foot remains at a fixed world position while the body advances');}
}
for(const run of [0,1]){
  const before=footCycle(1-eps,run),after=footCycle(0,run);
  assert.ok(Math.hypot(before.y-after.y,before.z-after.z)<.001,'cycle seam does not pop');
}
assert.ok(Array.from({length:100},(_,i)=>gaitPose(i/100,1,1)).some(p=>p.feet.every(f=>!f.contact)),'running has a short flight phase');
const sim=createSimulation();sim.zombie.x=21;sim.zombie.z=-11;assert.equal(sim.jump(),false);sim.player.jumpPrep=.1; // Scripted vertical motion fixture; gameplay has no jump input.
sim.update(.05,new Set());assert.equal(sim.player.grounded,true);assert.ok(jumpPose(sim.player,0).hip<LEG.hipHeight,'jump visibly loads the knees before takeoff');
let airborne=false,landed=false,peak=.3;
for(let i=0;i<160;i++){sim.update(1/120,new Set());peak=Math.max(peak,sim.player.y);airborne||=!sim.player.grounded;if(airborne&&sim.player.grounded&&sim.player.landing>0){landed=true;assert.ok(jumpPose(sim.player,0).hip<LEG.hipHeight,'landing absorbs the impact before recovering');}}
assert.ok(airborne&&landed&&peak>1.3);assert.equal(sim.player.landing,0);
const hit=createSimulation();Object.assign(hit.player,{x:0,z:.2,angle:Math.PI/2});Object.assign(hit.zombie,{x:1.1,z:.2});hit.attack();let maxStep=0,lastX=hit.zombie.x;
for(let i=0;i<70;i++){hit.update(1/120,new Set());maxStep=Math.max(maxStep,Math.abs(hit.zombie.x-lastX));lastX=hit.zombie.x;}
assert.equal(hit.hits,1);assert.ok(maxStep<.04,'hit recoil is distributed over frames rather than teleporting the enemy');
assert.ok(reaction(.04)>.8&&reaction(.5)<.08,'reaction has impact and a smooth recovery');
console.log('PASS: planted soles, continuous strides, forward knee flexion, run flight, jump preparation/landing and directional recoil.');
