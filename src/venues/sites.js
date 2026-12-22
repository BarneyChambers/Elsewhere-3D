import {hash} from '../geo.js'
import {rectangle} from './structure.js'
import {worship,worshipModel} from './worship.js'

export const venues=[...worship]

// A section is added only to an ordinary mapped building. Special sites
// have their own doors, roof access, bridge decks or stacked walkways.
export function venueSite(f,plan){
  const type=f.tags.building
  if(!['church','mosque','temple'].includes(type))return
  if(f.abbey||f.ghost||f.isle||f.port||f.hydro||f.polder||f.campus||f.wing||f.split||f.propertyId||f.airportId)return
  const frame=rectangle(f)
  if(!frame)return
  const model=worshipModel(f.tags,frame,hash(f.id+'/venues'))
  if(!model)return
  // The ordinary slope remains the supporting deck. The structure
  // supplies its own obstructions in place of the generic roof ornament.
  plan.main=plan.accent=plan.utility=undefined
  plan.colour=model.roof
  return {...frame,rise:plan.rise,model}
}
