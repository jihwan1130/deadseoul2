// A fixed low lens with four manually selected world-space quarter turns.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
export const CAMERA_MODES=Object.freeze([0,90,180,270]);
export const TURN_DURATION=.32;
const movementCodes=['KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
export function movementBasis(quarter){const angle=quarter*Math.PI/2,c=Math.round(Math.cos(angle))||0,s=Math.round(Math.sin(angle))||0;return{right:{x:c,z:-s||0},forward:{x:-s||0,z:-c||0}};}
export function createCameraRig({yawOffset=0,rise=1.05,focusHeight=1.55}={}){
  let quarter=0,from=0,yaw=0,targetYaw=0,elapsed=0,rotating=false,ground=.3,lead=0,ready=false;
  let inputQuarter=0,pendingRelease=false,held=false;
  function reset(player,savedQuarter=player.cameraQuarterTurn??0){
    quarter=((Math.trunc(savedQuarter)%4)+4)%4;from=yaw=targetYaw=quarter*Math.PI/2+yawOffset;
    elapsed=0;rotating=false;ground=player.y;lead=0;ready=false;inputQuarter=quarter;pendingRelease=held=false;
  }
  function release(){if(!rotating&&!held){inputQuarter=quarter;pendingRelease=false;}}
  function input(keys){
    held=movementCodes.some(code=>keys.has(code));release();
    const x=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
    const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
    const basis=movementBasis(inputQuarter);
    return{x:x*basis.right.x+forward*basis.forward.x,z:x*basis.right.z+forward*basis.forward.z};
  }
  function cycle(keys=new Set()){
    held=movementCodes.some(code=>keys.has(code));release();
    if(rotating||pendingRelease)return null;
    from=yaw;targetYaw+=Math.PI/2;quarter=(quarter+1)%4;elapsed=0;rotating=true;pendingRelease=true;
    return quarter*90;
  }
  function sample(player,dt){
    if(rotating&&dt>0){elapsed=Math.min(TURN_DURATION,elapsed+dt);yaw=mix(from,targetYaw,smooth(0,TURN_DURATION,elapsed));if(elapsed>=TURN_DURATION){yaw=targetYaw;rotating=false;release();}}
    const follow=1-Math.exp(-8*clamp(dt,0,.1));
    if(!ready){ground=player.y;ready=true;}
    if(player.grounded)ground=mix(ground,player.y,follow);
    const right={x:Math.cos(yaw),z:-Math.sin(yaw)},forward={x:-Math.sin(yaw),z:-Math.cos(yaw)};
    const desiredLead=player.moving?(Math.sin(player.angle)*right.x+Math.cos(player.angle)*right.z)*.7:0;
    lead=mix(lead,desiredLead,follow);
    const target={x:player.x+right.x*lead+forward.x*.2,y:ground+focusHeight,z:player.z+right.z*lead+forward.z*.2};
    return{mode:'quarter',depth:0,shot:'side',quarterTurn:quarter,degrees:quarter*90,yaw,targetYaw,rotating,
      inputQuarter,pendingRelease,right,forward,fov:38,target,
      position:{x:target.x+Math.sin(yaw)*9.4,y:target.y+rise,z:target.z+Math.cos(yaw)*9.4}};
  }
  return{reset,cycle,sample,input,get rotating(){return rotating;},get quarterTurn(){return quarter;},get pendingRelease(){return pendingRelease;}};
}

// Keep a watched impact in frame instead of cancelling the wide shot on a timer.
export function createImpactFocus(){
  let watching=false,blend=0;
  return{
    reset(){watching=false;blend=0;},
    sample(player,zombie,dt,sameRoom=true){
      const leaping=!!zombie.leap,dx=zombie.x-player.x,dz=zombie.z-player.z,distance=Math.hypot(dx,dz);
      if(leaping||zombie.stunLeft>4.2)watching=true;
      const facing=(Math.sin(player.angle)*dx+Math.cos(player.angle)*dz)/Math.max(.001,distance);
      if(!leaping&&(!sameRoom||player.hp<=0||zombie.hp<=0||zombie.departed||distance>15||distance<3.5||player.moving&&facing<.15))watching=false;
      const target=leaping?1:watching?smooth(3.5,7,distance):0;
      blend=mix(blend,target,1-Math.exp(-9*clamp(dt,0,.05)));
      return{watching,blend};
    }
  };
}
