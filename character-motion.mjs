/* Foot trajectories in character-local metres; two-bone IK keeps soles planted. */
export const LEG=Object.freeze({scale:.9,upper:.36,lower:.36,hipHeight:.81,hipOffset:.04});
export const MOTION=Object.freeze({walkSpeed:1.8,runSpeed:4.3,walkCycle:1.25*LEG.scale,runCycle:2*LEG.scale,zombieCycle:.9*LEG.scale,zombieRunCycle:1.45,preparation:.1,landing:.2});
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const mix=(a,b,t)=>a+(b-a)*t;
export function smooth(a,b,v){const t=clamp((v-a)/(b-a));return t*t*(3-2*t);}
export function solveLeg(y,z){
  const {upper,lower}=LEG,d=clamp(Math.hypot(y,z),.05,upper+lower-.00001);
  const direction=Math.atan2(z,-y),bend=Math.acos(clamp((upper*upper+d*d-lower*lower)/(2*upper*d),-1,1));
  const knee=Math.PI-Math.acos(clamp((upper*upper+lower*lower-d*d)/(2*upper*lower),-1,1));
  return{hip:-direction-bend,knee};
}
export function footCycle(phase,run=0,zombie=false){
  phase=((phase%1)+1)%1;
  const stance=zombie?mix(.7,.5,run):mix(.62,.4,run),cycle=zombie?mix(MOTION.zombieCycle,MOTION.zombieRunCycle,run):mix(MOTION.walkCycle,MOTION.runCycle,run),stride=cycle*stance,half=stride/2;
  if(phase<stance){
    const u=phase/stance;
    return{z:half-stride*u,y:.052,contact:true,pitch:-.11*(1-smooth(0,.2,u))+.22*smooth(.78,1,u)};
  }
  const u=(phase-stance)/(1-stance),u2=u*u,u3=u2*u,tangent=-cycle*(1-stance);
  return{z:(2*u3-3*u2+1)*(-half)+(-2*u3+3*u2)*half+(2*u3-3*u2+u)*tangent,
    y:.052+Math.pow(Math.sin(Math.PI*u),1.7)*(zombie?mix(.075,.18,run):mix(.13,.25,run)),contact:false,pitch:-.15*Math.sin(Math.PI*u)};
}
export function gaitPose(phase,blend=1,run=0,zombie=false){
  const feet=[footCycle(phase,run,zombie),footCycle(phase+(zombie?.48:.5),run,zombie)];
  for(const f of feet){f.z*=blend;f.y=mix(.052,f.y,blend);f.pitch*=blend;f.y+=Math.sin(Math.abs(f.pitch))*(f.pitch>=0?.205:.095)+.052*(Math.cos(f.pitch)-1);}
  let hip=feet.some(f=>f.contact)?LEG.hipHeight:LEG.hipHeight+.01+Math.min(...feet.map(f=>f.y-.052))*.16;
  for(const f of feet)hip=Math.min(hip,LEG.hipOffset+f.y+Math.sqrt(Math.max(.25*LEG.scale**2,(LEG.upper+LEG.lower-.01)**2-f.z*f.z)));
  hip=mix(LEG.hipHeight,hip,blend);
  return{hip,feet,lean:zombie?.15:run*.15*blend,sway:Math.sin(phase*Math.PI*2)*.022*blend,twist:Math.sin(phase*Math.PI*2)*.04*blend};
}
export function jumpPose(a,height){
  if(a.jumpPrep>0){const p=1-a.jumpPrep/MOTION.preparation;return{hip:LEG.hipHeight-.14*smooth(0,1,p),feet:[{z:.075,y:.052,pitch:0,contact:true},{z:-.075,y:.052,pitch:0,contact:true}],lean:.07,arms:-.15-p*.3};}
  if(!a.grounded){
    const tuck=smooth(.12,.78,height),rise=clamp(a.vy/5.8,-1,1);
    return{hip:LEG.hipHeight-.02,feet:[{z:.12*tuck,y:.052+.24*tuck,pitch:-.09*tuck,contact:false},{z:-.1*tuck,y:.052+.16*tuck,pitch:-.04*tuck,contact:false}],lean:.035+rise*.025,arms:-.48-.18*tuck};
  }
  if(a.landing>0){const elapsed=MOTION.landing-a.landing,dip=Math.sin(Math.PI*clamp((elapsed+.025)/(MOTION.landing+.025)))*.125;return{hip:LEG.hipHeight-dip,feet:[{z:.07,y:.052,pitch:0,contact:true},{z:-.07,y:.052,pitch:0,contact:true}],lean:dip*.7,arms:-.3};}
  return null;
}
export function reaction(age){return age>=0&&age<.65?smooth(0,.04,age)*Math.exp(-Math.max(0,age-.04)*7)+Math.sin(age*28)*Math.exp(-age*9)*.04:0;}
