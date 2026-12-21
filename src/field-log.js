import {keyName} from './key-bindings.js'
import {button,esc} from './icons.js'
import {climateAt,celestial,forecast} from './climate.js'
import {utilityReport} from './household.js'
import {clockText} from './finds.js'
import {dist,readableDistance} from './geo.js'
import {journeyName,rulesSummary} from './world-rules.js'
import {skills} from './items.js'

const watches=[
  ['Night repairs','craft','A dry workbench makes a fine place to sort scrap and rebuild a battery.'],
  ['First light','forage','Inspect a patch before planting. The field survey tells you when to come back.'],
  ['The lunch counter','cook','Put the quickest spoiling food in a powered fridge. Carry preserves on longer journeys.'],
  ['Evening rounds','care','Check your condition before bed. Strain and stress can slow your recovery.']
]
export function station(g){
  const slot=Math.floor(g.clock/360),[title,skill,tip]=watches[slot%4]
  const live=g.mode==='survival'&&g.bag.radio>0
  const available=live&&!g.dead&&g.health>0&&slot>(g.stats.broadcast??-1)&&g.skill(skill)<10
  return {slot,title,skill,tip,live,available}
}
export function listen(g){
  const {slot,title,skill,available}=station(g)
  if(!available)return false
  g.stats.broadcast=slot
  g.train(skill,5)
  g.sound('radio')
  g.log(title+' · practised '+skills[skill]+' over the local airwaves.')
  return true
}
export function outlook(g){
  const env=climateAt(g).env
  return [0,180,360].map(offset=>{
    const time=g.clock+offset
    const {sky,degrees,wind}=offset?forecast(g.seedInt,time,g.p,env):climateAt(g)
    return {time,sky,degrees,speed:Math.round(3.6*Math.hypot(...wind))}
  })
}
export function radioMessage(g){
  const obj=g.objective()
  if(g.mode!=='survival')return obj.title+' · '+obj.hint
  const {sky,degrees}=outlook(g)[1]
  return obj.title+' · '+obj.hint+' · '+sky+' in 3 h, '+degrees+'°C · '+keyName('journal')+' → Field'
}

export const noteColours={Camp:'#ffc779',Food:'#b8df83',Water:'#84d9ff',Risk:'#ff9381',Trail:'#d1baff'}
const noteLimit=48
const validText=s=>typeof s==='string'&&s.trim().length>0&&s.length<=60&&!/[\r\n]/.test(s)
export function validNotes(notes,point){
  return Array.isArray(notes)&&notes.length<=noteLimit&&notes.every(n=>n&&point(n.p)&&
    validText(n.text)&&typeof n.kind==='string'&&Object.hasOwn(noteColours,n.kind))
}
export function writeNote(g,kind,text,index){
  if(!validText(text)||!Object.hasOwn(noteColours,kind))return false
  const notes=g.fieldNotes??=[]
  if(index!==undefined){
    if(!Number.isInteger(index)||!notes[index])return false
    Object.assign(notes[index],{kind,text:text.trim()})
  }else{
    if(notes.length>=noteLimit)return false
    notes.push({kind,text:text.trim(),p:(g.marker||g.p).slice()})
  }
  return true
}
export function recallNote(g,index,remove=false){
  if(!Number.isInteger(index)||!g.fieldNotes?.[index])return false
  if(remove)g.fieldNotes.splice(index,1)
  else{g.marker=g.fieldNotes[index].p.slice();g.route=null}
  return true
}
function receiver(g){
  if(g.mode!=='survival')return ''
  const {slot,title,skill,tip,live,available}=station(g)
  const day=celestial(g.seedInt,g.clock,g.p[1])
  const signal=available?button('listen','Listen · '+skills[skill],'radio','primary'):
    '<span class="note">'+(g.skill(skill)>=10?'Skill mastered':'Already heard')+'</span>'
  const report=live?'<div class="split"><h3>'+title+'</h3>'+signal+'</div>'+
    '<p>'+tip+'</p><small>Next programme at '+clockText((slot+1)*360)+'</small>'+
    '<div class="outlook">'+outlook(g).map(({time,sky,degrees,speed})=>
      '<div><small>'+clockText(time)+'</small><b>'+sky+' · '+degrees+'°C</b>'+speed+' km/h</div>').join('')+'</div>'+
    '<p>Sunrise '+clockText(day.sunrise)+' · Sunset '+clockText(day.sunset)+'</p>':
    '<p>Carry a handheld radio to hear the local forecast and skill programmes.</p>'
  return '<section class="airwaves"><small>Local radio / '+esc(g.town)+'</small>'+report+
    '<p>'+utilityReport(g)+'</p><small>'+journeyName(g.rules)+' · '+rulesSummary(g.rules)+'</small></section>'
}
// Drafts belong to the active survivor, outside snapshots and the replaceable journal DOM.
// Keep the mark itself so removing an earlier row cannot redirect an update.
const drafts=new WeakMap()
export function bindFieldNotes(g,host){
  const marks=host.querySelector('.savedMarks')
  marks.onkeydown=e=>{
    if(e.repeat&&(e.key==='Enter'||e.key===' '))e.preventDefault()
  }
  marks.onclick=e=>{
    if(e.detail>1)e.stopPropagation()
  }
  const text=host.querySelector('#noteText'),kind=host.querySelector('#noteKind')
  if(!text)return
  const sync=()=>{
    const busy=drafts.has(g)
    host.querySelector('[data-do="cancelEdit"]').hidden=!busy
    for(const edit of marks.querySelectorAll('[data-do^="editNote:"]'))edit.disabled=busy
  }
  text.oninput=kind.oninput=()=>{
    const note=drafts.get(g)?.note
    if(note||text.value||kind.value!=='Camp')drafts.set(g,{note,kind:kind.value,text:text.value})
    else drafts.delete(g)
    sync()
  }
  sync()
}

export function fieldAction(app,cmd,index){
  const g=app.game,note=g.fieldNotes?.[index],draft=drafts.get(g)
  const pending=app.selected
  if(cmd==='writeNote'){
    const target=draft?.note?(g.fieldNotes||[]).indexOf(draft.note):undefined
    if(!draft||!writeNote(g,draft.kind,draft.text,target))return false
    drafts.delete(g)
    app.selected=null
    return true
  }
  app.selected=null
  if(cmd==='listen')return listen(g)
  if(cmd==='recallNote')return recallNote(g,index)
  if(cmd==='removeNote'&&note&&note!==draft?.note){
    if(pending!==note)app.selected=note
  }else if(cmd==='deleteNote'&&note&&note===pending&&note!==draft?.note){
    return recallNote(g,index,true)
  }else if(cmd==='editNote'&&note&&!draft){
    drafts.set(g,{note,kind:note.kind,text:note.text})
  }else if(cmd==='cancelEdit')drafts.delete(g)
  return false
}

export function fieldLog(g,pending){
  const notes=g.fieldNotes||[],draft=drafts.get(g),edit=draft?.note,at=edit?.p||g.marker||g.p
  const options=Object.keys(noteColours).map(key=>'<option'+(draft?.kind===key?' selected':'')+'>'+key+'</option>').join('')
  const form=edit||notes.length<noteLimit?
    '<div class="row"><select id="noteKind" aria-label="Mark type">'+options+'</select>'+
    '<input id="noteText" aria-label="Field note" type="text" maxlength="60" placeholder="What did you find?" value="'+esc(draft?.text)+'">'+
    button('writeNote',edit?'Update':'Save','check','primary')+button('cancelEdit','Cancel','x')+'</div>':
    '<p>All 48 marks are in use. Remove a mark to make space.</p>'
  const rows=notes.map((note,i)=>{
    const {p,kind,text}=note
    // Reserve both columns so Keep stays under the pointer even when the controls wrap.
    const remove='<span style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;width:242px">'+
      (pending===note?button('removeNote:'+i,'Keep note','','primary')+button('deleteNote:'+i,'Delete note','','danger'):
        button('removeNote:'+i,'Remove'))+'</span>'
    return '<article><small style="color:'+noteColours[kind]+'">'+kind+' · '+readableDistance(dist(p,g.p))+'</small><p>'+esc(text)+'</p><div class="tools">'+
      button('recallNote:'+i,'Map','map')+button('editNote:'+i,'Edit','book')+(note===edit?'':remove)+'</div></article>'
  }).reverse().join('')
  return '<div class="fieldLog"><section><h3>Field notes</h3><p class="note">'+
    (edit?'Editing mark':g.marker?'At the map waypoint':'At your position')+' · '+at.map(Math.round).join(', ')+
    '</p>'+form+'<div class="savedMarks">'+(rows||'<p class="note">Select a spot on the map to mark it. Clear the waypoint to mark your current position.</p>')+
    '</div>'+button('map','Local map','map')+'</section>'+receiver(g)+'</div>'
}
