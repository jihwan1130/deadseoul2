import assert from 'node:assert/strict';
import {createSimulation,LEVEL,floorAt,canOccupy,CONCOURSE,INTERACTABLES,ITEMS,RECIPES,moveActor} from '../world-3d.mjs';
import {illuminationAt} from '../lighting-3d.mjs';
const step=(s,n,keys=new Set())=>{for(let t=0;t<n;t+=1/120)s.update(1/120,keys);};
const fresh=()=>{const s=createSimulation({stationZombies:false});s.zombie.hp=0;return s;};
const s=fresh();
assert.ok(INTERACTABLES.every(p=>p.kind==='hide'||Object.keys(p.loot).join(',')==='transitCard'),'only hiding and card interactions remain');
// Flood the new corridor from the escalator landing, using actual supported heights.
const stride=.25,originX=Math.floor(Math.min(...LEVEL.floors.map(f=>f.x))/stride)*stride,originZ=Math.floor(Math.min(...LEVEL.floors.map(f=>f.z))/stride)*stride;
const width=Math.ceil((Math.max(...LEVEL.floors.map(f=>f.x+f.w))-originX)/stride)+1,depth=Math.ceil((Math.max(...LEVEL.floors.map(f=>f.z+f.d))-originZ)/stride)+1;
const walkable=new Set(),height=new Map();
for(let iz=0;iz<depth;iz++)for(let ix=0;ix<width;ix++){
  const x=originX+ix*stride,z=originZ+iz*stride,f=floorAt(x,z);
  if(f&&canOccupy({y:f.y,radius:.23,grounded:true},x,z,false)){const n=iz*width+ix;walkable.add(n);height.set(n,f.y);}
}
const node=(x,z)=>Math.round((z-originZ)/stride)*width+Math.round((x-originX)/stride);
const queue=[node(42.5,-13.5)],seen=new Set(queue);
for(let i=0;i<queue.length;i++)for(const n of [queue[i]-1,queue[i]+1,queue[i]-width,queue[i]+width]){
  if(!walkable.has(n)||seen.has(n)||Math.abs(height.get(n)-height.get(queue[i]))>.15)continue;
  seen.add(n);queue.push(n);
}
for(const p of INTERACTABLES){
  const target={x:p.x,z:p.z+(p.front??1)*(p.d/2+1),y:p.y,grounded:true,radius:.23};
  assert.ok(canOccupy(target,target.x,target.z,false),`${p.id} has an unobstructed front`);
  assert.ok([-.5,0,.5].some(dx=>[-.5,0,.5].some(dz=>seen.has(node(target.x+dx,target.z+dz)))),`${p.id} is reachable from the stairs`);
  Object.assign(s.player,target,{surface:'concourse'});
  assert.ok(s.interactionHint.includes(p.kind==='hide'?'숨기':'교통카드'));
  assert.equal(s.interact(),true);
  if(p.kind==='hide'){assert.equal(s.player.hidden,p.id);s.interact();assert.equal(s.player.hidden,null);}
  else {assert.equal(s.inventory.transitCard,1);s.interact();assert.equal(s.inventory.transitCard,1);if(s.player.hidden)s.interact();}
}
assert.deepEqual(s.inventory,{transitCard:1});
for(const r of RECIPES)assert.equal(s.craft(r.id),false,'all former crafting recipes are disabled');
for(const id of ['chocolate','water','ramen','bandage','woodSpear','scrapSpear','leatherJacket'])assert.equal(s.useItem(id),false);
assert.equal(s.searchCorpse(),false);s.reset();assert.deepEqual(s.inventory,{});assert.equal(s.player.hidden,null);
console.log('PASS: every hiding/card point is reachable, card cannot duplicate, hiding toggles, former farming/crafting/consumption is disabled, reset.');
