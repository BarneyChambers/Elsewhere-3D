import {weaponSteps} from './weapon-quest.js'
import {hasRegrown} from './fieldwork.js'
import {lightRadius} from './camp-light.js'
import {campAtHand} from './camp/work.js'
import {gardenHint} from './camp/garden.js'
import {shoreReading} from './shore/reading.js'
import {drawWatch,watchClearance,bearingRoom} from './watch-hud.js'
import {drawRaidAlert} from './raid-alert.js'
import {showImpacts} from './impact-view.js'
import {bleedingHint} from './damage-guide.js'
import {choiceCaption,offeredChoice} from './interaction-choice.js'
import {dockCue,readDockPrompt} from './boats/dock-prompt.js'
import {atViewer} from './door-view/observe.js'
import {viewerHint,viewerDisplay} from './door-view/hud.js'
import {pictureHint} from './neighbourhood/stories.js'
import {feverLimit,sickLimit} from './condition-guide.js'
import {bikeInstruments,bikeKeys,rideDisplay} from './cycles/hud.js'
import {bikeType,isBike} from './cycles/catalogue.js'
import {throughGlasses} from './observations.js'
import {infectedInLens} from './infected-lens.js'
import {occupationLabel} from './infected-guide.js'
import {browseNote,groundReading} from './wild-sign-guide.js'
import {minimap,metroLocation} from './minimap.js'
import {peerMarker} from './peer-view.js'
import {teammate,rallyPoint} from './expedition.js'
import {coastDisplay} from './coast-run.js'
import {powerBar,tyreIndicator,wheelDisplay} from './motor-dash.js'
import {fuelPercent} from './petrol.js'
import {paceBand} from './road-pace-panel.js'
import {recording,runTime} from './recordings.js'
import {shiftHint} from './gearbox.js'
import {withinBootSpeed,withinExitSpeed} from './chassis.js'
import {approachHint,departureHint,doorControls} from './vehicle-access-hud.js'
import {flashesAllowed,qualityNames} from './display-options.js'
import {hitchGuide} from './tow.js'
import {linked,camper} from './caravan.js'
import {items,weight} from './items.js'
import {actionKeys,actionName,slotLabel,needsHands,handVerb} from './action-bar.js'
import {bindings} from './key-bindings.js'
import {surveyKit} from './camp/survey.js'
import {phrase} from './message-format.js'
import {describeCompass,meetingPin} from './map-bearing.js'
import {savedTrip} from './postcards.js'
import {checkpointName} from './save-status.js'
import {ariaKeys,keyName,keyText,cap,compactKey} from './control-labels.js'
import {drawNeeds,drawBreath,ammoReadout} from './vitals.js'
import {recoil} from './field-motion.js'
import {packStamp} from './inventory-art.js'
import {icon,esc,button,identifier} from './icons.js'
import {metres} from './location.js'
import {airframes} from './airframes.js'
import {helmHud} from './boats/controls.js'
import {visibleBoat} from './boats/locations.js'
import {armedVehicle} from './mount-core.js'
import {mountInstruments} from './mount-hud.js'
import {aircraftHud} from './aircraft-hud.js'
import {dist,sub,turn,heading,clamp,add,random,pad2,readableDistance,hash} from './geo.js'
export const $=id=>document.getElementById(id)
export const update=(id,s)=>{const el=$(id);if(el.last!==s){el.innerHTML=s;el.last=s}}

// The action HUD reads this every frame. Reuse the same labelled weight
// in the backpack and at either kind of loot source until a value changes.
let lastWeight
export function packWeight(load,capacity){
  if(lastWeight&&lastWeight.load===load&&lastWeight.capacity===capacity)return lastWeight.html
  const kg=Number(load.toFixed(2)),over=load>capacity+.00001,full=load>=capacity-.00001
  const label=over?'Over limit':full?'At limit':'Weight'
  const html=`<span class="packWeight${full?' atLimit':''}" role="meter" aria-label="Carried weight"
    aria-valuemin="0" aria-valuemax="${capacity}" aria-valuenow="${Math.min(kg,capacity)}" aria-valuetext="${kg} of ${capacity} kg${full?' · '+label:''}">
    ${icon('pack',22)}<i>${label}</i><strong>${kg}</strong> / ${capacity} kg</span>`
  lastWeight={load,capacity,html}
  return html
}
export const square=(id,ico,title)=>`<button class="square" data-do="${id}" aria-label="${title}" title="${title}">${icon(ico,20)}</button>`

let motes,last=0
export function embers(t){
  const el=$('embers')
  if(t-last<35||$('home').hidden)return
  last=t
  if(!motes||el.width!==innerWidth||el.height!==innerHeight){
    el.width=innerWidth;el.height=innerHeight
    const r=random(714);motes=[]
    for(let i=0;i<87;i++)motes.push([r(),r(),r(.3,1.83),r(0,13)])
  }
  const c=el.getContext('2d'),k=t*.001
  c.clearRect(0,0,el.width,el.height)
  for(const [x,y,r,a] of motes){
    c.fillStyle='rgba(255,195,117,'+(.29+.26*Math.sin(a+k*.59))+')'
    c.beginPath();c.ellipse((x*el.width+k*7.6*r+Math.sin(k+a)*4)%el.width,(y*el.height+k*3*r+Math.cos(k+a)*6)%el.height,r*1.25,r*.69,a+k,0,Math.PI*2);c.fill()
  }
}
export function mainMenu(saved,settings){
  const count=GAME_FILES.buildings?.length,walks=GAME_FILES.districts?.length
  const guide=count?'<small id="buildingCount" aria-hidden="true">'+count+' buildings'+(walks?' · '+walks+' walks':'')+'</small>':''
  update('menu',
    (saved?button('continue','Continue','play','primary',icon('arrow')):'')+
    button('new','New game','compass',!saved?'primary':'',saved?'':icon('arrow'))+
    button('multiplayer','Multiplayer','crew')+
    button('saves','Saved games','save')+button('postcards','Postcards','postcard','',guide)+button('atlas','World atlas','map')+button('guide','Field guide','book')+button('settings','Settings','settings'))
  if(count)$('menu').querySelector('[data-do="postcards"]').setAttribute('aria-describedby','buildingCount')
  const next=saved&&$('menu').querySelector('[data-do="continue"]')
  if(next){
    const trip=savedTrip(saved)
    next.title=(trip?trip.title+' · ':'')+saved.town+' · '+checkpointName(saved)
    next.setAttribute('aria-description',next.title)
  }
  update('home-footer',`<div class="version"><span>${esc(phrase('home.team','In a solo world · Journal ({key}) → Team',{key:keyName('journal')}))}</span><i></i>V ${GAME_FILES.release?.version??"dev"}<i></i><b title="${GAME_FILES.build}">Build ${GAME_FILES.build.slice(0,8)}</b></div><div class="tools">${square('mute',settings.mute?'mute':'sound',settings.mute?'Enable sound':'Mute sound')}${square('fullscreen',document.fullscreenElement?'exit':'full','Toggle fullscreen')}</div>`)
  // WebKit on macOS can skip buttons without an explicit tab index.
  for(const control of $('home').querySelectorAll('button'))control.tabIndex=0
}
export function loading(text,fraction,detail,seconds=0){
  $('loading').hidden=false
  const title=$('loadName'),status=$('loadDetail'),track=$('loadTrack')
  // Keep the elapsed time outside the live status announcement.
  const clock=$('loadClock')
  if(clock)clock.textContent=seconds?' · '+seconds+'s':''
  if(title.textContent!==text)title.textContent=text
  if(status.textContent!==detail)status.textContent=detail
  const progress=Math.round(fraction*100)
  track.setAttribute('aria-valuenow',progress)
  track.firstElementChild.style.width=progress+'%'
}
// A parked car or straight taxi can spend hundreds of frames at the
// same bearing. Reuse the ribbon only when every drawn value matches.
const ribbons=new WeakMap()
export function compass(g,canvas=$('compass'),goal=g.objective({quests:true})){
  const degrees=(g.camYaw*180/Math.PI%360+360)%360
  const destination=g.directions?.next||g.marker||goal.escapeLane||goal.p
  const half=(canvas.width||960)/2,edge=half-18
  const bearing=destination&&heading(sub(destination,g.p))
  const x=destination?clamp(turn(g.camYaw,bearing)*180/Math.PI*7.15,-edge,edge):null
  const tint=g.marker?'#b3eeee':'#ffb575'
  // A call is a compass bearing, independent of a navigation pin. Keep a
  // sliver on the correct edge until the whole listening arc comes into view.
  const dial=goal.dial
  const left=dial&&clamp(Math.round(half+(dial.delta-dial.angle)*7.15),4,2*half-18)
  const right=dial&&clamp(Math.round(half+(dial.delta+dial.angle)*7.15),18,2*half-4)
  const lock=dial&&Math.round(dial.progress*(right-left))
  let previous=ribbons.get(canvas)
  if(!previous){
    previous={}
    ribbons.set(canvas,previous)
    canvas.addEventListener('contextrestored',()=>{previous.ready=false})
    // Crop the bearing range instead of squeezing every label into a
    // short ribbon. Observe layout changes without measuring each frame.
    const Observer=canvas.ownerDocument.defaultView?.ResizeObserver
    if(Observer)new Observer(([entry])=>{
      const width=entry.contentRect.width
      if(!width)return
      const next=clamp(Math.round(width)*2,184,960)
      if(canvas.width!==next){canvas.width=next;previous.ready=false}
    }).observe(canvas)
  }
  describeCompass(canvas,previous,g,goal,destination,bearing)
  if(previous.ready&&previous.degrees===degrees&&previous.x===x&&previous.tint===tint&&
    previous.left===left&&previous.right===right&&previous.lock===lock&&previous.held===dial?.held)return
  const c=canvas.getContext('2d')
  c.clearRect(0,0,half*2,84)
  c.textAlign='center'
  for(let k=Math.floor(degrees/5)*5-65;k<=degrees+65;k+=5){
    const d=(k+360)%360,x=half+(k-degrees)*7.15
    if(x< -34||x>2*half+34)continue
    c.globalAlpha=clamp((half-Math.abs(x-half))/Math.min(half*.58,192))*.84+.16
    c.fillStyle='#ffeece';c.shadowBlur=5;c.shadowColor='#09121b';c.shadowOffsetY=3
    c.fillRect(x,4,2,k%15===0?18:9)
    if(d%15!==0)continue
    if(d%45===0){
      c.font='39px Bill';c.fillText(['N','NE','E','SE','S','SW','W','NW'][d/45],x,58)
    }else{c.font='500 24px Mono';c.fillText(d,x,51)}
  }
  c.globalAlpha=1
  if(dial){
    c.shadowBlur=c.shadowOffsetY=0
    c.fillStyle=dial.held?'#73dcc1':'#ffb575'
    c.fillRect(left,76,right-left,6)
    c.fillRect(left,67,4,10);c.fillRect(right-4,67,4,10)
    c.fillStyle='#fff6d9'
    if(lock)c.fillRect(left,74,lock,8)
  }
  c.fillStyle='#ffb732'
  c.beginPath();c.moveTo(half-7,75);c.lineTo(half,65);c.lineTo(half+7,75);c.fill()
  if(x!==null){
    c.fillStyle=tint
    c.save();c.translate(half+x,14);c.rotate(Math.PI/4);c.fillRect(-6,-6,12,12);c.restore()
  }
  previous.degrees=degrees;previous.x=x;previous.tint=tint
  previous.left=left;previous.right=right;previous.lock=lock;previous.held=dial?.held
  previous.ready=canvas.ownerDocument.fonts?.status!=='loading'
}
import {dispersion} from './fire-control.js'
import {gunSight} from './weapon-design.js'
const pct=n=>Math.round(clamp(n,0,100))
function combatSight(g){
  if(g.driving||g.seat)return 'hide'
  if(g.equip.gun){
    const shot=g.shotFX?.hit&&g.time-g.shotFX.time<.17
    const hit=shot||g.time-g.effects.lastHit<.17
    return 'range '+g.equip.gun+(g.firstPerson?' eye '+gunSight(g).optic:g.focus?' shoulder':'')+
      (g.reload?' refilling':hit?shot&&g.shotFX.down?' hit down':' hit':!g.loaded[g.equip.gun]?' spent':'')
  }
  if(g.melee?.counter?.until>g.time)return 'counter'
  const hit=g.melee?.event
  if(hit&&g.time-hit.at<.145)return hit.kind==='guard'?'guarded':hit.down?'struck down':'struck'
  return g.focus?'guard':''
}
// Never collapse empty slots or regenerate unchanged icon markup while
// aiming, moving or waiting. The inventory edits the same ordered strip.
const strips=new WeakMap()
export function actionSlots(g,editing=false){
  let cache=!editing&&strips.get(g)
  // Legacy finds follow the base palette. Recovered stacks keep their own
  // fabric across wardrobe changes, including a swap of the same cut.
  const seed=g.wardrobe?.seed,preset=g.wardrobe?.preset,look=g.dna||g.outfit
  if(!cache||cache.map!==bindings.map||cache.layout!==bindings.layout||
    cache.seed!==seed||cache.preset!==preset||cache.look!==look||cache.fabrics!==g.fabrics){
    cache={ids:[],counts:[],states:[],cells:[],map:bindings.map,layout:bindings.layout,seed,preset,look,fabrics:g.fabrics}
    if(!editing)strips.set(g,cache)
  }
  let changed=false
  for(let i=0;i<actionKeys.length;i++){
    const id=g.actionBar[i],slot=items[id]?.slot
    const active=id==='torch'?g.torch:id===g.heldItem||g.effects.toss&&id===(g.effects.toss.id||'grenade')||slot&&g.equip[slot]===id
    const state=!id?' empty':id!=='torch'&&!g.bag[id]?' missing':active?' active':''
    const count=!id?'':id==='torch'?pct(g.charge):!g.bag[id]?0:slot==='gun'?g.loaded[id]||0:slot?'':g.bag[id]
    if(cache.ids[i]===id&&cache.states[i]===state&&cache.counts[i]===count)continue
    cache.ids[i]=id;cache.states[i]=state;cache.counts[i]=count
    const value=count+(id==='torch'?'%':'')
    const slotId='slot'+(i+1),clearId='clear'+(i+1),short=compactKey(slotId)
    const label=esc(slotLabel(i)+' · '+actionName(id)+(value?' · '+value:'')+(active?' · Active':'')+
      (editing&&id?' · Clear with '+bindings.label(clearId):''))
    const attrs='class="slot'+state+'" aria-label="'+label+'" title="'+label+'"'
    const content='<b'+(short.length>3?' class="longKey"':'')+'>'+esc(short)+'</b>'+(id?packStamp(g,id):'')+'<em>'+value+'</em>'
    cache.cells[i]=editing?'<button '+attrs+' aria-keyshortcuts="'+ariaKeys([slotId,clearId])+'" data-inv="bind:'+i+'" data-zone="bar" data-key="'+i+'"'+
      (id?' data-shortcut="'+id+'" draggable="false"':'')+'>'+content+'</button>':
      '<span '+attrs+'>'+content+'</span>'
    changed=true
  }
  if(changed)cache.html=cache.cells.join('')
  return cache.html
}
// UI memory belongs to this live game only. Pausing, saving and loading
// never consume a hint's visibility time or add fields to saved worlds.
const guidance=new WeakMap()
export function wakeControls(g){
  const state=guidance.get(g)
  if(state)state.until=g.time+5
}
export function quietControls(g,settings){
  let s=guidance.get(g)
  if(!s){
    s={until:g.time+7}
    guidance.set(g,s)
  }
  const action=g.prompt?.action,target=g.prompt?.item?.id
  const transport=g.driving||g.pilot||g.helm||g.flight||g.trainTrip||g.glasses||null
  const danger=g.bleed>0||g.damage>.01||g.health<35||g.horde?.nearest<10||g.waitingTerrain
  if(s.time>g.time||s.mode!==transport)s.until=g.time+7
  if(danger||g.focus||g.interaction||g.reload||g.seat||g.vault||
    action&&(s.target!==target||s.action!==action)||s.pad!==g.padHints||
    s.cockpit!==g.cockpit||s.optic!==g.gunner?.sight||settings.fadeControls===false)s.until=Math.max(s.until,g.time+4.5)
  s.optic=g.gunner?.sight
  s.time=g.time;s.mode=transport;s.target=target;s.action=action
  s.pad=g.padHints;s.cockpit=g.cockpit
  return g.time>=s.until
}

function hitchDial(g,v){
  const t=linked(g,v)
  if(!t)return ''
  const a=Math.round((t.bend||0)*180/Math.PI),load=Math.round(weight(g.cache[t.id]||{}))
  const hot=Math.abs(t.bend||0)>camper.limit*.767
  return `<div class="towDial${hot?' alert':''}" aria-label="Hitch angle ${a} degrees. Caravan cargo ${load} kilograms.">
    <svg width="42" height="38" viewBox="-24 -17 48 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6">
      <path d="M-19 8Q0 34 19 8" opacity=".5" stroke-dasharray="2 3"/>
      <rect x="-4.5" y="-16" width="9" height="14" rx="2"/>
      <path d="M-4 -11H4M0 -2V1"/>
      <g transform="rotate(${a})"><path d="M0 0L-4 7H4Z"/><rect x="-5.25" y="7" width="10.5" height="13" rx="2.6" fill="currentColor"/></g>
    </svg><span>${Math.abs(a)}°<br>${load} kg</span></div>`
}
function instruments(g){
  const v=g.vehicles[g.driving]
  if(isBike(v))return bikeInstruments(g,v)
  const shift=!v.tumble&&shiftHint(v)
  const gear=v.gear===-1?'R':v.manual?'M'+v.manual:v.gear||'N'
  const state=v.tumble?(v.tumble.rest?'Overturned':v.tumble.recover!=null?'Righting':'Rolling'):!v.hp?'Disabled':!v.fuel?'Empty':v.airborne?'Air':v.burnout?'Burnout':v.handbrake?'Handbrake':v.brake?'Braking':v.slip>.51?'Sliding':v.roadLabel||v.surface||'Parked'
  const gauge=(id,name,value)=>{
    const text=id==='fuel'?esc(fuelPercent(v)):pct(value)
    return `<span class="gauge ${value<20?'alert':''}" aria-label="${name} ${text}%">${icon(id,16)}${text}%</span>`
  }
  return `<div class="dash${g.cockpit&&!v.tumble&&!g.rearView?' inCab':''}">
    ${coastDisplay(g.roadClock)}${paceBand(g)}<strong>${Math.round(g.speed*3.6)}</strong><small>km/h</small><b class="${shift?'change':''}">${gear}</b>
    <section><label>${esc(shift||state)}</label>${powerBar((v.rpm||0)/6700)}</section>
    ${tyreIndicator(v)}<div class="dashHealth">${gauge('fuel','Fuel',v.fuel)}${gauge('craft','Condition',v.hp)}</div>${hitchDial(g,v)}
  </div>`
}
const hint=(text,id)=>'<div>'+text+' '+cap(id)+'</div>'
export function helpKeys(g,s={}){
  if(g.passenger)return hint('Map','map')+hint('Atlas','atlas')+hint('Pause','back')
  if(g.placement)return '<div>Move '+['forward','left','backward','right'].map(cap).join(' ')+'</div>'+
    '<div>Look '+['lookLeft','lookUp','lookDown','lookRight'].map(cap).join(' ')+'</div>'+
    (g.placement.type==='board'?'':hint('Turn back','turnBack'))+
    (!g.placement.source&&surveyKit(g,g.placement.type)?hint('Find space','journal'):'')+hint('Cancel','back')
  if(g.driving){
    const v=g.vehicles[g.driving]
    if(isBike(v))return bikeKeys(g,v)
    if(v?.tumble)return hint('Map','map')+hint('Horn','horn')
    const unhitch=v?.tow?hint('Detach trailer','detach'):''
    const manual=v?.manual
    const leave=v&&withinExitSpeed(v)&&!v.airborne?hint('Get out','exit'):''
    if(g.padHints)return '<div>Accelerate <kbd>RT</kbd></div><div>Steer <kbd>LS</kbd></div><div>Brake / reverse <kbd>LT</kbd></div><div>Handbrake <kbd>A</kbd></div><div>Burnout <kbd>RT + LT</kbd></div><div>Creep <kbd>B</kbd></div><div>'+(manual?'Auto':'Manual')+' <kbd>X</kbd></div><div>Shift <kbd>LB RB</kbd></div><div>View <kbd>Y</kbd></div><div>Look back <kbd>RS</kbd></div>'+unhitch+leave
    const drive=hint('Accelerate','gas')+'<div>Steer '+cap('steerLeft')+' '+cap('steerRight')+'</div>'+hint('Brake / reverse','reverse')
    const mode=manual?'<div>Shift '+cap('downshift')+' '+cap('upshift')+'</div>'+hint('Auto','gearbox'):g.speed<2?hint('Manual','gearbox'):''
    const boot=v&&withinBootSpeed(v)&&!v.rolling&&!g.cockpit?hint('Boot','boot'):''
    const keys=g.cockpit?hint('Chase camera','cockpit'):hint('Handbrake','handbrake')+
      '<div>Horn '+cap('horn')+' &nbsp; Lights '+cap('lights')+'</div>'+hint('Driver view','cockpit')
    const parked=leave&&boot?'<div>Get out '+cap('exit')+' &nbsp; Boot '+cap('boot')+'</div>':leave+boot
    const log=g.speed<.35?hint('Motor book','motors'):''
    const rest=g.carRestWarning?'':hint('Sleep 2 h','sleep')
    const load=g.speed<.35&&(g.telemetryKnown||g.mode==='explore')?hint('Wheel loads','loads'):''
    const burn=g.speed<2.8&&!g.cockpit?hint('Burnout','burnout'):''
    const pace=g.speed<.35&&v?.hp&&v.fuel?hint('Road pace','pace'):''
    return drive+keys+parked+mode+pace+burn+hint('Look back','rear')+unhitch+log+load+hint('Tapes','tapes')+rest
  }
  if(g.equip.gun){
    const eye=g.firstPerson?'Leave view':gunSight(g).optic==='scope'?'Scope':'First person'
    const aim=keyText('aim')+' / RMB'
    const first=!s.aimMode?'Tap '+aim:s.aimMode===2?aim:keyText('sight')
    const shoulder=!s.aimMode||s.aimMode===3?'Hold '+aim:s.aimMode===1?aim:keyText('shoulderAim')
    return '<div>'+eye+' <kbd>'+first+'</kbd></div><div>Shoulder <kbd>'+shoulder+'</kbd></div>'+hint('Hands','hands')
  }
  if(!g.equip.gun&&(g.equip.blade||g.focus||g.horde.nearest<7||g.melee?.readyUntil>g.time)){
    const guard=s.guardMode===2?'Hold guard':'Guard'
    return hint(g.equip.blade?'Slash':'Strike','attack')+hint('Shove','shove')+hint(guard,'guard')+
      hint(s.dodgeMode===2?'Choose dodge':'Dodge','dodge')
  }
  const camera=g.mode==='explore'&&(g.room||g.walkView)?hint(g.walkView?'Shoulder view':'Eye level','eye'):''
  return camera+(g.mode==='explore'?hint('Cars, bikes & boats','motors'):'')+hint('Backpack','quickPack')+hint('Map','map')+hint('Pause','back')
}
function questLog(g,goal){
  const {foundMelee,foundGun}=g.stats
  const step=(title,index)=>{
    const active=index===goal.step,done=index===0?foundMelee:foundGun
    const state=done?'done':active?'current':'pending'
    const detail=goal.p?'<span class="questBearing">'+icon('arrow',16)+'<bdi>'+esc(goal.bearing)+
      '</bdi></span> <bdi class="questPlace">'+esc(goal.place)+'</bdi>':''
    return `<li class="${state}"${active?' aria-current="step"':''}>
      <span class="questNumber"${done?' aria-label="Completed"':''}>${done?icon('check',15):index+1}</span>
      <span>${title}</span>${active?'<span class="questDetail">'+detail+
        '<span class="questAction">'+esc(goal.action||goal.hint)+'</span></span>':''}</li>`
  }
  if(goal.p){
    const angle=Math.round(turn(g.camYaw,heading(sub(goal.p,g.p)))*180/Math.PI)-90
    $('objective').style.setProperty('--quest-turn',angle+'deg')
  }
  return `<section class="questLog" aria-label="Before nightfall">
    <div>${icon('journal',16)} Quest log <span>Before nightfall</span><em>${foundMelee||foundGun?1:0} / 2</em></div>
    <ol>${weaponSteps.map(step).join('')}</ol>
  </section>`
}

function firstSteps(g,settings){
  const walk=g.firstWalk
  if(!walk)return ''
  if(!settings.hints||g.time>=walk.until||dist(walk.p,g.p)>.35||g.interaction||g.driving||g.damage>0){
    g.firstWalk=null
    return ''
  }
  const move=['forward','left','backward','right'].map(cap).join(' ')
  return '<small class="firstWalk">Move '+move+' · Look '+cap('lookLeft')+' '+cap('lookRight')+'</small>'
}

export function drawReticle(g){
  const mark=$('reticle')
  mark.className=g.board?.pickup?'hide':combatSight(g)
  const spread=g.equip.gun?Math.min(64,dispersion(g)*700)+(recoil(g)?.spread||0)*8:0
  mark.style.setProperty('--rise',Math.round(spread)+'px')
  if(g.reload)mark.style.setProperty('--sweep',String(pct(g.reload.progress*100)))
}
export function useHint(g,offer,settings){
  const dock=readDockPrompt(g,offer,settings)
  if(dock)return dock.ok?'<kbd>'+esc(dock.shortcut)+'</kbd> '+esc(dockCue(dock.receipt.icon)+dock.label):''
  const nearby=offer.action==='search'&&settings?.hints!==false?' · '+cap('quickPack')+' Vicinity':''
  return cap('use')+' '+esc(offer.label)+nearby
}

export function drawHud(g,view,settings,metrics,activeControls=''){
  const scope=!!view.eyeView?.scoped
  $('hud').classList.toggle('scoped',scope)
  const viewer=atViewer(g)
  $('hud').classList.toggle('doorSight',!!viewer)
  drawRaidAlert(g,$)
  const hitReport=showImpacts(g,settings,update,!!viewer||$('hud').hidden)
  if(viewer){
    drawWatch(g,$,false)
    update('prompts',viewerDisplay(viewer,settings.hints))
    update('playMessages',g.messages.filter(m=>m.until>g.time).map(m=>'<span>'+esc(m.text)+'</span>').join(''))
    return
  }
  const visible=!scope&&!$('hud').hidden
  drawWatch(g,$,visible)
  const chart=settings.minimap!==false&&visible
  const quiet=quietControls(g,settings)
  const bottom=$('bottom')
  bottom.classList.toggle('quiet',quiet)
  bottom.classList.toggle('still',settings.motion===false)
  if(g.trainTrip){
    const {ticket,state,rate,view:front,waiting}=g.trainTrip
    const next=waiting?'Loading route':state.stopped?state.from.name:'Next · '+state.to.name
    compass(g)
    minimap(g,$('minimap'),chart)
    for(const id of ['needs','condition','prompts','directions','markers','ammoHud','loadNotice','playMessages','wheelLoad'])update(id,'')
    update('objective','<b>'+esc(ticket.ref)+'   '+esc(ticket.name)+'</b><small>'+esc(next)+'</small>')
    update('time',Math.round(state.speed*3.6)+' km/h<div class="tiny">'+rate+'× · '+(front?g.trainTrip.boat?'Bow view':'Cab view':'Chase view')+'</div>')
    update('hotbar','<div class="action">'+cap('tripView')+' Camera &nbsp; '+cap('tripRate')+' Speed &nbsp; '+cap('finish')+' Finish journey</div>')
    update('hints',hint('Pause','back'))
    $('reticle').className='hide'
    return
  }
  const cockpit=g.helm?helmHud(g,settings):g.pilot&&aircraftHud(g.pilot,settings.flightMouse,settings.motion,g)
  const waiting=!!g.waitingTerrain&&!g.flight&&!cockpit
  if(!waiting)metrics.terrainSince=null
  else metrics.terrainSince??=g.time
  const obj=waiting&&g.time-metrics.terrainSince>=.15?
    {title:'Loading terrain',hint:'Waiting for the ground ahead'}:cockpit||g.objective({quests:true})
  const peer=teammate(g),rally=rallyPoint(g)
  const meeting=rally&&!rally.done&&(!g.marker||dist(rally.p,g.marker)>1)?rally.p:null
  const metro=metroLocation(g)
  minimap(g,$('minimap'),chart,obj.p,peer?.p,meeting,metro)
  compass(g,$('compass'),cockpit||waiting?undefined:obj)
  const coords=g.flight?`<div class="flightFix" dir="ltr" translate="no"><span><i>X</i> ${metres(g.p[0])} m</span><span><i>Y</i> ${metres(g.p[1])} m</span><span><i>ALT</i> ${metres(g.flight.y)} m</span><span><i>VIEW</i> ${(Math.round(g.camYaw*180/Math.PI)%360+360)%360}° / ${Math.round(-g.pitch*180/Math.PI)}°</span><span><i>SEED</i> ${identifier(g.seed)}</span></div>`:''
  const walk=firstSteps(g,settings)
  const rendezvous=!metro&&meetingPin(g,obj)
  const signal=obj.p&&g.mode==='survival'&&!g.marker&&!g.directions&&!metro
  const marker=rendezvous?icon('crew',19)+' ':signal?(walk?'Follow ':'')+icon('signal',19)+' ':''
  const distance=obj.p?' · <bdi dir="ltr">'+readableDistance(obj.metres??dist(g.p,obj.p))+(obj.metres!=null?' away':'')+'</bdi>':''
  const cue=g.cockpit&&g.driving&&g.mode==='horde'&&!g.round.cleared&&g.round.series?.breakout?' class="breakoutCue"':''
  update('objective',obj.kind==='weapon'?questLog(g,obj)+walk:`<b>${esc(obj.title)}</b><small${cue}>${marker}<bdi>${esc(obj.hint)}</bdi>${distance}</small>${walk}${coords}`)
  update('directions',g.glasses||cockpit||g.flight?'':metro?
    `<div style="width:fit-content;max-width:42vw;border-left:3px solid currentColor;padding:4px 16px 8px 11px;background:#10202ad9"><b>${metro.maze?'◆':'Ⓜ'}</b> ${esc(metro.title)}<small>${metro.label?esc(metro.label)+' · ':''}${metro.depth} m below ground</small></div>`:
    g.directions?`<b>${g.directions.arrow}</b> ${esc(g.directions.text)}<small>${readableDistance(g.directions.remaining)} remaining</small>`:'')
  const rate=g.mode==='explore'?g.climateControl?.rate:undefined
  const speed=rate===0?'Frozen':rate>1?rate+'×':''
  const tape=g.driving&&!g.flight&&g.deck?.playing?recording(g.deck.id):null
  const now=tape?`<div class="nowPlaying"><span>♪</span> ${esc(tape.name)} <b>${runTime(g.deck.at)}</b></div>`:''
  update('time',`${speed?'<span class="rateBadge">'+speed+'</span>':''}${icon(g.dark&&g.weather==='Clear'?'energy':g.weather.toLowerCase(),18)}${g.date}<div class="tiny">Day ${pad2(g.day)}  /  ${esc(g.weather)} · ${Math.round(g.degrees)}°C</div>${now}`)
  const vehicle=g.driving&&g.vehicles[g.driving]
  const display=vehicle&&!vehicle.tumble&&!g.flight&&
    (isBike(vehicle)?g.bikeTelemetry&&rideDisplay:g.telemetry&&wheelDisplay)
  update('wheelLoad',display?display(vehicle,g.roadClock):'')
  const armed=armedVehicle(g)
  const station=armed?.mount&&g.gunner?.id===armed.id&&mountInstruments(g,armed)
  const readout=!station&&!cockpit&&ammoReadout(g)
  update('ammoHud',station?.ammo||readout?.bar||'')
  if(readout&&g.focus&&g.equip.gun&&!g.reload)drawBreath($('ammoHud').firstElementChild,g,settings.hints,settings.toggleBreath)
  update('loadNotice',readout?.message||'')
  if(g.reload&&readout)$('bottom').parentElement.style.setProperty('--loadProgress',pct(g.reload.progress*100)+'%')
  $('prompts').classList.toggle('seated',!!(g.seat||g.prompt?.item?.tip))
  const lift=g.board?.pickup&&g.board
  $('prompts').classList.toggle('lifting',!!lift)
  if(lift){
    const duration=lift.travel+lift.pickup.time+(lift.hand?0:lift.duration)
    const progress=lift.hand&&lift.pivot===1?g.stamina/g.staminaLimit:lift.elapsed/duration
    $('prompts').style.setProperty('--liftProgress',pct(progress*100)+'%')
  }
  const animal=throughGlasses(g)
  const wearer=!animal&&infectedInLens(g)
  if(g.glasses){
    for(const id of ['needs','condition','prompts','hints'])update(id,'')
    update('hotbar','<div class="action">'+cap('zoomLens')+' '+cap('wideLens')+' Zoom &nbsp; '+cap('mark')+' '+(animal?'Log sighting':wearer?'Log occupation':'Mark')+' &nbsp; '+cap('photo')+' Photo &nbsp; '+cap('lower')+' Lower</div>')
    $('reticle').className='hide'
  }else if(cockpit){
    drawNeeds($('needs'),g,settings.motion)
    update('condition',g.helm&&!g.helmSeat?esc(activeControls):'')
    $('reticle').className='hide'
    update('prompts',station&&g.gunner.sight?'':cockpit.guide)
    update('hotbar',cockpit.gauge)
    update('hints',settings.hints?station?.hints||cockpit.hints:'')
  }else if(g.flight){
    update('needs','');update('condition','');update('prompts','')
    const move=['flyForward','flyLeft','flyBack','flyRight'].map(cap).join(' ')
    const controls=[[move,'Move'],[cap('rise'),'Up'],[cap('sink'),'Down'],[cap('fast'),'Fast'],[cap('slow'),'Slow'],[cap('flight'),'Land']]
    update('hotbar','<div class="action">'+controls.map(([keys,label])=>'<span>'+keys+' '+label+'</span>').join(' &nbsp; ')+'</div>')
    $('reticle').className=''
    update('hints',settings.hints?'<div>Speed '+cap('faster')+' '+cap('slower')+'</div>'+hint('Level flight','level')+hint('Return','return')+hint('Share view','share')+(g.mode==='explore'?hint('Cars, bikes & boats','motors'):'')+hint('Map','map')+hint('Pause','back'):'')
  }else{
    drawNeeds($('needs'),g,settings.motion)
    update('hotbar',g.driving?instruments(g):actionSlots(g))
    drawReticle(g)
    update('hints',settings.hints&&!lift?station?.hints||helpKeys(g,settings):'')
    const load=g.load,capacity=g.capacity
    update('condition',(g.driving?'':packWeight(load,capacity))+[activeControls,!hitReport&&g.damage>0&&!flashesAllowed(settings)?'Taking damage':'',g.room?.stairs?'Floor '+((g.room.level||0)+1)+' / '+g.room.stairs.levels:'',g.crouch?(g.sprint?'Crouch sprint':'Crouched'):g.sprint?'Running':'',g.swimming?(g.immersion<.73?'Wading':'Swimming'):'',hitReport?.treating?'':esc(bleedingHint(g,settings)),g.infection>=feverLimit?'Fever · Use an inhibitor':g.infection>0?'Infected · Treat with salve':'',g.pain>45?'In pain':'',g.illness>sickLimit?'Severe illness · Use salts':g.illness>0?'Sick':'',g.energy<18?'Low energy':'',g.food<18?'Hungry':'',g.water<18?'Thirsty':'',g.warmth<18?'Cold':'',load>capacity?'Overloaded':''].filter(Boolean).join('  ·  '))
    const rolled=g.vehicles[g.driving]?.tumble
    const pump=g.driving&&g.prompt?.pump
    const guide=g.driving&&g.speed<3.26&&hitchGuide(g,g.vehicles[g.driving])
    const towHint=!guide?'':guide.attached
      ?guide.ready?cap('detach')+' Detach trailer':'Stop to detach trailer'
      :(guide.ready?cap(pump?'hitch':'workshop')+' ':'')+esc(guide.label)
    const canRide=g.serverReplica&&!g.driving&&!g.board&&g.ridePeer
    const waiting=departureHint(g)
    const offer=offeredChoice(g)
    const route=canRide?approachHint(g,g.vehicles[canRide.car.id],true):
      offer?.action==='car'&&!g.board&&!g.rideBoard?approachHint(g,offer.item):''
    const doors=!pump&&!guide&&(g.driving||g.passenger)?doorControls(g,settings.hints):''
    const action=waiting?waiting:g.passenger?doors||(Math.abs(g.speed)>.35?'Passenger · wait for a stop':cap('leave')+' Leave passenger seat'):
      canRide?cap('ride')+' Ride with '+esc(canRide.name)+(route?' · '+route:''):
      pump?(g.speed>.35?'Stop for service':cap('workshop')+' '+esc(pump.name)):offer&&!g.driving?
        useHint(g,offer,settings)+(route?' · '+route:''):doors
    const choices=g.interactionChoices
    const select=choices?.length&&!g.driving&&!g.board&&!g.interaction&&!waiting?
      choices.length>1?cap('before')+' '+cap('after')+' '+choiceCaption(g)+
        (g.pinnedChoice?' · '+cap('back')+' Cancel':''):
        offer.tier===4||offer.action==='search'||offer.action==='door'?choiceCaption(g):'':''
    const options=rolled?(rolled.rest&&g.speed<=.12?[cap('recover')+' Right vehicle',cap('exit')+' Climb out']:
      [rolled.recover!=null?'Righting vehicle':'Wait for the vehicle to stop']):[action,select,towHint]
    if(g.heldItem&&g.bag[g.heldItem]&&!g.driving&&!g.board&&!g.passenger&&!g.helm&&!g.pilot){
      const name=esc(actionName(g.heldItem))
      const verb=needsHands(g.heldItem)?'Hold <kbd>LMB</kbd> / '+cap('attack')+' '+handVerb(g.heldItem):'In hands'
      const progress=g.handUse?' · '+Math.floor(g.handUse.progress*100)+'%':''
      options.push(verb+' '+name+progress)
    }
    const interact=options.some(Boolean)
    const riposte=g.melee?.counter?.until>g.time&&settings.hints
    const bike=g.prompt?.action==='car'&&isBike(g.prompt.item)
    const wheel=bike&&!canRide&&!waiting&&!g.board?cap('ride')+(g.prompt.item.tip?' Lift & wheel':' Wheel by hand'):''
    const hold=lift?.hand&&lift.pivot===1?[cap('forward')+' '+cap('backward')+' Wheel',
      cap('left')+' '+cap('right')+' Steer',Math.round(lift.hand.kg)+' kg',esc(lift.hand.stop||'')].filter(Boolean).join(' · '):''
    const boot=g.prompt?.action==='car'&&!waiting?cap('boot')+' '+(bike?'Luggage':'Boot'):''
    const vault=g.seat?.phase==='idle'?cap('jump')+' Rest 30 min':g.vaultHint?cap('jump')+' '+g.vaultLabel:''
    const site=g.placement?.plan
    if(site){
      const verb=g.placement.source?'Move':'Place'
      const state=site.reason?' · <strong>'+esc(site.reason)+'</strong>':''
      const kit=site.kit??site.type
      const search=!g.placement.source&&surveyKit(g,kit)
      const keys=site.reason?search?' · '+cap('journal')+' Find space':'':' · '+cap('place')+' '+verb
      const radius=g.mode==='survival'&&lightRadius(kit)
      const cover=radius&&!site.reason?' · No spawns within '+radius+' m':''
      const turn=site.type==='board'?'':' · '+cap('turn')+' Rotate '+site.turn*15+'°'
      const tools='<div class="campTouch">'+(site.type==='board'?'':'<button type="button" data-do="campSet:turn">Turn 15°</button>')+
        (site.reason&&search?'<button type="button" data-do="campSet:check">Find space</button>':
          '<button type="button" data-do="campSet:place"'+(site.reason?' disabled':'')+'>'+verb+'</button>')+
        '<button type="button" data-do="campSet:cancel">Cancel</button></div>'
      const garden=gardenHint(g,site)
      const title=esc(items[kit].name)+(site.cost?' · '+site.cost+' stamina':'')+cover+(garden?' · '+esc(garden):'')
      update('prompts','<div class="action siteHint"><span>'+title+state+'<span class="campKeys">'+keys+turn+' · '+cap('back')+' Cancel</span></span>'+tools+'</div>')
    }
    else{
      const reaching=g.interaction&&!(g.interaction.done&&offer?.repeat)
      const ground=!reaching&&!g.vault&&!vault&&(!interact||g.crouch&&offer?.action==='water'&&!select)?groundReading(g,settings.hints):''
      const shore=!reaching&&!vault?shoreReading(g,settings,ground||interact&&offer?.action!=='water'):''
      const work=campAtHand(g)?'<button type="button" tabindex="-1" class="campOpen" data-do="campOpen">'+cap('journal')+' Camp workbench</button>':''
      const glass=!reaching&&!vault&&interact?viewerHint(g,offer,settings.hints):''
      // Wrap at action boundaries. A modifier chord and its verb must
      // travel together when the prompt contracts beside the map.
      const prompt=interact||vault?`<div class="action">${[...options,wheel,hold,boot,vault,work,glass]
        .filter(Boolean).map(label=>'<span class="command">'+label+'</span>').join(' ')}</div>`:''
      update('prompts',g.focus&&g.equip.gun||station&&g.gunner.sight?'':riposte?'<div class="action parry">Counter <kbd>Click</kbd> / '+cap('attack')+'</div>':reaching||g.vault?'':prompt+ground+shore)
    }
  }
  update('playMessages',g.messages.filter(m=>m.until>g.time).map(m=>'<span>'+esc(m.text)+'</span>').join(''))
  let timing=metrics.worst?'<br>Peak '+metrics.worst+' ms':''
  if(settings.fps&&metrics.p95!=null){
    timing+=' · P95 '+metrics.p95+' ms · 1% low '+metrics.low+' FPS'
    if(metrics.inputP95!=null)timing+='<br>Input → draw P95 '+metrics.inputP95+' ms'+(metrics.input==null?'':' · Peak '+metrics.input+' ms')
  }
  update('telemetry',settings.fps||g.benchmark?`<strong>${metrics.fps} FPS</strong><span><br>${g.horde.count} infected · ${g.horde.alerted||0} pursuing<br>${view.canvas.dataset.resolution} · ${qualityNames[view.quality]}${view.quality<settings.quality?' (auto)':''}${timing}</span>`:'')
  // Once the action starts, keep the reticle and approaching actors visible.
  if(g.focus||g.attack||g.effects?.toss||g.shotFX||g.damage>0)g.introAt=-5
  // A faded place name must not reclaim a row on a narrow display when
  // a sound caption disappears. Let the existing fade finish first.
  const intro=$('intro'),age=g.time-(g.introAt||0)
  intro.style.opacity=!metro&&age<3.5?'1':'0'
  const gone=!!metro||age>=4.25
  if(intro.hidden!==gone)intro.hidden=gone

  // A scope hides this entire layer. Keep the reticle, messages and sound
  // cues above independent of marker visibility and interaction choice.
  if(!visible){update('markers','');return}
  let markers=''
  const positions=[]
  let objectiveIndex
  const offscreen=v=>!v||v.x<.04||v.x>.96||v.y<.16||v.y>.77
  const watch=$('nightWatch'),scale=(settings.hudScale||100)/100
  function badge(x,y,d,cls,type,label=''){
    const text=label+(type==='path'?'':readableDistance(d))
    if(cls==='selectedTarget'){
      const room=bearingRoom(watch,x,y,scale,globalThis.innerWidth,globalThis.innerHeight,text,true)
      if(room){x=room.x;y=room.y}
    }else if(type==='signal'||cls==='goal'||cls==='waypoint'){
      const below=watchClearance(watch,x,scale,globalThis.innerWidth,globalThis.innerHeight)
      // On the shortest displays the compass already points to the
      // objective. Leave the reticle clear until the badge fits again.
      if(y<below&&below>.44)return
      y=Math.max(y,below)
      const room=bearingRoom(watch,x,y,scale,globalThis.innerWidth,globalThis.innerHeight,text)
      if(room===null)return
      if(room){x=room.x;y=room.y}
    }
    if(type==='signal'||cls==='goal'||type==='path'||type==='pin'&&cls==='waypoint')objectiveIndex=positions.length
    else if(cls==='waypoint'&&objectiveIndex!=null){
      // Vehicle markers follow the objective. Reserve a label-sized box
      // in HUD pixels without forcing a layout read on every camera turn.
      const dx=positions[objectiveIndex]-x,goalY=positions[objectiveIndex+1]
      const gap=27*scale/innerHeight
      if(Math.abs(dx)*innerWidth<78*scale&&Math.abs(goalY-y)<gap)
        y=goalY+gap<=.77?goalY+gap:goalY-gap
    }
    positions.push(x,y)
    markers+=`<span class="target ${cls}">${icon(type,type==='path'?25:19)}${text}</span>`
  }
  function mark(p,y,cls,type,showOff=false,label=''){
    const projected=view.project(p,y)
    let x=projected?.x,y0=projected?.y
    // A tall mast can leave the top of the frame while its cabinet
    // stays dead ahead. Only horizontal exits warrant a side indicator.
    const goal=type==='signal'||cls==='goal',bearing=goal||cls==='waypoint'&&(type==='pin'||type==='path')
    if(bearing&&projected)y0=clamp(y0,.16,.77)
    const off=bearing?!projected||x<.04||x>.96:offscreen(projected)
    if(off&&!showOff)return
    if(off){
      x=turn(g.camYaw,heading(sub(p,g.p)))<0?.055:.935
      y0=cls==='teammate'?.34:cls==='rally'?.58:.46
    }
    if(cls==='goal'&&label){
      const edge=Math.min(.36,78*scale/(globalThis.innerWidth||1024))
      x=clamp(x,edge,1-edge)
    }
    badge(x,y0,goal&&obj.metres!=null?obj.metres:dist(g.p,p),cls,type,label)
  }
  if(g.pinnedChoice&&g.prompt?.item?.p&&!g.interaction&&!g.placement){
    const {item,doorHit}=g.prompt
    const extra=g.prompt.action==='door'?1.21:g.prompt.action==='build'?(item.h||.5)*.73:.28
    mark(doorHit?.p??item.p,doorHit?.y??(item.y??g.space.height(item.p))+extra,'selectedTarget','pin')
  }
  if(peer)mark(peer.p,peer.y+2.28,'teammate','link',true,'Team · ')
  if(meeting)
    mark(rally.p,(rally.y??g.space.height(rally.p))+1.32,'rally','pin',true,'Rally · ')
  if(!metro){
    if(!g.flight&&!g.pilot&&!g.helm&&g.directions){
      // A moving look-ahead point marks the path, not a destination
      // perpetually 15 m away. Keep distances on fixed turns and pins.
      const {next,preview}=g.directions
      mark(next,(g.directions.nextY??g.space.ground(next))+1.25,'waypoint',preview?'path':'pin',true)
    }
    else if(rendezvous)mark(obj.p,obj.y+1.68,'goal','crew',true,'Meet · ')
    else if(g.marker)mark(g.marker,g.space.height(g.marker)+1.95,'waypoint','pin',true)
    else if(obj.p&&obj.kind==='weapon'){
      if(offeredChoice(g)?.item?.id!==obj.source)
        mark(obj.p,(obj.y??g.space.height(obj.p))+1.75,'goal',g.stats.foundMelee?'sidearm':'pack',true)
    }
    else if(obj.p&&obj.kind==='post')mark(obj.p,(obj.y??g.space.height(obj.p))+2.2,'goal','camp',true,'Post · ')
    else if(obj.p&&g.mode==='horde'&&(obj.kind==='pickup'||obj.kind==='deliver'||obj.kind==='pursuer')){
      const pick=obj.kind==='pickup',drop=obj.kind==='deliver'
      const glyph=pick?'pack':drop?'camp':'skull'
      mark(obj.p,(obj.y??g.space.height(obj.p))+2.28,'goal',glyph,true,pick?'Collect · ':drop?'Return · ':'')
    }
    else if(obj.p){
      const tower=obj.p===g.mission?.tower,offer=offeredChoice(g)
      const reached=tower?offer?.action==='relay':obj.p===g.mission?.cachePos&&offer?.item?.id===g.mission.cache
      if(!reached){
        const height=tower?clamp(dist(g.p,obj.p)*.32,1.66,5):2.22
        mark(obj.p,g.space.height(obj.p)+height,'','signal',true)
      }
    }
  }
  if(g.lure&&g.lure.until>g.time)mark(g.lure.p,(g.lure.y??g.space.height(g.lure.p))+1.1,'','sound')
  const vessel=!lift&&visibleBoat(g)
  if(vessel)mark(vessel.p,vessel.waterY+vessel.plan.freeboard+1.37,'waypoint','boat')
  if(!g.flight&&!g.glasses&&!g.pilot&&!g.helm&&!g.driving&&g.planes?.size){
    let nearest,range=115
    for(const v of g.planes.values()){
      const d=dist(g.p,v.p)
      if(d>=range||g.space.cast(g.p,g.y+1.39,v.p,v.y+airframes[v.type].axis,.049,v.id)<.99)continue
      nearest=v;range=d
    }
    if(nearest&&range>4.2)mark(nearest.p,nearest.y+airframes[nearest.type].height+.66,'waypoint','plane')
  }
  const nearby=!lift&&!g.flight&&!g.glasses&&!g.pilot&&!g.helm&&!g.driving&&!g.firstPerson
  if(nearby)for(const car of Object.values(g.vehicles)){
    const d=dist(g.p,car.p)
    if(!(d>3.3&&d<(g.focus?44:15)))continue
    const bike=bikeType(car),v=view.project(car.p,car.y+(bike?1.71:2.17))
    if(!offscreen(v)&&g.space.cast(g.p,g.y+1.42,car.p,car.y+1.74,.03,car.id)>.98)
      badge(v.x,v.y,d,'waypoint',bike?.kind||'car')
  }
  const picture=g.room&&!g.glasses&&!lift&&!g.pinnedChoice&&pictureHint(g)
  if(picture){
    const v=view.project(picture.p,picture.y+.26)
    if(v&&v.x>.03&&v.x<.97&&v.y>.11&&v.y<.87){
      positions.push(v.x,v.y)
      markers+='<span class="target safeMark">'+icon('journal',17)+'</span>'
    }
  }
  if(nearby)for(const f of g.space.nearby(g.p,'containers',g.focus?18:5,g.room)){
    if(f.room&&g.room?.id!==f.room||g.cache[f.id]&&!Object.keys(g.cache[f.id]).length&&!hasRegrown(g,f))continue
    const v=view.project(f.p,f.y+.19)
    if(v&&v.x>.02&&v.x<.98&&v.y>.1&&v.y<.87&&g.space.cast(g.p,g.y+1.25,f.p,f.y+.32,.025)>1-.59/v.d){
      positions.push(v.x,v.y)
      markers+=f.fitting==='gunSafe'&&!g.cache[f.id]?
        `<span class="target safeMark">${icon('sidearm',17)}</span>`:'<i class="spark"></i>'
    }
  }
  if(g.glasses){
    const lens=g.glasses+'× &nbsp; / &nbsp; '+((Math.round(g.camYaw*180/Math.PI)%360+360)%360)+'°'
    const wildlife=animal?(g.sightings?.[animal.a.kind]?'✓ ':'')+animal.label+' &nbsp; · &nbsp; '+Math.round(animal.d)+' m &nbsp; / &nbsp; ':''
    markers+='<div class="fieldGlass"><i></i><span>'+(wearer?occupationLabel(g,wearer,lens):wildlife+lens+browseNote(g,animal))+'</span></div>'
  }
  if(g.peer)markers+=peerMarker(g,view)
  // Position alone can change on every paint. Keep the SVGs and text
  // mounted until their content changes. Glass and peer overlays follow
  // the positioned nodes and keep their own layout.
  update('markers',markers)
  const layer=$('markers')
  for(let i=0;i<positions.length;i+=2){
    const node=layer.children[i/2],x=positions[i],y=positions[i+1]
    if(node.anchorX!==x){node.anchorX=x;node.style.left=x*100+'%'}
    if(node.anchorY!==y){node.anchorY=y;node.style.top=y*100+'%'}
  }
}
