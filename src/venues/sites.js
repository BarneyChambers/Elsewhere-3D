import {hash} from '../geo.js'
import {rectangle} from './structure.js'
import {worship,worshipModel} from './worship.js'
import {education,educationModel} from './education.js'

export const venues=[...worship,...education]
const publicSites=new Set(['church','mosque','temple','school','hospital'])

// The atlas points are authoritative. An overview without business tags
// keeps the ordinary roof until a detailed survey is available.
export function businessRole(tags){
  return tags?.shop||tags?.amenity||tags?.tourism
}
export function tenantIndex(fs){
  const roles=new Map()
  for(const f of fs)if(f.kind==='point'&&f.id.endsWith('/business')){
    const role=businessRole(f.tags)
    if(role)roles.set(f.id.slice(0,-9),role)
  }
  return roles
}

// A section is added only to an ordinary mapped building. Special sites
// have their own doors, roof access, bridge decks or stacked walkways.
export function venueSite(f,plan,role,company,regional){
  const type=f.tags.building
  const facility=publicSites.has(type)
  if(!facility){
    if(type!=='retail'&&type!=='commercial')return
    if(!role||company!=null||f.tags['elsewhere:fabric']||regional?.medina||regional?.chinese)return
  }
  if(f.abbey||f.ghost||f.isle||f.port||f.hydro||f.polder||f.campus||f.wing||f.split||f.propertyId||f.airportId)return
  const frame=rectangle(f)
  if(!frame)return
  const code=hash(f.id+'/venues')
  const model=facility&&type!=='school'&&type!=='hospital'?worshipModel(f.tags,frame,code):
    educationModel(type,frame,code,role)
  if(!model)return
  // The ordinary slope remains the supporting deck. The structure
  // supplies its own obstructions in place of the generic roof ornament.
  plan.main=plan.accent=plan.utility=undefined
  if(!f.tags['roof:material'])plan.colour=model.roof
  return {...frame,rise:plan.rise,model}
}
