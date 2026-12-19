import {add,clamp,dist2,dot,roll,segDist2,sub,tileAt} from './geo.js'
import {spawnExposed} from './population.js'
import {relayStages} from './mission-rules.js'
import {canSeedPursuit} from './getaway-chase.js'

const lane=e=>!e.walk&&!e.deck&&e.width>=5&&e.limit>=5
const point=(e,at,shift=0)=>add(add(e.from.p,e.u,at),e.n,e.offset+shift)

// The timer counts street time. During the long quiet periods there is no
// traffic step, obstacle collection or search through distant sectors.
export function onStreet(g,net,location){
  if(g.firstVisit||g.dead||g.room||g.flight||g.pilot||g.helm||g.swimming||
    g.rules?.population===0||g.mission?.phase===relayStages.defend)return false
  if(location.version===net.version&&Math.abs(g.y-location.y)<.6&&dist2(location.p,g.p)<4**2)return location.open
  location.version=net.version
  location.p=g.p.slice()
  location.y=g.y
  location.open=false
  if(g.space.metro(g.p,g.y))return false
  // The nearest lane may be just over a sector boundary.
  const keys=new Set([tileAt(g.p)])
  for(const x of [-32,32])for(const y of [-32,32])keys.add(tileAt([g.p[0]+x,g.p[1]+y]))
  for(const key of keys){
    const patch=net.patches.get(key)
    if(patch?.edges.some(e=>lane(e)&&segDist2(g.p,e.from.p,e.to.p)<32**2)){
      location.open=true
      break
    }
  }
  return location.open
}

function visible(g,p,y,e,minimum=48){
  if(dist2(g.p,p)<minimum**2)return true
  if(!spawnExposed(g,p,y))return false
  // A lamp post can hide the centre of a car without hiding its body.
  // Include the approach corners and ignore our own driver's collision hull.
  const from=g.aim?.p??g.p,height=g.aim?.y??g.y+1.5
  const open=q=>g.space.cast(from,height,q,y+1.55,.08,g.driving)>.97
  if(open(p))return true
  const nose=add(p,e.u,2.1)
  return open(add(nose,e.n,-.94))||open(add(nose,e.n,.94))
}

function watched(g,p,y,e,close){
  if(visible(g,p,y,e,close?30:48))return true
  const visitor=g.coopWorld?.host&&g.coopWorld.peer
  if(visitor&&!visitor.dead&&dist2(p,visitor.p)<48**2)return true
  if(g.metroParty?.size>1)for(const other of g.metroParty.values()){
    if(other!==g&&!other.dead&&visible(other,p,y,e))return true
  }
  return false
}

// Work backwards along legal directed links from a real lane beside the
// survivor. This also gives the pursuers a connected trail round bends.
function approach(net,target){
  const path=[target.edge]
  for(let length=target.at;length<210&&path.length<24;){
    const edge=path.at(-1)
    let best,score=0
    for(const e of edge.from.links){
      if(e.to!==edge.from||!lane(e)||path.includes(e))continue
      const alignment=dot(e.u,edge.u)
      if(alignment<.55||!net.turns(e).includes(edge))continue
      const rank=alignment+(e.way===edge.way?.1:0)
      if(rank>score||rank===score&&e.id<best.id){best=e;score=rank}
    }
    if(!best)break
    path.push(best)
    length+=best.len
  }
  return path
}

function behind(path,at,distance){
  at-=distance
  for(let i=0;i<path.length;i++){
    if(i)at+=path[i].len
    if(at>=0)return {edge:path[i],at,i}
  }
}

export function getawayTrail(c){
  const path=[c.edge,...c.prev],trail=[]
  for(let d=5;d<=44;d+=3){
    const q=behind(path,c.at,d)
    if(!q)break
    trail.push(point(q.edge,q.at))
  }
  return trail
}

export function startGetaway(g,sim,seed,canPlace,search){
  if(sim.serial>=9999999999||sim.attempt>=9999999999)return
  const targets=[]
  for(const edge of sim.net.edges.values()){
    if(!lane(edge))continue
    const at=clamp(dot(sub(g.p,edge.from.p),edge.u),0,edge.len)
    const p=point(edge,at),d2=dist2(g.p,p)
    if(d2>26**2)continue
    // Prefer the stream with its driver door facing the survivor.
    const rank=d2+(dot(sub(g.p,p),edge.n)<.6?49:0)
    targets.push({edge,at,rank})
  }
  targets.sort((a,b)=>a.rank-b.rank||(a.edge.id<b.edge.id?-1:1))
  const near=49+roll(seed,sim.attempt+892)*11,start=68+roll(seed,sim.attempt)*12
  // A curated arrival can be staged closer before the very first view.
  // In live play, defer an exposed straight until the player turns.
  // The rear of the pack also needs to fit inside the population ring.
  const close=search.showcase&&!g.tick&&!g.aim&&!g.driving&&!g.metroParty&&!g.coopWorld
  const distances=[near,58,start,start+10,98,116]
  if(close)distances.unshift(32,41,45)
  // Try a different lane first after a crowded or visible trail. A
  // saturated street should never cost a full horde survey per footprint.
  const count=Math.min(12,targets.length)
  for(let j=0;j<count;j++){
    const target=targets[(j+search.round)%count]
    const path=approach(sim.net,target)
    for(const distance of distances){
      const q=behind(path,target.at,distance)
      if(!q||q.at<4.25||q.edge.len-q.at<4.25||!behind(path,target.at,distance+26))continue
      const {edge,at,i}=q
      const floor=edge.ya===undefined?undefined:edge.ya+(edge.yb-edge.ya)*at/edge.len
      for(const shift of [0,-.87]){
        const p=point(edge,at,shift)
        if(!canPlace(p,edge,'car'))continue
        const y=g.space.height(p,floor)
        if(watched(g,p,y,edge,close))continue
        // A valid footprint against a barricade isn't a running start.
        // Follow the bend instead of probing through the inside corner.
        const ahead=d=>{
          const r=behind(path,target.at,distance-d)
          return canPlace(point(r.edge,r.at,shift),r.edge,'car')
        }
        if(!ahead(4)||!ahead(8))continue
        const prev=path.slice(i+1,i+7)
        if(g.mode==='survival'&&g.getawayPursuit&&g.enemies){
          // Predict the exact registration without consuming it or
          // mutating the population until this approach can be chased.
          const v={id:'street/'+(sim.serial+1),p,u:edge.u,y}
          if(!canSeedPursuit(g,v,getawayTrail({edge,at,prev}))){
            if(++search.denied>=6)return
            break // the other lateral offset shares the same trail
          }
        }
        const c=sim.enter(edge,at)
        c.next=path.slice(0,i).reverse()
        c.prev=prev
        c.speed=Math.min(16+roll(c.seed,342)*4,Math.sqrt(7.35*(distance-2))+1)
        c.shift=shift
        c.p=p
        c.risk=1
        sim.attempt++
        return {id:c.id,hp:100,age:0,goal:distance,pause:-1}
      }
    }
  }
}

// The regular lane solver still owns cornering, yielding, occlusion and
// collision checks. Change the requested pace and bias the open-road line
// before each fixed step. Never steer into an existing passing manoeuvre.
export function panic(g,c,event,v,dt){
  event.age=Math.min(120,event.age+dt)
  const remaining=event.goal-c.metres+2*(c.reversed||0)
  if(event.pause<0&&remaining<6&&c.speed<4){
    event.pause=6
    if(event.age>2.5&&v)g.sound('getawayHorn',v.p,1,v.y,v)
  }
  const cruise=19.5+2.5*Math.sin(c.metres*.085+c.seed%17)
  const limit=event.pause>0?.42:event.pause===0?cruise:Math.sqrt(Math.max(.2,7.35*(remaining-2)))
  c.pace=Math.min(cruise,limit)/c.edge.limit
  if(event.pause>0)event.pause=Math.max(0,event.pause-dt)
  if(c.speed<8||c.waiting||c.indicator||Math.abs(c.shift)>1.04)return
  const lateral=Math.sin(event.age*3.7+c.seed%43)*.65-.29
  const margin=c.edge.width*.5-1.14
  const steer=clamp(lateral,-margin-c.edge.offset,margin-c.edge.offset)
  c.shift+=clamp(steer-c.shift,-.19,.19)
}
