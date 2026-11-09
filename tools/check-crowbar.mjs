import assert from 'node:assert/strict';
import {createSimulation,TRAIN,CROWBAR,NOTICE,COMBAT,PRY_DURATION,canOccupy} from '../world-3d.mjs';
import {MOTION} from '../character-motion.mjs';
const keys=(...codes)=>new Set(codes);
const step=(s,seconds,input=keys())=>{for(let t=0;t<seconds-1e-8;t+=1/120)s.update(1/120,input);};
function fresh(){const s=createSimulation({stationZombies:false});s.zombie.hurt=100;return s;}
function equip(s){Object.assign(s.player,{x:CROWBAR.x,z:CROWBAR.z+1.2});assert.equal(s.interact(),true);assert.equal(s.player.weapon,'crowbar');}
const s=fresh();assert.equal(s.player.x,-15.475);assert.ok(canOccupy(s.player,s.player.x,s.player.z));
assert.equal(s.zombie.x,12);assert.equal(s.zombie.hp,100);
Object.assign(s.player,{x:NOTICE.x,z:NOTICE.z});assert.equal(s.interact(),true);assert.equal(s.noticeRead,true);
const note=s.drainEvents().find(e=>e.type==='notice');assert.equal(note.title,'[지하철 비상 하차 안내문]');assert.equal(note.text,NOTICE.text);
assert.equal(s.interact(),false,'notice is collected once');
equip(s);assert.equal(s.inventory.crowbar,1);s.interact();assert.equal(s.inventory.crowbar,1);
for(const x of [-12,0]){Object.assign(s.player,{x,z:TRAIN.rear+.7});s.interact();assert.equal(s.drainEvents().at(-1).text,'무너진 잔해 때문에 나갈 수 없을 것 같다');assert.equal(s.isDoorLocked(x),true);}
Object.assign(s.player,{x:12,z:TRAIN.rear+.7});s.interact();assert.equal(s.drainEvents().at(-1).text,'근처에 좀비가 있어 사용할 수 없습니다.');assert.equal(s.isDoorLocked(12),true);
for(let i=0;i<4;i++){
 Object.assign(s.player,{x:0,z:0,angle:Math.PI/2,attack:0,cooldown:0});Object.assign(s.zombie,{x:1.7,z:0,hurt:100,attack:0});
 assert.equal(s.attack(),true);step(s,.8);assert.equal(s.zombie.hp,100-25*(i+1));
}
assert.equal(s.hits,4);const death={x:s.zombie.x,z:s.zombie.z};step(s,2);assert.deepEqual({x:s.zombie.x,z:s.zombie.z},death);
Object.assign(s.player,{x:s.zombie.x-1,z:s.zombie.z});assert.equal(s.corpseSearchable,true);assert.equal(s.searchCorpse(),true);
assert.equal(s.inventory.leatherJacket,1);assert.equal(s.searchCorpse(),false);assert.equal(s.inventory.leatherJacket,1);
assert.equal(s.useItem('leatherJacket'),true);assert.equal(s.player.defense,20);assert.equal(s.player.armor,'leatherJacket');
Object.assign(s.player,{x:12,z:TRAIN.rear+.7});s.interact();assert.equal(s.player.prying,true);assert.equal(s.isDoorLocked(12),true);assert.equal(s.escaped,false);
assert.equal(s.attack(),false);assert.equal(s.jump(),false);assert.equal(s.interact(),false);
step(s,PRY_DURATION/2,keys('KeyW','KeyD'));assert.equal(s.isDoorLocked(12),true);assert.equal(s.player.x,12);
step(s,PRY_DURATION/2+.02);assert.equal(s.player.prying,false);assert.equal(s.isDoorLocked(12),false);assert.equal(s.escaped,true);
assert.equal(s.isDoorLocked(-12),true);assert.equal(s.isDoorLocked(0),true);
step(s,1.2,keys('KeyW'));assert.equal(s.player.surface,'platform','door 3 collision supports departure');assert.equal(s.player.weapon,'crowbar');
function hit(armed){const f=fresh();if(armed)equip(f);Object.assign(f.player,{x:0,z:0,angle:Math.PI/2});Object.assign(f.zombie,{x:1.2,z:0,hurt:100});f.attack();for(let i=0;i<80&&!f.hits;i++)f.update(1/120,keys());return f;}
const fist=hit(false),bar=hit(true);assert.equal(fist.zombie.hp,95);assert.equal(bar.zombie.hp,75);
assert.ok(Math.abs(Math.hypot(bar.zombie.knockX,bar.zombie.knockZ)/Math.hypot(fist.zombie.knockX,fist.zombie.knockZ)-4)<1e-10,'20% vs 5% is strength, not randomness');
function bite(defense){const b=fresh();Object.assign(b.player,{x:0,z:0,defense});Object.assign(b.zombie,{x:.45,z:0,hurt:0,attack:0,hit:false});b.update(1/120,keys());return b.player.hp;}
assert.equal(bite(0),0);assert.equal(bite(20),0,'contact is immediately fatal even with armor');
const chase=fresh();Object.assign(chase.player,{x:0,z:0});Object.assign(chase.zombie,{x:5,z:0,hurt:0});step(chase,.1);assert.ok(Math.abs(chase.zombie.speed-MOTION.walkSpeed*.75*1.4)<1e-6);
assert.equal(s.discardItem('leatherJacket'),true);assert.equal(s.player.defense,0);assert.equal(s.player.armor,null);
assert.equal(s.discardItem('crowbar'),true);assert.equal(s.player.weapon,null);assert.equal(s.useItem('crowbar'),false);
s.reset();assert.equal(s.noticeRead,false);assert.equal(s.corpseSearched,false);assert.equal(s.escaped,false);assert.deepEqual(s.inventory,{});assert.equal(s.player.defense,0);
assert.equal(COMBAT.unarmedDamage,5);console.log('PASS: note, search, 25/5 damage, 20%/5% strength, 4-hit kill, doors, corpse loot, armor, discard, speed, reset.');
