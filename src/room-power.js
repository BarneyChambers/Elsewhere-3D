import {utilityCutoff} from './household.js'

// The shop above and the home below can share a service riser without
// sharing a light switch. Keep only changed rooms in the save.
export const mains=g=>g.clock<utilityCutoff(g,'power')
export const burning=(g,id)=>(g.hearths?.[id]||0)>g.clock
export const canCook=(g,f)=>f.hearth?burning(g,f.room):mains(g)
export const stoveLabel=(g,f)=>canCook(g,f)?f.name:f.hearth?'Add timber to hearth':'Hob · No power'
export const switchedOff=(g,room)=>!!room?.zones&&(!mains(g)||!!g.unlit?.[room.id])
export const switchLabel=(g,f)=>!mains(g)?'Lights · No power':g.unlit?.[f.room]?'Turn lights on':'Turn lights off'

export function flipSwitch(g,f){
  if(g.room?.id!==f.room)return
  if(!mains(g)){g.message('No power · Use the torch');return}
  const off=g.unlit??={}
  if(off[f.room])delete off[f.room]
  else off[f.room]=true
  g.sound('light')
}

export function cookInside(g,f){
  if(!g.canUseService(f))return
  if(canCook(g,f)){
    g.onPanel('craft',{group:'Cooking'})
    return
  }
  if(!f.hearth){g.message('No power · Try a hearth or campfire');return}
  if(!g.bag.wood||!g.give('wood',-1)){g.message('Bring timber for the hearth');return}
  const fires=g.hearths??={}
  for(const id in fires)if(fires[id]<=g.clock)delete fires[id]
  fires[f.room]=g.clock+420
  g.sound('kindle')
  g.message('Hearth lit · 7 hours of heat')
}
