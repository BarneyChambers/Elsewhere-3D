import {moveAmount,takeContainer,validAmount} from './transfer-plan.js'
import {putOnSet} from './wardrobe/dressing.js'
import {unpick} from './wardrobe/unpick.js'
import {applyPrint} from './wardrobe/printing.js'
import {selectDye,withDye} from './wardrobe/fabric-stack.js'
import {recoverSurvivor} from './recovery.js'
import {isCampItem,moveCamp} from './camp-plan.js'
import {campWork} from './camp/work.js'
import {actionKeys,bindable,bindAction,useAction,readyAid} from './action-bar.js'
import {aircraftKey} from './aircraft.js'
import {helmKey} from './boats/controls.js'
import {FlightYoke} from './air-input.js'
import {campSource} from './caravan.js'
import {canTalk,speak} from './company.js'
import {stationWait} from './reunion.js'
import {crewMeet} from './crew/meet-order.js'
import {confirmRecipe} from './recipe-quote.js'
import {confirmCraft} from './assembly.js'
import {editList} from './shopping.js'
import {confirmReclaim} from './reclaim.js'
import {spawnCar} from './exploration-cars.js'
import {claimRoadCar,markRoadCar,startRoadWork} from './road-recovery.js'
import {guns,switchGun} from './field-kit.js'
import {opticChoices,weaponFit} from './weapon-design.js'
import {reloadField,selectGun} from './field-state.js'
import {queueShot} from './shot-network.js'
import {armedVehicle} from './mount-core.js'
import {mountButtons} from './mount-wire.js'
import {listen} from './field-log.js'
import {changeFlightSpeed,recall,toggleFlight} from './flight.js'
import {garmentAction} from './garment-care.js'
import {readAppearance,wearOutfit} from './wardrobe/gameplay.js'
import {atPump,coats,fitHandling,garageVisit,liveries,serviceBay} from './garage.js'
import {collectParts} from './forecourt/exchange.js'
import {dist2,turn} from './geo.js'
import {shiftGear} from './gearbox.js'
import {powerFridge} from './household.js'
import {herdAction} from './husbandry.js'
import {items} from './items.js'
import {salvageWheel,toggleTelemetry} from './motor-service.js'
import {stackSize} from './packing.js'
import {deckCommand} from './recordings.js'
import {recoverVehicle} from './rollover.js'
import {shelterAction} from './shelter-care.js'
import {postAction} from './relief/work.js'
import {boxAction} from './letterbox/play.js'
import {couple} from './tow.js'
import {checkout} from './stock/checkout.js'
import {exchange,localCounter} from './trade.js'
import {currentOffer} from './stock/counter-selection.js'
import {tradeAction} from './trade-school.js'
import {changeLevel} from './transit.js'
import {validSetup} from './tuning.js'
import {finishHome} from './unfinished.js'
import {indicate} from './vehicle-electrics.js'
import {canSearch,collectNearby,takeNearby,takeInHands,vicinity,wearSet,withinReach} from './vicinity.js'
import {personalAction} from './wellbeing.js'

const flags='w a s d run slow rise sink jump hit tap primary shove looking focus firstPerson'.split(' ')
const valid=(n,max)=>Number.isFinite(n)&&Math.abs(n)<=max
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const safe=s=>typeof s==='string'&&s.length<=256&&s!=='prototype'&&!Object.hasOwn(Object.prototype,s)
const camera=(yaw,pitch)=>valid(yaw,1e5)&&valid(pitch,Math.PI/2+.01)
const rounded=n=>Math.round(n*10000)/10000

// Inputs are held controls and edge triggers only. Neither speed, position,
// interaction distance, tick duration nor inventory is supplied by the client.
// Shift (run) plus aim are sufficient. The simulation owns the breath cycle,
// energy cost and sight motion, including the release after exhaustion.
export function controls(g,i,paused){
  const input={}
  if(!paused&&!g.passenger&&!(g.helmSeat>0)){
    for(const k of flags)if(k==='focus'||k==='firstPerson'?g[k]:i[k])input[k]=true
    if(armedVehicle(g)){
      // Sight and tracking toggle off explicitly. Triggers are held
      // states and the remaining buttons are one-tick edges.
      for(const k of mountButtons)if(i[k]||k==='mountSight'||k==='mountAuto')input[k]=!!i[k]
    }
    // Firearms use one reliable request per locally executed shot. A held
    // bit cannot keep spending ammunition after a connection stalls.
    if(g.shots&&g.equip.gun){
      delete input.hit;delete input.tap;delete input.primary
    }
    if(i.pad&&(g.driving||g.helm)){
      const {gas,steer,opposed,lock,slow}=i.pad
      input.pad={gas:rounded(gas||0),steer:rounded(steer||0),opposed:!!opposed,lock:!!lock,slow:!!slow}
    }
    if(i.yoke&&g.pilot){
      const {x,y,power}=i.yoke
      input.yoke={x:rounded(x),y:rounded(y),power:rounded(power)}
    }
  }
  return {input,paused:!!paused,camYaw:rounded(g.camYaw%(2*Math.PI)),pitch:rounded(g.pitch)}
}

export function readControls(payload){
  if(!record(payload)||!record(payload.input)||typeof payload.paused!=='boolean'||
     !camera(payload.camYaw,payload.pitch))return null
  const {input:i,paused,camYaw,pitch}=payload,input={}
  for(const k of Object.keys(i)){
    if(flags.includes(k)||mountButtons.includes(k)){
      if(typeof i[k]!=='boolean')return null
      input[k]=i[k]
    }else if(k==='pad'&&record(i.pad)){
      const {gas,steer,opposed,lock,slow}=i.pad
      if(!valid(gas,1)||!valid(steer,1)||![opposed,lock,slow].every(b=>typeof b==='boolean'))return null
      input.pad={gas,steer,opposed,lock,slow}
    }else if(k==='yoke'&&record(i.yoke)){
      const {x,y,power}=i.yoke
      if(!valid(x,1)||!valid(y,1)||!valid(power,1)||power<0)return null
      input.yoke=Object.assign(new FlightYoke(),{x,y,power})
    }else return null
  }
  return {paused,input:paused?{}:input,camYaw,pitch}
}

const keys=new Set([...actionKeys,'KeyC','KeyE','KeyF','KeyO','KeyP','KeyQ','KeyR','KeyT','KeyU',
  'KeyV','KeyX','Backspace','BracketLeft','BracketRight','Home','NumpadAdd','NumpadSubtract','Comma','Period'])
const menu=new Set(['drop','use','make','batch','assemble','reclaim','shopping','take','stow','all','dress','contactAction','buy','sell','buyList',
  'trade','garment','printCloth','unpick','shelter','herd','postWork','campWork','letterbox',
  'camp','carSleep','finishHome','powerFridge','salvageWheel','service','roadWork','bay','counterParts','deck','personal','listen'])
const pack=new Set(['drop','stack','use','wear','take','pocket','deposit','all','outfit','bind','selectGun','shade','copies','hold','carry'])
export function keyAction(key,shift=false,choice){
  return keys.has(key)?{cmd:'key',k:key,shift:!!shift,...(key==='KeyE'&&choice!==undefined?{choice}:{})}:null
}
export function menuAction(cmd,k,data,count,dye){
  if(cmd==='crewWait'){
    const trip=data?.selected
    return k==='confirm'&&[trip?.id,trip?.line,data?.leaveCrew,data?.fixture?.id].every(id=>id&&safe(id))?
      {cmd,k:data.leaveCrew,source:data.fixture.id,...(data.leaveAt!==undefined&&{leaveAt:data.leaveAt})}:null
  }
  if(cmd==='motors'&&k==='spawn'&&data?.catalog)return {cmd:'spawnCar',model:data.model,scheme:data.preview?.scheme,...data.code&&{code:data.code},...data.stance&&{stance:data.stance}}
  if(cmd==='lift')return {cmd,k,source:data?.fixture?.id}
  if(cmd==='setup'&&k==='fit'&&data?.tuning)
    return {cmd,source:data.pump?.id,k:data.tuning.id,steps:data.tuning.draft}
  if(!menu.has(cmd))return null
  const message={cmd,k}
  if(cmd==='counterParts')return {...message,source:data?.pump?.id}
  if((cmd==='sell'||cmd==='buy'&&typeof dye==='string'&&dye.startsWith('room.'))&&dye!==undefined)message.dye=dye
  if((cmd==='take'||cmd==='stow')&&count!==undefined){
    if(!validAmount(count))return null
    message.count=count
  }
  if(typeof data?.id==='string')message.source=data.id
  if(cmd==='bay'){
    message.source=data?.pump?.id
    message.finish=data?.finish;message.livery=data?.livery
  }
  return message
}
export function packAction(kind,id,source,one=false,count,index){
  if(!pack.has(kind))return null
  return {cmd:'pack',kind,k:id??null,source:source?.id,one:!!one,count,index}
}

const sessions=new WeakMap()
function interactions(g){
  let state=sessions.get(g)
  if(state)return state
  state={}
  sessions.set(g,state)
  const onPanel=g.onPanel
  g.onPanel=(id,data)=>{
    if(id==='loot'&&data){
      state.open=data
      state.pending=data
    }
    onPanel?.call(g,id,data)
  }
  return state
}

// Resolve every withdrawal against the live objects, including objects
// removed by the other player while this player has the inventory open.
export function openSource(g){
  return liveSource(g,sessions.get(g)?.open)
}
export function liveSource(g,f){
  if(!f||!canSearch(g,f.release&&f.vehicle)||!Object.hasOwn(g.cache,f.id))return
  if(f.vehicle){
    const boot=g.bootSource()
    if(boot?.id===f.id)return boot
    // A stationary driver can open the boot before the exit finishes.
    // Revalidate that same source after release. A new aim or position,
    // another driver or a moving car invalidates this narrow fallback.
    if(!f.release||g.board||g.driving)return
    const a=f.release,v=g.vehicles[f.vehicle]
    if(!v?.parked||g.prompt?.action==='car'&&g.prompt.item!==v||
      dist2(a.p,g.p)>.15**2||dist2(a.car,v.p)>.12**2||Math.abs(turn(a.yaw,g.camYaw))>.31)return
    const original=g.bootSource(v)
    if(original?.id===f.id)return original
    return
  }
  if(f.caravan){
    const camp=campSource(g)
    return camp?.id===f.id?camp:undefined
  }
  if(f.companion)return g.partner?.id===f.id&&canTalk(g,g.partner)?f:undefined
  if(g.driving||g.vault||g.descent)return
  if(f.type==='stash'&&!g.structures.includes(f))return
  if(f.id.startsWith('drop/')&&!g.drops.includes(f))return
  if(withinReach(g,f)||g.prompt?.item===f&&dist2(g.p,f.p)<3.5**2&&
      g.space.cast(g.p,g.y+1.12,f.p,(f.y??g.y)+.28,.012,f.id)>.98)return f
}
export function pendingPanel(g){
  const state=sessions.get(g)
  if(!state?.pending)return
  const f=state.pending
  state.pending=null
  if(openSource(g)?.id!==f.id)return
  const data={}
  for(const k of ['id','name','p','y','kind','type','storage','capacity','vehicle','caravan','companion',
    'fitting','story','room','outfit','pickup','company','operator','station','brand']){
    if(f[k]!==undefined)data[k]=f[k]
  }
  return {id:'loot',data}
}

function keyboard(g,key,shift,choice){
  if(!keys.has(key))return false
  if(g.pilot){aircraftKey(g,key);return true}
  if(key==='KeyU'){toggleFlight(g);return true}
  if(g.flight){
    if(key==='KeyR')g.flight.level=!g.flight.level
    else if(key==='Home')recall(g)
    else if(key==='Equal'||key==='NumpadAdd')changeFlightSpeed(g,-1)
    else if(key==='Minus'||key==='NumpadSubtract')changeFlightSpeed(g,1)
    else if(key==='KeyF')g.toggleLight(shift)
    else return false
    return true
  }
  const v=g.vehicles[g.driving]
  if(v?.tumble&&key==='KeyR'&&!shift){recoverVehicle(g,v);return true}
  if(key==='KeyE')return g.interact(shift,choice)!==false
  else if(key==='KeyC'&&!g.seat&&!g.vault&&!g.evading&&!g.driving&&!g.swimming)g.crouch=!g.crouch
  else if(v&&['KeyX','BracketLeft','BracketRight'].includes(key))shiftGear(g,key==='KeyX'?0:key==='BracketLeft'?-1:1)
  else if(key==='KeyF')g.toggleLight(shift)
  else if(key==='KeyQ')g.signal()
  else if(key==='KeyO'){
    if(v&&shift)g.sleepInCar()
    else g.boot()
  }else if(v&&['Comma','Period','KeyG'].includes(key))indicate(v,key==='KeyG'?2:key==='Comma'?-1:1,g.time)
  else if(key==='KeyG'&&shift)g.use('lure')
  else if(actionKeys.includes(key))return !!useAction(g,actionKeys.indexOf(key))
  else if(v&&(key==='Backspace'&&v.tow||key==='KeyT'&&(shift||!atPump(g))))return !!couple(g)
  else if(key==='KeyX')switchGun(g,key)
  else if(key==='KeyR'){
    if(g.equip.gun&&!shift&&!v)reloadField(g)
    else readyAid(g)
  }else if(key==='KeyP'&&v&&shift)toggleTelemetry(g)
  else if(key==='KeyV'&&!shift){
    if(v)g.cockpit=!g.cockpit
    else g.shoulder*=-1
  }else return false
  return true
}
function inventory(g,{kind,k,source,one,count,index,dye},allowStack){
  if(!pack.has(kind)||count!==undefined&&!validAmount(count))return false
  if(dye!==undefined){
    if(!['deposit','drop','stack'].includes(kind)||!Object.hasOwn(items,k)||count!==undefined&&count!==1)return false
    return withDye(g,k,dye,()=>inventory(g,{kind,k,source,one,count,index}))
  }
  if(kind==='shade')return !one&&index===undefined&&count===undefined&&Object.hasOwn(items,k)&&selectDye(g,k,source)
  if(kind==='selectGun')return selectGun(g,k)
  if(kind==='all')return !!collectNearby(g,undefined,k,allowStack)
  if(kind==='outfit')return count===undefined&&!one&&!!wearSet(g,source,k)
  if(kind==='bind'){
    if(!Number.isInteger(index)||index<0||index>=actionKeys.length||k!==null&&!bindable(k))return false
    if(source){
      const layout=g.actionBar.slice()
      if(!takeNearby(g,source,k,one?1:10000,false,false))return false
      g.actionBar=layout
    }
    return bindAction(g,index,k)
  }
  if(!Object.hasOwn(items,k))return false
  if(kind==='hold')return !source&&count===undefined&&index===undefined&&g.holdItem(k)
  if(kind==='carry')return one===true&&count===undefined&&index===undefined&&
    !(source==='drop/camp-kit'&&k==='wall')&&!!takeInHands(g,source,k)
  if(kind==='use')return !!g.useFromPack(k)
  if(kind==='copies')return count>1&&count===g.bag[k]&&!one&&!source&&g.loan!==k&&stackSize(k)===1&&!!g.drop(k,count)
  if(kind==='drop'||kind==='stack'){
    const amount=kind==='drop'?1:Math.min(count??stackSize(k),stackSize(k),g.bag[k]||0)
    return !!g.drop(k,amount)
  }
  if((kind==='pocket'||kind==='wear')&&count!==undefined)return false
  if((kind==='take'||kind==='deposit')&&count!==undefined){
    // Older Shift-drags can explicitly encode one. A larger exact
    // quantity must never turn into an implicit single-item request.
    if(one&&count!==1)return false
    const f=vicinity(g).find(s=>s.f.id===source)?.f
    if(!f||kind==='deposit'&&!f.storage)return false
    g.reveal(f)
    const moved=moveAmount(g,f,k,count,kind==='deposit')
    if(moved&&kind==='take')g.cleanDrop(f)
    return !!moved
  }
  if(kind==='take'||kind==='pocket'||kind==='wear')
    return !!takeNearby(g,source,k,one?1:10000,kind==='wear',kind==='take')
  if(kind==='deposit'){
    const f=vicinity(g).find(s=>s.f.id===source)?.f
    if(!f?.storage)return false
    g.reveal(f)
    return !!moveAmount(g,f,k,1,true)
  }
  return false
}
export function action(g,m,allowStack){
  if(!record(m)||!g.ready||g.dead||g.health<=0)return false
  if(m.choice!==undefined&&(typeof m.choice!=='string'||m.choice.length>1024))return false
  const {cmd,k,source,shift,camYaw,pitch}=m
  if(!safe(cmd)||k!=null&&!safe(k)||source!==undefined&&!safe(source)||
      shift!==undefined&&typeof shift!=='boolean')return false
  // This command edits a private preference, even for a gun the survivor
  // has yet to find. Never use it to change view angles or grant equipment.
  if(cmd==='optic'){
    const optic=m.optic
    if(!Object.hasOwn(guns,k)||optic!==null&&!opticChoices(k).includes(optic))return false
    if(optic===null||optic===weaponFit(k).opticKey)delete g.gunOptics[k]
    else g.gunOptics[k]=optic
    return true
  }
  if(camYaw!==undefined||pitch!==undefined){
    if(!camera(camYaw,pitch))return false
    if(cmd!=='shot'){g.camYaw=camYaw%(2*Math.PI);g.pitch=pitch}
  }
  if(cmd==='shot')return queueShot(g,m)
  if(g.helm){
    const key=cmd==='interact'?'KeyE':cmd==='key'?k:null
    if(key!=='KeyE'&&key!=='KeyV'&&(g.helmSeat>0||!['KeyF','KeyQ','KeyR'].includes(key)))return false
    helmKey(g,key,shift)
    return true
  }
  interactions(g)
  // The server resolves the nearby seat. A passenger can look around but
  // cannot steer, use storage, place a structure or interact through doors.
  if(cmd==='rideAlong')return !!g.rideAlong?.(source)
  if(g.passenger)return false
  if(cmd==='crewWait')return stationWait(g,k,source,m.leaveAt)
  if(cmd==='crewMeet')return crewMeet(g,m)
  if(cmd==='recover')return recoverSurvivor(g)
  if(cmd==='place')return isCampItem(k)&&!!g.use(k,{placement:m})
  if(cmd==='moveCamp')return moveCamp(g,m)
  if(cmd==='key')return keyboard(g,k,shift,m.choice)
  if(cmd==='interact')return g.interact(false,m.choice)!==false
  if(cmd==='evade'&&['KeyW','KeyS','KeyA','KeyD'].includes(k)){g.evade(k);return true}
  if(cmd==='shift'&&g.driving&&['-1','0','1'].includes(k)){shiftGear(g,+k);return true}
  if(cmd==='pack')return inventory(g,m,allowStack)
  if(cmd==='wardrobe'){
    try{return wearOutfit(g,readAppearance(m.appearance))}
    catch{return false}
  }
  if(cmd==='spawnCar'){
    if(m.stance!==undefined&&!['mixed','stand','side'].includes(m.stance))return false
    if(!Number.isInteger(m.model)||m.model<0||m.model>=1000||
      m.scheme!=null&&(!Number.isInteger(m.scheme)||m.scheme<0||m.scheme>99))return false
    if(Object.keys(g.vehicles).filter(id=>id.startsWith('explore/car/')).length>=36){
      g.message('This world already has 36 custom vehicles.')
      return false
    }
    const result=spawnCar(g,m.model,m.scheme,m.code,m.stance)
    if(result.v)claimRoadCar(g,result.v,true)
    if(result.error)g.message(result.error)
    return !!result.v
  }
  if(cmd==='lift'&&['0','1','-1'].includes(k)){
    const f=g.space.nearby(g.p,'fixtures',3.5).find(a=>a.type==='transit'&&a.id===source&&Math.abs(g.y+1.29-a.y)<=1.15)
    return !!changeLevel(g,f,+k)
  }
  if(cmd==='setup'&&validSetup(m.steps)){
    const pump=atPump(g)||g.space.nearby(g.p,'fixtures',6.6).find(f=>f.type==='garage'&&f.id===source)
    return !!fitHandling(g,pump,k,m.steps)
  }
  if(!menu.has(cmd))return false
  if(cmd==='assemble')return confirmCraft(g,k)
  if(cmd==='shopping')return editList(g,k)
  if(cmd==='reclaim')return confirmReclaim(g,k)
  if(cmd==='make'||cmd==='batch')return confirmRecipe(g,cmd,k)
  if(cmd==='trade')return !!k&&tradeAction(g,k)
  if(cmd==='unpick')return unpick(g,k)
  if(cmd==='printCloth')return applyPrint(g,k)
  if(cmd==='garment')return !!k&&garmentAction(g,k)
  if(cmd==='shelter')return !!k&&shelterAction(g,k)
  if(cmd==='campWork')return campWork(g,k)
  if(cmd==='postWork')return !!k&&postAction(g,k)
  if(cmd==='letterbox')return boxAction(g,k)
  if(cmd==='herd')return !!k&&herdAction(g,k)
  if(cmd==='contactAction')return (source===g.partner?.id||source===undefined&&!k?.startsWith('meet'))&&!!speak(g,k)
  if(cmd==='listen')return !!listen(g)
  if(cmd==='deck')return !!k&&!!deckCommand(g,k)
  if(cmd==='personal')return !!k&&!!personalAction(g,k)
  if(cmd==='camp')return k==='rest'&&!!campSource(g)&&!!g.sleep(240)
  if(cmd==='carSleep')return !!g.sleepInCar()
  if(cmd==='counterParts')return collectParts(g,source,k)
  if(cmd==='bay'){
    const pump=atPump(g)||g.space.nearby(g.p,'fixtures',6.6).find(f=>f.type==='garage'&&f.id===source)
    const {finish,livery}=m
    if(!garageVisit(g,pump)||!['fill','charge','can','repair','rack','paint','tour','tyres','wash'].includes(k))return false
    if(k==='paint'&&(!Number.isInteger(finish)||!coats[finish]||!Number.isInteger(livery)||!liveries[livery]))return false
    return !!serviceBay(g,pump,k,finish,livery)
  }
  if(cmd==='take'||cmd==='stow'||cmd==='all'||cmd==='dress'||cmd==='powerFridge'||cmd==='finishHome'||
     cmd==='salvageWheel'||cmd==='service'||cmd==='roadWork'){
    const f=openSource(g)
    if(!f||f.id!==source)return false
    if(cmd==='roadWork')return k==='mark'?markRoadCar(g,f):startRoadWork(g,f,k)
    if(cmd==='dress')return m.count===undefined&&!!putOnSet(g,f,k)
    if(cmd==='finishHome')return !!finishHome(g,f)
    if(cmd==='powerFridge')return !!powerFridge(g,f,k)
    if(cmd==='salvageWheel')return !!salvageWheel(g,f.id)
    if(cmd==='service')return !!f.vehicle&&Object.hasOwn(items,k)&&!!g.serviceVehicle(k,f)
    let moved=0
    if(cmd==='all'){
      if(m.count!==undefined)return false
      moved=takeContainer(g,f,k,allowStack)
    }
    else if(Object.hasOwn(items,k))moved=moveAmount(g,f,k,m.count===undefined?1:m.count,cmd==='stow')
    g.cleanDrop(f)
    return !!moved
  }
  if(cmd==='buy'||cmd==='sell'||cmd==='buyList'){
    if(Object.hasOwn(m,'offer')){
      if(!currentOffer(g,m))return false
    }else if(source!==undefined&&localCounter(g)?.id!==source)return false
  }
  if(cmd==='buyList')return checkout(g,k)
  if(!Object.hasOwn(items,k))return false
  if(cmd==='use')return !!g.useFromPack(k)
  if(cmd==='drop')return !!g.drop(k)
  if(cmd==='buy'||cmd==='sell')return !!exchange(g,k,cmd==='sell',m.dye)
  return false
}
