import {add,dist2,hash,inShape,roll} from './geo.js'
import {inGarage} from './garage-space.js'
import {inWell} from './stair-frame.js'
import {domestic} from './plots.js'

export function holdoutId(id,world,seed=hash('holdout/'+id,world)){
  return 'raid/'+seed.toString(36)+'/'+hash(id).toString(36)
}

// A building can own many flats, a shutter, interior panels and a front
// door. Roll once against the permanent feature ID, never the door index.
export function holdouts(d,world){
  const homes=new Map()
  for(const r of d.rooms)if(!r.store&&!r.ghost&&r.type==='home'&&domestic.has(r.business)&&r.door)
    homes.set(r.id,r)
  const sites=[]
  for(const door of d.doors){
    const room=homes.get(door.id)
    if(!room||door.pocket||door.roller||!door.out||!door.u||door.w<1.1)continue
    const seed=hash('holdout/'+room.id,world),rank=roll(seed,1)
    if(rank>=.27)continue
    const id=holdoutId(room.id,world,seed)
    sites.push({id,seed,rank,door,room,p:door.p,y:room.y})
  }
  sites.sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id))
  const selected=[]
  for(const site of sites){
    if(selected.every(other=>dist2(site.p,other.p)>42**2))selected.push(site)
    if(selected.length===3)break
  }
  return selected
}

// The party needs room to speak and leave without tripping a warning.
// Use the same clearance for existing appointments and new ones.
export function atRendezvous(site,p,y){
  return Math.abs(y-site.y)<2.6&&dist2(p,site.p)<14**2
}

// Never introduce an armed group into a survivor's established home when
// an older run is opened, including homes whose main door has been sealed.
export function claimedHome(g,site){
  const {room,door}=site
  const t=g.partner
  if(t?.home?.p&&atRendezvous(site,t.home.p,t.home.y))return true
  if(t?.post?.p&&!t.joined&&atRendezvous(site,t.post.p,t.post.y))return true
  return g.homePin&&inShape(g.homePin.p,room)||g.structures.some(s=>
    s.door===door.id||inShape(s.p,room))||g.shelter?.some(s=>inShape(s.p,room))||false
}

export function footingClear(space,room,p){
  if(!inShape(p,room)||!space.get(p)||inGarage(room,p)||room.stairs&&inWell(room.stairs,p,.14)||
    space.room(p,room.y)!==room||Math.abs(space.ground(p,room.y)-room.y)>.11||
    space.solid(p,room.y,.345,1.83))return false
  // Some fixtures have thin edges but a wide interior. Reject the whole
  // footprint, including the middle of a bath or wardrobe.
  return !room.fittings?.some(f=>{
    const x=p[0]-f.p[0],z=p[1]-f.p[1]
    return Math.abs(x*f.u[0]+z*f.u[1])<f.w*.5+.32&&Math.abs(z*f.u[0]-x*f.u[1])<f.d*.5+.32
  })
}

// Sample only the occupied ground floor near a real entrance. A chief
// covers the approach. Prefer a staggered line to a queue down a hallway.
// The ONLY time we ignore the front door is to plan for it opening.
export function findPosts(space,site){
  const {door,room,y,seed}=site
  const threshold=add(door.p,door.out,-.32),street=add(door.p,door.out,3.3)
  const candidates=[]
  let index=0
  for(const depth of [3.72,2.18,5.27,1.01,6.86]){
    for(const side of [0,-1.05,1.05,-2.34,2.34,-3.73,3.73]){
      const offset=side+(roll(seed,90+index++)-.5)*.34
      if(depth<1.7&&Math.abs(offset)<1.7)continue
      const p=add(add(door.p,door.out,-depth),door.u,offset)
      if(!footingClear(space,room,p))continue
      const doorView=space.cast(p,y+1.36,threshold,y+1.33,.045)>.997
      const frontage=space.cast(p,y+1.36,street,y+1.26,.043,door,false,true)>.997
      if(!doorView&&!frontage)continue
      const score=(frontage?2:0)+(doorView?1:0)+roll(seed,150+index)*.38
      candidates.push({p,score,depth,offset})
    }
  }
  const count=2+Math.floor(roll(seed,3)*3)
  const posts=[]
  while(posts.length<count){
    let best,value=-Infinity
    for(const post of candidates){
      const {p,score,depth,offset}=post
      let gap=16
      for(const other of posts)gap=Math.min(gap,dist2(p,other))
      if(gap<1.45**2)continue
      const rank=score+(posts.length?Math.sqrt(gap)*.55:1-Math.abs(depth-3.72)*.41-Math.abs(offset)*.12)
      if(rank>value){value=rank;best=p}
    }
    if(!best)break
    posts.push(best)
  }
  return posts.length>=2?posts:[]
}
