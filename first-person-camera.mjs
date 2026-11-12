const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const FIRST_PERSON_FOV=70;
export const MOUSE_SENSITIVITY=.0024;
export function createFirstPersonRig(){
  let yaw=Math.PI/2,pitch=0,eye=1.58,hideYaw=null;
  function reset(player){hideYaw=null;yaw=player.firstPersonYaw??player.angle??Math.PI/2;pitch=clamp(player.firstPersonPitch??0,-1.35,1.35);eye=player.crouching?1.03:1.58;}
  function look(dx,dy){
    if(!Number.isFinite(dx)||!Number.isFinite(dy))return;
    yaw=Math.atan2(Math.sin(yaw-dx*MOUSE_SENSITIVITY),Math.cos(yaw-dx*MOUSE_SENSITIVITY));
    pitch=clamp(pitch-dy*MOUSE_SENSITIVITY,-1.35,1.35);
    if(hideYaw!==null){yaw=hideYaw+clamp(Math.atan2(Math.sin(yaw-hideYaw),Math.cos(yaw-hideYaw)),-.6,.6);pitch=clamp(pitch,-.4,.4);}
  }
  function input(keys){
    const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
    const right=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
    return{x:forward*Math.sin(yaw)-right*Math.cos(yaw),z:forward*Math.cos(yaw)+right*Math.sin(yaw),facing:yaw};
  }
  function sample(player,dt,deathAge=0){
    const targetEye=player.hp<=0?.26:player.hidden?1.48:player.crouching?1.03:1.58;
    if(player.hidden){
      const center=(player.hiding?.spot.front??1)>0?0:Math.PI;
      if(hideYaw===null){hideYaw=center;if((player.hiding?.progress??1)>=1){yaw=center;pitch=0;}}
      if((player.hiding?.progress??1)<1){const blend=1-Math.exp(-12*clamp(dt,0,.05));yaw+=Math.atan2(Math.sin(center-yaw),Math.cos(center-yaw))*blend;pitch+=(0-pitch)*blend;}
    }else hideYaw=null;
    if(player.alarmFocus){
      const blend=1-Math.exp(-5*clamp(dt,0,.05));
      yaw+=Math.atan2(Math.sin(player.alarmFocus.yaw-yaw),Math.cos(player.alarmFocus.yaw-yaw))*blend;
      pitch+=(player.alarmFocus.pitch-pitch)*blend;
    }
    eye+=(targetEye-eye)*(1-Math.exp(-16*clamp(dt,0,.05)));
    const bob=player.hp>0&&player.moving&&player.grounded?Math.sin(player.gait*Math.PI*2)*(player.running?.012:.006):0;
    const position={x:player.x,y:player.y+eye+bob,z:player.z};
    const direction={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:Math.cos(yaw)*Math.cos(pitch)};
    return{mode:'first-person',shot:player.hidden?'wardrobe-interior':'eyes',yaw,pitch,fov:FIRST_PERSON_FOV,rotating:false,
      right:{x:-Math.cos(yaw),z:Math.sin(yaw)},forward:{x:Math.sin(yaw),z:Math.cos(yaw)},position,
      target:{x:position.x+direction.x*4,y:position.y+direction.y*4,z:position.z+direction.z*4},
      roll:player.hp<=0?-Math.min(1,deathAge/1.2)*.45:0};
  }
  return{reset,look,input,sample,get yaw(){return yaw;},get pitch(){return pitch;}};
}
