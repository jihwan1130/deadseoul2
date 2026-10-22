import assert from 'node:assert/strict';
import {crowbarPose,heldCrowbarPose} from '../crowbar-motion.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
for(const side of [-1,1]){
  const ready=crowbarPose(0,side),finish=crowbarPose(1,side),next=crowbarPose(0,-side);
  assert.ok(distance(finish.grip,next.grip)<1e-10&&distance(finish.axis,next.axis)<1e-10,'follow-through connects to the opposite ready stance');
  const wind=crowbarPose(.2,side),impact=crowbarPose(.5,side),follow=crowbarPose(.69,side);
  assert.ok(wind.axis.x*side>.9&&follow.axis.x*side<-.9,'weapon sweeps from one side to the other');
  assert.ok(impact.axis.z>.99&&Math.abs(impact.axis.y)<.05,'strike passes horizontally in front');
  assert.ok(Math.abs(wind.grip.y-follow.grip.y)<.05,'hands stay near chest height rather than chopping down');
  let previous=ready;
  for(let i=1;i<=200;i++){
    const pose=crowbarPose(i/200,side);
    assert.ok(distance(pose.grip,previous.grip)<.03&&distance(pose.axis,previous.axis)<.12,'swing trajectory is continuous');
    assert.ok(Math.abs(Math.hypot(...Object.values(pose.axis))-1)<1e-10);previous=pose;
  }
}
assert.ok(heldCrowbarPose({attack:.5,swingId:1}).axis.x>0);
assert.ok(heldCrowbarPose({attack:.5,swingId:2}).axis.x<0,'successive attacks alternate directions');
console.log('PASS: alternating horizontal bat sweeps, chest-height hands, front-facing impact and continuous follow-through/ready stance.');
