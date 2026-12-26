import {esc} from '../../src/icons.js'
import {stamp} from '../../src/inventory-art.js'
import {items} from '../../src/items.js'
import {outfits} from '../../src/professions.js'
import {presets} from '../../src/wardrobe/catalogue.js'
import {trades} from '../../src/trade-goods.js'

const methods={search:'Search',buy:'Buy',infected:'Infected',make:'Craft',fill:'Fill',gather:'Gather',pack:'Pack'}
const parts={costume:'Complete costume',pocket:'Pocket or reward',worn:'Worn piece'}
const stations={heat:'Cook over heat',workbench:'At a workbench',hand:'By hand'}
const wardrobe=new Map(presets.map(p=>[p.id,p.name]))
export const routes=(report,id)=>[report.paths[id],...(report.alternatives[id]??[])]
export const filters=Object.entries(methods).map(([id,name])=>[name,'route/'+id])
const words=v=>v?.replace(/[-_]/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2')
const local=r=>[r.venue||r.business||r.place,r.issue||r.workwear].filter(Boolean).map(words).join(' · ')
export function searchTerms(r){
  return [r.kind,r.name,r.seed,local(r),r.container,r.station,r.actor,r.outfit,
    outfits[r.outfit]?.role,wardrobe.get(r.preset),...Object.keys(r.cost??{}).map(id=>items[id].name)].join(' ')
}
function address(r){
  const p=r.position?.map(v=>v.toFixed(2)).join(', ')
  return `<div class="location"><b>${esc(r.seed)}</b><code>Sector ${esc(r.sector)}${p?' · '+p+' m':''}</code>
    ${r.container?'<code>'+esc(r.container)+'</code>':''}</div>`
}
function describe(r){
  if(r.kind==='infected'){
    const c=r.context,context=[words(c.environment),c.climate,c.coast&&'coast',c.rural&&'rural',
      c.degrees!=null&&c.degrees+' °C'].filter(Boolean)
    return `<h3>${esc(wardrobe.get(r.preset))} · ${esc(parts[r.part])}</h3>
      <p>${esc(outfits[r.outfit]?.role)} · ${esc(r.outfit)} · Outfit ${r.preset}</p>
      <div class="location"><b>Simulated encounter · Day 1</b>
        <code>${esc(r.seed)} / ${esc(r.actor)}</code>${esc(context.join(' · '))}</div>`
  }
  if(r.kind==='make'){
    const station=r.sewing?'Sewing table or workbench':stations[r.station]
    const book=r.lesson?'Read the field manual for '+trades[r.lesson][0]+' first.':''
    return `<h3>${station}</h3><p>${esc(book)}</p><code>${esc(r.key)}</code>`
  }
  if(r.kind==='pack')return '<h3>Pack the campfire once it is cold</h3><p>Place the ring outdoors and add one timber to light it again.</p>'
  if(r.kind==='fill'&&r.station==='vehicle')return '<h3>Fill a reserve tin beside a parked vehicle</h3><p>Open storage on foot. Use one scrap and draw one litre, leaving at least 0.5 L in the donor tank.</p>'
  if(r.kind==='fill')return r.station==='shore'?'<h3>Fill a bottle at the water’s edge</h3>':
    '<h3>Fill a jar in Journal → Trades</h3><p>Get both empty bottles back.</p>'
  if(r.kind==='gather')return '<h3>Gather on open ground</h3><p>One material per square per day. Simulated with the measured yield.</p>'+address(r)
  const sale=r.kind==='buy'?'Day '+r.day+' · '+r.inStock+' in stock':'First search'
  return `<h3>${esc(r.name)}</h3><p>${esc([sale,local(r),r.depth&&r.depth+' m deep'].filter(Boolean).join(' · '))}</p>${address(r)}`
}
function card(r){
  const links=Object.entries(r.cost??{}).map(([id,n])=>
    `<button data-trace="${esc(id)}">${stamp(id)}<span>${esc(items[id].name)}</span>× ${n} <b>→</b></button>`)
  return `<article class="trace"><small>${methods[r.kind]} · ${r.n} ${r.n===1?'unit':'units'}</small>
    ${describe(r)}${links.length?'<div class="inputs">'+links.join('')+'</div>':''}</article>`
}
export function traceView(report,id){
  const rows=routes(report,id)
  return `<small>Base game · ${rows.length} ${rows.length===1?'example':'examples'}</small>
    <div class="traceTitle">${stamp(id)}<h2>${esc(items[id].name)}</h2></div>
    ${rows[0].equipFirst?'<p class="heavy">Equip this straight from the source. Its own capacity carries the extra weight.</p>':''}
    ${rows.map(card).join('')}`
}
export function sampleNotes({world,simulation,total}){
  return `<section class="coverage"><small>How to read these checks</small>
    <p>${total.toLocaleString('en')} items across ${world.seeds} seeds. The survey included ${world.containers.toLocaleString('en')} containers and sought out rare cases. Each address is one example.</p>
    <p>Controlled runs checked ${simulation.presets} outfits and ${simulation.recipes} recipes. Follow ingredients to their own sources. A chain can span several seeds.</p>
    <p>These examples stay fixed while you edit the odds.</p></section>`
}
