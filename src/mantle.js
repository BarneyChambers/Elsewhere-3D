import {add,clamp,dist,dot,heading,lerp,normal,sub,unit} from './geo.js'
import {onRoof,parked,roofAt,roofPoint} from './vehicle-surface.js'
import {footImpact} from './action-noise.js'

const radius=.347
const gravity=12.25

// A climb owns a *route* rather than an instantaneous change of height.
// Its clearance volume includes space to straighten up, both shoulders,
// and the small step backwards sometimes needed to tuck the knees.
function clear(space,start,land,y,top,id){
  const n=Math.ceil(dist(start,land)/.19)
  for(let i=0;i<=n;i++){
    const q=lerp(start,land,i/n)
    if(!space.get(q)||space.solid(q,y,radius,top-y+1.86,id))return false
  }
  return !space.room(land,y)&&!space.water(land,y)
}
function clamber(space,p,y,deck,ledge,x,z,dir,fromCab=false){
  const land=roofPoint(space,deck,x,z),u=unit(sub(land,p))
  const rail=deck.bed&&x<deck.cab?(deck.k===3?.35:.455):0
  const floor=roofAt(space,deck,land).y,top=roofAt(space,deck,ledge).y+rail
  const length=dist(land,p),front=clamp(dot(sub(ledge,p),u),.33,length-.22)
  const high=floor-y
  if(length>2.74||length<.54||high<.41||high>2.31||dot(dir,u)<.59)return null
  const step=front-clamp(.42+(top-y-.8)*.41,.438,.632)
  if(!clear(space,step<0?add(p,u,step):p,land,y,Math.max(floor,top),deck.v.id))return null
  return {start:p.slice(),land,y,floor,heading:heading(u),u,length,front,step,high,ledge,top,
    kind:'mantle',support:deck.v.id,fromCab,progress:0,duration:.58+high*.219+length*.092}
}
export function planRoof(space,p,y,dir,hit,avoid){
  const {deck,at,wall}=hit,v=deck.v
  if(!parked(deck))return null
  const edge=roofAt(space,deck,add(p,dir,at))
  const end=Math.abs(dot(unit(wall),v.u))<.5
  const span=deck.span??2.23,width=deck.radius??.882
  let x=end?(edge.x>0?deck.bed?span-.88:span-.587:.88-span):clamp(edge.x,.56-span,span-.56)
  const z=end?clamp(edge.z,-.39,.39):Math.sign(edge.z)*.085
  if(deck.bed)x=x<deck.cab-.19?Math.min(x,deck.cab-.56):Math.max(x,deck.cab+.48)
  // A pursuer climbing the same vehicle aims for the side of the
  // survivor, never straight through the centre of their capsule.
  if(avoid&&dist(roofPoint(space,deck,x,z),avoid)<.67){
    for(const offset of [.72,-.72]){
      const a=end?x:clamp(x+offset,.53-span,span-.53),b=end?clamp(z+offset,-.52,.52):z*3.9
      if(deck.bed&&(a<deck.cab)!==(x<deck.cab))continue
      if(dist(roofPoint(space,deck,a,b),avoid)<.6)continue
      const rim=end?roofPoint(space,deck,Math.sign(edge.x)*(span-.175),b):
        roofPoint(space,deck,a,Math.sign(edge.z)*(width-.134))
      const plan=clamber(space,p,y,deck,rim,a,b,dir)
      if(plan)return plan
    }
    return null
  }
  const ledge=end?roofPoint(space,deck,Math.sign(edge.x)*(span-.175),z):
    roofPoint(space,deck,x,Math.sign(edge.z)*(width-.134))
  return clamber(space,p,y,deck,ledge,x,z,dir)
}
// A pickup has two possible landings. Pressing jump in its cargo bed
// towards the back of the cab gives a second, shorter climb onto the roof.
export function planCab(space,p,y,dir,id,avoid){
  const deck=space.decks.get(id)
  if(!deck?.bed||!parked(deck)||dot(dir,deck.v.u)<.45)return null
  const {x,z}=roofAt(space,deck,p)
  if(x>=deck.cab||x<deck.cab-1.27)return null
  let side=clamp(z,-.36,.36),aim=deck.cab+.73
  if(avoid&&dist(roofPoint(space,deck,aim,side),avoid)<.68){
    const other=roofAt(space,deck,avoid)
    side=other.z>=0?-.49:.49
    aim=other.x<aim+.17?aim+.47:aim-.26
  }
  return clamber(space,p,y,deck,roofPoint(space,deck,deck.cab+.053,side),aim,side,dir,true)
}
export function deckFloor(space,actor,p=actor.p){
  const deck=space.decks.get(actor.support)
  return deck?roofAt(space,deck,p).y:space.ground(p,actor.floorY??actor.y)
}
export function placeCargo(g,drop,support){
  const deck=g.space.decks.get(support)
  if(!deck)return
  const local=roofAt(g.space,deck,drop.p)
  if(!onRoof(local))return
  drop.support=support
  drop.y=local.y+.12
}
export function shedCargo(g,v){
  const side=normal(v.u)
  for(const drop of g.drops)if(drop.support===v.id){
    const dir=dot(sub(drop.p,v.p),side)>0?1:-1
    // Keep loose gear beside its vehicle even below an occupied street.
    const ref=g.space.publicFloor(v.p,v.y)?.y
    const q=g.space.safeSpot(add(v.p,side,dir*1.62),.281,true,5,null,ref)
    if(q)drop.p=q
    drop.y=g.space.ground(drop.p,v.y)+.12
    delete drop.support
  }
}
export function restoreSupport(g){
  if(!g.support)return
  const a=g.space,deck=a.decks.get(g.support)
  if(parked(deck,g.driving)&&onRoof(roofAt(a,deck,g.p))){
    const floor=roofAt(a,deck,g.p).y
    if(!a.solid(g.p,floor,.33,1.76,g.support)){
      g.y=floor
      return
    }
  }
  // A regenerated sector may no longer have the old vehicle.
  g.support=null
  const ref=a.metro(g.p,deck?.v.y??g.y,true)?.y
  g.p=a.safeSpot(g.p,.41,true,8,null,ref)||g.p
  g.y=a.ground(g.p,ref)
}
function descent(actor,y,land,floor,retain){
  const vertical=actor.vertical||0
  const duration=(vertical+Math.sqrt(vertical*vertical+2*gravity*Math.max(.01,y-floor)))/gravity
  actor.descent={start:actor.p.slice(),y,land,floor,retain,vertical,duration,progress:0}
  actor.air=true
}
function departure(space,actor,y,deck,axis,drifting){
  // Clear the side of the body and the collision capsule before landing.
  // Only ignore the supporting vehicle, never another car, fence or wall.
  const a=deck.v,along=dot(sub(actor.p,a.p),axis)
  const offset=(Math.abs(dot(axis,a.u))>.5?deck.span??2.23:deck.radius??.965)+.468-along
  const distance=clamp(offset,.56,2.41)
  for(const extra of [.449,0]){
    const q=add(actor.p,axis,distance+extra),floor=space.ground(q,a.y)
    if(floor>y+.19||!clear(space,actor.p,q,floor,y,a.id))continue
    if(!drifting&&space.solid(q,floor,.362,1.85))continue
    descent(actor,y,q,floor,false)
    return true
  }
  return false
}
// Use the same deck and clearance rules for the survivor and the crowd.
// This branch runs only while an actor is physically on a vehicle.
export function deckMove(space,actor,delta,y,r,h,avoid=null){
  const deck=space.decks.get(actor.support)
  if(!deck){actor.support=null;return actor.p}
  const q=space.move(actor.p,delta,y,r,h,actor.support)
  const loc=roofAt(space,deck,q),{x,z}=loc
  const along=Math.abs(x)>(deck.span??2.23)-.236
  if(!onRoof(loc)){
    if(avoid)return actor.p
    const axis=along?deck.v.u:normal(deck.v.u),sign=Math.sign(along?x:z)
    departure(space,actor,y,deck,[axis[0]*sign,axis[1]*sign],false)
    return actor.p
  }
  if(deck.bed){
    const here=roofAt(space,deck,actor.p)
    if(here.x<deck.cab&&x>deck.cab-.272)return actor.p
    if(here.x>=deck.cab&&x<deck.cab){
      let land=roofPoint(space,deck,deck.cab-.83,clamp(z,-.4,.4))
      if(avoid&&dist(land,avoid)<.7){
        const other=roofAt(space,deck,avoid)
        const aim=other.x>deck.cab-.87?deck.cab-1.34:deck.cab-.48
        land=roofPoint(space,deck,aim,other.z>=0?-.54:.54)
      }
      const floor=roofAt(space,deck,land).y
      if(clear(space,actor.p,land,floor,y,deck.v.id))descent(actor,y,land,floor,true)
      return actor.p
    }
  }
  return q
}
export function shedRider(space,z,deck){
  const side=normal(deck.v.u)
  if(dot(side,sub(z.p,deck.v.p))<0){side[0]*=-1;side[1]*=-1}
  return departure(space,z,z.floorY,deck,side,true)||departure(space,z,z.floorY,deck,[-side[0],-side[1]],true)
}
export function dropFrame(actor,dt){
  const v=actor.descent
  const f=v.progress=Math.min(1,v.progress+dt/v.duration)
  const t=v.duration*f
  const p=lerp(v.start,v.land,f),distance=dist(p,actor.p)
  actor.p=p
  if(f>=1){
    if(!v.retain)actor.support=null
    actor.descent=null;actor.air=false;actor.vertical=0
  }
  return {distance,y:f>=1?v.floor:v.y+v.vertical*t-.5*gravity*t*t}
}
export function landStep(g,dt){
  const drop=g.descent.y-g.descent.floor
  const {distance,y}=dropFrame(g,dt)
  g.y=y;g.stats.distance+=distance;g.speed=distance/dt;g.volume=0
  if(!g.air){
    g.velocity=[0,0]
    footImpact(g,13+clamp(drop,0,3)*4)
    g.footfall(g.p,1,undefined,1.12)
  }
}
