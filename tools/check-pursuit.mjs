import assert from 'node:assert/strict';
import {createSimulation,PRY_DURATION,TRAIN,TRAIN_SWITCH,stationZ} from '../world-3d.mjs';
import {BLACKOUT_SEARCH} from '../train-tutorial.mjs';
import {LIGHT_SOURCES,lampPower,illuminationAt} from '../lighting-3d.mjs';
const keys=(...codes)=>new Set(codes);
function step(s,seconds,input=keys()){for(let t=0;t<seconds-1e-8;t+=1/120)s.update(1/120,input);}
function ready(s){
  const p=s.player;
  Object.assign(p,{x:-17,z:.2});s.interact();Object.assign(p,{x:-6,z:-1.3});s.interact();
  Object.assign(p,{x:6.1,z:0});step(s,.02);s.advanceDialogue();
  p.x=-8.6;step(s,.02);Object.assign(p,{x:TRAIN_SWITCH.x,z:-1.3});s.interact();s.toggleFlashlight();
  step(s,BLACKOUT_SEARCH.duration+.1);assert.equal(s.zombie.departed,true);
  s.toggleFlashlight();Object.assign(p,{x:6.1,z:0});step(s,.02);Object.assign(p,{x:14,z:-1.3});s.interact();
  Object.assign(p,{x:12,z:TRAIN.rear+.72,angle:Math.PI});s.drainEvents();
}
const jumping=createSimulation({tutorial:true,stationZombies:false});assert.equal(jumping.jump(),false);assert.equal(jumping.player.jumpPrep,0);assert.match(jumping.tutorial.dialogue.text,/사고인가/,'Space/jump API emits no jump warning');
Object.assign(jumping.player,{x:0,z:-8,y:.3,surface:'platform'});assert.equal(jumping.jump(),false,'jump is removed outside the train as well');
const chase=createSimulation({stationZombies:false});Object.assign(chase.player,{x:0,z:0});Object.assign(chase.zombie,{x:5,z:0});step(chase,.1);
assert.equal(chase.zombie.hasSeenPlayer,true);Object.assign(chase.player,{x:-15,z:0});const start=chase.zombie.x;
chase.toggleCrouch();step(chase,6);assert.equal(chase.zombie.alerted,true);assert.ok(chase.zombie.x<start-6);assert.ok(chase.zombie.speed<=1.890001);
for(const defense of [0,20,100]){
  const s=createSimulation({stationZombies:false});Object.assign(s.player,{x:0,z:0,defense,hurt:99});Object.assign(s.zombie,{x:.48,z:0,attack:0});step(s,.01);
  assert.equal(s.player.hp,0,'touch kills immediately without windup, armor or invulnerability exceptions');assert.equal(s.checkpoint.active,false);
  for(let i=0;i<10;i++)s.advanceDeath(.05);assert.ok(s.death.age>.49);assert.equal(s.player.hp,0);
  assert.equal(s.respawn(),false);assert.equal(s.player.hp,100);assert.equal(s.player.x,-15.475);assert.equal(s.death,null);
}
const wall=createSimulation({stationZombies:false});Object.assign(wall.player,{x:0,z:TRAIN.rear+.2});Object.assign(wall.zombie,{x:0,z:TRAIN.rear-.2});step(wall,.05);assert.equal(wall.player.hp,100,'closed door blocks contact');
let seed=11;const sound=createSimulation({stationZombies:false,random:()=>{seed=seed*16807%2147483647;return seed/2147483647;}});
Object.assign(sound.player,{x:0,z:0});Object.assign(sound.zombie,{x:5,z:0,hurt:200,angle:0});sound.toggleCrouch();step(sound,90);
const groans=sound.drainEvents().filter(e=>e.type==='zombie-groan').map(e=>e.time),intervals=groans.map((t,i)=>t-(groans[i-1]??0));
assert.ok(intervals.length>=8);assert.ok(intervals.every(t=>t>=5&&t<=10.02));assert.ok(new Set(intervals.map(t=>t.toFixed(1))).size>=5,'intervals vary');
const roaring=createSimulation({stationZombies:false});Object.assign(roaring.player,{x:0,z:0});Object.assign(roaring.zombie,{x:5,z:0,hurt:100});step(roaring,20);
const roarTimes=roaring.drainEvents().filter(e=>e.type==='zombie-roar').map(e=>e.time);
assert.equal(roaring.chasing,true);assert.ok(roarTimes.length>=5,'pursuit repeats aggressive roars');
assert.ok(roarTimes.slice(1).every((t,i)=>t-roarTimes[i]>=2.4&&t-roarTimes[i]<=3.82));
const dark=createSimulation({tutorial:true,stationZombies:false});
Object.assign(dark.player,{x:-17,z:.2});dark.interact();Object.assign(dark.player,{x:-6,z:-1.3});dark.interact();
Object.assign(dark.player,{x:6.1,z:0});step(dark,.02);dark.advanceDialogue();dark.player.x=-8.6;step(dark,.02);
Object.assign(dark.player,{x:TRAIN_SWITCH.x,z:-1.3});Object.assign(dark.zombie,{x:4.5,z:0});dark.interact();dark.toggleFlashlight();
const distances=[];for(let t=0;t<BLACKOUT_SEARCH.duration-.1;t+=.1){step(dark,.1);distances.push(Math.hypot(dark.zombie.x-dark.player.x,dark.zombie.z-dark.player.z));}
assert.equal(dark.player.hp,100);assert.equal(dark.zombie.departed,false);assert.ok(distances.at(-1)>distances[0]+6,'audible source moves toward the notice at the opposite end');
step(dark,5);const footsteps=dark.drainEvents().filter(e=>e.type==='zombie-step');assert.ok(footsteps.some(e=>e.phase==='departing'));assert.ok(dark.zombie.x< -15,'zombie searches near the original notice');
step(dark,.3);assert.equal(dark.zombie.departed,true);
const warning=createSimulation({tutorial:true,stationZombies:false});
Object.assign(warning.player,{x:-17,z:.2});warning.interact();Object.assign(warning.player,{x:-6,z:-1.3});warning.interact();
Object.assign(warning.player,{x:6.1,z:0});step(warning,.02);warning.advanceDialogue();warning.player.x=-8.6;step(warning,1);
Object.assign(warning.player,{x:TRAIN_SWITCH.x,z:-1.3});Object.assign(warning.zombie,{x:5,z:0,hurt:100});warning.interact();
assert.equal(warning.tutorial.dialogue.text,'후레쉬도 꺼서 시야를 완전히 차단하자.');warning.advanceDialogue();
step(warning,6);assert.equal(warning.tutorial.dialogue,null);assert.equal(warning.zombie.departed,false);assert.equal(warning.zombie.alerted,true);
warning.interact();warning.interact();assert.equal(warning.tutorial.dialogue,null,'the flashlight warning is only shown once');
warning.toggleFlashlight();step(warning,.1);warning.toggleFlashlight();step(warning,.1);
assert.equal(warning.tutorial.phase,'lights');assert.equal(warning.tutorial.dialogue,null);assert.equal(warning.zombie.retreating,false);assert.equal(warning.zombie.alerted,true);
// Switching back on restores every healthy fixture and never the broken one.
Object.assign(dark.player,{x:TRAIN_SWITCH.x,z:-1.3});dark.interact();assert.equal(dark.trainPower,true);
dark.toggleCrouch();step(dark,.1);assert.equal(dark.zombie.alerted,true,'train lights reveal the player from the first carriage');
assert.ok(LIGHT_SOURCES.filter(l=>l.room==='train'&&l.kind==='live').every(l=>lampPower(l,3)===1));
assert.ok(LIGHT_SOURCES.filter(l=>l.room==='train'&&l.kind!=='live').every(l=>lampPower(l,3)===0));
assert.equal(illuminationAt(2,0,3,true,false),0);assert.ok(illuminationAt(2,0,3,true,true)>0);dark.interact();assert.equal(dark.trainPower,false);
step(dark,.1);assert.equal(dark.zombie.alerted,false);
dark.toggleCrouch();step(dark,.1,keys('KeyD','ShiftLeft'));assert.equal(dark.zombie.alerted,false,'after departure, running never restarts the dark chase');
dark.toggleCrouch();step(dark,.1);assert.equal(dark.zombie.alerted,false);dark.toggleFlashlight();step(dark,.1);
assert.match(dark.tutorial.dialogue.text,/C키를 눌러 조용히/);assert.equal(dark.zombie.alerted,false);
const inside=createSimulation({tutorial:true});ready(inside);inside.interact();step(inside,PRY_DURATION+.1);
assert.equal(inside.checkpoint.pending,true);assert.equal(inside.checkpoint.active,false,'opening a door alone is not a checkpoint');
const contact=s=>Object.assign(s.zombie,{x:s.player.x,z:s.player.z+.3,y:s.player.y,hp:100,departed:false,corpseRemoved:false,tutorialActive:true,stunLeft:0,leap:null});
contact(inside);step(inside,.01);assert.equal(inside.player.hp,0);assert.equal(inside.respawn(),false);assert.equal(inside.tutorial.phase,'notice');
const saved=createSimulation({tutorial:true});ready(saved);saved.player.cameraQuarterTurn=1;const thirst=saved.player.thirst;saved.interact();step(saved,PRY_DURATION+.1);
step(saved,.9,keys('KeyW'));assert.ok(saved.player.z< -3.85);assert.equal(saved.checkpoint.active,true);
for(let n=1;n<=2;n++){
  Object.assign(saved.player,{z:-2});step(saved,.01);saved.zombie.wakeDelay=0;contact(saved);step(saved,.01);assert.equal(saved.player.hp,0);
  assert.equal(saved.respawn(),true);assert.equal(saved.checkpoint.respawns,n);assert.equal(saved.tutorial.phase,'open-door');assert.equal(saved.player.prying,false);assert.equal(saved.isDoorLocked(12),true);
  assert.equal(saved.player.x,12);assert.equal(saved.player.z,TRAIN.rear+.72);assert.equal(saved.player.thirst,thirst);assert.equal(saved.player.hasFlashlight,true);assert.equal(saved.inventory.crowbar,1);assert.equal(saved.player.weapon,null);
  assert.equal(saved.player.cameraQuarterTurn,1,'checkpoint restores the selected quarter turn');assert.equal(saved.zombies.length,1,'respawn never adds ambient enemies');
  assert.equal(saved.zombie.departed,true);assert.equal(saved.trainPower,false);assert.equal(saved.escaped,false);assert.ok(saved.zombies.slice(1).every(z=>!z.hasSeenPlayer&&z.hp===100));
  saved.interact();step(saved,PRY_DURATION+.1);step(saved,.9,keys('KeyW'));
}
console.log('PASS: 5–10s random groans, persistent slow chase, immediate touch death, nearby search then receding footsteps, healthy/broken light toggles, no train checkpoint and repeatable pre-door restoration after leaving.');
