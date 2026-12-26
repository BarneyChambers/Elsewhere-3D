import {dist2,hash} from '../geo.js'
import {facadeAge} from '../facade-age.js'

// Join the finished 3D plan to the actual search points. Ground-floor
// containers belong to the streaming sector, upper floors own their lists.
// Never guess a historical save key from a furniture number or flat name.
const addresses=new WeakMap(),households=new WeakMap()
// Unlimited modded or legacy inventories still get bounded geometry.
// The Search list always keeps the whole inventory.
const visibleStacks=12
function wardrobes(list){
  let index=addresses.get(list)
  if(!index){
    index=new Map()
    for(const c of list){
      if(c.fitting!=='wardrobe'||c.kind!=='clothes'||!c.room)continue
      let rows=index.get(c.room)
      if(!rows)index.set(c.room,rows=[])
      rows.push(c)
    }
    addresses.set(list,index)
  }
  return index
}

// An apartment has its own brief. Rooms let out inside a larger house
// belong to the lodger, whose fitted guest room has travel furnishings.
function scene(room,f,source,claimed){
  const {id}=source
  const wing=f.wing&&room.zones.find(z=>z.wing===f.wing)
  const brief=wing?.brief||room.brief
  const activity=wing&&!wing.brief?'travel':brief.activity
  const view=brief.coast?'coast':brief.hillside?'ridge':brief.rural?'field':'town'
  const seed=hash(id+'/packing',brief.seed)>>>0
  const hand=seed&1?1:-1
  const phase=(seed>>>1)%3
  let bed,nearest=Infinity
  for(const b of room.fittings){
    if(b.wing!==f.wing||b.type!=='bed'||b.berth||claimed.has(b))continue
    if((b.head?b.w:b.d)<.78||(b.head?b.d:b.w)<1.68)continue
    const distance=dist2(f.p,b.p)
    if(distance<nearest){bed=b;nearest=distance}
  }
  if(bed)claimed.add(bed)
  return {id,source,f,bed,activity,view,hand,phase,seed,tall:f.h>=1.82,people:wing&&!wing.brief?1:brief.people}
}

function plansFor(g,room){
  if(!room?.zones||!room.brief||room.office||room.hall||room.workplace||room.ghost)return
  const saved=households.get(room)
  if(saved!==undefined)return saved
  const list=room.containers??g.space?.sectors?.get(room.owner)?.containers
  if(!list)return
  const rows=wardrobes(list).get(room.id)
  let plans=null
  if(rows){
    const claimed=new Set()
    for(const f of room.fittings){
      if(f.type!=='wardrobe'||f.w<(f.h>=1.82?1.18:.94)||f.d<.46||f.h<.6||f.mirror||f.lockers)continue
      const c=rows.find(c=>c.p[0]===f.p[0]&&c.p[1]===f.p[1])
      if(!c)continue
      plans??=[]
      plans.push(scene(room,f,c,claimed))
    }
  }
  households.set(room,plans)
  return plans
}

export function wardrobePlan(g,c){
  if(c?.fitting!=='wardrobe'||!g.room||g.room.id!==c.room)return
  return plansFor(g,g.room)?.find(plan=>plan.id===c.id)
}

export function searchedWardrobe(g,c){
  if(c?.fitting==='wardrobe'&&g.cache?.[c.id])return wardrobePlan(g,c)
}

// A folded pile stands for a stack. The dye facing out is always the next
// one that can be taken. Null means no inventory has been revealed, whereas
// an empty list is an open, empty bay. Check scalar values, not references.
// A single take may mutate a bag in place or replace it on a remote client.
function unchanged(g,id,last){
  const bag=g.cache?.[id]
  if(!bag)return last===null
  if(!last)return false
  const dyes=g.storedFabrics?.[id]
  let i=0
  for(const key in bag){
    if(!bag[key]||!Object.hasOwn(bag,key))continue
    const previous=last[i++],dye=dyes?.[key]
    if(!previous||previous.key!==key||previous.count!==bag[key]||
      previous.color!==dye?.color||previous.pattern!==dye?.pattern)return false
    if(i===visibleStacks)break
  }
  return i===last.length
}

function stacks(g,id){
  const bag=g.cache?.[id]
  if(!bag)return null
  const dyes=g.storedFabrics?.[id],out=[]
  for(const key in bag){
    if(!bag[key]||!Object.hasOwn(bag,key))continue
    const dye=dyes?.[key]
    out.push({key,count:bag[key],color:dye?.color,pattern:dye?.pattern})
    if(out.length===visibleStacks)break
  }
  return out
}

// This is a read-only projection of known world state. In particular it
// never asks for a vicinity preview, rolls clothing or marks a room searched.
// An idle frame returns the same object without building strings or arrays.
export function householdState(g,room,previous,reduced=false){
  const plans=plansFor(g,room)
  if(!plans)return
  const dusty=g.day>2&&facadeAge(g,room)>=2
  if(previous?.plans===plans&&previous.reduced===reduced&&previous.dusty===dusty){
    let same=true
    for(let i=0;i<plans.length;i++){
      if(!unchanged(g,plans[i].id,previous.bays[i].goods)){same=false;break}
    }
    if(same)return previous
  }
  const byPiece=new Map(),bays=[]
  for(const plan of plans){
    const bay={plan,reduced,dusty,goods:stacks(g,plan.id)}
    byPiece.set(plan.f,bay)
    if(plan.bed)byPiece.set(plan.bed,bay)
    bays.push(bay)
  }
  return {plans,dusty,reduced,byPiece,bays}
}
