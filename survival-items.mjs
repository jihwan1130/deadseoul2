// Only raw materials appear in recipes. Finished supplies are found in the world.
export const ITEMS=Object.freeze({
  transitCard:{name:'교통카드',kind:'key',description:'B1 개찰구 앞에서 E로 태그한다. 인증 후에도 소모되지 않는다.'},
  wood:{name:'나무',kind:'material',description:'부러진 가구에서 얻은 튼튼한 나무.'},
  iron:{name:'철봉',kind:'material',description:'창의 몸통과 촉으로 사용할 금속.'},
  tape:{name:'테이프',kind:'material',description:'부품을 단단히 고정한다.'},
  knife:{name:'칼',kind:'material',description:'날붙이 재료. 제작하면 소모된다.'},
  cloth:{name:'천 조각',kind:'material',description:'붕대의 재료.'},
  chocolate:{name:'초콜릿',kind:'food',hunger:22,description:'허기 +22'},
  ramen:{name:'봉지 라면',kind:'food',hunger:28,thirst:-5,description:'부숴 먹기 · 허기 +28 / 수분 -5'},
  crackers:{name:'크래커',kind:'food',hunger:16,description:'허기 +16'},
  canned:{name:'통조림',kind:'food',hunger:35,description:'허기 +35'},
  water:{name:'생수',kind:'food',thirst:25,description:'수분 +25'},
  cola:{name:'콜라',kind:'food',thirst:15,hunger:5,description:'수분 +15 / 허기 +5'},
  bandage:{name:'붕대',kind:'medical',hp:30,description:'체력 +30'},
  crowbar:{name:'쇠지렛대',kind:'weapon',reach:2.4,damage:25,knockback:.2,duration:.64,cooldown:.78,description:'근접 무기 · 공격력 25 · 넉백 강도 20%'},
  leatherJacket:{name:'찢어진 가죽자켓',kind:'armor',defense:20,description:'방어력 +20 · 받는 피해 20% 감소'},
  woodSpear:{name:'나무 창',kind:'weapon',reach:2.9,damage:35,duration:.72,cooldown:.88,description:'공격력 35 · 사거리 2.9'},
  scrapSpear:{name:'사제 창',kind:'weapon',reach:3.5,damage:65,duration:.76,cooldown:.95,description:'공격력 65 · 사거리 3.5'},
});
export const RECIPES=Object.freeze([
  {id:'woodSpear',name:'나무 창',ingredients:{wood:2,tape:1,knife:1},description:'긴 나무에 칼날을 묶은 창.'},
  {id:'scrapSpear',name:'사제 창',ingredients:{wood:1,iron:1,tape:2,knife:1},description:'나무 손잡이와 철봉, 칼날을 단단히 고정한다.'},
  {id:'bandage',name:'붕대',ingredients:{cloth:2,tape:1},description:'깨끗한 천을 감아 응급 처치용 붕대를 만든다.'},
]);
export const recipeReady=(recipe,inventory)=>Object.entries(recipe.ingredients).every(([id,n])=>(inventory[id]??0)>=n);
