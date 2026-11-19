/* Local horror score and player breathing. */
(() => {
  'use strict';
  const MASTER=2;
  function create(c,output){
    const ambient=c.createGain(),chase=c.createGain();ambient.gain.value=chase.gain.value=0;
    const room=c.createConvolver(),wet=c.createGain();wet.gain.value=.23;
    const impulse=c.createBuffer(2,Math.ceil(c.sampleRate*2.7),c.sampleRate);
    for(let ch=0;ch<2;ch++){const d=impulse.getChannelData(ch);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3.2)*.48;}
    room.buffer=impulse;room.connect(wet).connect(output);ambient.connect(output);ambient.connect(room);chase.connect(output);chase.connect(room);
    const noise=c.createBuffer(1,c.sampleRate*8,c.sampleRate),data=noise.getChannelData(0);
    let brown=0;for(let i=0;i<data.length;i++){brown=(brown+(Math.random()*2-1)*.065)/1.065;data[i]=brown*3.5;}
    const makeFilter=(type,hz,q=.7)=>{const f=c.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;return f;};
    function drone(bus,hz,volume,type,cutoff,lfoRate=.07){
      const o=c.createOscillator(),g=c.createGain(),f=makeFilter('lowpass',cutoff),lfo=c.createOscillator(),depth=c.createGain();
      o.type=type;o.frequency.value=hz;g.gain.value=volume;lfo.frequency.value=lfoRate;depth.gain.value=7;
      lfo.connect(depth).connect(o.detune);o.connect(f).connect(g).connect(bus);o.start();lfo.start();
    }
    drone(ambient,36.7,.11,'triangle',210);drone(ambient,37.25,.08,'sine',180,.11);
    drone(ambient,146.83,.022,'sawtooth',1450,.09);drone(ambient,155.56,.019,'sawtooth',1250,.065);
    drone(chase,73.42,.075,'sawtooth',650,.13);drone(chase,77.78,.065,'sawtooth',700,.17);
    drone(chase,293.66,.025,'sawtooth',2200,.19);drone(chase,311.13,.023,'sawtooth',2100,.23);
    const wind=c.createBufferSource(),windGain=c.createGain(),windFilter=makeFilter('bandpass',430,.8);
    wind.buffer=noise;wind.loop=true;windGain.gain.value=.1;wind.connect(windFilter).connect(windGain).connect(ambient);wind.start();
    let active=false,danger=false,threat=0,breath=0,nextBreath=0,nextBeat=0,nextScrape=0;
    const counts={breaths:0,heartbeats:0};
    function spatial(node,pan=0){
      const g=c.createGain();node.connect(g);
      if(c.createStereoPanner){const p=c.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,pan));g.connect(p).connect(output);}else g.connect(output);
      const reverb=c.createGain();reverb.gain.value=.16;g.connect(reverb).connect(room);return g;
    }
    function hiss(at,duration,volume,hz,pan=0){
      const s=c.createBufferSource(),f=makeFilter('bandpass',hz,1.05),g=c.createGain();s.buffer=noise;
      g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(volume,at+.035);g.gain.exponentialRampToValueAtTime(.0001,at+duration);
      s.connect(f).connect(g);spatial(g,pan);s.start(at,Math.random()*4,duration);return g;
    }
    function beat(at,volume){
      const o=c.createOscillator(),g=c.createGain();o.frequency.setValueAtTime(76,at);o.frequency.exponentialRampToValueAtTime(34,at+.16);
      g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(volume,at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+.19);
      o.connect(g).connect(chase);o.start(at);o.stop(at+.21);
    }
    function update(state){
      const t=c.currentTime,dt=Math.min(.1,state.dt??.016);active=!!state.active;danger=active&&!!state.chasing;
      /* Enemy state reaches the player through the score, not through enemy
       * sound effects. `threat` (0..1) is how close and how aware the nearest
       * alerted enemy is, so the chase bed and the heartbeat swell before the
       * actual chase starts. */
      threat=active?Math.max(danger?1:0,Math.min(1,state.threat??0)):0;
      ambient.gain.setTargetAtTime(active?.82-threat*.3:0,t,.3);
      chase.gain.setTargetAtTime(threat?.28+threat*.67:0,t,threat>=.5?.2:.42);
      const breathing=active?(state.running?1:state.injured?.52:0):0;
      breath+=(breathing-breath)*(1-Math.exp(-dt*(state.running?4:1.8)));
      if(breath>.12&&t>=nextBreath){
        counts.breaths++;const v=breath*.17;hiss(t,.16,v*.6,1050);hiss(t+.18,.28,v,670);nextBreath=t+(state.running?.64:.88);
      }
      if(threat>0&&t>=nextBeat){
        counts.heartbeats++;const volume=.05+threat*.12;
        beat(t,volume);beat(t+.19,volume*.6);nextBeat=t+1.18-threat*.4;
      }
      if(active&&t>=nextScrape){
        const o=c.createOscillator(),f=makeFilter('bandpass',danger?1300:850,3),g=c.createGain(),duration=danger?1.8:2.8;
        o.type='sawtooth';o.frequency.setValueAtTime(danger?448:224,t);o.frequency.exponentialRampToValueAtTime(danger?620:197,t+duration);
        g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(danger?.032:.017,t+.65);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
        o.connect(f).connect(g).connect(danger?chase:ambient);o.start(t);o.stop(t+duration);nextScrape=t+5+Math.random()*5;
      }
    }
    return{update,snapshot:()=>({active,chasing:danger,threat,breath,ambientGain:ambient.gain.value,chaseGain:chase.gain.value,...counts})};
  }
  const api={MASTER,create};
  if(typeof window!=='undefined')window.DeadSeoulHorrorAudio=api;
  if(typeof module!=='undefined')module.exports=api;
})();
