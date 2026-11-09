// Reproducible technical plan, using exactly the coordinates implemented by the game.
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.join(root,'output/maps/expansion-v3');
async function main(){
  const E=await import('../station-expansion.mjs'),L=await import('../station-layout.mjs');
  const X=x=>180+(x+29)*24,Z=z=>240+(z+59.1)*22;
  const text=(x,y,s,size=23,color='#dfe8df',extra='')=>`<text x="${x}" y="${y}" fill="${color}" font-size="${size}" ${extra}>${s}</text>`;
  const rect=(f,fill,stroke='#9cadaa',extra='')=>`<rect x="${X(f.x)}" y="${Z(f.z)}" width="${f.w*24}" height="${f.d*22}" fill="${fill}" stroke="${stroke}" stroke-width="2" ${extra}/>`;
  const line=(a,b,color='#82cbc2',width=4,extra='')=>`<path d="M${X(a[0])},${Z(a[1])}L${X(b[0])},${Z(b[1])}" fill="none" stroke="${color}" stroke-width="${width}" ${extra}/>`;
  const parts=[`<svg xmlns="http://www.w3.org/2000/svg" width="2360" height="1900" viewBox="0 0 2360 1900"><defs>
    <pattern id="floor" width="24" height="22" patternUnits="userSpaceOnUse"><rect width="24" height="22" fill="#35464b"/><path d="M24 0H0V22" fill="none" stroke="#465a5c" stroke-width=".7"/></pattern>
    <pattern id="blocked" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="16" height="16" fill="#594e2b"/><path d="M0 0V16" stroke="#81703c" stroke-width="5"/></pattern>
    <marker id="arrow" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L11 6L0 12Z" fill="#91dfd2"/></marker>
    <style>text{font-family:'Malgun Gothic',sans-serif} .b{font-weight:700}</style></defs><rect width="2360" height="1900" fill="#111b20"/>`];
  parts.push(text(72,59,'DEAD:SEOUL · STATION EXPANSION v3',25,'#98b8b6','letter-spacing="2"'));
  parts.push(text(72,112,'B2 승강장 → B1 상가 → 1번 최종 출구',39,'#e8eee2','class="b"'));
  parts.push(text(72,153,'사용자 확장 도면 기준 · 실제 구현과 공유하는 좌표 · 노랑은 통과 불가 · 추가 좀비 없음 · 2026.11.09',21,'#a4bab5'));
  for(const f of [{x:-18,z:-3.3,w:36,d:6.6},L.PLATFORM,L.LOWER_LANDING,L.UPPER_LANDING,...E.EXPANSION_FLOORS])parts.push(rect(f,'url(#floor)'));
  parts.push(rect(E.STATION_CORE,'url(#blocked)','#e0c25d'));
  parts.push(text(X(9.5),Z(-30.6),'중앙 벽체 · 통과 불가',28,'#e8d285','text-anchor="middle" class="b"'));
  parts.push(text(X(9.5),Z(-28.8),'내부 바닥 없음 / 좌우 직접 연결 없음',20,'#cabb8b','text-anchor="middle"'));
  for(const lane of L.ESCALATORS.lanes){
    const f={x:lane.x,z:L.ESCALATORS.z,w:lane.w,d:L.ESCALATORS.d};parts.push(rect(f,'#46555a'));
    for(let z=-23.1;z<-15.1;z+=.35)parts.push(line([lane.x,z],[lane.x+lane.w,z],'#9aa9a6',1));
  }
  for(const r of E.EXIT_BRANCHES){
    for(let i=0;i<20;i++){const t=i/20;if(r.riseAxis==='x-')parts.push(line([r.x+r.w*t,r.z],[r.x+r.w*t,r.z+r.d],'#96a9a6',1));
      else parts.push(line([r.x,r.z+r.d*t],[r.x+r.w,r.z+r.d*t],'#96a9a6',1));}
  }
  for(const s of E.SHOPS){
    parts.push(rect(s,'#485651','#849a8d'));
    const z=E.shopFrontZ(s);parts.push(line([s.x,z],[s.doorX-1,z],'#80bcc5',5),line([s.doorX+1,z],[s.x+s.w,z],'#80bcc5',5));
    parts.push(text(X(s.x+s.w/2),Z(s.z+2.2),s.name,25,'#e4e8d7','text-anchor="middle" class="b"'));
    parts.push(text(X(s.doorX),Z(z)+(s.front===1?-8:25),'출입구',16,'#91d5cd','text-anchor="middle"'));
  }
  // Only the third train door is connected; the original rubble remains outside.
  for(const [a,b] of L.SCREEN_SEGMENTS)parts.push(line([a,-3.8],[b,-3.8],'#9bb7bb',5));
  for(const x of [-12,0]){parts.push(rect({x:x-.95,z:-3.8,w:1.9,d:.5},'#e4c557','#e4c557'));parts.push(text(X(x),Z(-5.2),'잔해 봉쇄',17,'#e0c56d','text-anchor="middle"'));}
  parts.push(rect({x:11.05,z:-3.8,w:1.9,d:.5},'#4f9eaa','#9ae2db'));
  parts.push(text(X(12),Z(-5.2),'3번문',17,'#9ce1d4','text-anchor="middle"'));
  const route=[[-15.475,-1.65],[12,-1.65],[12,-7.8],[42.5,-7.8],[42.5,-28.1],[41.2,-28.1],[41.2,-42.1],[-15.5,-42.1],[-15.5,-27],[-15.5,-13.7]];
  parts.push(`<polyline points="${route.map(([x,z])=>X(x)+','+Z(z)).join(' ')}" fill="none" stroke="#91dfd2" stroke-width="5" stroke-linejoin="round" marker-end="url(#arrow)"/>`);
  parts.push(line([41.2,-28.1],[32.4,-28.1],'#91dfd2',3,'stroke-dasharray="7 5"'));
  parts.push(`<circle cx="${X(32.4)}" cy="${Z(-28.1)}" r="10" fill="#e9e2b8"/>`);
  parts.push(text(X(32.4),Z(-26.9),'교통카드 · E 유실물함',17,'#e1dbaa','text-anchor="middle"'));
  parts.push(line([30,-34.1],[40.3,-34.1],'#4298b1',12),line([42.1,-34.1],[44.4,-34.1],'#4298b1',12));
  parts.push(line([40.3,-34.1],[42.1,-34.1],'#8ad9d3',8));
  parts.push(text(X(37),Z(-35.4),'카드 개찰구 · E 태그',21,'#a0e0d9','text-anchor="middle" class="b"'));
  parts.push(text(X(39),Z(-30.5),'B1 유료 로비',21,'#c3d6cd','text-anchor="middle"'));
  // Blocked branch caps, outside-only rubble markers and the actual final door.
  parts.push(line([-29,-49.1],[-29,-43.1],'#e6c65c',12),line([36.4,-59.1],[44.4,-59.1],'#e6c65c',12));
  parts.push(line([-16.9,-15.1],[-14.1,-15.1],'#54b0b8',12));
  parts.push(text(X(-27.5),Z(-50.5),'2번 출구 · 계단 뒤 봉쇄',23,'#dfc77c','text-anchor="middle" class="b"'));
  parts.push(text(X(-27.5),Z(-48.9),'Y 7.3 / 돌아오는 길 유지',16,'#a9b9af','text-anchor="middle"'));
  parts.push(text(X(40.4),Z(-60),'3번 출구 · 봉쇄',23,'#dfc77c','text-anchor="middle" class="b"'));
  parts.push(text(X(40.4),Z(-57.7),'Y 7.3',18,'#bfcdbf','text-anchor="middle"'));
  parts.push(text(X(-15.5),Z(-20.3),'1번 계단',24,'#e1e8d8','text-anchor="middle" class="b"'));
  parts.push(text(X(-15.5),Z(-18.8),'B1 → 지상',18,'#acc7bd','text-anchor="middle"'));
  parts.push(text(X(-15.5),Z(-12.0),'1번 최종 출구 · E 개방 후 탈출',22,'#9ce0d3','text-anchor="middle" class="b"'));
  parts.push(text(X(-15.5),Z(-10.5),'Y 8.3 / 안전 구간까지 실제 이동',17,'#aac4b9','text-anchor="middle"'));
  parts.push(text(X(9.5),Z(-42.1)-15,'B1 상가 보행로 · 양쪽 유리 점포',25,'#c6ded0','text-anchor="middle" class="b"'));
  parts.push(text(X(49),Z(-20),'정지 에스컬레이터',23,'#d3dfd0','text-anchor="middle" class="b"'));
  parts.push(text(X(49),Z(-18.4),'왼쪽 하행 / 오른쪽 상행',18,'#9eb9af','text-anchor="middle"'));
  parts.push(text(X(49),Z(-16.9),'B2 Y 0.3 → B1 Y 4.3',18,'#9eb9af','text-anchor="middle"'));
  parts.push(text(X(5),Z(-9.8),'B2 승강장 통로',27,'#d3dfd0','text-anchor="middle" class="b"'));
  parts.push(text(X(-2),Z(1.3),'기존 객차 · 설계된 좀비 한 명만 유지',24,'#ccd9c8','text-anchor="middle" class="b"'));
  parts.push(`<path d="M72 1693H2288" stroke="#3f565a"/>`);
  parts.push(text(72,1740,'진행: 카드 획득 → 개찰구 태그 → 상가 탐색 → 1번 계단 → 문 개방 → 탈출',27,'#d1e4d8','class="b"'));
  parts.push(text(72,1785,'2·3번은 계단 끝에서 영구 봉쇄 / 중앙 노란 영역은 벽 / 유리 점포는 정해진 출입구로만 진입',21,'#acbfb5'));
  parts.push(text(72,1825,'V: 0° → 90° → 180° → 270° / 층 높이·문·개찰구 충돌은 실제 월드 기준 / 임의 좀비 추가 없음',21,'#acbfb5'));
  parts.push(text(72,1865,'정확한 구현 좌표: station-expansion.mjs · 설계도는 공간 관계를 표시하며 실제 플레이 시점과 구분합니다.',18,'#809e9c'));
  parts.push('</svg>');
  await fs.mkdir(out,{recursive:true});const svg=path.join(out,'B1_확장_새_맵_배치도_v3.svg'),png=path.join(out,'B1_확장_새_맵_배치도_v3.png');
  await fs.writeFile(svg,parts.join('\n'),'utf8');
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'deadseoul-plan-'));
  const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',[
    '--headless=new','--no-sandbox','--disable-gpu-sandbox','--disable-background-networking','--disable-extensions','--no-first-run',
    '--no-default-browser-check','--user-data-dir='+profile,'--hide-scrollbars','--allow-file-access-from-files','--window-size=2360,1900',
    '--screenshot='+png,'file:///'+svg.replaceAll('\\','/')
  ],{windowsHide:true,stdio:'ignore'});
  const exit=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{chrome.kill();reject(new Error('Plan render timeout'));},45000);chrome.once('error',reject);chrome.once('exit',code=>{clearTimeout(timer);resolve(code);});});
  if(exit!==0)throw new Error('Chrome exited '+exit);await fs.access(png);console.log('Saved B1 expansion plan SVG + 2360×1900 PNG.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
