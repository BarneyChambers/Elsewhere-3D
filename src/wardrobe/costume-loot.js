import {garments,presets} from './catalogue.js'

// Each folded set has one stable inventory ID. A few pieces belong to
// multiple sets. Any one of those sets grants access to the shared piece.
export const costumes=presets.filter(p=>p.stagewear).map(({id,name,items})=>({
  id:'costume'+id,preset:id,name,pieces:items.filter(k=>garments[k].stagewear)
}))
const byPreset=new Map(costumes.map(c=>[c.preset,c]))
const sets=new Map()
for(const c of costumes)for(const id of c.pieces){
  if(!sets.has(id))sets.set(id,[])
  sets.get(id).push(c)
}
export const costumeFor=preset=>byPreset.get(preset)
export const hasPreset=(g,preset)=>!byPreset.has(preset)||g.bag?.[byPreset.get(preset).id]>0
function source(g,preset,id){
  const options=sets.get(id)
  return options?.find(c=>c.preset===preset&&g.bag?.[c.id])??options?.find(c=>g.bag?.[c.id])
}
export const hasPiece=(g,id)=>!garments[id].stagewear||!!source(g,null,id)
export const ownsOutfit=(g,state)=>hasPreset(g,state.preset)&&state.items.every(i=>hasPiece(g,i.id))

// Dropping, trading and stowing the last copy all run the same cleanup.
// Keep an ordinary outfit intact if only one of its accessories was on loan.
export function releaseCostume(g){
  const state=g.wardrobe
  if(!state)return
  if(!hasPreset(g,state.preset))delete g.wardrobe
  else if(!ownsOutfit(g,state))g.wardrobe={...state,items:state.items.filter(i=>hasPiece(g,i.id))}
}

export function costumeWorn(g,id){
  const state=g.wardrobe
  return state?.items.some(i=>source(g,state.preset,i.id)?.id===id)
}

// Match existing clothing care. Dirt, wetness and wear are shared per set
// even when the player switches to a different look then equips it again.
export function costumeCare(g,state){
  if(!state||!g.garments)return state
  let changed=false
  const items=state.items.map(item=>{
    if(!garments[item.id].stagewear)return item
    const row=g.garments[source(g,state.preset,item.id)?.id]
    if(!row)return item
    const {wet,dirt,wear}=row,condition=item.condition
    if(condition.wet===wet/100&&condition.dirty===dirt/100&&condition.worn===wear/100)return item
    changed=true
    return {...item,condition:{...condition,wet:wet/100,dirty:dirt/100,worn:wear/100}}
  })
  return changed?{...state,items}:state
}
