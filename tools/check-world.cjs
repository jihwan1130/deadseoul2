const assert=require('node:assert/strict');
const world=require('../world-physics.js');
const actor=(x,y)=>world.init({x,y});
function step(a,seconds,vx=0,vy=0){
  const events=[];for(let t=0;t<seconds-1e-8;t+=1/120){const event=world.tick(a,1/120);if(event)events.push(event);if(event==='recover')break;world.move(a,vx/120,vy/120);}return events;
}
const a=actor(400,674);
step(a,1.2,0,-135);assert.ok(a.y>=562&&a.y<566,'a seated bench blocks walking at floor height');
assert.equal(a.z,0);assert.equal(world.jump(a),true);
step(a,.4,0,-135);step(a,.45);
assert.equal(a.grounded,true);assert.equal(a.z,54,'descending jump lands ON the seat, not through it onto floor');
assert.equal(a.surface,'seat-north-0');assert.equal(a.jumpHeight,0);
const seatZ=a.z;step(a,1);assert.equal(a.z,seatZ,'standing on a seat retains elevation');
assert.equal(world.jump(a),true,'can jump again from an elevated surface');
step(a,.45,0,135);step(a,.6,0,135);assert.equal(a.grounded,true);assert.equal(a.z,0,'jumping off a seat lands at floor height');
const drop=actor(400,525);assert.equal(drop.z,54);step(drop,.8,0,135);assert.equal(drop.z,0);assert.equal(drop.grounded,true,'walking off a ledge falls with gravity and settles on floor');
const bridge=actor(1380,674);step(bridge,.4,135);assert.ok(bridge.x<=1390.1,'raised steel platform blocks ground movement');
world.jump(bridge);step(bridge,.32,135);step(bridge,.6);assert.equal(bridge.z,24);assert.equal(bridge.surface,'connector-west');
world.jump(bridge);assert.equal(world.jump(bridge),false,'no midair/preparation double jump');
step(bridge,.5,270);step(bridge,.4);assert.equal(bridge.z,48,'jump crosses the void and lands on the HIGHER steel platform');assert.equal(bridge.surface,'connector-east');
step(bridge,.8,135);assert.equal(bridge.z,0);assert.ok(bridge.x>1605,'step down reaches the other car');
const fall=actor(1440,480);const events=step(fall,1.2,135);assert.ok(events.includes('recover'),'walking into a void safely restores last supported position');assert.ok(fall.x<1470);assert.equal(fall.z,0);
const wall=actor(220,600);world.jump(wall);step(wall,.4,-270);assert.ok(wall.x>=193,'jumping cannot bypass outer walls');
for(const hz of [30,60,144]){
  const b=actor(500,650);world.jump(b);let apex=0;
  for(let i=0;i<hz;i++){world.tick(b,1/hz);apex=Math.max(apex,b.z);}
  assert.ok(apex>94&&apex<98,`jump height stable at ${hz}Hz`);assert.equal(b.z,0);assert.equal(b.jump,0);
}
console.log('PASS: bench collision and elevated landing, repeated elevated jump, gravity off ledges, two platform heights, void crossing/recovery, outer walls and frame-rate-independent jump.');
