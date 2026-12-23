import {esc} from '../icons.js'
import {shoppingPlan} from '../shopping.js'
import {compareChances} from './search-chances.js'
import {workplaces} from './sources.js'

export function percent(p){
  if(p<=1e-12)return '0%'
  if(p>=1-1e-12)return '100%'
  if(p<.001)return '<0.1%'
  if(p>.999)return '>99.9%'
  return Math.round(p*1000)/10+'%'
}

function rate(n){
  return `<td><b>${esc(percent(n))}</b><i aria-hidden="true" style="--rate:${Math.round(n*1000)/10}%"></i></td>`
}

function label(row){
  if(row.type!=='Clothing')return row.type
  return workplaces[row.key]||row.type
}

function table(rows){
  const body=rows.map(row=>`<tr>
    <th scope="row">${esc(row.name)}<small>${esc(label(row))}</small></th>${rate(row.one)}${rate(row.three)}
    </tr>`)
  return `<table><thead><tr><th scope="col">Source</th><th scope="col">Once</th><th scope="col">3 times</th></tr></thead>
    <tbody>${body.join('')}</tbody></table>`
}

function comparison(rows,type,skill){
  const filtered=rows.filter(row=>(!type||row.type===type)&&row.three>1e-12)
  if(!filtered.length)return '<p>Three searches cannot supply that many. Try a smaller quantity.</p>'
  const notes=[]
  if(filtered.some(row=>row.type!=='Clothing')){
    notes.push('Forage level '+skill+'.')
    if(filtered.some(row=>row.table?.extra))notes.push('Includes packed bundles.')
    if(filtered.some(row=>row.profile))notes.push('Includes the chance of an extra draw at each fitting.')
    notes.push('Separate deliveries and personal effects can add more.')
  }
  if(filtered.some(row=>row.type==='Clothing')){
    notes.push('Clothing includes the chance of finding a clean set at an eligible site. Forage skill has no effect on the set.')
  }
  const more=filtered.slice(5)
  return table(filtered.slice(0,5))+(more.length?
    `<details><summary>Compare ${more.length} more</summary>${table(more)}</details>`:'')+
    `<p>${notes.join(' ')}</p>`
}

// Only public tables. A vehicle may also be carrying a consignment, or a
// shop may have an issued tool. Neither changes the underlying assortment.
export function chancePanel(g,id){
  const skill=g.skill('forage')
  const left=g.shopping?.length?shoppingPlan(g).need.get(id)?.left:0
  const target=left>0&&left<=99?left:1
  const rows=compareChances(id,skill,target)
  if(!rows.length)return ''
  const types=[...new Set(rows.map(row=>row.type))].sort()
  const filter=types.length<2?'':`<select data-stock-type aria-label="Compare sources">
    <option value="">All types</option>${types.map(type=>`<option>${type}</option>`).join('')}</select>`
  const goals=[...new Set([1,2,3,4,5,6,10,target])].sort((a,b)=>a-b).map(n=>
    `<option value="${n}"${n===target?' selected':''}>${n}${n===left?' · list':''}</option>`)
  return `<details class="searchChances"><summary>Search chances · ${rows.length} ${rows.length===1?'source':'sources'}</summary>
    <p>Compare one fresh search with three at different places of the same type. Best chance in three searches comes first.</p>
    <div class="chanceSettings"><label>At least <select data-stock-count aria-label="Quantity to find">${goals.join('')}</select></label>${filter}</div>
    <div class="chanceRows" aria-live="polite">${comparison(rows,'',skill)}</div></details>`
}

export function setUpChances(article,g,id){
  const need=article.querySelector('[data-stock-count]')
  if(!need)return
  const type=article.querySelector('[data-stock-type]'),list=article.querySelector('.chanceRows')
  const refresh=()=>{
    const skill=g.skill('forage')
    list.innerHTML=comparison(compareChances(id,skill,Number(need.value)),type?.value,skill)
  }
  need.onchange=refresh
  if(type)type.onchange=refresh
}
