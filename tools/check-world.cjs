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
assert.equal(world.gaps.length,0,'connector has no chasm');
for(const speed of [86,135,270])for(const sign of [-1,1]){
  const bridge=actor(sign>0?1350:1650,674);let peak=0,rise=false,descent=false,previous=0;
  for(let i=0;i<480;i++){
    const event=world.tick(bridge,1/120);world.move(bridge,sign*speed/120,0);
    assert.equal(event,null,'walking across ramp never falls or recovers');assert.equal(bridge.grounded,true);assert.equal(bridge.jump,0);
    peak=Math.max(peak,bridge.z);if(bridge.z>previous+.001)rise=true;if(bridge.z<previous-.001)descent=true;previous=bridge.z;
  }
  assert.ok(peak>27&&rise&&descent,'both directions smoothly rise and descend');assert.equal(bridge.z,0);
  assert.ok(sign>0?bridge.x>1605:bridge.x<1395,'can cross without jumping');
}
for(const seat of world.surfaces.filter(s=>s.id.startsWith('seat-south'))){
  for(const [x,y,vx,vy] of [[seat.x+2,seat.y+2,-135,0],[seat.x+seat.w-2,seat.y+2,135,0],[seat.x+100,seat.y+2,0,-135]]){
    const edge=actor(x,y);assert.equal(edge.z,54,'seat edges retain support even with feet over floor');
    const events=step(edge,.8,vx,vy);assert.equal(edge.grounded,true);assert.equal(edge.z,0,'leaving a lower seat never traps the actor inside its side');assert.ok(!events.includes('recover'));
  }
  const approach=actor(seat.x+120,760);step(approach,1.3,0,135);
  assert.ok(approach.y<seat.y,'walking stops outside lower bench');
  step(approach,.9,0,-135);assert.ok(approach.y<780,'can back away from lower bench');
  const jumpIn=actor(seat.x+120,860);world.jump(jumpIn);step(jumpIn,.4,0,135);step(jumpIn,.5);
  assert.equal(jumpIn.z,54,'jump onto lower bench lands on top');step(jumpIn,1.2,0,-135);
  assert.equal(jumpIn.z,0);assert.equal(jumpIn.grounded,true,'can leave lower bench after landing');
}
for(const x of [780,2220]){
  const door=actor(x,600);step(door,1.5,0,-135);
  assert.ok(door.y>=463&&door.y<470,'door recess permits approaching the actual top threshold');
  assert.equal(door.z,0);step(door,1.2,0,135);assert.ok(door.y>600,'door recess has a clear way back');
}
const wall=actor(220,600);world.jump(wall);step(wall,.4,-270);assert.ok(wall.x>=193,'jumping cannot bypass outer walls');
for(const hz of [30,60,144]){
  const b=actor(500,650);world.jump(b);let apex=0;
  for(let i=0;i<hz;i++){world.tick(b,1/hz);apex=Math.max(apex,b.z);}
  assert.ok(apex>94&&apex<98,`jump height stable at ${hz}Hz`);assert.equal(b.z,0);assert.equal(b.jump,0);
}
console.log('PASS: lower-seat edge/corner escape and jump landings, bidirectional ramp walking/running, top-door approach, outer walls and stable jump height.');
