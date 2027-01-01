import {esc} from './icons.js'
import {items} from './items.js'
import {areas,carePlan} from './care.js'
import {stamp} from './inventory-art.js'

const labels={health:'Health',pain:'Pain',bleed:'Bleeding',infection:'Infection',illness:'Illness',energy:'Energy',
  warmth:'Warmth',mood:'Mood',stress:'Stress',strain:'Strain'}
const points=n=>n>0&&n<1?'<1':String(Math.round(n))
function changes(state,delta){
  return Object.entries(delta).map(([key,difference])=>{
    const label=areas[key]?.[0]??labels[key]
    const before=state[key],after=before+difference
    const show=areas[key]?Math.ceil:points
    const amount=show(before)+' → '+show(after)
    return label+' '+(show(before)===show(after)?(difference>0?'up':'down')+' by <1':amount)
  })
}
export function carePreview(g,it,area){
  const preview=carePlan(g,it,area)
  if(!preview?.useful)return ''
  return [...changes(g.wellbeing,preview.condition),...changes(g,preview.stats)].join(' · ')
}

export function packCare(g,it){
  const text=carePreview(g,it)
  const subject=it.site?areas[it.site][0]+' uninjured':'No change'
  return '<p class="carePreview"><b>'+(text?'If used now':'Keep for later')+'</b> · '+esc(text||subject)+'</p>'
}

// Preview each option against this specific area. Explicit actions carry
// the exact item ID so a stale row can never spend a different dressing.
export function dressingOptions(g,area,selected){
  const rows=[]
  for(const [id,n] of Object.entries(g.bag)){
    const it=items[id]
    if(n<1||id===selected||it?.group!=='Care'||!it.injury||it.site&&it.site!==area)continue
    const forecast=carePreview(g,it,area)
    if(!forecast)continue
    const description=esc((g.heldItem===id?'Apply · ':'Take in hands · ')+it.name+' × '+n)
    rows.push('<button type="button" class="chooseSupply" data-do="personal:dress/'+area+'/'+id+'">'+
      stamp(id,it.icon)+'<span><strong>'+description+'</strong> <span class="srOnly">for '+areas[area][0]+'</span>'+
      '<small>'+esc(forecast)+'</small></span></button>')
  }
  if(!rows.length)return ''
  const title=selected?'Compare '+rows.length+' other '+(rows.length===1?'supply':'supplies'):'Review reserve supply'
  return '<details class="dressingOptions"><summary>'+title+
    '<span class="srOnly"> for '+areas[area][0]+'</span></summary><div>'+rows.join('')+'</div></details>'
}
