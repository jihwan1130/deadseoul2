import {insideTrain} from './train-zombie.mjs';
import {SHOPS} from './station-expansion.mjs';
import {TUNE} from './escape-tuning.mjs';
export function shopAt(p){return p.y>=4.1?SHOPS.find(s=>p.x>s.x+.12&&p.x<s.x+s.w-.12&&p.z>s.z+.15&&p.z<s.z+s.d-.15)?.id??null:null;}
export const SECTIONS=Object.freeze({train:'train',before:'before-gate',after:'after-gate'});
export function sectionAt(p){
  if(insideTrain(p))return SECTIONS.train;
  return p.y>=4.1&&(p.z< -34.1||p.x< -11&&p.z< -12.5)?SECTIONS.after:SECTIONS.before;
}
export const SECTION_ZOMBIES=Object.freeze([
  {type:'worker',x:-18,z:-8.4,y:.3,section:SECTIONS.before},
  {type:'commuter',x:-14,z:-7.2,y:.3,section:SECTIONS.before},
  {type:'child',x:-10,z:-9.3,y:.3,section:SECTIONS.before},
  {type:'office',x:48,z:-8.5,y:.3,section:SECTIONS.before},
  {type:'teen',x:34,z:-28.8,y:4.3,section:SECTIONS.before},
  ...SHOPS.map((s,i)=>({type:['commuter','worker','office','teen','child','worker'][i],x:s.doorX+(i%2?2:-2),z:s.z+s.d/2,y:4.3,section:SECTIONS.after,shopId:s.id})),
].map(Object.freeze));
export const HIDING_SPOTS=Object.freeze([
  {id:'platform-hide-west',name:'통로 은신 상자',kind:'hide',x:0,z:-11.45,y:.3,w:1.8,d:.7},
  {id:'platform-hide-east',name:'통로 은신 상자',kind:'hide',x:20,z:-11.45,y:.3,w:1.8,d:.7},
  {id:'b1-hide-locker',name:'은신용 보관함',kind:'hide',x:34.8,z:-36.5,y:4.3,w:1.6,d:.7},
  {id:'b1-card-box',name:'물품 보관소',kind:'hide',x:32.4,z:-28.1,y:4.3,w:1.3,d:.65},
  ...SHOPS.flatMap(s=>[1.5,s.w-1.5].map((offset,i)=>({id:`hide-${s.id}-${i}`,name:`${s.name} 옷장`,kind:'hide',x:s.x+offset,z:s.front===1?s.z+1.7:s.z+s.d-1.7,y:s.y,w:1.15,d:.65,front:s.front,shopId:s.id}))),
].map(p=>Object.freeze({loot:{},front:1,...p})));
export const ESSENTIAL_ITEMS=Object.freeze(['crowbar','transitCard']);
export const HIDE_SECONDS=TUNE.WARDROBE_CHASE_RETURN;
export const HIDE_ENTRY_SECONDS=.65;
// Crossing into these areas reactivates the enemies after a successful hide.
export function deadlineAt(p){
  const section=sectionAt(p);
  if(section===SECTIONS.train)return null;
  if(section===SECTIONS.after)return p.z< -34.4?'after-gate':null;
  if(p.y<1&&p.z< -3.8)return p.x< -6?'west':p.x>31?'east':null;
  if(p.z<=-15.1&&p.z>=-23.1&&p.x>=41&&p.x<=44)return 'up-escalator';
  return p.y>=4.1&&p.z> -34.1&&p.x<36.4?'card-lobby':null;
}
