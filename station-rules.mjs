import {insideTrain} from './train-zombie.mjs';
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
  {type:'commuter',x:35,z:-43,y:4.3,section:SECTIONS.after},
  {type:'worker',x:16,z:-42,y:4.3,section:SECTIONS.after},
  {type:'office',x:-13,z:-43,y:4.3,section:SECTIONS.after},
].map(Object.freeze));
export const HIDING_SPOTS=Object.freeze([
  {id:'platform-hide-west',name:'통로 은신 상자',kind:'hide',x:0,z:-11.45,y:.3,w:1.8,d:.7},
  {id:'platform-hide-east',name:'통로 은신 상자',kind:'hide',x:20,z:-11.45,y:.3,w:1.8,d:.7},
  {id:'b1-hide-locker',name:'은신용 보관함',kind:'hide',x:34.8,z:-36.5,y:4.3,w:1.6,d:.7},
].map(p=>Object.freeze({...p,loot:{},front:1})));
export const ESSENTIAL_ITEMS=Object.freeze(['crowbar','transitCard']);
