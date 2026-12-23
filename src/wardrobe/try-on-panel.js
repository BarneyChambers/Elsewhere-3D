import {esc} from '../icons.js'
import {items} from '../items.js'
import {packStamp} from '../inventory-art.js'
import {trackSet} from '../shopping-panel.js'
import {dyeKey} from './fabric-stack.js'

const focus={head:1.73,eyes:1.67,face:1.63,neck:1.47,back:1.24,sling:1.19,shirt:1.29,mid:1.26,
  legs:.6,feet:.13,socks:.19,body:1.2,armour:1.29,base:1.25,waist:.98,shoulders:1.42,knees:.53,shins:.34}
export function mirrorPose(id){
  const slot=items[id].slot
  return {yaw:slot==='back'?Math.PI-.38:.38,pitch:.05,zoom:1,height:focus[slot]??.98}
}

export function fittingButtons(mode,hasSet){
  const entries=[['item','Item','Inspect the item'],['single','Try on','Try on this piece']]
  if(hasSet)entries.push(['set','Full set','Preview a matching outfit'])
  entries.push(['now','Now','Show what you are wearing now'])
  return entries.map(([key,name,label])=>`<button type="button" data-look="${key}" aria-pressed="${mode===key}"
    title="${label}" aria-label="${label}">${name}</button>`).join('')
}

const list=keys=>keys.map(k=>esc(items[k].name)).join(', ')
const rows=[
  ['heat','Insulation','°'],['rain','Rain protection','%',100],['guard','Bite damage blocked','%',100],
  ['slots','Pockets',''],['limit','Weight limit',' kg'],['used','Pockets used',''],['load','Carried',' kg',1,2]
]
function figures({before,after}){
  const table=rows.map(([key,label,unit,scale=1,digits=1])=>{
    const round=n=>Number((n*scale).toFixed(digits))
    const left=round(before[key]),right=round(after[key])
    const tone=right===left?'':key==='load'||key==='used'?'changed':right>left?'gain':'loss'
    return `<tr><th scope="row">${label}</th><td>${left}${unit}</td><td class="${tone}">${right}${unit}</td></tr>`
  })
  return `<table aria-label="Compare worn equipment"><thead><tr><th scope="col">Outfit</th>
    <th scope="col">Now</th><th scope="col">Preview</th></tr></thead><tbody>${table.join('')}</tbody></table>`
}

export function comparison(g,plan,sets,selected){
  const {remove,stow,hidden,reason,ids}=plan
  const choice=!selected?'':sets.length===1?`<h3>${esc(selected.name)}</h3>`:
    `<label>Matching outfit<select data-fit-set>${sets.map((s,i)=>
      `<option value="${i}" ${selected===s?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label>`
  const pieces=!selected?'':`<div class="fitPieces">${ids.map(id=>{
    const original=g.fabrics?.[id],fitting=plan.look.fabrics[id]
    const changed=original&&fitting&&dyeKey(original)!==dyeKey(fitting)
    const status=selected.found?'Here':g.equip[items[id].slot]===id&&!changed?'Worn':g.bag[id]?'In pack':'Missing'
    const name=esc(items[id].name+' · '+status)
    return `<span title="${name}" role="img" aria-label="${name}">${packStamp(plan.look,id)}<b>${status}</b></span>`
  }).join('')}</div>`
  const track=selected?.preset?`<div class="fitTrack" role="status" tabindex="-1">${trackSet(g,selected.name)}</div>`:''
  const issues=[remove.length&&'Remove first · '+list(remove),stow.length&&'Moves to pack · '+list(stow),
    esc(reason),esc(hidden)].filter(Boolean)
  const equipped=items[ids[0]].costume
  const message=equipped?'Costumes change your appearance. Equipment still counts.':
    selected&&!selected.found?'Preview only. You can track the outfit on your shopping list.':'Your equipment stays as it is.'
  return `<section class="fitInfo">${choice}${pieces}${track}
    ${issues.map(line=>'<p class="fitWarning">'+line+'</p>').join('')}
    ${figures(plan)}<p>${message}</p></section>`
}
