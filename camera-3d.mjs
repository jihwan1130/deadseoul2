// A low, side-on lens with a spatially blended shot at the central stairs.
// Coordinates and movement stay in the original 3D world in every shot.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
export const CAMERA_MODES=Object.freeze(['auto','depth','side']);
export function cameraDepthAt({x,z},mode='auto'){
  if(mode==='depth')return 1;
  if(mode==='side')return 0;
  return (1-smooth(2.5,5.5,Math.abs(x)))*smooth(-7.5,-11,z)*(1-smooth(-19,-22,z));
}
export function createCameraRig(){
  let mode='auto',depth=0,ground=.3,lookX=0,ready=false;
  function reset(player){mode='auto';depth=cameraDepthAt(player);ground=player.y;lookX=0;ready=false;}
  function cycle(){mode=CAMERA_MODES[(CAMERA_MODES.indexOf(mode)+1)%CAMERA_MODES.length];return mode;}
  function sample(player,dt){
    const blend=1-Math.exp(-5*clamp(dt,0,.05)),follow=1-Math.exp(-8*clamp(dt,0,.05));
    const desired=cameraDepthAt(player,mode);
    const lead=player.moving?Math.sin(player.angle)*.7:0;
    if(!ready){depth=desired;ground=player.y;ready=true;}
    depth=mix(depth,desired,blend);lookX=mix(lookX,lead,follow);
    // Jump height never drags the lens up; stairs still raise the camera.
    if(player.grounded)ground=mix(ground,player.y,follow);
    const yaw=depth*.34,distance=mix(9.4,10.8,depth);
    const target={x:player.x+lookX*(1-depth),y:ground+mix(1.55,1.4,depth),z:player.z-mix(.2,1.45,depth)};
    return {mode,depth,shot:depth>.5?'depth':'side',fov:mix(38,43,depth),target,
      position:{x:target.x+Math.sin(yaw)*distance,y:target.y+mix(1.05,3.7,depth),z:target.z+Math.cos(yaw)*distance}};
  }
  return {reset,cycle,sample};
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
