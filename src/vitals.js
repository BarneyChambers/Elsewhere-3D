import {guns} from './field-kit.js'
import {gunSight} from './weapon-design.js'
import {binding} from './action-bar.js'
import {alternateGun,reserve,heldProp} from './field-state.js'
import {icon} from './icons.js'
import {clamp} from './geo.js'

// Each silhouette is a tank. The outline, highlights and scale marks stay
// visible at zero. The liquid is clipped in the 40-unit view box.
const meters=[
  ['food','Food','M4 3h2.4v10.5H9V3h2.5v10.5H14V3h2.6v12.1c0 3.5-1.2 5.3-3.8 6.1L13.4 35a3 3 0 0 1-6.1 0l.6-13.8C5.5 20.4 4 18.3 4 15.1ZM30.6 2.9Q21 7 21 23h5l-.5 12a3 3 0 0 0 6 0V3Z',''],
  ['water','Water','M18 2C15 8 5.3 17.6 5.3 25.2a12.7 12.7 0 1 0 25.4 0C30.7 17.6 21 8 18 2Z','M10 25.5c0 3.9 3 7.4 7 7.4'],
  ['energy','Rest','M14.4 4.2C6.2 6.9.6 15.5 3.1 24.9a16.7 16.7 0 0 0 30.3 4.5C19.5 31.1 9.9 17.5 14.4 4.2Z','M22.1 6.2h9.1l-9.1 10.1h9.1'],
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
    panel.innerHTML='<div id="health">'+icon('health',26)+'<strong></strong><span><b></b></span><span><b></b></span></div>'+meters.map(gauge).join('')
    panel.last=null
  }
  panel.classList.toggle('pulse',motion!==false)
  const health=panel.firstElementChild,hp=value(g.health),run=value(g.stamina/g.staminaLimit*100)
  if(health.hp!==hp){
    health.hp=hp
    health.classList.toggle('bad',hp<38)
    health.children[1].textContent=hp
    health.children[2].firstElementChild.style.width=hp+'%'
  }
  if(health.run!==run){
    health.run=run
    health.lastElementChild.firstElementChild.style.width=run+'%'
  }
  for(let i=0;i<meters.length;i++){
    const [key]=meters[i],node=panel.children[i+1],n=value(g[key])
    if(n===node.last)continue
    node.last=n
    node.className='need '+condition(n)
    node.setAttribute('aria-valuenow',n)
    node.style.setProperty('--empty',(100-n)+'%')
    node.lastElementChild.textContent=n+'%'
  }
}

export function ammoReadout(g){
  const id=g.equip.gun,kit=guns[id]
  if(!kit||g.glasses||!heldProp(g))return null
  const loaded=g.loaded[id]||0,spare=reserve(g),size=kit.size
  const low=loaded<=Math.floor(size*.25)
  const alternate=!spare&&!loaded&&alternateGun(g)
  const state=g.reload?'loading':!loaded?spare?'empty':alternate?'switch':'none':low?'low':'ready'
  const action={loading:'Reloading',empty:'<kbd>R</kbd> Reload',switch:alternate&&'<kbd>'+(binding(g,alternate)||'Tab')+'</kbd> Switch',none:'Out of ammo'}[state]
  const message=action?'<div class="loadCue '+state+'">'+action+'</div>':''
  const note=g.reload?'Loading':!loaded?'Empty':low?'Low':'Loaded'
  const view=g.firstPerson?(gunSight(g).optic==='scope'?gunSight(g).magnification+'× scope':'First person'):g.focus?'Shoulder':''
  const bar=`<div class="ammoDial ${state}" style="--rounds:${size};--amount:${100*loaded/size}%">
    <div class="equippedTitle">${kit.name}${view?'<small>'+view+'</small>':''}</div>
    <div class="ammunition"><strong>${loaded}</strong><span>${note}</span><div><b>${spare}</b> Reserve</div></div>
    <div class="capacity"><i></i></div></div>`
  return {bar,message}
}
