import {stockAt} from './underworld-train.js'
import {add,basis,heading,unit,sub} from './geo.js'

const northwick={seed:'Halcyon',point:[0,0]}
const visits={
  'metro-street':northwick,
  'metro-outbreak':{...northwick,mode:'survival'},
  'metro-siege':{seed:'Halcyon',point:[-25.3297,2276.0085],mode:'survival'},
  'metro-refuge':northwick,
  'metro-modern':{seed:'Halcyon',point:[-898.009,-158.004]},
  'metro-tile':{seed:'Halcyon',point:[1810.385,-618.728]},
  'metro-hall':northwick,
  'metro-platform':northwick,
  'metro-bore':northwick,
  'metro-works':{seed:'Halcyon',point:[14563.335,-11679.512]},
  'metro-train':{seed:'Halcyon',point:[-2046.795,3339.508]},
  'metro-transfer':{seed:'Survey-5e84131d',point:[5278.354,303.413]}
}

// No arbitrary depth or teleport in a live game. Field visits start fresh
// offline runs. Only the two explicit combat scenarios start Survival.
export function metroVisit(key){
  if(!Object.hasOwn(visits,key))return
  return {...visits[key],point:visits[key].point.slice(),mode:visits[key].mode??'explore',visit:key,
    nonce:crypto.getRandomValues(new Uint32Array(1))[0]}
}
export function enterMetro(g,key){
  if(!Object.hasOwn(visits,key))return false
  if(g.mode!==(visits[key].mode??'explore')||g.benchmark)throw Error('Incorrect mode for station visit')
  const start=visits[key].point,sector=g.space.get(start)
  if(key==='metro-works'){
    const car=sector?.underground.find(d=>d.id.endsWith('/relief/floor0'))
    const track=sector?.underground.find(d=>d.id+'/relief/floor0'===car?.id&&d.holes?.length)
    if(!track)throw Error('Train unavailable')
    const {a,b}=track.structure
    const p=add(start,unit(sub(a,b)),14)
    return settle(g,key,p,car.structure.start-.3,start)
  }
  const s=sector?.metroStops?.[0]
  if(!s)throw Error('Metro station unavailable')
  const entry=unit(sub(s.centre,s.entry)),q=basis(s.centre,entry)
  const deck=key==='metro-transfer'?s.platforms.at(-1):
    key==='metro-modern'?s.platforms.find(d=>d.line.ref==='U12')??s.platforms[0]:s.platforms[0]
  const axis=deck.u,side=deck.open[1]?1:-1
  let p=add(s.centre,axis,side*22),y=deck.y+.3,aim=s.centre
  if(key==='metro-street'){
    p=add(s.entry,entry,-5)
    p=g.space.safeSpot(p,.36,true,4)||s.entry
    y=g.space.height(p);aim=s.entry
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
  }else if(visits[key].mode==='survival'){
    p=add(s.centre,axis,side*28);aim=add(s.centre,axis,side*8)
  }else if(key==='metro-train'){
    const car=stockAt(s,deck).cars[0]
    p=car.q(-4,0);aim=car.q(14,0)
  }else if(key==='metro-bore'){
    p=add(s.centre,axis,side*43);y=deck.y
    aim=add(s.centre,axis,side*65)
  }
  return settle(g,key,p,y,aim)
}

function settle(g,key,p,y,aim){
  const floor=g.space.publicFloor(p,y)
  if(key!=='metro-street'&&(!floor||floor.kind!=='metro'||g.space.solid(p,floor.y,.33)))
    throw Error('Metro visit obstructed · '+s.name)
  g.p=p;g.y=floor?.y??y;g.room=null;g.walkView=true
  g.camYaw=g.yaw=g.skyYaw=heading(sub(aim,p));g.pitch=.057
  g.torch=key!=='metro-street'
  if(g.mode==='survival'){
    // Preserve the normal four metre safety radius. Waiting for the first
    // tick would suppress all occupants in the initial camera's sightline.
    for(const d of g.space.sectors.values())g.horde.seedArea(d)
    g.horde.count=g.enemies.length
  }
  g.updateContext()
  return true
}
