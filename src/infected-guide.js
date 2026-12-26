import {esc,icon,button} from './icons.js'
import {keyText} from './control-labels.js'
import {items} from './items.js'
import {stamp} from './inventory-art.js'
import {targetCount} from './shopping.js'
import {outfits,occupationRoster,rewards} from './professions.js'
import {heavyInfected} from './infected-identity.js'
import {uniformPlate} from './infected-plate.js'
import {jobCount,sightingRange} from './infected-notes.js'
import {presets} from './wardrobe/catalogue.js'
import {costumeFor} from './wardrobe/costume-loot.js'
import {validPrint} from './photo-stamp.js'

const {weights,groups}=occupationRoster
const rare=Object.values(outfits).filter(job=>job.rare)
const sectors=groups.map(({name,outfits})=>({key:outfits[0].id.slice(0,3),name,outfits}))
const needing=(g,id)=>targetCount(g,'item',id)>(g.bag[id]||0)
const count=(g,rows)=>rows.filter(row=>g.occupationBook?.[row.id]).length

// A keep-on-hand goal is cheap to consult in the HUD. Only public pocket
// odds are shown, even if a different item was drawn for this person.
export function occupationLabel(g,{job,range,preset,gear},lens){
  const row=outfits[job],costume=costumeFor(preset)
  const goal=row.loot.find(id=>needing(g,id))
  const lead=goal?'On list · '+items[goal].name+' '+weights[row.loot.indexOf(goal)]+'%':''
  const detail=heavyInfected(preset)?'Heavy armour · one fifth damage':costume?'Costume · '+costume.name:
    row.rare?'Bonus · '+row.rare.name:[lead||presets[preset-1]?.name||'Infected',gear&&items[gear].name].filter(Boolean).join(' · ')
  return (g.occupationBook?.[job]?'✓ ':'')+(row.rare?'Rare · ':'')+esc(row.role)+' · '+range+' m &nbsp; / &nbsp; '+lens+
    '<small class="glassBrowse">'+esc(detail)+'</small>'
}

function current(g,selected){
  const latest=Object.keys(g.occupationBook??{}).reverse().slice(0,10).map(id=>outfits[id])
  const pages=[{key:'rare',name:'Rare specialists',outfits:rare},...sectors]
  if(latest.length)pages.unshift({key:'recent',name:'Latest sightings',outfits:latest})
  const [key,id]=String(selected??'').split('.')
  const page=pages.find(s=>s.key===key)??pages[0]
  const focus=id??(page.key==='rare'?g.occupationRewards?.at(-1):null)
  const job=page.outfits.find(row=>row.id===focus)??page.outfits[0]
  return {pages,page,job,entry:g.occupationBook?.[job.id]}
}

export function occupationLink(g,selected,id){
  if(!id)return false
  const {job,entry}=current(g,selected)
  return id==='binoculars'||job.loot.includes(id)||rewards[job.id]?.id===id||
    entry?.[3]===id||costumeFor(entry?.[2])?.id===id
}

function picker(g,pages,page,job){
  const options=pages.map(s=>{
    const total=s.key==='recent'?'':' · '+count(g,s.outfits)+' / '+s.outfits.length
    return '<option value="'+s.key+'"'+(s===page?' selected':'')+'>'+esc(s.name)+total+'</option>'
  })
  const rows=page.outfits.map(row=>{
    const seen=g.occupationBook?.[row.id]
    const bonus=rewards[row.id],recovered=g.occupationRewards?.includes(row.id)
    const art=bonus?stamp(bonus.id):'<small>'+row.id.slice(-2)+'</small>'
    return `<button type="button" data-do="select:${page.key}.${row.id}" aria-pressed="${job===row}"
      aria-label="${esc(row.role)} · ${seen?'Recorded':'Unseen'}${recovered?' · Bonus recovered':''}">
      ${art}<span>${esc(row.role)}</span>${seen?icon('check',17):''}${recovered?icon('star',17):''}</button>`
  })
  const choices=page.outfits.map(row=>'<option value="'+page.key+'.'+row.id+'"'+(row===job?' selected':'')+'>'+
    (g.occupationBook?.[row.id]?'✓ ':'')+(g.occupationRewards?.includes(row.id)?'★ ':'')+esc(row.role)+'</option>')
  return `<nav class="jobIndex" aria-label="Infected occupations">
    <select id="occupationSection" aria-label="Browse occupations">${options.join('')}</select>
    <select id="occupationSubject" aria-label="Occupation">${choices.join('')}</select>
    <div>${rows.join('')}</div></nav>`
}

function item(g,id,label,note='',recovered=false){
  const state=g.bag[id]?'In pack':needing(g,id)?'On list':''
  const name=(recovered?'★ ':'')+items[id].name
  const info=[items[id].name,label,state,recovered&&'Recovered',note].filter(Boolean).join(' · ')
  return `<button type="button" class="jobItem" data-do="findGoods:${id}" aria-label="Find ${esc(info)}">
    ${stamp(id)}<span><b>${esc(name)}</b>${note?'<small>'+esc(note)+'</small>':''}</span>
    <strong>${label}${state?'<small>'+state+'</small>':''}</strong></button>`
}

function record(g,job,entry){
  if(!entry)return '<p class="jobSeen">No sighting yet</p>'
  const [day,range,preset,gear]=entry
  const kit=costumeFor(preset)
  const worn=presets[preset-1]?.name
  const print=g.prints?.findLast(e=>e?.subject===job.id&&validPrint(e.jpeg))
  const photo=print?`<button type="button" data-do="group:Album" aria-label="See ${esc(job.role)} in album"><img src="${print.jpeg}" alt=""></button>`:''
  return `<div class="jobSeen">${photo}<p>Last seen · Day ${day} · ${range} m
    ${worn?'<b>Clothing set · '+esc(worn)+(heavyInfected(preset)?' · Heavy armour':'')+'</b>':''}</p></div>`+
    (gear?item(g,gear,'Worn'):'')+(kit?item(g,kit.id,'Costume'):'')
}

export function occupationGuide(app,g){
  const {pages,page,job,entry}=current(g,app.selected)
  const sector=groups.find(s=>s.outfits.includes(job))
  const total=Object.keys(g.occupationBook??{}).length
  const bonus=rewards[job.id]
  const recovery=app.online?'':' · '+(g.occupationRewards?.length||0)+' / '+rare.length+' recovered'
  const controls=g.bag.binoculars||g.bag.keeper?'<b>'+keyText('glasses')+' · Field glasses</b>':
    button('findGoods:binoculars','Find field glasses','compass')
  return `<section class="jobBook" aria-label="Infected field guide">
    <div class="jobScore"><strong>${total} / ${jobCount} recorded</strong>
      <progress max="${jobCount}" value="${total}" aria-label="Occupations recorded"></progress>
      ${total?'<button type="button" data-do="select:recent" aria-pressed="'+(page.key==='recent')+'">Latest sightings</button>':''}
      <button type="button" data-do="select:rare" aria-pressed="${page.key==='rare'}">Rare · ${count(g,rare)} / ${rare.length} seen${recovery}</button></div>
    ${picker(g,pages,page,job)}
    <article class="jobCard" aria-live="polite">
      <div class="jobSketch">${uniformPlate(job.id)}<div><small>${job.rare?'Rare · ':''}${esc(sector.name)}</small>
        <h3>${esc(job.role)}</h3><p>Typical kit · ${esc(job.clothing)}.</p><b>${esc(sector.near)}</b></div></div>
      ${record(g,job,entry)}
      ${bonus?item(g,bonus.id,'Bonus',bonus.note,g.occupationRewards?.includes(job.id)):''}
      <p>One pocket item per person. Clothing and equipment are separate.</p>
      <div class="jobOdds">${job.loot.map((id,i)=>item(g,id,weights[i]+'%')).join('')}</div>
      ${bonus?'<p>One in '+occupationRoster.rareEvery.toLocaleString('en')+' infected is a rare specialist. '+
        (app.online?'Recovery stamps are available in solo runs.':'Take the bonus from their belongings to earn a ★ recovery stamp.')+'</p>':''}
    </article>
    <div class="jobHelp">${controls}<span>Centre a face or chest and press <b>${keyText('mark')}</b> to record it.
      Zoom in within ${sightingRange} m. Darkness and bad weather shorten the range.
      ${g.bag.camera?'<b>'+keyText('photo')+'</b> → Keep print adds a photo. ':''}
      ${app.online?'Sightings last for this visit.':''}</span></div>
  </section>`
}
