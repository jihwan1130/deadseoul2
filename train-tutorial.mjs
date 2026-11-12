export const FLASHLIGHT=Object.freeze({x:-6,z:-2.76,scale:.4});
export const ESCAPE_TOOL=Object.freeze({x:14,z:-2.76});
export const TRAIN_SWITCH=Object.freeze({x:17.15,z:-3.15,y:1.55,reach:2.15});
export const BLACKOUT_SEARCH=Object.freeze({linger:1,duration:2.5});
export const TUTORIAL_CHASE_SPEED=1.65;
export const EMERGENCY_NOTICE='비상 정차 등으로 출입문이 열리지 않을 경우, 객실 의자 아래에 비치된 손전등과 비상 탈출 도구를 찾아 이용해 주시기 바랍니다. 주변의 안전을 확인한 후 침착하게 행동해 주십시오.';

// The train opening is a one-way story. Later station systems remain independent.
export function createTrainTutorial(player,zombie,emit=()=>{}){
  let phase='notice',trainPower=true,dialogue=null,serial=0,guardCooldown=0,hideTime=0,searchOrigin=null,searchLeg=-1,flashlightWarningShown=false,escapedThreat=false,crouchHintShown=false,blackout=false,toolHintPending=false,hintTarget=null;
  player.hasFlashlight=false;player.flashlightOn=false;
  zombie.tutorialActive=false;zombie.departed=false;zombie.retreating=false;
  const freeze=()=>{for(const a of [player,zombie]){a.moving=false;a.speed=0;a.attack=0;a.knockX=a.knockZ=0;}};
  function say(text,{blocking=false,duration=5,next=null}={}){
    dialogue={id:++serial,text,blocking,remaining:duration,next};
  }
  function warn(text){if(guardCooldown>0||dialogue?.blocking)return;guardCooldown=2.5;say(text,{duration:3.5});}
  function requestHint(kind,text){hintTarget=kind;warn(text);}
  function requestExitHint(){if(phase==='notice')requestHint('notice','우선 비상 안내문을 확인하자.');else if(!player.hasFlashlight)requestHint('flashlight','우선 손전등을 찾아보자.');else if(phase==='lights'&&trainPower)requestHint('switch','나가기 전에 객실 조명 스위치를 찾아 불을 끄자.');}
  function warnFlashlight(){if(flashlightWarningShown)return;flashlightWarningShown=true;say('후레쉬도 꺼서 시야를 완전히 차단하자.');}
  function advance(){
    if(!dialogue)return false;
    if(dialogue.next)phase=dialogue.next;
    dialogue=null;return true;
  }
  say('어라… 사고인가? 여긴 지하철 안…?\n우선 주위를 둘러보자.',{duration:6});
  function update(dt){
    guardCooldown=Math.max(0,guardCooldown-dt);
    const blocked=!!dialogue?.blocking;
    if(dialogue){dialogue.remaining-=dt;if(dialogue.remaining<=0)advance();}
    if(zombie.dormant)return false;
    if(blocked){freeze();return true;}
    if(zombie.leap){
      const leap=zombie.leap;leap.age+=dt;const t=Math.min(1,leap.age/.9);
      zombie.x=leap.x+(-17.5-leap.x)*t;zombie.z=leap.z+(leap.lane-leap.z)*Math.min(1,t*3);zombie.y=.3+Math.sin(t*Math.PI)*1.3;
      zombie.grounded=false;zombie.moving=true;zombie.angle=-Math.PI/2;
      if(t>=1){zombie.leap=null;zombie.y=.3;zombie.grounded=true;zombie.stunLeft=5;zombie.moving=false;
        emit('zombie-wall-impact',undefined,{x:zombie.x,y:1.2,z:zombie.z});
        say('뭐야… 쓰러진 건가? 이 틈에 빨리 스위치를 찾아보자.',{duration:6});
      }
    }else if(zombie.stunLeft>0){
      zombie.stunLeft=Math.max(0,zombie.stunLeft-dt);zombie.moving=false;zombie.speed=0;
      if(!zombie.stunLeft)zombie.chaseSpeed=TUTORIAL_CHASE_SPEED;
    }
    if(phase==='explore'&&player.x>=6){
      phase='encounter';zombie.tutorialActive=true;zombie.hasSeenPlayer=true;zombie.alerted=true;zombie.chaseSpeed=TUTORIAL_CHASE_SPEED;
      say('대체 저건 뭐야… 일단 도망치자!',{blocking:true,duration:4,next:'flee'});freeze();return true;
    }
    if(phase==='flee'&&player.x<=-8.5){
      phase='lights';
      hintTarget='switch';
      zombie.leap={age:0,x:zombie.x,z:zombie.z,lane:player.z>0?-1.2:1.2};
      emit('zombie-leap');
    }
    const dark=!trainPower&&!player.flashlightOn;
    if(dark&&!blackout&&zombie.tutorialActive){
      blackout=true;zombie.hasSeenPlayer=false;zombie.alerted=false;zombie.retreating=true;
      zombie.lastKnown={x:-17,z:.2};zombie.path=[];zombie.pathTimer=0;zombie.searchSound='departing';
    }else if(!dark)blackout=false;
    if(phase==='lights'&&dark){
      phase='hide';hideTime=0;searchLeg=-1;searchOrigin={x:player.x,z:player.z};
      zombie.retreating=true;zombie.attack=0;zombie.alerted=false;zombie.hasSeenPlayer=false;
      say('불빛을 끄고… 조용히 기다리자.',{duration:4});
    }
    if(phase==='hide'){
      if(trainPower||player.flashlightOn){
        phase='lights';hideTime=0;zombie.retreating=false;zombie.hasSeenPlayer=true;
        dialogue=null;
        if(!trainPower&&player.flashlightOn)warnFlashlight();
      }else if((hideTime+=dt)>=BLACKOUT_SEARCH.duration){
        phase='search-tool';escapedThreat=true;zombie.departed=true;zombie.corpseRemoved=false;
        zombie.attack=0;zombie.alerted=false;
        say('F키를 눌러 손전등을 켠 후, 주위와 의자 아래를 살펴보자.');
      }else{
        const leg=hideTime<BLACKOUT_SEARCH.linger?0:1;
        if(leg!==searchLeg){
          searchLeg=leg;
          const points=[{x:-16,z:.8},{x:-17,z:.2}];
          const point=points[leg];
          zombie.lastKnown=point;
          zombie.path=[];zombie.pathTimer=0;zombie.searchSound=leg===0?'nearby':'departing';
        }
      }
    }
    if(escapedThreat&&player.flashlightOn&&!crouchHintShown){crouchHintShown=true;say('C키를 눌러 조용히 움직여보자.',{duration:6});}
    if(phase==='return-third'&&player.x>=6){
      phase='search-tool';
      if(dialogue?.text==='C키를 눌러 조용히 움직여보자.')toolHintPending=true;
      else say('우선 의자 밑에서 비상탈출 용품을 찾아보자.');
    }
    if(phase==='search-tool'&&toolHintPending&&!dialogue){toolHintPending=false;say('우선 의자 밑에서 비상탈출 용품을 찾아보자.');}
    return false;
  }
  return{
    update,advance,warn,requestExitHint,speak:text=>say(text),
    constrain(){
      const limit=phase==='notice'?-9.3:!player.hasFlashlight?4.3:Infinity;
      if(player.x>limit){player.x=limit;requestExitHint();}
      if(phase==='lights'&&trainPower&&Math.abs(player.x-12)<1.2&&player.z< -2.25)requestExitHint();
    },
    readNotice(){hintTarget=null;if(phase==='notice')phase='flashlight';},
    takeFlashlight(){
      if(phase!=='flashlight')return false;
      hintTarget=null;player.hasFlashlight=true;player.flashlightOn=true;phase='explore';
      say('F키를 눌러서 후레쉬를 ON/OFF 할 수 있다.',{duration:6});return true;
    },
    takeTool(){if(phase!=='search-tool')return false;phase='open-door';toolHintPending=false;say('열차 문을 열어보자.');return true;},
    switchLights(){
      if(['notice','flashlight','explore','encounter','flee'].includes(phase)){
        warn(phase==='flee'?'우선 첫 번째 칸으로 도망치자.':'우선 주위를 더 둘러보자.');return false;
      }
      trainPower=!trainPower;if(!trainPower)hintTarget=null;
      if(!trainPower&&player.flashlightOn)warnFlashlight();
      return true;
    },
    finish(){phase='complete';say('문이 열렸다. 밖으로 나가 보자.');},
    save(){return{phase,trainPower,dialogue,serial,guardCooldown,hideTime,searchOrigin,searchLeg,flashlightWarningShown,escapedThreat,crouchHintShown,blackout,toolHintPending,hintTarget};},
    restore(saved){({phase,trainPower,dialogue,serial,guardCooldown,hideTime,searchOrigin,searchLeg,flashlightWarningShown,escapedThreat,crouchHintShown,blackout,toolHintPending,hintTarget}=saved);},
    get canEscape(){return escapedThreat;},
    get darkSafe(){return escapedThreat&&!trainPower&&!player.flashlightOn;},
    get canSearchTool(){return phase==='search-tool';},
    get phase(){return phase;},get trainPower(){return trainPower;},
    get blocking(){return !!dialogue?.blocking;},
    get dialogue(){return dialogue&&{id:dialogue.id,text:dialogue.text,blocking:dialogue.blocking};},
    get snapshot(){return{phase,trainPower,hintTarget,hasFlashlight:player.hasFlashlight,zombieGone:zombie.departed,hideTime,flashlightWarningShown,crouchHintShown,escapedThreat,searchSound:zombie.searchSound??null,dialogue:this.dialogue};}
  };
}
