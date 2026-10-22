// Bat-like, alternating horizontal sweeps. Coordinates are in the character's
// local frame: +z forward, +x right. The handle is the pivot, never the middle.
const frames=[
  [0, .13,1.13,.25, .70,.70,.16, .06],
  [.2,.12,1.19,.12, .95,.16,-.28, .38],
  [.34,.14,1.18,.23, .96,.04,.26, .31],
  [.5,0,1.17,.36, 0,.035,1, -.04],
  [.69,-.16,1.16,.22, -.97,.07,.23, -.42],
  [.84,-.14,1.14,.19, -.88,.43,.12, -.22],
  [1,-.13,1.13,.25, -.70,.70,.16, -.06],
];
export function crowbarPose(progress,side=1){
  const p=Math.max(0,Math.min(1,progress));let right=1;
  while(right<frames.length-1&&p>frames[right][0])right++;
  const a=frames[right-1],b=frames[right],u=(p-a[0])/(b[0]-a[0]),t=u*u*(3-2*u);
  const v=a.map((n,i)=>n+(b[i]-n)*t),length=Math.hypot(v[4],v[5],v[6]);
  return{grip:{x:v[1]*side,y:v[2],z:v[3]},axis:{x:v[4]/length*side,y:v[5]/length,z:v[6]/length},twist:v[7]*side};
}
export function heldCrowbarPose(actor,duration=.64){
  if(actor.attack>0){const side=actor.swingId%2?1:-1;return crowbarPose(1-actor.attack/duration,side);}
  return crowbarPose(0,actor.swingId%2?-1:1);
}
