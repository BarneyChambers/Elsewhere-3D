import {guns} from './field-kit.js'
import {gunSight} from './weapon-design.js'
import {binding} from './action-bar.js'
import {alternateGun,reserve,heldProp,fieldReady} from './field-state.js'
import {icon,esc} from './icons.js'
import {cap,keyName} from './control-labels.js'
import {clamp} from './geo.js'

// Each silhouette is a tank. The outline, highlights and scale marks stay
// visible at zero. The liquid is clipped in the 40-unit view box.
const meters=[
  ['food','Food','M4 3h2.4v10.5H9V3h2.5v10.5H14V3h2.6v12.1c0 3.5-1.2 5.3-3.8 6.1L13.4 35a3 3 0 0 1-6.1 0l.6-13.8C5.5 20.4 4 18.3 4 15.1ZM30.6 2.9Q21 7 21 23h5l-.5 12a3 3 0 0 0 6 0V3Z',''],
  ['water','Water','M18 2C15 8 5.3 17.6 5.3 25.2a12.7 12.7 0 1 0 25.4 0C30.7 17.6 21 8 18 2Z','M10 25.5c0 3.9 3 7.4 7 7.4'],
  ['energy','Energy','M17 2h12l-8 13h11L11 38l3-15H4Z',''],
  ['warmth','Warmth','M11.8 22.1V8.2a5.7 5.7 0 1 1 11.4 0v13.9a9 9 0 1 1-11.4 0Z','M28 6h4m-4 5h2.2M28 16h4M17.5 13v16']
]
const value=n=>Math.round(clamp(n,0,100))
export function condition(n){
  return n<=20?'critical':n<=50?'warning':'healthy'
}
function gauge([key,label,shape,detail]){
  return `<div class="need" id="need-${key}" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100">
    <svg viewBox="0 0 36 40" width="36" height="40" aria-hidden="true">
      <path class="tank" d="${shape}"></path>
      <path class="liquid" d="${shape}"></path>
      <path class="outline" d="${shape}"></path>
      ${detail?'<path class="scale" d="'+detail+'"></path>':''}
    </svg><span></span></div>`
}
// Keep these nodes mounted while stamina changes. Rebuilding the strip
// on every frame would restart the low-resource pulse while running.
export function drawNeeds(panel,g,motion){
  if(!panel.firstElementChild){
    panel.innerHTML='<div id="health">'+icon('health',26)+'<strong aria-hidden="true"></strong><span role="meter" aria-label="Health" aria-valuemin="0" aria-valuemax="100"><b></b></span><span role="meter" aria-label="Stamina" aria-valuemin="0" aria-valuemax="100"><b></b></span></div>'+meters.map(gauge).join('')
    panel.last=null
  }
  panel.classList.toggle('pulse',motion!==false)
  const health=panel.firstElementChild,hp=value(g.health),run=value(g.stamina/g.staminaLimit*100)
  if(health.hp!==hp){
    health.hp=hp
    health.classList.toggle('bad',hp<38)
    health.children[1].textContent=hp
    health.children[2].setAttribute('aria-valuenow',hp)
    health.children[2].firstElementChild.style.width=hp+'%'
  }
  if(health.run!==run){
    health.run=run
    health.lastElementChild.setAttribute('aria-valuenow',run)
    health.lastElementChild.firstElementChild.style.width=run+'%'
  }
  for(let i=0;i<meters.length;i++){
    const [key]=meters[i],node=panel.children[i+1],n=value(g[key])
    if(n===node.last)continue
    node.last=n
    // Energy refills on a walk. Reserve the urgent pulse for needs
    // that can actually harm the survivor if left unattended.
    const status=key==='energy'?(n<18?'warning':'healthy'):condition(n)
    node.className='need '+status
    node.setAttribute('aria-valuenow',n)
    node.setAttribute('aria-valuetext',n+'% · '+status)
    node.style.setProperty('--empty',(100-n)+'%')
    node.lastElementChild.textContent=n+'%'
  }
}

// Keep the meter separate from the ammo count. Only the fill moves
// continuously, so neither the label nor the key cap needs rebuilding.
const breathMeter=`<div class="breathDial" role="meter" aria-label="Breath available in seconds" aria-valuemin="0" aria-valuemax="8">
  <b></b><kbd></kbd><span></span><em>${icon('bolt',15)}<i></i></em><div></div></div>`
export function drawBreath(dial,g,hints,toggle=false){
  const energy=clamp(g.energy??100,0,100),left=clamp(g.breathLeft??8,0,Math.min(8,energy*2))
  const recovering=g.breathRecover>0
  const label=!energy?'Out of energy':g.holdingBreath?'Steady':g.breathLock&&hints&&!toggle?'Release':recovering?'Recovering':g.breathLock?'Locked':hints?toggle?'Toggle breath':'Hold breath':'Breath'
  const seconds=Math.ceil(recovering?g.breathRecover:left)
  const key=hints&&energy&&!g.holdingBreath&&(g.breathLock||!recovering)
  const [action,cap,time,rest]=dial.children
  const tone=!energy?'empty':recovering||g.breathLock?'recover':left<=2?'low':g.holdingBreath?'held':'ready'
  if(dial.tone!==tone){
    dial.tone=tone
    dial.className='breathDial '+tone
  }
  if(dial.label!==label)action.textContent=dial.label=label
  const shortcut=keyName('steady')
  if(dial.shortcut!==shortcut)cap.textContent=dial.shortcut=shortcut
  if(cap.hidden===!!key)cap.hidden=!key
  const count=energy&&!key&&seconds?seconds+'s':''
  if(dial.count!==count)time.textContent=dial.count=count
  const amount=energy>0&&energy<1?'<1%':value(energy)+'%'
  if(dial.amount!==amount)rest.lastElementChild.textContent=dial.amount=amount
  const ticks=Math.round(left*20)
  if(dial.ticks!==ticks){
    dial.ticks=ticks
    dial.style.setProperty('--breath',ticks/160)
    dial.setAttribute('aria-valuenow',ticks/20)
  }
}

export function ammoReadout(g){
  const id=g.equip.gun,kit=guns[id]
  if(!kit||g.glasses||!heldProp(g))return null
  const loaded=g.loaded[id]||0,spare=reserve(g),size=kit.size
  const low=loaded<=Math.floor(size*.25)
  const alternate=!spare&&!loaded&&alternateGun(g)
  const state=g.reload?'loading':!loaded?spare?'empty':alternate?'switch':'none':low?'low':'ready'
  const action={loading:'Reloading',empty:cap('reload')+' Reload',switch:alternate&&'<kbd>'+esc(binding(g,alternate)||keyName('quickPack'))+'</kbd> Switch',none:'Out of ammo'}[state]
  // A hit can cancel a reload. Keep the empty dial visible while staggered,
  // but only offer the key when pressing it can start another reload.
  const show=action&&(state!=='empty'||fieldReady(g))
  const message=show?'<div class="loadCue '+state+'">'+action+'</div>':''
  const note=g.reload?'Loading':!loaded?'Empty':low?'Low':'Loaded'
  const view=g.firstPerson?(gunSight(g).optic==='scope'?gunSight(g).magnification+'× scope':'First person'):g.focus?'Shoulder':''
  const breath=g.focus&&!g.reload?breathMeter:''
  const bar=`${breath}<div class="ammoDial ${state}" style="--rounds:${size};--amount:${100*loaded/size}%">
    <div class="equippedTitle">${kit.name}${view?'<small>'+view+'</small>':''}</div>
    <div class="ammunition"><strong>${loaded}</strong><span>${note}</span><div><b>${spare}</b> Reserve</div></div>
    <div class="capacity"><i></i></div></div>`
  return {bar,message}
}
