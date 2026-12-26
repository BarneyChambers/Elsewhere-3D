import {together} from '../company.js'
import {cancelField} from '../field-state.js'
import {immersion,depthAt} from '../swim.js'
import {leavePoint,releaseHelm} from './berths.js'
import {hullContacts,moveContacts,occupiedWater} from './contacts.js'
import {syncHelm} from './gameplay.js'
import {stopBoat} from './motion.js'
import {vehicleContact} from '../vehicle-noise.js'

const stopped=b=>Math.hypot(b.v,b.drift)<=.43&&Math.abs(b.spin)<=.09

// Live seats belong to a connection. On a checkpoint or forced departure
// prefer the current bank or ladder, then the last verified embarkation
// point if this stream has no safe exit yet. Never save inside a hull.
export function shorePoint(g){
  const b=g.helm
  return leavePoint(g,b)??g.helmOrigin
}

export function shoreCompanion(g,spot,a){
  const second=spot.swim&&leavePoint(g,g.helm,spot.p)
  a.p=second?second.p.slice():spot.p.slice()
  a.immersion=second?depthAt(g.space,second.p,second.y):spot.swim?depthAt(g.space,spot.p,spot.y):0
  a.y=g.space.get(a.p)?g.space.ground(a.p,second?.y??spot.y)-.89*a.immersion:spot.y
  a.trail=[];a.speed=a.stuck=0
}

function ashore(g,spot,voluntary){
  const b=g.helm,companion=!(g.helmSeat>0)&&b.crew&&g.partner
  if(companion)shoreCompanion(g,spot,companion)
  releaseHelm(g)
  g.helmOrigin=null
  g.p=spot.p.slice();g.y=spot.y
  g.speed=g.volume=g.vertical=0;g.velocity=[0,0]
  if(g.space.get(g.p))g.y=immersion(g,0)
  g.yaw=g.camYaw=Math.atan2(b.p[0]-g.p[0],g.p[1]-b.p[1])
  g.pitch=g.swimming?-.12:.145
  g.aim=null
  g.reindex()
  if(g.dead)return
  g.updateContext()
  if(voluntary){
    vehicleContact(g,b,spot.swim?'splash':'carClose',spot.swim?13:10,spot.p,spot.swim?b.waterY:spot.y)
    g.onSave()
  }
  else g.message('The boat has stopped. Climb back aboard to take the helm.')
}

export class BoatParty{
  constructor(games){
    this.games=games
    this.pilots=new Map()
  }
  // Joining a free helm continues through the normal fresh depth check.
  // A failed sounding or an ordinary exit drops this provisional claim.
  pilot(id){
    const g=this.pilots.get(id)
    if(!g)return
    if(g.helm?.id===id&&!(g.helmSeat>0))return g
    this.pilots.delete(id)
  }
  bind(g){
    hullContacts(g,this.pilots,id=>!!this.pilot(id))
    g.boatCrowded=(b,p,yaw)=>occupiedWater(this.games,b,p,yaw)
    g.joinBoat=b=>this.join(g,b)
    g.exitBoat=b=>this.exit(g,b)
  }
  join(g,b){
    const pilot=this.pilot(b.id)
    if(!stopped(b)){
      g.message('Wait for the boat to stop before boarding')
      return true
    }
    let seat=0
    if(pilot){
      if(pilot.dead||together(g,5)){
        g.message(pilot.dead?'Wait for the helm to clear':'Ask your companion to wait ashore')
        return true
      }
      const used=new Set()
      for(const peer of this.games.values())if(peer.helm===b)used.add(peer.helmSeat)
      seat=b.crew?2:1
      while(used.has(seat))seat++
      if(seat>=b.plan.seats.length){
        g.message('No passenger seats available')
        return true
      }
    }
    g.helmOrigin={p:g.p.slice(),y:g.y,swim:!!g.swimming}
    g.helmView=!!b.first
    g.helmSeat=seat
    if(!pilot){
      this.pilots.set(b.id,g)
      return false
    }
    cancelField(g);g.melee.reset(g)
    g.glasses=g.attack=g.stagger=g.cooldown=0
    g.support=g.descent=g.shotFX=g.gesture=g.aim=null
    g.crouch=g.focus=g.torch=false
    g.pinnedChoice=null;g.interactionChoices=[]
    g.helm=b;g.camYaw=b.yaw;g.pitch=g.helmView?.032:.196
    syncHelm(g,b)
    g.reindex()
    g.introAt=g.time-5;g.volume=0
    vehicleContact(g,b,'splash',9,b.p,b.waterY)
    g.message('Passenger aboard  ·  '+b.plan.name)
    g.onSave()
    return true
  }
  exit(g,b){
    if(!stopped(b)){
      g.message('Stop the boat before leaving')
      return true
    }
    const spot=leavePoint(g,b)
    if(g.helmSeat>0){
      if(spot)ashore(g,spot,true)
      else g.message('Find a clear bank or swimming ladder')
      return true
    }
    // Let the normal helm and companion exit complete. The pilot may
    // disembark first, but never abandon a rider at an obstructed bank.
    if(!spot||spot.swim&&b.crew&&g.partner&&!leavePoint(g,b,spot.p))return false
    const riders=[]
    for(const peer of this.games.values())if(peer!==g&&peer.helm===b){
      const exit=spot.swim&&leavePoint(peer,b,spot.p)||leavePoint(peer,b)
      if(!exit){g.message('Find a safe landing for your passengers');return true}
      riders.push([peer,exit])
    }
    for(const [peer,exit] of riders)ashore(peer,exit,false)
    return false
  }
  release(g){
    const b=g.helm
    if(!b)return
    if(!(g.helmSeat>0)){
      stopBoat(b);b.modified=true
      this.pilots.delete(b.id)
      for(const peer of this.games.values())if(peer!==g&&peer.helm===b)ashore(peer,shorePoint(peer),false)
    }
    ashore(g,shorePoint(g),false)
  }
  sync(indexes){
    // Actors may step in either order. Resolve every rider to the final
    // waterline after all pilots have advanced this tick.
    for(const g of this.games.values())if(g.helmSeat>0&&g.helm){
      const pilot=this.pilot(g.helm.id)
      if(!pilot||pilot.dead)this.release(g)
      else syncHelm(g,g.helm)
    }
    for(const g of this.games.values())if(this.pilots.size||g.space.hulls.size)
      moveContacts(g,this.pilots,indexes.get(g))
  }
}
