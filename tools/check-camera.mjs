import assert from 'node:assert/strict';
import {cameraDepthAt,createCameraRig} from '../camera-3d.mjs';
const player={x:0,y:.3,z:0,angle:0,grounded:true,moving:false};
assert.equal(cameraDepthAt(player),0);
assert.equal(cameraDepthAt({...player,z:-13}),1);
assert.equal(cameraDepthAt({...player,x:8,z:-13}),0);
assert.equal(cameraDepthAt({...player,z:-24}),0);
for(let z=-24;z<0;z+=.01){
  assert.ok(Math.abs(cameraDepthAt({...player,z})-cameraDepthAt({...player,z:z+.01}))<.01,'spatial shot boundaries are continuous');
}
const rig=createCameraRig();rig.reset(player);
let frame=rig.sample(player,0);assert.equal(frame.shot,'side');
assert.ok((frame.position.y-frame.target.y)/(frame.position.z-frame.target.z)<.12,'default lens is nearly level');
assert.equal(rig.cycle(),'depth');
const first=rig.sample(player,1/60);assert.ok(first.depth>0&&first.depth<.1,'manual changes interpolate');
const frozen=rig.sample(player,0);assert.deepEqual(frozen,first,'pause freezes the shot');
for(let i=0;i<180;i++)frame=rig.sample(player,1/60);
assert.ok(frame.depth>.999);assert.ok(frame.position.x-frame.target.x>3,'depth view changes the real camera azimuth');
const before=frame.position.y;
frame=rig.sample({...player,y:1.6,grounded:false},1/60);assert.ok(Math.abs(frame.position.y-before)<.001,'jump does not jerk the lens');
rig.reset(player);assert.equal(rig.sample(player,0).mode,'auto');
for(let i=0;i<180;i++)frame=rig.sample({...player,z:-13,y:1.55},1/60);
assert.ok(frame.depth>.999);assert.ok(frame.target.y>2.9,'camera climbs with stair floor');
console.log('Camera checks passed: low lens, continuous stair zones, manual blend, pause, jump isolation and reset.');
