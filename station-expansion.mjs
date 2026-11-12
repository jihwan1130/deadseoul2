// B1 extension authored from the user's station diagram. No procedural actors.
export const B1_PUBLIC=Object.freeze({id:'b1-public',x:-20,z:-50.1,w:64.4,d:16,y:4.3});
export const B1_PAID=Object.freeze({id:'b1-paid',x:30,z:-34.1,w:14.4,d:8,y:4.3});
export const B1_WEST=Object.freeze({id:'b1-west',x:-20,z:-34.1,w:9,d:8,y:4.3});
export const STATION_CORE=Object.freeze({x:-11,z:-34.1,w:41,d:8,y:4.3});
export const TICKET_GATE=Object.freeze({id:'ticket-gate',x:41.2,z:-34.1,w:1.8,d:.22,y:4.3,readerX:42.45,readerZ:-33.55,duration:.45});
export const EXIT_ONE=Object.freeze({id:'exit-one',x:-15.5,z:-15.1,w:2.8,d:.22,y:8.3,duration:.45});
export const EXIT_BRANCHES=Object.freeze([
  {id:'exit-one-stairs',number:1,x:-19.6,z:-26.1,w:8.2,d:8,y:4.3,rise:4,riseAxis:'z+',sign:'1번 출구'},
  {id:'exit-two-stairs',number:2,x:-26,z:-49.1,w:6,d:6,y:4.3,rise:3,riseAxis:'x-',sign:'2번 출구 · 봉쇄'},
  {id:'exit-three-stairs',number:3,x:36.8,z:-56.1,w:7.2,d:6,y:4.3,rise:3,riseAxis:'z-',sign:'3번 출구 · 봉쇄'},
].map(Object.freeze));
export const EXIT_LANDINGS=Object.freeze([
  {id:'exit-one-landing',number:1,x:-20,z:-18.1,w:9,d:3,y:8.3},
  {id:'exit-two-landing',number:2,x:-29,z:-49.1,w:3,d:6,y:7.3},
  {id:'exit-three-landing',number:3,x:36.4,z:-59.1,w:8,d:3,y:7.3},
  {id:'exit-outside',number:1,x:-20,z:-15.1,w:9,d:2.5,y:8.3},
].map(Object.freeze));
export const SHOPS=Object.freeze([
  {id:'convenience',name:'편의점',x:-15,z:-50.1,w:14,d:4.5,y:4.3,front:1,doorX:-8,color:'#659082'},
  {id:'bakery',name:'빵집',x:3,z:-50.1,w:13,d:4.5,y:4.3,front:1,doorX:9.5,color:'#b49a71'},
  {id:'books',name:'서점',x:20,z:-50.1,w:13,d:4.5,y:4.3,front:1,doorX:26.5,color:'#748393'},
  {id:'cafe',name:'카페',x:-10,z:-38.6,w:12,d:4.5,y:4.3,front:-1,doorX:-4,color:'#8d705c'},
  {id:'pharmacy',name:'약국',x:5,z:-38.6,w:10,d:4.5,y:4.3,front:-1,doorX:10,color:'#8a9c8d'},
  {id:'supplies',name:'생활용품점',x:18,z:-38.6,w:12,d:4.5,y:4.3,front:-1,doorX:24,color:'#8b8875'},
].map(Object.freeze));
export function shopFrontZ(s){return s.front===1?s.z+s.d:s.z;}
export function stairProgress(f,x,z){
  const value=f.riseAxis==='x-'?(f.x+f.w-x)/f.w:f.riseAxis==='x+'?(x-f.x)/f.w:f.riseAxis==='z+'?(z-f.z)/f.d:(f.z+f.d-z)/f.d;
  return Math.max(0,Math.min(1,value));
}
export const EXPANSION_FLOORS=Object.freeze([B1_PUBLIC,B1_PAID,B1_WEST,...EXIT_BRANCHES,...EXIT_LANDINGS]);
const wall=(id,x,z,w,d,bottom=4.3)=>({id,x,z,w,d,bottom,top:Infinity});
export const EXPANSION_SOLIDS=Object.freeze([
  wall('station-core',9.5,-30.1,41,8),
  wall('b1-south-wall',33.2,-26.1,6.4,.2),wall('b1-east-wall',44.4,-38.1,.2,24),
  wall('b1-north-wall',8.2,-50.1,56.4,.2),wall('b1-north-wall',44.2,-50.1,.4,.2),
  wall('b1-west-wall',-20,-49.6,.2,1),wall('b1-west-wall',-20,-34.6,.2,17),
  wall('ticket-bank',35.15,-34.1,10.3,.22),wall('ticket-bank',43.25,-34.1,2.3,.22),
  wall('ticket-gate',TICKET_GATE.x,TICKET_GATE.z,TICKET_GATE.w,TICKET_GATE.d),
  ...SHOPS.flatMap(s=>{
    const frontZ=shopFrontZ(s),a=s.doorX-1,b=s.doorX+1;
    return[wall('shop-side',s.x,s.z+s.d/2,.15,s.d),wall('shop-side',s.x+s.w,s.z+s.d/2,.15,s.d),
      wall('shop-back',s.x+s.w/2,s.front===1?s.z:s.z+s.d,s.w,.15),
      wall('shop-glass',(s.x+a)/2,frontZ,a-s.x,.12),wall('shop-glass',(b+s.x+s.w)/2,frontZ,s.x+s.w-b,.12)];
  }),
  ...[-19.8,-11.2].map(x=>wall('exit-one-rail',x,-22.1,.2,8)),
  ...[-49.2,-43].map(z=>wall('exit-two-rail',-24.5,z,9,.2)),
  ...[36.6,44.2].map(x=>wall('exit-three-rail',x,-54.6,.2,9)),
  wall('exit-two-cap',-29,-46.1,.22,6,7.3),wall('exit-three-cap',40.4,-59.1,8,.22,7.3),
  ...[-20,-11].map(x=>wall('exit-one-landing-rail',x,-15.35,.2,5.5,8.3)),
  wall('exit-one-frame',-18.45,-15.1,3.1,.22,8.3),wall('exit-one-frame',-12.55,-15.1,3.1,.22,8.3),
  wall('exit-one',EXIT_ONE.x,EXIT_ONE.z,EXIT_ONE.w,EXIT_ONE.d,8.3),
].filter(w=>w.w>.001&&w.d>.001).map(Object.freeze));
// Opposite corner of the paid lobby from the west-side hiding locker.
export const CARD_PICKUP=Object.freeze({id:'b1-transit-card',name:'교통카드',kind:'card',x:43.6,z:-31.4,y:4.3,w:.8,d:.5,loot:{transitCard:1},zone:'b1-paid',front:1});
export const EXPANSION_POINTS=Object.freeze([
  CARD_PICKUP,
  ...SHOPS.flatMap((s,i)=>{
    const back=s.front===1?s.z+.7:s.z+s.d-.7;
    const goods=[['식량 진열대','shelf',{chocolate:2,water:2}],['빵집 포장식품','shelf',{crackers:3,ramen:1}],
      ['서점 보관 상자','crate',{cloth:2,tape:1}],['카페 음료 보관대','fridge',{cola:2,water:1}],
      ['약국 구급함','medical',{bandage:2,cloth:2}],['생활용품 진열대','shelf',{wood:2,iron:1,tape:2}]];
    const [name,kind,loot]=goods[i];
    return[{id:'shop-'+s.id,name,kind,x:s.x+s.w*.3,z:back,y:4.3,w:2,d:.7,front:s.front,loot,zone:s.id},
      {id:'shop-'+s.id+'-counter',name:s.name+' 계산대',kind:'counter',x:s.x+s.w*.73,z:back,y:4.3,w:2,d:.7,front:s.front,loot:{},zone:s.id}];
  }),
].map(p=>Object.freeze({front:1,...p})));
export function nearExpansionTurn({x,z,y}){
  return y>=4.1&&((x<-10&&z>-44)||(x>29&&z<-25)||z<-49);
}
