// Safe aisle positions, away from seats, poles and the open third doorway.
export const TRAIN_ZOMBIE_REST_SPOTS=Object.freeze([
  {x:-10,z:.65},{x:1.5,z:.65},{x:14.8,z:.65},
].map(Object.freeze));
export const TRAIN_CHASE_MULTIPLIER=1.4;
export function insideTrain(p){return Math.abs(p.x)<=18.18&&p.z>=-3.47&&p.z<=3.47&&p.y<3.1;}
export function updateTrainOccupancy(zombie,player,random=Math.random){
  if(!insideTrain(player)){
    if(!zombie.dormant){
      zombie.dormant=true;zombie.returnSpot=Math.min(2,Math.max(0,Math.floor(random()*3)));
      Object.assign(zombie,{moving:false,running:false,speed:0,attack:0,knockX:0,knockZ:0,leap:null});zombie.path=[];
    }
    return false;
  }
  if(zombie.dormant){
    zombie.dormant=false;
    if(zombie.hp>0){
      const spot=TRAIN_ZOMBIE_REST_SPOTS[zombie.returnSpot??0];
      Object.assign(zombie,{...spot,y:.3,vy:0,grounded:true,surface:'train',angle:Math.PI,moving:false,running:false,speed:0,
        departed:false,corpseRemoved:false,tutorialActive:true,hasSeenPlayer:false,alerted:false,retreating:false,
        attack:0,stunLeft:0,hurt:0,hitAge:10,path:[],pathTimer:0,lastKnown:null,searchLeft:0,wakeDelay:.75,nextGroan:undefined,nextRoar:undefined,wasChasing:false});
    }
  }
  return true;
}
