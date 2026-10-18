import assert from 'node:assert/strict';
import {createSimulation,canOccupy,floorAt,LEVEL} from '../world-3d.mjs';
const keys=(...codes)=>new Set(codes);
function step(sim,seconds,input=keys()){for(let t=0;t<seconds;t+=1/120)sim.update(1/120,input);}
function isolated(){const s=createSimulation();s.zombie.x=15;s.zombie.z=-9;return s;}

const route=isolated();step(route,1.3,keys('KeyW'));
assert.ok(route.player.z< -3.5,'walk through an actual train door onto the platform');
assert.equal(route.player.surface,'platform');assert.equal(route.player.y,.3);
step(route,1.1,keys('KeyW')); // approach behind the row of columns
step(route,1.94,keys('KeyD'));
assert.ok(Math.abs(route.player.x)<.15,'cross the platform toward the central stairs');
step(route,2.9,keys('KeyW'));
assert.ok(route.reachedExit,'reach the elevated concourse landing');
assert.ok(Math.abs(route.player.y-2.8)<.01,'stairs actually change physical height');
step(route,8,keys('KeyW'));assert.ok(route.player.z> -15.4,'landing has a solid rear boundary');

const wall=isolated();Object.assign(wall.player,{x:-9.3,z:0});step(wall,1,keys('KeyW'));
assert.ok(wall.player.z>-.6,'solid wall/seat sections do not become doorways');
Object.assign(wall.player,{x:-9.3,z:0,y:.3,grounded:true});step(wall,1,keys('KeyS'));
assert.ok(wall.player.z<.59,'lower bench approach is blocked');wall.jump();step(wall,1,keys('KeyS'));
assert.ok(wall.player.z<.59,'jump cannot enter the lower benches');

const seat=isolated();Object.assign(seat.player,{x:-9.3,z:0});assert.equal(seat.jump(),true);assert.equal(seat.jump(),false);
step(seat,.31,keys('KeyW'));step(seat,.7);
assert.equal(seat.player.surface,'train-seat');assert.equal(seat.player.y,.86,'upper seat supports the character after landing');
assert.equal(seat.player.grounded,true);

const diagonal=isolated(),straight=isolated();step(diagonal,.2,keys('KeyD','KeyW'));step(straight,.2,keys('KeyD'));
assert.ok(Math.abs(Math.hypot(diagonal.player.x+6,diagonal.player.z-.35)-(straight.player.x+6))<.02,'diagonal speed is normalized');
const bag=isolated();for(let i=0;i<120;i++)bag.update(1/120,keys('KeyD'),true);assert.equal(bag.player.x,-6);

const fight=createSimulation();Object.assign(fight.player,{x:0,z:-7,angle:Math.PI/2});Object.assign(fight.zombie,{x:1.1,z:-7});
for(let i=0;i<4;i++){assert.equal(fight.attack(),true);step(fight,.7);if(fight.zombie.hp>0)Object.assign(fight.zombie,{x:fight.player.x+1.1,z:-7,attack:0});}
assert.equal(fight.zombie.hp,0);assert.equal(fight.hits,4);
const corpse={x:fight.zombie.x,y:fight.zombie.y,z:fight.zombie.z};step(fight,15);
for(const k of ['x','y','z'])assert.equal(fight.zombie[k],corpse[k],'corpse stays at the death location without a despawn timer');
assert.equal(fight.zombie.corpseRemoved,false);
fight.reset();assert.equal(fight.zombie.hp,100);assert.equal(fight.zombie.corpseRemoved,false);

const chase=createSimulation();Object.assign(chase.player,{x:-6,z:.2});Object.assign(chase.zombie,{x:-5,z:-4});
step(chase,4);assert.ok(chase.zombie.z> -1.5,'zombie navigates an open doorway rather than walking through the train wall');
const pursuit=createSimulation();Object.assign(pursuit.player,{x:1,z:-6});step(pursuit,.1);
Object.assign(pursuit.player,{x:0,z:-14.5,y:2.8,surface:'landing'});step(pursuit,15);
assert.ok(pursuit.zombie.z< -13,'an alerted zombie keeps navigating when the player runs beyond the initial detection radius');
assert.ok(LEVEL.columns.every(c=>!canOccupy({y:.3,grounded:true},c.x,c.z)));
assert.equal(floorAt(0,-14.5).y,2.8);
console.log('3D checks passed: boarding, stairs, collision, jump, seat support, input, navigation, combat, persistent corpses and reset.');
