import {esc,button} from './icons.js'
import {keyName} from './key-bindings.js'
import {items,recipeFor} from './items.js'
import {guardCost} from './combat.js'
import {craftPlan,maxBatch} from './craft-plan.js'
import {quickAidItem} from './action-bar.js'
import {carePreview} from './recovery-panel.js'
import {rememberPanel,restorePanel} from './panel-focus.js'
import {lastImpact,vehicleHit} from './incoming-hit.js'
import {contactSummary} from './impact-view.js'

const lessons={
  biteLate:'The attack arrived before your guard came up. Start guarding a little earlier.',
  biteStrike:'A strike leaves you open. Guard between swings.',
  biteStun:'You were staggered and could not block. Make space to recover.',
  biteFlank:'A guard only covers your front. Face the next blow before blocking.',
  biteSpent:'You had too little stamina to block. Back off before swinging again.',
  bite:'A close attack can leave a wound or spread infection. Check bleeding and infection separately.',
  guard:'Your guard took the blow. A well-timed parry uses less stamina.',
  parry:'You turned the blow aside. Strike immediately after a parry to counter.',
  shot:'A guard cannot stop a bullet. Break the line of sight behind solid cover.',
  fire:'Leave the flames before treating the burn.',
  blast:'Get clear of the blast area before treating injuries.',
  air:'The aircraft impact injured you. Land and stop before treating injuries.'
}
function lesson(kind,settings){
  if(vehicleHit(kind))return 'The vehicle took this hit. Check its condition at a safe stop. Use a repair kit on foot beside it.'
  const text=lessons[kind]
  if(!kind.startsWith('bite')&&kind!=='guard'&&kind!=='parry')return text
  const control=settings.hints===false?'Guard':(settings.guardMode===2?'Hold ':'Press ')+keyName('guard')+' to guard'
  return text+' '+control+' with hands or a blade. A held block costs '+guardCost.guard+' stamina and a parry costs '+guardCost.parry+'.'
}

function reviewHit(g,settings){
  if(!g||settings.impactMode===2||g.benchmark||g.flight||g.trainTrip)return
  return lastImpact(g)
}

// One ready supply, or a batch that actually fits after consuming cloth.
// The destination remains a preview: only the normal pack and craft
// actions can use an item, spend ingredients or contact an authority.
function treatment(g,hit){
  if(!hit||!hit.loss||vehicleHit(hit.kind)||g.passenger||g.board||g.helm||g.pilot)return
  const id=quickAidItem(g)
  if(id){
    const item=items[id],benefit=carePreview(g,item)
    if(benefit)return {id,panel:'pack',benefit,label:'Review '+item.name}
  }
  if(g.bag.cloth&&(g.bleed||g.health<100)){
    const recipe=recipeFor('wrap',g)
    const recipeCount=craftPlan(g,recipe).reason?maxBatch(g,recipe):1
    if(recipeCount)return {id:'wrap',panel:'craft',recipeCount,benefit:carePreview(g,items.wrap),label:'Review cloth wrap recipe'}
  }
}

export function impactReview(g,settings={}){
  const hit=reviewHit(g,settings)
  if(!hit)return ''
  const {kind,direction,missed,label,amount}=contactSummary(hit,settings)
  const place=[direction,missed].filter(Boolean).join(' · ')
  const choice=treatment(g,hit)
  return '<details class="conditionGuide impactReview"><summary>Last hit · '+esc(label)+' · '+esc(amount)+'</summary>'+
    (place?'<p class="impactOrigin">At contact · '+esc(place)+'</p>':'')+
    '<p class="note">'+esc(lesson(kind,settings))+'</p>'+
    (choice?'<div>'+button('impactCare:'+choice.id,choice.label,'cross')+
      '<p class="note">'+(choice.panel==='craft'?'With one wrap':'If used now')+' · '+esc(choice.benefit)+'</p></div>':'')+'</details>'
}

export function reviewCare(app,id,host){
  if(app.panelId!=='journal'||(app.group||'Condition')!=='Condition'||app.data?.shift)return false
  const hit=reviewHit(app.game,app.settings)
  const plan=treatment(app.game,hit)
  if(!plan||plan.id!==id)return false
  const impactReturn={focus:rememberPanel(host),pack:app.packReturn}
  app.show(plan.panel,{inspectItem:id,recipeCount:plan.recipeCount,impactReturn})
  if(plan.panel==='craft'){
    const heading=host.querySelector('.craftHeading h3')
    if(heading){
      heading.tabIndex=-1
      heading.focus()
      heading.scrollIntoView({block:'nearest'})
    }
  }
  return true
}

// If the player originally came here via Backpack, retain that return
// path as well. A disappearing stack can change the suggested remedy.
export function returnToImpact(app,host){
  const prior=app.data?.impactReturn
  if(!prior||!app.game||app.game.dead||!['pack','craft'].includes(app.panelId))return false
  app.show('journal',{group:'Condition'})
  app.packReturn=prior.pack
  const review=host.querySelector('.impactReview')
  if(review){
    review.open=true
    if(prior.focus&&review.querySelector('button'))restorePanel(host,prior.focus,false)
    else review.querySelector('summary')?.focus()
  }
  return true
}
