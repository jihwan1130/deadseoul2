import assert from 'node:assert/strict';
import {createSimulation,FLASHLIGHT,ESCAPE_TOOL,TRAIN_SWITCH,NOTICE,PRY_DURATION} from '../world-3d.mjs';
import {BLACKOUT_SEARCH} from '../train-tutorial.mjs';
import {TUNE as T} from '../escape-tuning.mjs';
import {BARRICADES,CHECKPOINTS,JOURNALS} from '../escape-level.mjs';

const keys=(...codes)=>new Set(codes),empty=keys(),run=keys('ShiftLeft'),hold=keys('KeyE');
const fresh=(difficulty='normal')=>createSimulation({expanded:true,tutorial:true,stationZombies:true,debug:true,difficulty,random:()=>.55});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const at=(s,x,z,y=.3)=>Object.assign(s.player,{x,z,y,grounded:true});
const aim=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const tick=(s,seconds,input=empty)=>{for(let elapsed=0;elapsed<seconds-1e-8;elapsed+=.05)s.update(.05,input);};
function walk(s,x,z,{input=run,stop=()=>false,max=90}={}){
  for(let elapsed=0;elapsed<max&&!stop()&&distance(s.player,{x,z})>.13&&s.player.hp>0;elapsed+=.025){
    const p=s.player;s.update(.025,input,false,{x:x-p.x,z:z-p.z,facing:aim(p,{x,z})});
  }
  const p=s.player;
  assert.ok(p.hp>0&&(distance(p,{x,z})<=.19||stop()),
    `Walk ${x}, ${z} stopped at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)} (${p.surface}) ${JSON.stringify(s.death)}`);
}
const path=(s,list,options)=>{for(const [x,z] of list)walk(s,x,z,options);};

const chapter=fresh();chapter.startChapter();assert.match(chapter.chapter.texts[0].text,/대피 버스/);
path(chapter,[[-15.475,0],[NOTICE.x,0]],{input:empty});assert.ok(chapter.interact());
path(chapter,[[FLASHLIGHT.x,0],[FLASHLIGHT.x,-1.3]],{input:empty});assert.ok(chapter.interact());
walk(chapter,FLASHLIGHT.x,0);walk(chapter,6.35,0,{stop:()=>chapter.tutorial.phase==='encounter'});
assert.equal(chapter.tutorial.phase,'encounter');chapter.advanceDialogue();
walk(chapter,-8.7,0);tick(chapter,.05);assert.equal(chapter.tutorial.phase,'lights');
path(chapter,[[TRAIN_SWITCH.x,0],[TRAIN_SWITCH.x,-1.3]]);assert.ok(chapter.interact());assert.ok(chapter.toggleFlashlight());
tick(chapter,BLACKOUT_SEARCH.duration+.15);assert.equal(chapter.tutorial.phase,'search-tool');
path(chapter,[[TRAIN_SWITCH.x,0],[ESCAPE_TOOL.x,0],[ESCAPE_TOOL.x,-1.3]]);assert.ok(chapter.interact());
path(chapter,[[12,-1.3],[12,-2.63]]);assert.ok(chapter.interact());tick(chapter,PRY_DURATION+.15);
walk(chapter,12,-7.45);assert.equal(chapter.chapter.stage,2);assert.equal(chapter.checkpoint.id,1);
walk(chapter,10.7,-10.6);walk(chapter,10.7,-13.12,{input:empty});
path(chapter,[[28.7,-12.8],[29.7,-13.94],[32,-13.94],[33.6,-15.64]],{input:empty});
// The up shutter and the office gap are open from the start: no panel, no hold,
// no arm QTE. Reaching the office banks CP2 and stepping back out banks CP3.
assert.equal(chapter.checkpoint.id,2);
assert.equal(chapter.isDoorLocked('s2-shutter'),false);
assert.equal(chapter.isDoorLocked('s2-return'),false);
path(chapter,[[34.55,-13.96],[34.55,-11.62]],{input:empty});
assert.equal(chapter.checkpoint.id,3);
assert.equal(chapter.chapter.durability,T.CROWBAR_STAGES);
path(chapter,[[42.5,-11.62],[42.5,-24.55],[43.15,-27.4],[43.6,-30.22]]);
assert.equal(chapter.chapter.stage,3);assert.match(chapter.interactionHint,/교통카드/);assert.ok(chapter.interact());
path(chapter,[[42.15,-32],[41.2,-32.74]]);assert.ok(chapter.interact());tick(chapter,.55);
assert.equal(chapter.checkpoint.id,4);assert.equal(chapter.inventory.transitCard,1);
path(chapter,[[41.2,-42.1],[16.5,-40.08]]);assert.ok(chapter.interact());assert.equal(chapter.chapter.release,'A');
assert.equal(chapter.checkpoint.id,5);assert.ok(chapter.zombies.filter(z=>['cafe','convenience'].includes(z.shopId)).every(z=>z.investigation?.source==='panel'));
const unlocked=chapter.drainEvents();assert.equal(unlocked.filter(e=>e.type==='chapter-switch'&&e.text?.includes('잠금 해제')).length,1);
assert.ok(chapter.interact());assert.equal(chapter.drainEvents().filter(e=>e.type==='chapter-switch').length,0);
path(chapter,[[16.2,-41.87],[-15.5,-41.87],[-15.5,-27.25]]);
walk(chapter,-15.5,-17.8,{stop:()=>!!chapter.ending});assert.ok(chapter.ending);tick(chapter,32);
assert.equal(chapter.chapter.stage,4);assert.equal(chapter.ending,null);assert.equal(chapter.checkpoint.id,6);

const under=[[103,-17.55],[106,-17.55],[107.45,-27.3],[107.45,-34],[104.6,-37.8],[104.6,-46.5],[106,-46.1],[122,-45.5],[133.35,-45.5],[133.35,-57.6],[138,-58.7],[145,-56],[153,-53],[153,-55.8],[153,-53.2]];
const over=[[119,-14],[128.6,-13.8],[128.6,-57.6],[125.4,-59.9],[129.6,-59.9],[136,-59.5],[145,-56],[153,-53],[153,-55.8]];
path(chapter,under,{input:empty});assert.equal(chapter.chapter.route,'underpass');assert.equal(chapter.checkpoint.id,7);
walk(chapter,158.4,-53.2,{input:empty,stop:()=>chapter.chapter.stage===5});tick(chapter,T.S5_BUS_ARRIVAL+.05);assert.equal(chapter.checkpoint.id,8);

function defend(s){
  walk(s,196.8,-33.8,{input:empty});assert.match(s.interactionHint,/소화기/);assert.ok(s.interact());
  const targets=[[190.17,-35.55],[195,-33.15],[199.83,-35.55]];
  let objective=null;
  for(let i=0;i<2400&&s.player.hp>0&&!s.chapter.defense.ready;i++){
    const defense=s.chapter.defense,p=s.player;
    const nearby=s.zombies.find(z=>z.section==='plaza'&&z.behavior==='runner'&&z.hp>0&&z.jumped&&!(z.stunLeft>0)&&distance(p,z)<2.8&&s.chapter.bag[0]);
    if(nearby){p.angle=aim(p,nearby);s.useTool('down');}
    if(!objective){
      const arm=defense.arms.findIndex((a,j)=>a>0&&distance(p,BARRICADES[j])<2.6);
      if(arm>=0){p.angle=aim(p,BARRICADES[arm]);s.attack();}
      const order=[0,1,2].filter(j=>defense.gauges[j]>0&&defense.gauges[j]<72).sort((a,b)=>defense.gauges[a]-defense.gauges[b]);
      if(order.length)objective={j:order[0],holding:false};
    }
    if(!objective){s.update(.05,empty);continue;}
    const [x,z]=targets[objective.j],dx=x-p.x,dz=z-p.z;
    if(Math.hypot(dx,dz)>.18){s.update(.05,empty,false,{x:dx,z:dz,facing:aim(p,{x,z})});continue;}
    p.angle=aim(p,BARRICADES[objective.j]);s.attack();
    if(!objective.holding){assert.match(s.interactionHint,/화물/);s.interact();objective.holding=true;}
    s.update(.05,hold);
    if(!s.chapter.hold)objective=null;
  }
  assert.equal(s.chapter.defense.ready,true,JSON.stringify(s.death));
  assert.ok(s.chapter.defense.elapsed>=T.S5_HOLD_DURATION);
  walk(s,195,-35.5,{input:empty});
  walk(s,195,-41.08,{input:empty,stop:()=>!!s.chapter.runEnded});
}
defend(chapter);
assert.equal(chapter.chapter.runEnded.ending,'A');assert.equal(chapter.record.kills.length,0);
assert.ok(chapter.record.stages.every(t=>t>0));assert.equal(chapter.record.exitChoice,'A');
console.log(`PASS: fresh five-stage no-kill run, every main gate, CP1–8, the ${T.S5_HOLD_DURATION}-second defense and ending A (${Math.round(chapter.chapter.runEnded.total)} simulated play seconds).`);

const b=fresh();b.startAt(4);
path(b,[[41.2,-42.1],[-15.5,-42.1],[-15.5,-27.2],[-15.5,-17.78]]);
assert.equal(b.ending,null);assert.match(b.interactionHint,/잠김/);
path(b,[[-15.5,-42.1],[10.5,-42.1],[10.5,-37.3],[13.5,-36.95]]);
assert.match(b.interactionHint,/숨기/);assert.ok(b.interact());assert.equal(b.player.hiding.wasChased,true);
tick(b,T.SEARCH_MAX+.05);assert.ok(b.interact());walk(b,11.4,-35.56);assert.ok(b.interact());assert.equal(b.chapter.release,'B');
const c=fresh();c.startAt(4);
path(c,[[41.2,-43],[40.4,-49],[40.4,-58]]);assert.ok(c.alarm.left>0);
// Route C is purely "release A while the bell is still ringing". The corridor
// back west is the bell's designed kill zone - every shop walker streams into
// it - so the rule itself is checked at the panel.
at(c,16.5,-40.09,4.3);c.player.angle=aim(c.player,{x:16.5,z:-39.2});
assert.ok(c.chapter.exitAlarm.left>0);assert.ok(c.interact());assert.equal(c.chapter.release,'C');
const o=fresh();o.startAt(6);path(o,over,{input:empty});assert.equal(o.chapter.route,'overpass');assert.equal(o.checkpoint.id,7);
assert.equal(o.record.kills.length,0);
console.log('PASS: A/B/C lock alternatives, locked-summit return, no-kill underpass and overpass.');

const practice=fresh();practice.startAt(1);at(practice,6.8,0);practice.player.angle=Math.PI/2;
assert.match(practice.interactionHint,/기습/);assert.ok(practice.interact());tick(practice,1.05,hold);
assert.equal(practice.zombies.find(z=>z.practice).hp,0);assert.equal(practice.chapter.durability,T.CROWBAR_STAGES);
// A bite is fatal on every difficulty: no struggle, no injury, no second chance.
for(const difficulty of ['easy','normal','hard']){
  const bite=fresh(difficulty);bite.startAt(4);
  const guard=bite.zombies.find(z=>!z.key&&z.section==='before-gate');
  Object.assign(guard,{x:bite.player.x+.25,z:bite.player.z,y:4.3});tick(bite,.05);
  assert.equal(bite.player.hp,0,`${difficulty}: contact kills`);
  assert.ok(bite.death.hint,`${difficulty}: the death screen explains itself`);
  assert.equal(bite.record.deathReasons.contact,1,`${difficulty}: logged as a plain contact`);
}
// A stunned enemy is the one thing a player can safely brush past.
const stunned=fresh();stunned.startAt(4);
const dazed=stunned.zombies.find(z=>!z.key&&z.section==='before-gate');
Object.assign(dazed,{x:stunned.player.x+.25,z:stunned.player.z,y:4.3,stunLeft:T.EXTINGUISHER_STUN});
tick(stunned,.05);assert.ok(stunned.player.hp>0,'a stunned enemy cannot bite');
const idle=fresh();idle.startAt(8);tick(idle,88);assert.ok(idle.death&&idle.chapter.defense.elapsed<T.S5_HOLD_DURATION);
assert.ok(idle.respawn());assert.equal(idle.chapter.defense.elapsed,0);assert.equal(idle.record.s5Attempts,2);
idle.chapter.defense.gauges.fill(.01);tick(idle,.05);assert.equal(idle.death.reason,'defense');
// Standing in the office is safe and offers nothing to interact with.
const office=fresh();office.startAt(2);walk(office,33.67,-15.63);
assert.doesNotMatch(office.interactionHint,/셔터 스위치/,'the office panel is gone');
tick(office,35);assert.ok(office.player.hp>0,'waiting in the office is no longer a fail state');
path(office,[[34.55,-13.96],[34.55,-11.62],[34.55,-13.96],[33.67,-15.63]],{input:empty});
assert.equal(office.checkpoint.id,3,'returning to the office preserves the later checkpoint');
console.log('PASS: practice stealth (free), fatal contact on every difficulty, stun immunity, event failures and checkpoint restoration.');

const rescue=fresh();rescue.startAt(4);
path(rescue,[[41.2,-42.2],[26.5,-42.2],[26.5,-44.26]]);
assert.match(rescue.interactionHint,/서점 셔터/);assert.ok(rescue.interact());tick(rescue,4,hold);tick(rescue,.15);
assert.equal(rescue.chapter.choice,null);assert.ok(rescue.chapter.rescue>=3.9);
assert.ok(rescue.interact());
for(let i=0;i<115&&!rescue.chapter.choice&&rescue.player.hp>0;i++){
  if(!rescue.chapter.hold)rescue.interact();
  rescue.update(.05,hold);
}
assert.equal(rescue.chapter.choice,'rescue');assert.ok(rescue.chapter.companion);assert.equal(rescue.checkpoint.id,5);
assert.ok(rescue.drainEvents().some(e=>e.text?.startsWith('정아:')));
at(rescue,34.8,-35.36,4.3);assert.ok(rescue.interact());assert.equal(rescue.player.hidden,null);
assert.ok(rescue.drainEvents().some(e=>e.text?.includes('둘이 숨을 수는 없다')));
const listener=fresh();listener.startAt(2);at(listener,19.3,-12.75);listener.toggleFlashlight();tick(listener,.1);
const ear=listener.zombies.find(z=>z.key==='listener-b2-east');assert.equal(ear.state,'idle');
listener.update(.05,run,false,{x:1,z:0});assert.ok(ear.investigation?.source==='sprint');
const streetAlarm=fresh();streetAlarm.startAt(6);at(streetAlarm,85.8,-26.58);
assert.match(streetAlarm.interactionHint,/경보/);assert.ok(streetAlarm.interact());
// Park the lone walker that shares this corner: this case measures where the
// crowd goes, and standing next to the alarm is otherwise a bite on the spot.
streetAlarm.zombies.find(z=>z.key==='street-walker-west').withdrawn=true;
const crowd=streetAlarm.zombies.filter(z=>z.section==='street'&&z.behavior==='horde');assert.ok(crowd.every(z=>z.state==='lured'));
const beforeX=crowd[0].x;tick(streetAlarm,4);assert.ok(crowd[0].x<beforeX-.5);
at(streetAlarm,streetAlarm.player.x,streetAlarm.player.z);const aggressive=crowd[0];Object.assign(aggressive,{x:streetAlarm.player.x+.2,z:streetAlarm.player.z,y:.3});tick(streetAlarm,.05);
assert.equal(streetAlarm.death.reason,'horde');
console.log('PASS: interrupted rescue resumes, companion restrictions, listener reacts to sprint, alarm draws crowd, crowd contact remains fatal.');

for(const saveJunga of [true,false]){
  const s=fresh();s.startAt(8);
  for(const z of s.zombies)if(z.section==='plaza')z.hp=0;
  s.chapter.choice='rescue';s.chapter.companion={x:200.2,z:-36.9,y:.3};
  s.chapter.defense.elapsed=T.S5_EVENT_COMPANION-.025;
  at(s,199.83,-35.55);tick(s,.05);assert.ok(s.chapter.defense.crisis>0);
  if(saveJunga){assert.match(s.interactionHint,/화물/);s.interact();tick(s,T.S5_BARRICADE_REPAIR_HOLD+.05,hold);}
  tick(s,T.S5_COMPANION_WINDOW+.1);
  assert.equal(!!s.chapter.companion,saveJunga);
  assert.ok(s.drainEvents().some(e=>e.text?.startsWith('정아')));
}
for(const stage of [1,2,3,4,5]){
  const s=fresh();assert.ok(s.startStage(stage));assert.equal(s.chapter.stage,stage);
  if(stage===2)assert.equal(s.checkpoint.id,1);
  if(stage===3){assert.equal(s.checkpoint.id,3);assert.equal(s.inventory.transitCard,undefined);}
}
console.log('PASS: 정아 crisis repair and departure, and proper debug stage entry points.');

for(const [ending,rescued,logs] of [['A',false,0],['B',true,0],['C',true,6]]){
  const s=fresh();s.startAt(8);
  // Isolate the terminal branch after the separate real-time defense case above.
  const d=s.chapter.defense;d.elapsed=T.S5_HOLD_DURATION;d.ready=true;
  if(rescued){s.chapter.choice='rescue';s.chapter.companion={x:200.2,z:-36.9,y:.3};}
  s.chapter.logs=JOURNALS.slice(0,logs).map(j=>j.id);
  at(s,CHECKPOINTS[8].x,-41.08);tick(s,.05);
  assert.equal(s.chapter.runEnded.ending,ending);
  if(ending==='B')assert.match(s.chapter.runEnded.caption,/정아/);
}
console.log('PASS: endings A/B/C and journal priority.');
