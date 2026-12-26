import {buildingVisits} from './venues/visits.js'
import {atRendezvous} from './raider-sites.js'
import {recall,roundAction,roundGoal} from './last-round.js'
import {firstLightAction,firstLightGoal} from './first-light.js'
import {firstLightEnding,shelterAid} from './first-light-story.js'
import {separation} from './reunion.js'
import {besidePassenger} from './passenger/landing.js'
import {depthAt} from './swim.js'
import {withinReach} from './vicinity.js'
import {arrived,clearMemory,noteWatch,endWatch,noteGift} from './crew/passbook.js'
import {ticketAction,ticketGoal} from './crew/ticket.js'
import {meeting} from './crew/meet-record.js'
import {answerMeeting,meetingGoal,paused} from './crew/meet-order.js'
import {meetingRules} from './crew/meet-story.js'
import {keyName} from './key-bindings.js'
import {missionRules,replies} from './mission-rules.js'
import {add,clamp,dist,dist2,dot,facing,hash,heading,readableDistance,roll,segDist2,sub,unit,width} from './geo.js'
import {change,items,weight} from './items.js'

const task=missionRules.lostPack
export const people={
  hiker:{trade:'Trail guide',names:['Rory','Pavel','Tom','Luis','Hugh','Robin'],supply:'book',line:'The paths are still clear past the last houses. I can take us out that way.'},
  fisherman:{trade:'Harbour hand',names:['Mika','Raul','Ben','Ivo','Vik','Cal'],supply:'fish',line:'I used to unload the night boats. I can keep us fed.'},
  'female-mechanic':{trade:'Mechanic',names:['Tess','Ari','Ada','Rae','Jo','Mara'],supply:'service',line:'I worked on the buses. Left my tools behind when the depot went dark.'}
}
export const profile=a=>people[a.outfit]
export function partnerRig(seed,hero){
  return Object.keys(people).filter(n=>n!==hero)[hash(seed+'|crew')%2]
}

// Projecting a subway entrance onto the street above can put someone
// directly in a lane. Leave the approach to an occupied house clear as
// well, including room for a visitor to stand within talking distance.
const insideMast=(g,p)=>g.mission?.tower&&dist2(g.mission.tower,p)<2.1**2
export function quietPost(g,p,y,door){
  if(insideMast(g,p))return false
  if(door&&(door.kind==='metro'||door.roller||door.pocket||Math.abs(door.y-y)>1.2))return false
  const road=g.space.road(p)
  if(road?.feature&&road.d<width(road.feature.tags)*.5+.48)return false
  if(g.raids?.enabled)for(const s of g.raids.sites.values()){
    if(!s.empty&&atRendezvous(s,p,y))return false
  }
  return true
}

// A safe spot for an arriving player can still be an unsafe place to
// wait. Try the surrounding verges only if the original spot is exposed.
function waitingSpot(g,centre,radius,range,clear=()=>true){
  const a=g.space,p=a.safeSpot(centre,radius,true,range)
  if(!p||clear(p)&&quietPost(g,p,a.ground(p)))return p
  for(let i=1;i<=48;i++){
    const q=add(centre,facing(i*2.39996),range*Math.sqrt(i/48))
    if(!a.get(q)||a.room(q)||a.water(q))continue
    const y=a.ground(q)
    if(clear(q)&&quietPost(g,q,y)&&!a.solid(q,y,radius,1.84))return q
  }
}

// Look for an existing street address, with enough clear ground to stand
// outside the door. No map tags are changed or exported back to the atlas.
function posts(g,withKind=false){
  const forward=facing(g.camYaw),a=g.space
  const all=a.nearby(g.p,'doors',144).filter(d=>d.kind&&d.name&&!a.blocked.has(d.id))
  const candidates=[]
  for(const door of all){
    const p=add(door.p,door.out,1.82)
    const d=dist(g.p,p)
    if(d<4.4||!a.get(p)||a.room(p)||a.water(p)||a.solid(p,a.height(p),.43))continue
    const y=a.ground(p)
    if(!quietPost(g,p,y,door))continue
    const visible=d<36&&a.cast(g.p,g.y+1.23,p,y+1.18,.168)>.996
    const score=g.mode==='explore'?d+(1-dot(unit(sub(p,g.p)),forward))*12-(visible?32:0):
      Math.abs(d-42)+roll(hash(door.id),g.seedInt)*17-(visible?9:0)
    candidates.push({id:door.id,p,y,name:door.name,score,...(withKind&&{kind:door.kind})})
  }
  return candidates.sort((a,b)=>a.score-b.score||a.id.localeCompare(b.id))
}

function site(g,p,name){
  return {p,y:g.space.ground(p),name:g.space.road(p)?.name||name}
}

// An old wilderness pack may be centred inside the mast. The cabinet's
// edges block the final reach even though its hollow centre tests clear.
// Keep the contact, inventory and story intact, moving only the unopened
// pack and an exact pin. The old district may load after a distant resume.
function clearPack(g,t){
  if(g.serverReplica||t.settled||!t.home?.p||!insideMast(g,t.home.p)||!g.space.get(t.home.p))return t
  const p=waitingSpot(g,t.home.p,.54,9)
  if(!p)return t
  if(g.marker&&dist2(g.marker,t.home.p)===0){
    g.marker=p.slice();g.route=g.routePlan=g.directions=null
  }
  return g.partner={...t,home:{...t.home,p,y:g.space.ground(p)}}
}

// Repair only an unclaimed, loaded meeting point from an earlier save.
// Never move a recruited companion, a distant contact or a separate pin.
function checkPost(g,t){
  if(t.joined||t.travel||t.health<=0||g.serverReplica||!t.post?.p||!t.home?.p||!t.p)return
  if(!g.space.get(t.p)||dist2(t.p,t.post.p)>.01)return
  const door=t.post.id&&g.space.nearby(t.p,'doors',3).find(d=>d.id===t.post.id)
  if(quietPost(g,t.p,t.y,door))return
  let next=posts(g).filter(d=>dist2(d.p,t.p)<=32**2&&dist2(d.p,t.home.p)>24**2)
    .sort((a,b)=>dist2(a.p,t.p)-dist2(b.p,t.p))[0]
  if(!next){
    const p=waitingSpot(g,t.p,.52,19)
    if(!p)return
    next=site(g,p,g.town)
  }
  if(g.marker&&dist2(g.marker,t.p)===0){
    g.marker=next.p.slice()
    g.route=g.directions=g.routePlan=null
  }
  // A resumed world can still share this record with the last checkpoint.
  g.partner={...t,post:next,p:next.p.slice(),y:next.y,yaw:heading(sub(g.p,next.p))}
}

const talkRange=3.27
const motion=['speed','attack','stagger','wait','immersion','damp']
export function findCompany(g){
  if(g.partner){
    // Older saves have positions and velocities but may omit idle timers.
    // Fill just the missing values without changing the source checkpoint.
    if(!g.serverReplica&&motion.some(k=>g.partner[k]==null)){
      const a=g.partner={...g.partner}
      for(const k of motion)a[k]??=0
    }
    return checkPost(g,clearPack(g,g.partner))
  }
  const after=task.unlock
  if(!task.modes.includes(g.mode)||g.mode==='survival'&&g.mission?.phase!==missionRules[after.mission].stages[after.stage])return
  // A building visit starts facing its own door. Choose the contact before
  // the first walk, outside talking range of that approach. Never move an
  // existing meeting point when resuming the visit or travelling onwards.
  const a=g.space,visit=buildingVisits.get(g.firstVisit)
  const door=visit&&a.nearby(visit.point,'doors',100).find(d=>d.id===visit.parcel)
  const clear=p=>!door||segDist2(p,visit.point,door.p)>talkRange**2
  const list=posts(g).filter(d=>clear(d.p))
  let post=list[0]
  // Exploration also works out of town. Give the hiker a rendezvous on
  // open ground when there is a nearby road, leave remote wilderness empty.
  if(!post||g.mode==='explore'&&post.score>6){
    if(g.mode==='explore'&&!list.length&&!(a.road(g.p)?.d<35))return
    for(let i=0;i<15;i++){
      const p=add(g.p,facing(g.camYaw+(i%2?1:-1)*(.123+i*.223)),g.mode==='explore'?10:28)
      const at=a.safeSpot(p,.52,true,4)
      if(at&&clear(at)&&quietPost(g,at,a.ground(at))&&a.cast(g.p,g.y+1.2,at,a.ground(at)+1.21,.31)>.995){
        post=site(g,at,g.town);break
      }
    }
  }
  if(!post){
    const p=waitingSpot(g,add(g.p,facing(g.camYaw),6),.42,18,clear)
    if(!p)return
    post=site(g,p,g.town)
  }
  const outfit=partnerRig(g.seed,g.outfit),key=hash(g.seed+'|'+g.town)
  const names=people[outfit].names,name=names[key%names.length]
  const score=b=>Math.abs(dist(b.p,post.p)-76)+roll(hash(b.id),key)*27
  let home=list.filter(b=>dist(b.p,post.p)>32&&dist2(b.p,g.p)>21**2)
    .sort((a,b)=>score(a)-score(b))[0]
  if(!home){
    const near=g.mission?.tower||add(post.p,facing(g.camYaw),49)
    const p=waitingSpot(g,near,.64,24)||waitingSpot(g,g.p,.48,16)
    if(!p)return
    home=site(g,p,g.mission?'Relay clearing':g.town)
  }
  g.partner={id:'crew/'+key,outfit,name,post,home,p:post.p.slice(),y:post.y,
    yaw:heading(sub(g.p,post.p)),health:100,joined:false,follow:false,settled:false,
    trail:[],attack:0,stagger:0,wait:0,velocity:[0,0],speed:0,immersion:0,damp:0}
}

export function together(g,max=11){
  const a=g.partner
  // A closed gate or the storey above cannot supply an extra passenger.
  // Ignore the driver's own chassis when approaching its second door.
  return a?.joined&&a.health>0&&a.follow&&(a.ride||dist2(a.p,g.p)<max*max&&Math.abs(a.y-g.y)<1.61&&
    !!g.space.get(a.p)&&g.space.cast(a.p,a.y+1,g.p,g.y+1,.129,g.driving)>.985)
}
// A lift or aircraft changes the support surface instantly. A mantle or
// dismount begun at the old position must never finish at the destination.
export function resetCompanionMotion(a){
  a.damp??=0
  a.approach=a.board=a.ride=a.vault=a.support=a.descent=null
  a.foe=null;a.attack=a.wait=a.stagger=a.immersion=0
  a.air=false;a.vertical=a.stuck=a.speed=0;a.velocity=[0,0];a.trail=[]
}

export function arriveTogether(g){
  const a=g.partner
  if(a?.travel&&a.joined&&!g.serverReplica)clearMemory(a)
  arrived(g)
  if(!a?.travel)return
  delete a.travel
  if(a.joined&&g.town)recall(a,'travel',g.town)
  setDownCompanion(g,a)
}
export function setDownCompanion(g,a){
  resetCompanionMotion(a)
  const {p,y}=besidePassenger(g)
  a.p=p;a.y=y;a.yaw=g.camYaw
  // Free flight can intentionally land both survivors offshore. If no
  // dry landing fits, enter the same water column beside the survivor.
  if(g.swimming&&g.space.water(p,y)){
    const s=g.space
    for(let i=0;i<8;i++){
      const q=add(g.p,facing(g.camYaw+(i+2)*Math.PI/4),1.37)
      if(!s.get(q)||!s.water(q,g.y))continue
      const h=s.ground(q,g.y)-.89*depthAt(s,q,g.y)
      if(Math.abs(h-g.y)>.71||s.solid(q,h,.34,1.74)||
        s.cast(g.p,g.y+.42,q,h+.42,.31)<.995||s.cast(g.p,g.y+1.22,q,h+1.22,.31)<.995)continue
      a.p=q;a.y=h;break
    }
    a.immersion=depthAt(s,a.p,a.y)
    a.damp=Math.min(1,Math.max(a.damp,a.immersion*1.62))
  }
}
export function companionGoal(g){
  const a=g.partner
  if(!a)return null
  if(!a.joined)return {title:'Find '+a.name,hint:a.post.name,p:a.p}
  if(a.health<=0)return {title:'Help '+a.name,hint:shelterAid(g,a)?'Talk nearby · Use today’s supply for aid':'Bring a bandage',p:a.p}
  const order=meeting(a)
  if(order)return meetingGoal(g,order)
  const split=separation(g)
  if(split)return {title:'Rejoin '+a.name,hint:split.hint+' · '+keyName('journal')+' Crew',p:a.p,journal:'Crew'}
  const goal=a.settled?roundGoal(g)||ticketGoal(g)||firstLightGoal(g):
    {title:'Escort '+a.name,hint:a.follow?a.home.name:'Ask '+a.name+' to follow',p:a.follow?a.home.p:a.p}
  if(!a.follow&&goal?.p===a.p&&(dist2(g.p,a.p)>=5**2||Math.abs(g.y-a.y)>1.26)){
    const near=dist2(g.p,a.p)<=meetingRules.range**2
    goal.hint=(near?'Meet ':'Locate ')+a.name+' · '+keyName('journal')+' Crew'
    goal.journal='Crew'
  }
  if(goal&&(a.firstLight?.job||a.passbook?.ticket&&!a.passbook.ticket.signed))goal.journal='Crew'
  return goal
}

export function status(g){
  const a=g.partner,place=readableDistance(dist(g.p,a.p))
  const order=meeting(a)
  if(order&&a.health>0)return (paused(order)?'Stopped':order.phase==='ready'?'At meeting point':'On the way')+' · '+place
  return !a.joined?'Waiting at '+a.post.name:a.health<=0?'Needs help  ·  '+place:
    a.ride?'Passenger':!a.follow?'Holding position  ·  '+place:separation(g)?'Separated  ·  '+place:'Following  ·  '+place
}

export function deliveryOffer(g,option){
  const a=g.partner
  if(!a?.joined||!a.settled||!a.health||a.shared===g.day)return
  const item=option==='share'?profile(a).supply:option==='reserve'?missionRules.lastRound.reserve[a.round?.ending]:
    option==='lightShare'?firstLightEnding(a)?.supply:null
  if(!item)return
  // A remote pack can still be in flight. The host checks it when claiming.
  const bag=g.cache[a.id]??a.bag
  return {item,fits:!bag||weight(bag)+items[item].weight<=task.capacity}
}

// Some earlier checkpoints kept supplies on the actor. Move those exact
// contents to storage on first use. An existing empty pack stays empty.
function crewPack(g,a){
  const bag=g.cache[a.id]??={...a.bag}
  if(a.bag)delete a.bag
  return bag
}

export function speak(g,option){
  const a=g.partner
  if(!a||!canTalk(g,a))return
  // A returning dedicated client may have the actor before it has the
  // pack. Wait for the server's loot panel and claim instead of guessing.
  if(g.serverReplica&&['packs','share','reserve','lightShare'].includes(option))return
  if(meeting(a)&&!['aid','shelterAid','packs','share','reserve','lightShare'].includes(option))
    return answerMeeting(g,a,option)
  if(option==='join'&&!a.joined){
    if(!g.bag[replies.join.cost]){g.message('Bring a bottle of spring water');return}
    if(g.serverReplica)return true
    g.give(replies.join.cost,-1)
    a.joined=a.follow=true;a.trail=[]
    a.gesture={name:'Consume',length:1.53,item:replies.join.cost,drink:true}
    g.cache[a.id]={...task.start}
    g.log(a.name+' joined you. Look for the lost pack at '+a.home.name+'.')
    g.sound('drink')
  }else if(!a.joined)return
  else if(option==='aid'||option==='shelterAid'){
    const rescue=option==='shelterAid'
    if(rescue?!shelterAid(g,a):!g.bag[replies.aid.cost]||a.health>=100)return
    if(g.serverReplica)return true
    if(a.health<=0){
      recall(a,'rescued')
      // A swimmer cannot take a second order until back on dry ground.
      // Let them swim out behind the survivor who gave them first aid.
      if(a.immersion>.34)a.follow=true
      a.foe=null;a.attack=a.wait=a.stuck=a.speed=0;a.trail=[];a.velocity=[0,0]
    }
    else clearMemory(a)
    if(rescue){
      a.shared=g.day
      g.log('Used today’s shelter delivery to help '+a.name+'.')
    }else{
      g.give(replies.aid.cost,-1)
      g.train(replies.aid.training.skill,replies.aid.training.points)
    }
    a.health=clamp(a.health+48,0,100)
    a.shield=g.time+4;a.stagger=0;g.sound('take')
    g.gesture={name:'Interact',length:.82}
  }else if(option==='packs'){
    crewPack(g,a)
    g.openLoot({id:a.id,name:a.name+'’s pack',storage:true,companion:true,capacity:task.capacity})
    return
  }else if(a.health<=0)return
  else if(option==='wait'||option==='follow'){
    if(a.follow===(option==='follow'))return
    if(g.serverReplica)return true
    a.follow=option==='follow';a.trail=[];a.stuck=0
    if(!a.follow)noteWatch(g,a)
    else endWatch(g,a)
    g.log(a.name+(a.follow?' is travelling with you.':' is staying here.'))
  }else if((option==='share'||option==='reserve'||option==='lightShare')&&a.settled&&a.shared!==g.day){
    const offer=deliveryOffer(g,option)
    if(!offer)return
    const {item,fits}=offer
    if(!fits){
      g.message('Make room in their pack first');return
    }
    change(crewPack(g,a),item,1)
    a.shared=g.day
    noteGift(g,a,option)
    g.log(a.name+' has new supplies.');g.sound('take')
    // Opening the pack keeps the panel active. Save the day's claim and
    // the item together before the player can move it between inventories.
    g.onSave()
    speak(g,'packs')
    return
  }else{
    if(!roundAction(g,option,posts)&&!firstLightAction(g,option,posts,quietPost)&&
      !ticketAction(g,option,posts,quietPost))return
    if(g.serverReplica)return true
    clearMemory(a)
    g.updateContext()
    return true
  }
  if(a.memory&&option!=='aid'&&option!=='shelterAid')delete a.memory.event
  g.message(status(g)+(option==='wait'?' · Plan a meeting in Crew':''));g.updateContext()
  return true
}

export function canTalk(g,a){
  if(!a||g.driving||g.passenger||g.helm||g.pilot||g.flight||a.ride||a.board||a.vault||a.descent||a.air||
    Math.abs(a.y-g.y)>1.26)return false
  const wet=g.swimming||a.immersion>.34
  if(wet&&(!a.joined||a.health>0)||dist2(a.p,g.p)>(wet?1.82:talkRange)**2)return false
  return g.space.cast(g.p,g.y+1.23,a.p,a.y+1.2,.04)>.991
}
export function settle(g){
  const a=g.partner&&clearPack(g,g.partner)
  if(!a?.joined||a.settled||g.serverReplica||g.driving||g.pilot||g.helm||g.passenger||g.flight||g.swimming||
    g.board||g.air||g.vault||g.descent||g.support||a.ride||a.board||a.vault||a.descent||a.air||a.health<=0||
    dist2(g.p,a.home.p)>3.88**2||dist2(a.p,a.home.p)>6.5**2||!g.space.get(a.home.p))return
  const {p}=a.home,y=a.home.y??g.space.ground(p)
  if(Math.abs(g.y-y)>1.53||Math.abs(a.y-y)>1.53||g.space.cast(g.p,g.y+1,p,y+1,.05)<.99||
    g.space.cast(a.p,a.y+1,g.p,g.y+1,.05)<.99)return
  const pack=crewPack(g,a),spill={}
  a.settled=true
  clearMemory(a)
  for(const [key,n] of Object.entries(task.reward)){
    if(weight(pack)+items[key].weight*n<=task.capacity)change(pack,key,n)
    else spill[key]=n
  }
  if(Object.keys(spill).length){
    // A new barricade or parked car may have claimed the old address.
    // Put the overflow within reach on the same dry floor.
    const h=g.space.ground(p,y)
    const clear=Math.abs(h-g.y)<.6&&!g.space.water(p,h)&&!g.space.solid(p,h,.32,1.65)&&
      withinReach(g,{p,y:h+.12})
    g.addDrop(clear?p:g.p,'cache',null,spill,clear?h:g.y)
  }
  g.train(task.training.skill,task.training.points);g.sound('radio')
  g.mood=100
  g.message('Pack recovered  ·  Talk to '+a.name,6)
  g.log('Recovered '+a.name+'’s pack at '+a.home.name+'. Ask for supplies once a day.')
  g.onSave()
}

