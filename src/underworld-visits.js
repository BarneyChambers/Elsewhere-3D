import {stockAt} from './underworld-train.js'
import {add,basis,heading,unit,sub} from './geo.js'

const northwick={seed:'Halcyon',point:[0,0]}
const visits={
  'metro-street':northwick,
  'metro-hall':northwick,
  'metro-platform':northwick,
  'metro-bore':northwick,
  'metro-train':{seed:'Halcyon',point:[-2046.795,3339.508]},
  'metro-transfer':{seed:'Survey-5e84131d',point:[5278.354,303.413]}
}

// No arbitrary depth or teleport in a live game. Field visits start fresh
// offline Explore runs. Derive every landing from the surveyed geometry.
export function metroVisit(key){
  if(!Object.hasOwn(visits,key))return
  return {...visits[key],point:visits[key].point.slice(),mode:'explore',visit:key,
    nonce:crypto.getRandomValues(new Uint32Array(1))[0]}
}
export function enterMetro(g,key){
  if(!Object.hasOwn(visits,key))return false
  if(g.mode!=='explore'||g.benchmark)throw Error('Expected an Explore visit')
  const s=g.space.get(visits[key].point)?.metroStops?.[0]
  if(!s)throw Error('Metro station unavailable')
  const entry=unit(sub(s.centre,s.entry)),q=basis(s.centre,entry)
  const deck=key==='metro-transfer'?s.platforms.at(-1):s.platforms[0]
  const axis=deck.u,side=deck.open[1]?1:-1
  let p=add(s.centre,axis,side*22),y=deck.y+.3,aim=s.centre
  if(key==='metro-street'){
    p=add(s.entry,entry,-5)
    p=g.space.safeSpot(p,.36,true,4)||s.entry
    y=g.space.height(p);aim=s.entry
  }else if(key==='metro-hall'){
    p=q(-8,0);y=s.y+6.3
  }else if(key==='metro-train'){
    const car=stockAt(s,deck).cars[0]
    p=car.q(-4,0);aim=car.q(14,0)
  }else if(key==='metro-bore'){
    p=add(s.centre,axis,side*43);y=deck.y
    aim=add(s.centre,axis,side*65)
  }
  const floor=g.space.publicFloor(p,y)
  if(key!=='metro-street'&&(!floor||floor.kind!=='metro'||g.space.solid(p,floor.y,.33)))
    throw Error('Metro visit obstructed · '+s.name)
  g.p=p;g.y=floor?.y??y;g.room=null;g.walkView=true
  g.camYaw=g.yaw=g.skyYaw=heading(sub(aim,p));g.pitch=.057
  g.torch=key!=='metro-street'
  g.updateContext()
  return true
}
