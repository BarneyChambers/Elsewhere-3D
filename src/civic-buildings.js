import {farmBuilding,farmShed} from './farm-buildings.js'
import {parishChurch} from './shire-church.js'
import {centroid} from './geo.js'
import {blockShed} from './local-sheds.js'
import {ticketBuilding} from './venues/waystations.js'
import {cityAt} from './regions.js'
import {arabicCivic} from './arabian-civic.js'
import {chineseCivic} from './chinese-civic.js'
import {russianCivic} from './russian-civic.js'

const civicTypes=new Set(['school','hospital','temple','church','chapel','cathedral','mosque','synagogue'])

// The venue keeps its identity, contents, stairs and gameplay. Only the
// outer finish, front and roof drawing can be local to the settlement.
// Skip ordinary parcels before resolving a city or allocating a frame.
export function civicBuilding(world,f,regional,plan,venue){
  const t=f.tags,type=t.building
  if(type==='church'&&t['elsewhere:village']==='english')return parishChurch(world,f,plan)
  if(venue?.model.farm||venue?.model.field)return farmBuilding(world,f,regional,venue)
  if(!venue&&(type==='barn'||type==='shed')&&/\/farm\d+\/(barn|shed|store)$/.test(f.id))return farmShed(world,f,regional,plan)
  if(type==='shed')return blockShed(world,f,plan,venue)
  if(type==='train_station')return ticketBuilding(venue,regional?.city)
  if(!civicTypes.has(type))return
  if(f.abbey||f.ghost||f.port||f.campus||f.hydro||f.polder||f.isle||f.wing||f.split||f.airportId||
    f.propertyId||t['elsewhere:fabric']||regional?.quarter)return
  const city=regional?.city||cityAt(world,f.id,venue?.p||centroid(f.p))
  if(city?.lang==='ar')return arabicCivic(world,f,regional,plan,venue,city)
  if(city?.lang==='zh')return chineseCivic(world,f,regional,plan,venue,city)
  if(city?.lang==='ru')return russianCivic(world,f,regional,plan,venue,city)
}
