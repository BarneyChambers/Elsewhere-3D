import {utilityCutoff,floorPower,floorHours} from './household.js'

export const unitName=z=>(z.role==='apartment'?'Flat ':'Studio ')+z.letter

// The shop above and the home below can share a service riser without
// sharing a light switch. Keep only changed rooms in the save.
export const mains=g=>g.clock<utilityCutoff(g,'power')
export const poweredFloor=(g,id)=>mains(g)||floorPower(g,id)>g.clock
const powerHint=(g,name)=>name+(g.bag?.powerStation?' · Connect battery station':' · No power')
function liveLabel(g,f,text){
  return mains(g)?text:text+' · '+floorHours(g,f.room)+' h left'
}
export const burning=(g,id)=>(g.hearths?.[id]||0)>g.clock
export const canCook=(g,f)=>f.hearth?burning(g,f.room):poweredFloor(g,f.room)
export function stoveLabel(g,f){
  if(f.hearth)return burning(g,f.room)?f.name:'Add timber to hearth'
  return canCook(g,f)?liveLabel(g,f,f.name):powerHint(g,f.oven?'Deck oven':'Hob')
}
export const switchedOff=(g,room)=>!!room?.zones&&(!poweredFloor(g,room.id)||!!g.unlit?.[room.id])
export function switchLabel(g,f){
  if(!poweredFloor(g,f.room))return powerHint(g,'Lights')
  return liveLabel(g,f,g.unlit?.[f.circuit||f.room]?'Turn lights on':'Turn lights off')
}

// Use the actual doorway and side returns. The bathroom in a studio
// belongs to the same tenant while the landing belongs to the house.
export function unitAt(room,p){
  if(!room?.units)return
  for(const unit of room.units){
    const x=p[0]-unit.p[0],z=p[1]-unit.p[1],u=unit.u
    if(Math.abs(x*u[0]+z*u[1])<=unit.w/2&&Math.abs(z*u[0]-x*u[1])<=unit.d/2)return unit
  }
}

export function circuitMask(g,room){
  let mask=0
  if(room.units&&g.unlit)for(const u of room.units)if(g.unlit[u.unit])mask|=u.bit
  return mask
}

export function flipSwitch(g,f){
  if(g.room?.id!==f.room)return
  if(!poweredFloor(g,f.room)){
    g.message(g.bag.powerStation?'Connect the battery station from the backpack':'No power · Use the torch')
    return
  }
  const off=g.unlit??={}
  const key=f.circuit||f.room
  if(off[key])delete off[key]
  else off[key]=true
  g.sound('light')
}

export function cookInside(g,f){
  if(!g.canUseService(f))return
  if(canCook(g,f)){
    g.onPanel('craft',f.oven?{group:'Cooking',inspectItem:'bread',recipeCount:1}:{group:'Cooking'})
    return
  }
  if(!f.hearth){
    g.message(g.bag.powerStation?'Connect the battery station from the backpack':'No power · Try a hearth or campfire')
    return
  }
  if(!g.bag.wood||!g.give('wood',-1)){g.message('Bring timber for the hearth');return}
  const fires=g.hearths??={}
  for(const id in fires)if(fires[id]<=g.clock)delete fires[id]
  fires[f.room]=g.clock+420
  g.sound('kindle')
  g.message('Hearth lit · 7 hours of heat')
}
