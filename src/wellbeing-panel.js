import {carePreview,dressingOptions} from './recovery-panel.js'
import {conditionAdvice,normalEnergy} from './condition-guide.js'
import {weatherGuide} from './weather-guide.js'
import {skillProgress} from './skills.js'
import {button,esc,icon} from './icons.js'
import {items,skills,recipeFor} from './items.js'
import {craftPlan,maxBatch} from './craft-plan.js'
import {backgrounds,traits,areas,foods,balanced,exerciseWarning,staminaRecovery,nextDressing} from './wellbeing.js'

const rule='<hr class="rule">'
const note=text=>'<p class="note">'+esc(text)+'</p>'
const line=(label,value)=>'<div class="setting"><span>'+esc(label)+'</span>'+value+'</div>'
const action=(code,label,icon)=>button('personal:'+code,label,icon)
function choices(g,selected,kind,table){
  const current=g.wellbeing[kind]
  return Object.entries(table).filter(([key])=>!current||key===current).map(([key,choice])=>{
    const id=kind+'/'+key
    const label=choice.note||choice.skills.map(s=>skills[s]).join(' and ')+' earn 25% more XP.'
    const preview=selected===id
    // The chosen row is a safe focus stop after the other choices vanish.
    const summary=current?' id="chosen-'+kind+'" tabindex="0" role="group" aria-label="'+esc(choice.name+' · Chosen')+'"':''
    return '<div class="setting personalChoice"'+summary+'><div><strong>'+esc(choice.name)+'</strong>'+note(label)+'</div>'+
      (current?'<b>Chosen</b>':preview?action(id,'Confirm','check'):button('select:'+id,'Select','arrow'))+'</div>'
  }).join('')
}

export function skillPanel(g){
  const cards=Object.entries(skills).map(([key,name])=>{
    const level=g.skill(key),progress=skillProgress(key,g.skills[key]||0,level)
    const next=progress.next?'<details><summary>'+progress.remaining+' XP to level '+(level+1)+'</summary>'+
      note(progress.next)+'</details>':'<small>Mastered</small>'
    return '<section><div class="split"><strong>'+esc(name)+'</strong><small>Level '+level+'</small></div>'+
      '<span class="track" aria-hidden="true"><i style="width:'+progress.percent+'%"></i></span>'+
      '<p>'+esc(progress.effect)+'</p>'+note(progress.train)+next+'</section>'
  })
  return '<div class="statGrid skillGrid">'+cards.join('')+'</div>'
}

export function practicePanel(g,selected,result){
  const w=g.wellbeing,warning=exerciseWarning(g)
  const study=Object.entries(skills).filter(([key])=>g.skill(key)<10)
  const focus=w.until>g.clock?line('Focused practice · '+skills[w.focus],'<b>'+Math.ceil(w.until-g.clock)+' min left</b>'):''
  const studyList=g.bag.book&&study.length?'<div class="actions">'+study.map(([key,label])=>
    action('study/'+key,label,'book')).join('')+'</div>':''
  const hint=!study.length?'All skills mastered.':g.bag.book?
    'Spend one manual to study a skill. Your new focus replaces the previous one and earns 50% more XP.':
    'Look for a field manual at a bookshop. Bring it here to choose a skill.'
  return rule+'<h3 id="training" tabindex="-1">Training</h3>'+line('Field manuals · '+(g.bag.book||0),'<b>Study</b>')+focus+note(hint)+studyList+
    line('Circuit · 15 min · 8 energy · 25 stamina',warning?'<b>'+esc(warning)+'</b>':action('exercise','Exercise','bolt'))+
    (result?'<p class="trainingResult" role="status">Last circuit · '+esc(result)+'</p>':
      note('Build fitness between journeys. Strain is '+Math.ceil(w.strain)+'% and falls over time.'))+
    rule+'<h3>Background</h3>'+note('Your background and trait are optional. Each choice is permanent for this survivor.')+
    choices(g,selected,'background',backgrounds)+rule+'<h3>Trait</h3>'+choices(g,selected,'trait',traits)
}

function wrapHint(g){
  if(!g.bag.cloth)return ''
  const recipe=recipeFor('wrap',g)
  if(!craftPlan(g,recipe).reason)return 'Craft a wrap from spare cloth. Backpack → Crafting → Care.'
  // A full pack may only have room if the batch uses up the cloth stack.
  const count=maxBatch(g,recipe)
  return count?'Make '+count+' cloth wraps together in Backpack → Crafting → Care.':''
}
function dressingInfo(g,aid,used){
  if(!used)return aid?g.bag[aid]+' available':'No dressings left'
  const item=used==='bandage'?'Bandage':items[used].name
  return (used===aid?'Applied':item+' used')+' · '+(g.bag[used]||0)+' left'
}
function injuries(g,treated){
  let uncovered=g.bleed&&!nextDressing(g)
  const rows=Object.entries(areas).map(([key,[name,effect]])=>{
    const severity=Math.ceil(g.wellbeing[key])
    if(!severity&&!treated?.has(key))return ''
    // Keep the same control (and its keyboard focus) until the tab closes.
    const aid=nextDressing(g,key)
    const enabled=severity&&aid
    const forecast=enabled?carePreview(g,items[aid],key):''
    const alternatives=severity?dressingOptions(g,key,aid):''
    if(severity&&!aid&&!alternatives)uncovered=true
    const label=!severity?'Treated':aid?items[aid].name:alternatives?'Reserve only':'Needs dressing'
    const verb=enabled?(g.heldItem===aid?'Apply':'Take in hands'):''
    const result=dressingInfo(g,enabled,treated?.get(key))
    const control='<button type="button" class="button" data-do="personal:dress/'+key+
      '" aria-label="'+esc((verb?verb+' · ':'')+label+' for '+name)+'" aria-describedby="injury-'+key+'"'+
      (enabled?'':' aria-disabled="true"')+'>'+icon(severity?'cross':'check')+
      '<span>'+esc(label)+'<span class="dressingInfo">'+esc(verb?verb+' · '+result:result)+'</span></span></button>'
    return '<div class="injuryRow"><div><strong>'+name+'</strong> <span id="injury-'+key+'">'+severity+'% severity'+
      (forecast?'<span class="srOnly"> · '+esc(forecast)+'</span>':'')+'</span>'+
      '<div class="note">'+(severity?effect:'Recovered')+'</div>'+
      (forecast?'<div class="aidForecast" aria-hidden="true">'+esc(forecast)+'</div>':'')+'</div>'+control+alternatives+'</div>'
  }).join('')
  const hint=uncovered&&wrapHint(g)
  if(!rows)return hint?note(hint):''
  return '<section class="injuries"><h3>Injury severity</h3>'+note(hint||'Higher percentages mean worse injuries. Treatment lowers them.')+rows+'</section>'
}
export function conditionPanel(g,meters='',treated){
  const w=g.wellbeing
  const meals=Object.entries(foods).map(([key,[name]])=>
    line(name,'<b>'+(w[key]>g.clock?Math.ceil(w[key]-g.clock)+' min left':'Missing')+'</b>')).join('')
  const guide='<details class="conditionGuide"><summary>Health, infection and exposure</summary>'+
    note('In Survival, bleeding and empty food, water or warmth drain health. Dress wounds and replenish empty reserves.')+
    note('Bites can spread infection. At 55 it stops natural healing and at 99.9 fever damages health. Unsafe food or water can cause illness. Above 45 it drains health.')+
    note('Cold, rain, wind and swimming can reduce warmth. Wear dry insulating clothes. An awning stops rain. A room, fire or closed cabin warms you.')+
    note('Mood records your spirits. Bites and nights outdoors lower it. Shelter and good meals lift it. Mood has no effect on movement, damage or skill progress.')+'</details>'
  return injuries(g,treated)+meters+conditionAdvice(g).map(note).join('')+weatherGuide(g)+guide+line('Stress · '+Math.ceil(w.stress)+'%   /   Strain · '+Math.ceil(w.strain)+'%',
    '<b>Stamina recovery '+Math.round(staminaRecovery(g)*100)+'%</b>')+
    note('Sleep is optional. Walking and travel restore energy up to '+normalEnergy+'%. Food or sleep can take you to 100%.')+
    note('Nearby infected raise stress. Shelter settles nerves. Sleep relieves strain and speeds recovery.')+
    rule+'<h3>'+(balanced(g)?'Balanced diet':'Meals in the last 12 hours')+'</h3>'+meals+
    note('Eat from all three groups within 12 hours for faster stamina recovery and more fitness from exercise.')+
    '<div class="actions">'+button('planMeal','Plan a meal','food')+button('training','Background and training','book')+'</div>'
}
