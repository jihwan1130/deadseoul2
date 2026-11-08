import assert from 'node:assert/strict';
import {BLACKOUT_ZONES,LIGHT_SOURCES,lampPower,illuminationAt,darknessAt,sightAt} from '../lighting-3d.mjs';
assert.equal(BLACKOUT_ZONES.length,1);assert.equal(BLACKOUT_ZONES[0].id,'t-middle');assert.equal(LIGHT_SOURCES.filter(l=>l.kind==='off').length,0);
for(const l of LIGHT_SOURCES){const powers=Array.from({length:1200},(_,i)=>lampPower(l,i/100));if(l.id==='t-middle')assert.ok(powers.every(p=>p===0),'broken train fixture stays off');else assert.ok(powers.every(p=>p===1),l.id+' stays on');}
assert.equal(darknessAt(-15,-1),0);assert.equal(darknessAt(0,-8),0);
for(const p of [{x:13,z:0,angle:0},{x:-10,z:-8,angle:1}])assert.equal(sightAt(-18,-8,p),1);
assert.ok(illuminationAt(-6,0)>illuminationAt(-6,3));const samples=Array.from({length:100},(_,i)=>darknessAt(-10+i*.04,2.8));assert.ok(samples.slice(1).every((v,i)=>Math.abs(v-samples[i])<.12));
console.log('PASS: broken fixture stays off, normal fixtures stay on, continuous illumination.');
