import {stockAt} from './underworld-train.js'
import {supportPoint} from './levels.js'
import {add,basis,dist2,heading,normal,unit,sub} from './geo.js'

const northwick={seed:'Halcyon',point:[0,0]}
const tunnel={...northwick,tunnel:true,destination:'Northwick U12 tunnel mouth'}
const visits={
  'metro-street':{...northwick,street:true,destination:'Northwick U12 entrance'},
  'metro-pavilion':{seed:'Halcyon',point:[-898.009,-158.004],street:true,destination:'Finchway station entrance'},
  'metro-lantern':{seed:'Halcyon',point:[893.753,831.404],street:true,destination:'Kingsby station entrance'},
  'metro-arcade':{seed:'Halcyon',point:[1810.385,-618.728],street:true,flip:true,destination:'Kingscombe station entrance'},
  'metro-lab':{seed:'Halcyon',point:[-464.12938,-101.31198],bore:11,side:-1,destination:'U12 tunnel near lab L-25'},
  'metro-bunker':{seed:'Halcyon',point:[-1070.29575,337.05647],bore:8,side:1,mode:'survival',destination:'U9 tunnel near bunker B-07'},
  'metro-outbreak':{...northwick,mode:'survival',destination:'Northwick U12 platform'},
  'metro-siege':{seed:'Halcyon',point:[-25.3297,2276.0085],mode:'survival',destination:'Stonview platform'},
  'metro-refuge':{...northwick,destination:'Northwick station dormitory'},
  'metro-modern':{seed:'Halcyon',point:[-898.009,-158.004],destination:'Finchway U12 platform'},
  'metro-tile':{seed:'Halcyon',point:[1810.385,-618.728],destination:'Kingscombe M2 platform'},
  'metro-hall':{...northwick,destination:'Northwick U12 ticket hall'},
  'metro-platform':{...northwick,destination:'Northwick U12 platform'},
  'metro-bore':tunnel,
  'metro-infested':{...tunnel,mode:'survival'},
  'metro-works':{seed:'Halcyon',point:[14563.335,-11679.512],destination:'M2 works train'},
  'metro-train':{seed:'Halcyon',point:[-2046.795,3339.508],destination:'Woodchine passenger train'},
  'metro-transfer':{seed:'Survey-5e84131d',point:[5278.354,303.413],destination:'Липинск U11 interchange'}
}

// The visit supplies only a destination. The regular New game screen owns
// the survivor, kit and rules. Allocate the fresh run nonce on Start game.
export function openMetroPicker(app,params,hash){
  if(hash||app.panelId||params.get('survivor')!=='choose')return false
  return chooseMetro(app,params.get('visit'))
}

export function chooseMetro(app,visit){
  if(app.game||app.loading||app.online||app.panelId&&app.panelId!=='new'||!Object.hasOwn(visits,visit))return false
  const {seed,point,mode='explore'}=visits[visit]
  app.seed=seed;app.mode=mode;app.siege=false;app.point=point.slice()
  app.link={seed,point:app.point,visit}
  app.show('new')
  return true
}

// Unpinning, pasting a new map position (even at the same coordinates)
// or leaving setup must never carry the underground start into another run.
export function selectedMetro({link,point,seed,mode,panelId,game,online}){
  if(panelId!=='new'||game||online||!point||point!==link?.point||!Object.hasOwn(visits,link.visit))return
  const site=visits[link.visit]
  if(seed!==site.seed||mode!==(site.mode??'explore')||point[0]!==site.point[0]||point[1]!==site.point[1])return
  return {visit:link.visit,seed,point,mode,destination:site.destination}
}

// No arbitrary depth or teleport in a live game. Field visits start fresh
// offline runs. Only explicit combat scenarios start Survival.
export function metroVisit(key){
  if(!Object.hasOwn(visits,key))return
  return {...visits[key],point:visits[key].point.slice(),mode:visits[key].mode??'explore',visit:key,
    nonce:crypto.getRandomValues(new Uint32Array(1))[0]}
}
export function enterMetro(g,key){
  if(!Object.hasOwn(visits,key))return false
  if(g.mode!==(visits[key].mode??'explore')||g.benchmark)throw Error('Incorrect mode for station visit')
  const start=visits[key].point,sector=g.space.get(start)
  if(visits[key].bore!=null){
    // Start out on the public railway. The descent, guards and stores
    // use the exact same world as walking here from the surface.
    const {bore,side}=visits[key]
    const track=sector?.underground?.find(d=>d.id==='p0/0/0/underworld/'+bore+'/bore0'&&supportPoint(d,start)!=null)
    if(!track)throw Error('Service line unavailable')
    const {a,b}=track.structure,u=unit(sub(b,a))
    return settle(g,key,start.slice(),supportPoint(track,start),add(add(start,u,8),normal(u),side*4.6))
  }
  if(key==='metro-works'){
    const car=sector?.underground.find(d=>d.id.endsWith('/relief/floor0'))
    const track=sector?.underground.find(d=>d.id+'/relief/floor0'===car?.id&&d.holes?.length)
    if(!track)throw Error('Train unavailable')
    const {a,b}=track.structure
    const p=add(start,unit(sub(a,b)),14)
    return settle(g,key,p,car.structure.start-.3,start)
  }
  const s=sector?.metroStops?.find(s=>dist2(start,s.centre)<1)
  if(!s||visits[key].street&&!s.entry)throw Error('Metro station unavailable')
  const entry=s.entry?unit(sub(s.centre,s.entry)):s.u,q=basis(s.centre,entry)
  const deck=key==='metro-transfer'?s.platforms.at(-1):
    key==='metro-modern'?s.platforms.find(d=>d.line.ref==='U12')??s.platforms[0]:s.platforms[0]
  const axis=deck.u,side=deck.open[1]?1:-1
  let p=add(s.centre,axis,side*22),y=deck.y+.3,aim=s.centre
  if(visits[key].street){
    const at=basis(s.entry,entry)
    p=at(-.91,visits[key].flip?5.67:-3.67)
    p=g.space.safeSpot(p,.36,true,4)||s.entry
    y=g.space.height(p);aim=at(2.7,.95)
  }else if(key==='metro-hall'){
    p=q(-8,0);y=s.y+6.3
  }else if(key==='metro-modern'||key==='metro-tile'){
    const platform=basis(s.centre,axis)
    const vacant=-(stockAt(s,deck)?.side??-1)
    if(key==='metro-modern'){
      p=platform(16.9*side,3.75);aim=platform(3*side,4.18)
    }else{
      p=platform(17.3*side,3.8*vacant);aim=platform(0,8.8*vacant)
    }
  }else if(key==='metro-refuge'){
    p=q(17.48,-5.5);y=s.y+6.3;aim=q(31,-6.4)
  }else if(visits[key].tunnel){
    p=add(s.centre,axis,side*43);y=deck.y
    aim=add(s.centre,axis,side*65)
  }else if(visits[key].mode==='survival'){
    p=add(s.centre,axis,side*28);aim=add(s.centre,axis,side*8)
  }else if(key==='metro-train'){
    const car=stockAt(s,deck).cars[0]
    p=car.q(-4,0);aim=car.q(14,0)
  }
  return settle(g,key,p,y,aim)
}

function settle(g,key,p,y,aim){
  const floor=g.space.publicFloor(p,y)
  if(!visits[key].street&&(!floor||floor.kind!=='metro'||g.space.solid(p,floor.y,.33)))
    throw Error('Metro visit obstructed · '+key)
  g.p=p;g.y=floor?.y??y;g.room=null;g.walkView=false
  g.camYaw=g.yaw=g.skyYaw=heading(sub(aim,p));g.pitch=.057
  g.torch=!visits[key].street
  if(g.mode==='survival'){
    // Preserve the normal four metre safety radius. Waiting for the first
    // tick would suppress all occupants in the initial camera's sightline.
    g.horde.seedArea()
    g.horde.count=g.enemies.length
  }
  g.updateContext()
  return true
}
