import {chineseFarmShed} from './chinese-farm-sheds.js'
import {rectangle} from './venues/structure.js'
import {chineseFarm} from './chinese-farms.js'
import {russianFarm} from './russian-farms.js'
import {arabianFarm} from './arabian-farms.js'
import {cityAt} from './regions.js'
import {farmAwning} from './venues/farm-awning.js'

const builders=new Map([
  ['zh',chineseFarm],
  ['ru',russianFarm],
  ['ar',arabianFarm],
])

function farmWall(tile,f,hall,wall,name,door){
  if(wall.front){
    if(hall.language)(tile.roomLanguages??={})[f.id]=hall.language
    wall.awning=farmAwning(tile,hall.model,wall)
    if(door)door.awning=wall.awning
  }
  hall.exterior.front(tile,f,hall,wall,name,door)
}

// The source venue still owns the household, room name, business, farm
// machinery and door leaf. Only the exterior sees a replacement roof draw.
// A regional roof can call model.draw with a decorated structure builder
// to retain the exact walking profiles and equipment reservations.
export function farmExterior(venue,exterior,language){
  const {finish,roof,notice}=exterior,{model}=venue
  return {...venue,finish,notice,language,front:farmWall,exterior,
    model:roof?{...model,draw:k=>roof(k,model)}:model}
}

export function farmBuilding(world,f,regional,venue){
  const city=regional?.city||cityAt(world,f.id,venue.p)
  const exterior=builders.get(city?.lang)?.(f,city,venue.model)
  if(exterior)return farmExterior(venue,exterior,city.lang)
}

// Some mapped farm buildings have no trade, equipment or authored use.
// Their ordinary flat deck, furnishings and default door remain active.
export function farmShed(world,f,regional,plan){
  if(Object.keys(f.tags).length!==1||f.propertyId||f.wing||f.split||f.port||f.ghost||f.airportId||
    plan.rise||plan.main||plan.utility||plan.shell||plan.accent)return
  const frame=rectangle(f)
  if(!frame||frame.w<7||frame.d<5)return
  const city=regional?.city||cityAt(world,f.id,frame.p)
  if(city?.lang==='zh')return chineseFarmShed(f,frame,city)
}
