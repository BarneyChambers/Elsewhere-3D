import {clamp,dist2,facing,mix,turn} from '../geo.js'
import {cancelField} from '../field-state.js'
import {makeBoat,floatBoat,stopBoat} from './motion.js'
import {syncHelm} from './gameplay.js'
import {leavePoint} from './berths.js'
import {hullContacts,moveContacts,occupiedWater} from './contacts.js'

function matches(b,{key,stamp,scheme}){
  return b&&b.order.key===key&&b.order.stamp===stamp&&b.order.scheme===scheme
}

function sample(b,samples,t){
  // The peer clock supplies the bracket for the entire vessel. Do not
  // steer an observer's copy beyond the last checked sounding.
  let l=samples[0],r=l
  for(const s of samples){
    r=s
    if(s.at>=t)break
    l=s
  }
  const f=r===l?0:clamp((t-l.at)/(r.at-l.at))
  const a=l.motion,c=r.motion
  b.p=[mix(a.p[0],c.p[0],f),mix(a.p[1],c.p[1],f)]
  for(const k of ['waterY','depth','v','spin','drift','steer','throttle','y','heave','pitch','roll','trim'])
    b[k]=mix(a[k],c[k],f)
  b.yaw=a.yaw+turn(a.yaw,c.yaw)*f
  b.phase=a.phase+turn(a.phase,c.phase)*f
  b.u=facing(b.yaw)
}

function notices(g,b,m){
  if(m.lights!==b.lights)g.sound('light')
  if(m.hp>b.hp)g.sound('craft')
  if(m.fuel>b.fuel)g.sound(b.plan.drive==='electric'?'light':'pour')
}

export class FleetReplica{
  active=new Map()
  tracks=new Map()
  vacant=new Set()
  constructor(g){
    hullContacts(g,this.active)
    g.boatDriver=id=>this.active.get(id)
    g.boatMoved=id=>this.vacant.has(id)
    g.boatCrowded=(b,p,yaw)=>occupiedWater(g.peers,b,p,yaw)
    g.bankForExport=()=>leavePoint(g,g.helm)?.p??this.embarkation
  }
  receive(g,f,{boats,vacant,local},first){
    if(!g.space.boatContacts)hullContacts(g,this.active)
    const previous=g.helm,seat=g.helmSeat,view=g.helmView
    let rebuild=false
    this.vacant=vacant
    for(const [id,b] of g.boats)if(vacant.has(id)||b.modified&&!boats.has(id)){
      g.boats.delete(id)
      this.active.delete(id)
      this.tracks.delete(id)
      rebuild=true
    }
    for(const [id,{motion,driver,saved}] of boats){
      let b=g.boats.get(id)
      if(!matches(b,saved.order)){
        b=makeBoat(saved)
        g.boats.set(id,b)
        this.tracks.delete(id)
        rebuild=true
      }
      const changed=this.active.get(id)!==(driver||undefined)
      if(changed){this.tracks.delete(id);rebuild=true}
      if(!first&&b===previous&&local?.[0]===id&&seat===local[1])notices(g,b,motion)
      const moved=dist2(b.p,motion.p)>1e-8||b.yaw!==motion.yaw||b.waterY!==motion.waterY
      Object.assign(b,motion,{p:motion.p.slice(),u:facing(motion.yaw),modified:true,boarding:null,site:saved.site})
      if(driver){
        this.active.set(id,driver)
        if(id===local?.[0]&&!local[1])continue
        const samples=this.tracks.get(id)||[],at=Math.round(f.time*1000),last=samples.at(-1)
        if(last&&(at<=last.at||at-last.at>450||dist2(motion.p,last.motion.p)>35**2))samples.length=0
        samples.push({at,motion})
        if(samples.length>8)samples.shift()
        this.tracks.set(id,samples)
      }else{
        this.active.delete(id)
        stopBoat(b)
        if(changed||moved||rebuild){
          floatBoat(g,b,0,true)
          rebuild=true
        }
      }
    }
    const b=g.helm=local?g.boats.get(local[0]):null
    g.helmSeat=local?.[1]
    g.helmView=local?.[2]
    if(g.helmSeat>0)this.embarkation=local[4]?.slice()??(previous===b?this.embarkation:g.p.slice())
    else this.embarkation=null
    const transition=previous!==b||seat!==g.helmSeat
    if(transition){
      rebuild=true
      cancelField(g);g.melee.reset(g)
      g.glasses=g.attack=g.cooldown=0
      g.support=g.descent=g.shotFX=g.gesture=g.aim=null
      g.seat=g.evading=g.vault=g.interaction=null
      g.crouch=g.focus=g.firstPerson=false
      g.pinnedChoice=null;g.interactionChoices=[]
      if(!first)g.sound(b||f.actor.swimming?'splash':'carClose')
      if(!b){g.camYaw=f.yaw;g.pitch=f.actor.swimming?-.12:.145}
    }
    if(b){
      g.flight=null
      if(transition||view!==g.helmView){g.camYaw=b.yaw;g.pitch=g.helmView?.032:.196}
      const horn=local[3]
      if(!first&&horn>f.time&&horn>(g.nextBoatHorn||0))g.sound(b.plan.length>9?'airhorn':'horn')
      g.nextBoatHorn=horn
    }
    if(!rebuild)moveContacts(g,this.active,changed=>g.reindex(changed))
    return rebuild
  }
  follow(g,peer,motion){
    if(!peer.helm||peer.helmSeat!==0||peer.dead||this.active.get(peer.helm)!==peer.role)return
    const b=g.boats.get(peer.helm),track=this.tracks.get(peer.helm)
    if(!b||!track?.length||b===g.helm&&!g.helmSeat||!Number.isFinite(motion.playhead))return
    sample(b,track,motion.playhead)
    if(b===g.helm)syncHelm(g,b)
  }
  align(g,peers){
    if(!this.active.size)return
    for(const peer of peers)if(peer.helm){
      const b=g.boats.get(peer.helm)
      if(!b||peer.helmSeat>=b.plan.seats.length)continue
      peer.p=b.p.slice();peer.y=b.waterY;peer.yaw=b.yaw
      peer.speed=Math.hypot(b.v,b.drift)
    }
    moveContacts(g,this.active,changed=>g.reindex(changed))
  }
}
