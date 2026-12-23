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
    wall.awning=farmAwning(tile,hall.model,wall)
    if(door)door.awning=wall.awning
  }
  hall.exterior.front(tile,f,hall,wall,name,door)
}

// The source venue still owns the household, room name, business, farm
// machinery and door leaf. Only the exterior sees a replacement roof draw.
// A regional roof can call model.draw with a decorated structure builder
// to retain the exact walking profiles and equipment reservations.
export function farmExterior(venue,exterior){
  const {finish,roof,notice}=exterior,{model}=venue
  return {...venue,finish,notice,front:farmWall,exterior,
    model:roof?{...model,draw:k=>roof(k,model)}:model}
}

export function farmBuilding(world,f,regional,venue){
  const city=regional?.city||cityAt(world,f.id,venue.p)
  const exterior=builders.get(city?.lang)?.(f,city,venue.model)
  if(exterior)return farmExterior(venue,exterior)
}
