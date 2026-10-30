// Coordinates are world coordinates, shared by navigation, interaction and meshes.
export const CONCOURSE=Object.freeze({x:-52,z:-45.25,w:104,d:28,y:2.8});
export const STORE=Object.freeze({x:-33,z:-40,w:20,d:15,doorX:-23,doorZ:-25});
export const STATION_AREAS=Object.freeze([
  {name:'역사 내 편의점',x:-33,z:-40,w:20,d:15},
  {name:'물품 보관소',x:17,z:-40,w:14,d:12},
  {name:'정비 창고',x:33,z:-40,w:16,d:12},
  {name:'중앙 대합실',x:-12,z:-40,w:28,d:20},
]);
const points=[];
const add=(id,name,kind,x,z,loot={},extra={})=>points.push({id,name,kind,x,z,y:2.8,w:1.3,d:.65,loot,...extra});
// Store aisles face south. Their fronts are reachable without crossing a collider.
for(const [row,z] of [-36,-31].entries())for(const [col,x] of [-30,-26,-22,-18].entries()){
  const stock=[['초콜릿 진열대',{chocolate:3}],['라면 진열대',{ramen:3}],['과자 진열대',{crackers:3}],['통조림 진열대',{canned:2}]];
  const [name,loot]=stock[(col+row)%4];add(`store-shelf-${row}-${col}`,name,'shelf',x,z,loot,{zone:'store',w:2.2});
}
add('store-fridge-water','생수 냉장고','fridge',-31,-38.7,{water:5},{zone:'store',w:2.1,d:.9});
add('store-fridge-cola','음료 냉장고','fridge',-27,-38.7,{cola:4},{zone:'store',w:2.1,d:.9});
add('store-counter','편의점 계산대','counter',-16,-27,{tape:3,knife:2},{zone:'store',w:2.6,d:.9});
add('store-stock','편의점 보충 상자','crate',-18,-38.7,{ramen:2,chocolate:2,cloth:2},{zone:'store'});
for(let i=0;i<10;i++)add(`locker-${i}`,`물품 보관함 ${i+1}`,'locker',18+(i%5)*2.5,-38+Math.floor(i/5)*6,
  [{wood:2,tape:2},{cloth:3,water:1},{knife:1,crackers:2},{iron:2,tape:2},{chocolate:2,cloth:2}][i%5],{w:1.6,d:.8});
for(let i=0;i<10;i++)add(`maintenance-${i}`,`정비 자재함 ${i+1}`,'crate',35+(i%5)*2.6,-38+Math.floor(i/5)*6,
  [{wood:3},{iron:2},{tape:3},{knife:2},{cloth:3}][i%5],{w:1.5,d:.9});
for(let i=0;i<8;i++)add(`luggage-${i}`,`남겨진 여행 가방 ${i+1}`,'luggage',[-43,-37,-8,7,12,33,40,47][i],-21.5-(i%2)*2,
  [{water:1,crackers:1},{cloth:2,tape:1},{chocolate:1,wood:1},{knife:1,iron:1}][i%4],{w:.8,d:.55});
for(let i=0;i<4;i++)add(`medical-${i}`,`비상 구급함 ${i+1}`,'medical',[-43,-6,12,47][i],-41.7,{bandage:2,cloth:2},{w:1,d:.6});
add('hall-map','대합실 안내도','sign',-5,-19,{}, {w:2.5,text:'서쪽: 편의점 / 동쪽: 물품 보관소와 정비 창고. 진열대와 자재함 앞에서 E로 수색하고 Tab으로 가방을 열자.'});
add('store-note','편의점 직원 메모','sign',-24,-26,{}, {text:'남은 식량은 진열대와 냉장고에 있다. 칼과 테이프는 계산대 서랍에 보관했다.'});
add('craft-note','정비사의 제작 메모','sign',32,-27,{}, {text:'사제 창: 나무 1 + 철봉 1 + 테이프 2 + 칼 1. Tab → 제작에서 조합한다. 빠루는 문을 열 때 필요하니 보관하자.'});
add('west-exit','봉쇄된 서쪽 출구','sign',-49,-41.7,{}, {w:2.6,text:'출구가 잔해로 막혀 있다. 당장은 역사 안에서 식량과 자재를 확보하자.'});
add('east-exit','봉쇄된 동쪽 출구','sign',49,-41.7,{}, {w:2.6,text:'외부 출구는 봉쇄됐다. 물품 보관함과 정비 자재를 확인하자.'});
add('hall-power','대합실 배전반','switch',6,-41.7,{}, {text:'대합실 비상 조명을 전환했다.'});
add('drinking-tap','비상 식수대','tap',10,-27,{water:1},{text:'비상 저수통에서 생수 한 병을 채웠다.',uses:4});
add('station-record','역무실 상황 기록','sign',0,-41.7,{}, {w:2.3,text:'승강장 통제 중. 대합실의 상점과 정비 자재를 활용해 생존 장비를 마련하라.'});
export const INTERACTABLES=Object.freeze(points.map(p=>Object.freeze(p)));
// Room walls are cut away visually above waist height; collision remains full height.
export const HALL_SOLIDS=Object.freeze([
  {id:'hall-wall',x:0,z:-45.25,w:104,d:.25,top:6.6,bottom:2.8},
  ...[-52,52].map(x=>({id:'hall-wall',x,z:-31.25,w:.25,d:28,top:6.6,bottom:2.8})),
  ...[[-27.1,49.8],[27.1,49.8]].map(([x,w])=>({id:'hall-wall',x,z:-17.25,w,d:.25,top:6.6,bottom:2.8})),
  {id:'shop-wall',x:-23,z:-40,w:20,d:.2,top:5.8,bottom:2.8},
  ...[-33,-13].map(x=>({id:'shop-wall',x,z:-32.5,w:.2,d:15,top:5.8,bottom:2.8})),
  ...[[-29,8],[-17,8]].map(([x,w])=>({id:'shop-wall',x,z:-25,w,d:.2,top:5.8,bottom:2.8})),
  ...[-44,-8,12,32,46].flatMap(x=>[-28,-43].map(z=>({id:'hall-column',x,z,w:.65,d:.65,top:6,bottom:2.8}))),
]);
export function stationAreaAt(x,z){return STATION_AREAS.find(a=>x>=a.x&&x<=a.x+a.w&&z>=a.z&&z<=a.z+a.d)?.name??(z<-17.1?'대합실':'승강장');}
