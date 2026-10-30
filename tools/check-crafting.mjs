import assert from 'node:assert/strict';
import {createSimulation,LEVEL,floorAt,canOccupy,CONCOURSE,INTERACTABLES,ITEMS,RECIPES,moveActor} from '../world-3d.mjs';
import {illuminationAt} from '../lighting-3d.mjs';
const step=(s,n,keys=new Set())=>{for(let t=0;t<n;t+=1/120)s.update(1/120,keys);};
const fresh=()=>{const s=createSimulation({stationZombies:false});s.zombie.hp=0;return s;};
const s=fresh();
const oldArea=LEVEL.floors.filter(f=>!['train','door','concourse'].includes(f.id)).reduce((a,f)=>a+f.w*f.d,0);
const ratio=(oldArea+CONCOURSE.w*CONCOURSE.d)/oldArea;
assert.ok(ratio>=5&&ratio<=10,`station floor expanded ${ratio.toFixed(2)}x`);
assert.ok(INTERACTABLES.length>=50);assert.ok((INTERACTABLES.length+5)/5>=5);

// Flood the physical walkable geometry from the original landing. Every search
// position must connect to it, including both aisles inside the shop.
const stride=.5,width=209,depth=64,originX=-52,originZ=-45.5;
const walkable=new Set(),height=new Map();
for(let iz=0;iz<depth;iz++)for(let ix=0;ix<width;ix++){
  const x=originX+ix*stride,z=originZ+iz*stride,f=floorAt(x,z);
  if(f&&canOccupy({y:f.y,radius:.23,grounded:true},x,z,false)){const n=iz*width+ix;walkable.add(n);height.set(n,f.y);}
}
const node=(x,z)=>Math.round((z-originZ)/stride)*width+Math.round((x-originX)/stride);
const queue=[node(0,-16)],seen=new Set(queue);
for(let i=0;i<queue.length;i++)for(const n of [queue[i]-1,queue[i]+1,queue[i]-width,queue[i]+width]){
  if(!walkable.has(n)||seen.has(n)||Math.abs(height.get(n)-height.get(queue[i]))>.3)continue;
  seen.add(n);queue.push(n);
}
for(const p of INTERACTABLES){
  const target={x:p.x,z:p.z+p.d/2+1,y:p.y,grounded:true,radius:.23};
  assert.ok(canOccupy(target,target.x,target.z,false),`${p.id} has an unobstructed front`);
  assert.ok([-.5,0,.5].some(dx=>[-.5,0,.5].some(dz=>seen.has(node(target.x+dx,target.z+dz)))),`${p.id} is reachable from the stairs`);
  Object.assign(s.player,target,{surface:'concourse'});
  assert.ok(s.interactionHint.includes(p.name),`${p.id} has the correct interaction prompt: ${s.interactionHint}`);
  assert.equal(s.interact(),true);
  if(Object.keys(p.loot).length&&p.kind!=='tap'){
    assert.ok(s.searched.includes(p.id));const saved=s.inventory;
    s.interact();assert.deepEqual(s.inventory,saved,`${p.id} cannot duplicate loot`);
  }
}
assert.ok(s.inventory.chocolate>=6&&s.inventory.ramen>=6&&s.inventory.water>=5);
assert.equal(s.craft('cola'),false);assert.equal(s.craft('water'),false);assert.equal(s.craft('crowbar'),false);
for(const r of RECIPES){
  assert.ok(Object.keys(r.ingredients).every(id=>ITEMS[id].kind==='material'));
  const before=s.inventory;assert.equal(s.craft(r.id),true);
  for(const [id,n] of Object.entries(r.ingredients))assert.equal(s.inventory[id],before[id]-n);
  assert.equal(s.inventory[r.id],(before[r.id]??0)+1);
}
const empty=fresh();assert.equal(empty.craft('scrapSpear'),false);assert.deepEqual(empty.inventory,{});
Object.assign(s.player,{hunger:40,thirst:40,hp:40});
let n=s.inventory.chocolate;assert.equal(s.useItem('chocolate'),true);assert.equal(s.player.hunger,62);assert.equal(s.inventory.chocolate,n-1);
assert.equal(s.useItem('water'),true);assert.equal(s.player.thirst,65);
assert.equal(s.useItem('ramen'),true);assert.equal(s.player.hunger,90);assert.equal(s.player.thirst,60);
assert.equal(s.useItem('bandage'),true);assert.equal(s.player.hp,70);
Object.assign(s.player,{hunger:100,thirst:100,hp:100});n=s.inventory.chocolate;
assert.equal(s.useItem('chocolate'),false);assert.equal(s.inventory.chocolate,n);
assert.equal(s.useItem('wood'),false);
assert.equal(s.useItem('scrapSpear'),true);assert.equal(s.player.weapon,'scrapSpear');
// The crafted spear must be useful in combat at a distance fists cannot reach.
Object.assign(s.player,{x:0,z:-30,y:2.8,angle:Math.PI/2,surface:'concourse'});
Object.assign(s.zombie,{x:3.1,z:-30,y:2.8,hp:100,attack:0,cooldown:2,grounded:true});
s.attack();step(s,.6);assert.equal(s.zombie.hp,35,'spear deals 65 damage beyond crowbar range');
step(s,.6);s.attack();step(s,.6);assert.equal(s.zombie.hp,0);
// Owning a spear does not grant the crowbar or make the pickup disappear.
Object.assign(s.player,{x:-6,z:.35,y:.3,attack:0,cooldown:0});assert.match(s.interactionHint,/빠루 줍기/);
s.interact();assert.equal(s.inventory.crowbar,1);assert.equal(s.useItem('scrapSpear'),true);
Object.assign(s.player,{x:0,z:-2.7});s.interact();assert.ok(s.opening);assert.equal(s.player.weapon,'crowbar','door prying equips the retained crowbar');
step(s,3);assert.equal(s.isDoorLocked(0),false);
// Shop walls stop movement and remote interaction. Open doorway admits walking.
const walker={x:-23,z:-23,y:2.8,radius:.23,grounded:true};moveActor(walker,0,-4,false);assert.ok(walker.z<-26.9);
const wall={x:-29,z:-23,y:2.8,radius:.23,grounded:true};moveActor(wall,0,-4,false);assert.ok(wall.z>-24.7);
Object.assign(s.player,{x:-31,z:-41,y:2.8});assert.equal(s.interact(),false,'cannot search a fridge through the store wall');
assert.ok(illuminationAt(-27,-29,0,true)>illuminationAt(-27,-29,0,false));
const tap=INTERACTABLES.find(p=>p.kind==='tap');Object.assign(s.player,{x:tap.x,z:tap.z+1,y:tap.y});
for(let i=0;i<10;i++)s.interact();assert.equal(s.tapUses,4,'water supply is finite');
s.reset();assert.deepEqual(s.inventory,{});assert.equal(s.player.hunger,100);assert.equal(s.player.weapon,null);assert.deepEqual(s.searched,[]);assert.equal(s.hallPower,true);assert.equal(s.tapUses,0);
console.log(`PASS: ${ratio.toFixed(2)}x station area, ${INTERACTABLES.length} reachable new interactions, one-time loot, food, finite water, recipes/material consumption, spear combat, retained crowbar, shop walls and reset.`);
