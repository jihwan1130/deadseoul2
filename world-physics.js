/* World coordinates are floor-plane x/y plus an independent upward z. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.DeadSeoulWorld=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const GRAVITY=2400,IMPULSE=680,RADIUS=8,STEP=5;
  const floors=[{x:185,y:545,w:1210,h:389},{x:1395,y:440,w:210,h:395},{x:1605,y:545,w:1210,h:389},
    {x:685,y:455,w:200,h:110},{x:2120,y:455,w:200,h:110}];
  const gaps=[];
  const lowerSeats=[240,950,1680,2390].map((x,i)=>({id:'seat-south-'+i,label:'아래 좌석',kind:'seat',x,y:885,w:355,h:49,z:54}));
  // Keep the whole body clear of the foreground benches. These are walls,
  // independent of jump elevation, rather than surfaces the actor can climb.
  const walls=lowerSeats.map(s=>({id:s.id+'-wall',x:s.x-22,y:790,w:s.w+44,h:160}));
  const surfaces=[
    {id:'connector-ramp',label:'객실 연결부',kind:'ramp',x:1395,y:440,w:210,h:395,z:28},
    ...[250,955,1685,2395].map((x,i)=>({id:'seat-north-'+i,label:'좌석',kind:'seat',x,y:502,w:355,h:52,z:54}))
  ];
  const inside=(r,x,y)=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h;
  function heightAt(s,x){return s.kind==='ramp'?s.z*Math.max(0,1-Math.abs((x-s.x)/s.w*2-1)):s.z;}
  function at(x,y,maxZ=Infinity){
    let result=maxZ>=0&&floors.some(r=>inside(r,x,y))&&!gaps.some(r=>inside(r,x,y))?{id:'floor',label:'바닥',z:0}:null;
    for(const s of surfaces){
      const z=heightAt(s,x);
      if(z<=maxZ&&inside(s,x,y)&&(!result||z>result.z))result=s.kind==='ramp'?{...s,z}:s;
    }
    return result;
  }
  function probes(x,y){return[[x,y],[x-RADIUS,y],[x+RADIUS,y],[x,y-RADIUS],[x,y+RADIUS]];}
  function support(x,y,maxZ=Infinity){
    // Horizontal collision uses the foot radius. Support uses the foot centre:
    // mixed seat/floor probes at an edge must not drop us INTO the seat wall.
    return at(x,y,maxZ);
  }
  function allowed(a,x,y){
    for(const [px,py] of probes(x,y)){
      if(walls.some(r=>inside(r,px,py)))return false;
      if(!floors.some(r=>inside(r,px,py))&&!surfaces.some(r=>inside(r,px,py)))return false;
      const obstacle=at(px,py);
      if(obstacle&&obstacle.z>a.z+STEP&&!(obstacle.kind&&obstacle.id===a.surface&&!inside(obstacle,x,y)))return false;
    }
    return true;
  }
  function init(a){
    const ground=support(a.x,a.y)||{id:'floor',z:0};
    Object.assign(a,{z:ground.z,vz:0,grounded:true,surface:ground.id,supportZ:ground.z,launchZ:ground.z,jump:0,jumpHeight:0,jumpAge:0,preparation:0,landing:0});
    a.safe={x:a.x,y:a.y,z:a.z,surface:a.surface};return a;
  }
  function jump(a){
    if(!a.grounded||a.jump>0||a.landing>0)return false;
    a.preparation=.08;a.jump=.76;a.jumpAge=0;a.launchZ=a.z;return true;
  }
  function move(a,dx,dy){
    const count=Math.max(1,Math.ceil(Math.hypot(dx,dy)/3));
    for(let i=0;i<count;i++){
      if(allowed(a,a.x+dx/count,a.y))a.x+=dx/count;
      if(allowed(a,a.x,a.y+dy/count))a.y+=dy/count;
      if(a.grounded&&!a.preparation){
        const ground=support(a.x,a.y,a.z+STEP);
        if(!ground||a.z-ground.z>STEP){a.grounded=false;a.launchZ=a.z;a.jumpAge=.2;a.jump=.56;}
        else{a.z=ground.z;a.supportZ=ground.z;a.surface=ground.id;}
      }
    }
  }
  function tick(a,dt){
    let event=null;
    const count=Math.max(1,Math.ceil(dt/.01)),h=dt/count;
    for(let i=0;i<count;i++){
      if(a.jump>0)a.jumpAge+=h;
      if(a.preparation>0){
        a.preparation=Math.max(0,a.preparation-h);
        if(a.preparation<1e-8){a.preparation=0;a.grounded=false;a.vz=IMPULSE;}
        else continue;
      }
      if(!a.grounded){
        const previous=a.z,next=a.z+a.vz*h-GRAVITY*h*h/2;a.vz-=GRAVITY*h;
        const ground=support(a.x,a.y,previous+.01);
        if(a.vz<=0&&ground&&next<=ground.z){
          a.z=ground.z;a.vz=0;a.grounded=true;a.surface=ground.id;a.supportZ=ground.z;a.landing=.12;event='land';
        }else a.z=next;
        if(a.z< -120){
          Object.assign(a,a.safe,{vz:0,grounded:true,supportZ:a.safe.z,launchZ:a.safe.z,jump:0,preparation:0,landing:0});event='recover';
        }
      }else if(a.landing>0)a.landing=Math.max(0,a.landing-h);
      if(a.grounded&&!a.preparation&&!a.landing){a.jump=0;a.jumpAge=0;a.safe={x:a.x,y:a.y,z:a.z,surface:a.surface};}
      else a.jump=Math.max(.001,.76-a.jumpAge);
      a.jumpHeight=a.grounded?0:Math.max(0,a.z-a.launchZ);
    }
    return event;
  }
  return Object.freeze({floors,gaps,surfaces,lowerSeats,walls,heightAt,at,support,init,jump,move,tick,GRAVITY,IMPULSE});
});
