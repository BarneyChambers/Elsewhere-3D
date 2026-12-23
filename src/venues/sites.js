import {shops,shopModel} from './high-street.js'
import {waystations} from './waystations.js'
import {transport,transportModel} from './transport.js'
import {fieldStation,fieldStore,stations} from './field-stations.js'
import {homeModel,homes} from './homes.js'
import {serviceModel,services} from './services.js'
import {mall} from './mall.js'
import {bunker} from './bunker.js'
import {farms,farmModel} from './farms.js'
import {industry,factoryModel} from './industry.js'
import {sports} from './sport.js'
import {tenant,serviceTenant} from '../companies.js'
import {community} from './community.js'
import {leaseModel} from './leases.js'
import {hash} from '../geo.js'
import {cityAt} from '../regions.js'
import {mosqueModel} from './arabian-mosques.js'
import {rectangle} from './structure.js'
import {worship,worshipModel} from './worship.js'
import {education,educationModel} from './education.js'

export const venues=[...worship,...education,...community,...sports,...industry,...farms,bunker,mall,...services,...homes,...stations,...transport,...waystations,...shops]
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
export function venueSite(f,plan,role,company,regional,vacant=false,world){
  const type=f.tags.building
  const facility=publicSites.has(type)
  const works=type==='industrial'||type==='warehouse'
  const rural=type==='barn'||type==='farm'
  const residential=type==='detached'
  const shed=type==='shed'
  const stop=f.highwayStop||f.airportId&&type==='warehouse'
  if(f.waystation){
    if(!f.id.endsWith('/buildings/'+f.waystation)||role||company!=null||f.tags['roof:shape'])return
  }else if(stop){
    if(f.tags['elsewhere:fabric']||f.terminalId||f.airportId&&f.tags.name)return
  }else if(shed){
    if(!/\/farm\d+\/(shed|store)$/.test(f.id)||f.tags.name||f.tags['roof:shape']||role||company!=null)return
  }else if(residential){
    if(role||company!=null||f.tags['elsewhere:fabric']||regional?.medina||regional?.chinese)return
  }else if(rural){
    if(!/\/farm\d+\/(house|barn)$/.test(f.id)||f.tags.name||f.tags['roof:shape']||role||company!=null)return
  }else if(works){
    if(company==null||f.tags['elsewhere:fabric']||f.tags['roof:shape']!=='flat')return
  }else if(!facility){
    if(type!=='retail'&&type!=='commercial')return
    if((!role&&!vacant)||company!=null||f.tags['elsewhere:fabric']||regional?.medina||regional?.chinese)return
  }
  if(f.abbey||f.ghost||f.isle||f.port||f.hydro||f.polder||f.campus||f.wing||f.split||f.propertyId||f.airportId&&!stop)return
  const frame=rectangle(f)
  if(!frame)return
  const code=hash(f.id+'/venues')
  if(!facility&&!works&&!role&&!stop&&!f.waystation){
    const t=f.tags
    if(t.name||t.shop||t.amenity||t.tourism||t.office||t.historic||t.aeroway||t.industrial)return
  }
  let model
  if(f.waystation)model=waystations.find(m=>m.id===f.waystation&&type===m.type&&
    Math.abs(frame.w-m.w)<.001&&Math.abs(frame.d-m.d)<.001)
  else if(stop)model=transportModel(f,frame)
  else if(shed){
    model=fieldStation(frame,code)
    // Multiple turbines, solar roofs and seed greenhouses can share a
    // yard. A second identical mill or instrument tower needs only storage.
    if(f.farmShed&&(model?.id==='weather-station'||model?.id==='sawmill')&&
       venueSite(f.farmShed,{})?.model.id===model.id)model=fieldStore(model)
  }
  else if(residential)model=homeModel(f.tags,frame,code)
  else if(rural)model=farmModel(type,frame,code)
  else if(works)model=factoryModel(f,frame,company)
  else if(!facility&&!role)model=leaseModel(frame,code)
  else if(facility&&type!=='school'&&type!=='hospital')model=worshipModel(f.tags,frame,code)
  else model=educationModel(type,frame,code,role)||!facility&&(serviceModel(role,frame)||shopModel(f.tags,role,frame,code))
  if(!model)return
  if(type==='mosque'){
    const city=regional?.city||cityAt(world,f.id,frame.p)
    if(city?.lang==='ar')model=mosqueModel(model,city,code)
  }
  // The ordinary slope remains the supporting deck. The structure
  // supplies its own obstructions in place of the generic roof ornament.
  plan.main=plan.accent=plan.utility=undefined
  if(!f.tags['roof:material'])plan.colour=model.roof
  return {...frame,rise:plan.rise,inset:plan.inset,model}
}

export function overviewVenue(f,plan,mapped,regional,seed,detail,world){
  const known=mapped||businessRole(f.tags)
  const retail=['commercial','retail'].includes(f.tags.building)
  const unassigned=retail&&!!detail&&!known&&!tenant(f,seed)
  const publicRole=unassigned?serviceTenant(f,seed)?.tags.amenity:undefined
  const role=known||publicRole
  const vacant=unassigned&&!publicRole
  const works=!role&&['industrial','warehouse'].includes(f.tags.building)
  const company=works?tenant(f,seed)?.index:undefined
  return venueSite(f,plan,role,company,regional,vacant,world)
}
