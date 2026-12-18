import {recall,roundAction,roundGoal} from './last-round.js'
import {separation} from './reunion.js'
import {missionRules,replies} from './mission-rules.js'
import {add,clamp,dist,dist2,dot,facing,hash,heading,readableDistance,roll,sub,unit} from './geo.js'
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
export function findCompany(g){
  const after=task.unlock
  if(!task.modes.includes(g.mode)||g.mode==='survival'&&g.mission?.phase!==missionRules[after.mission].stages[after.stage]||g.partner)return
  const a=g.space,list=posts(g)
  let post=list[0]
  // Exploration also works out of town. Give the hiker a rendezvous on
  // open ground when there is a nearby road, leave remote wilderness empty.
  if(!post||g.mode==='explore'&&post.score>6){
    if(g.mode==='explore'&&!list.length&&!(a.road(g.p)?.d<35))return
    for(let i=0;i<15;i++){
      const p=add(g.p,facing(g.camYaw+(i%2?1:-1)*(.123+i*.223)),g.mode==='explore'?10:28)
      const at=a.safeSpot(p,.52,true,4)
      if(at&&a.cast(g.p,g.y+1.2,at,a.ground(at)+1.21,.31)>.995){
        post=site(g,at,g.town);break
      }
    }
  }
  if(!post){
    const p=a.safeSpot(add(g.p,facing(g.camYaw),6),.42,true,18)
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
    const p=a.safeSpot(near,.64,true,24)||a.safeSpot(g.p,.48,true,16)
    if(!p)return
    home=site(g,p,g.mission?'Relay clearing':g.town)
  }
  g.partner={id:'crew/'+key,outfit,name,post,home,p:post.p.slice(),y:post.y,
    yaw:heading(sub(g.p,post.p)),health:100,joined:false,follow:false,settled:false,
    trail:[],attack:0,stagger:0,wait:0,velocity:[0,0],speed:0,immersion:0,damp:0}
}

export function together(g,max=11){
  const a=g.partner
  return a?.joined&&a.health>0&&a.follow&&(a.ride||dist2(a.p,g.p)<max*max&&Math.abs(a.y-g.y)<3.4)
}
export function arriveTogether(g){
  const a=g.partner
  if(!a?.travel)return
  delete a.travel
  if(a.joined&&g.town)recall(a,'travel',g.town)
  const q=g.space.safeSpot(add(g.p,facing(g.camYaw+1.76),1.68),.41,true,7)
  a.p=q||g.p.slice();a.y=g.space.ground(a.p);a.trail=[];a.speed=0
  a.approach=a.board=null;a.ride=a.vault=a.support=a.descent=null;a.air=false;a.yaw=g.camYaw;a.attack=a.stagger=0
}
export function companionGoal(g){
  const a=g.partner
  if(!a)return null
  if(!a.joined)return {title:'Find '+a.name,hint:a.post.name,p:a.p}
  if(a.health<=0)return {title:'Help '+a.name,hint:'Bring a bandage',p:a.p}
  const split=separation(g)
  if(split)return {title:'Rejoin '+a.name,hint:split.hint,p:a.p}
  if(!a.settled)return {title:'Escort '+a.name,hint:a.follow?a.home.name:'Ask '+a.name+' to follow',p:a.follow?a.home.p:a.p}
  return roundGoal(g)
}

export function status(g){
  const a=g.partner,place=readableDistance(dist(g.p,a.p))
  return !a.joined?'Waiting at '+a.post.name:a.health<=0?'Needs help  ·  '+place:
    a.ride?'Passenger':!a.follow?'Holding position  ·  '+place:separation(g)?'Separated  ·  '+place:'Following  ·  '+place
}

export function speak(g,option){
  const a=g.partner
  if(!a||!canTalk(g,a))return
  if(option==='join'&&!a.joined){
    if(!g.bag[replies.join.cost]){g.message('Bring a bottle of spring water');return}
    g.give(replies.join.cost,-1)
    a.joined=a.follow=true;a.trail=[]
    a.gesture={name:'Consume',length:1.53,item:replies.join.cost,drink:true}
    g.cache[a.id]={...task.start}
    g.log(a.name+' joined you. Look for the lost pack at '+a.home.name+'.')
    g.sound('drink')
  }else if(!a.joined)return
  else if(option==='aid'){
    if(!g.bag[replies.aid.cost]||a.health>=100)return
    if(a.health<=0)recall(a,'rescued')
    else if(a.memory)delete a.memory.event
    g.give(replies.aid.cost,-1);a.health=clamp(a.health+48,0,100)
    a.shield=g.time+4;a.stagger=0;g.sound('take')
    g.gesture={name:'Interact',length:.82}
    g.train(replies.aid.training.skill,replies.aid.training.points)
  }else if(option==='packs'){
    g.openLoot({id:a.id,name:a.name+'’s pack',storage:true,companion:true,capacity:task.capacity})
    return
  }else if(a.health<=0)return
  else if(option==='wait'||option==='follow'){
    a.follow=option==='follow';a.trail=[];a.stuck=0
    g.log(a.name+(a.follow?' is travelling with you.':' is staying here.'))
  }else if((option==='share'||option==='reserve')&&a.settled&&a.shared!==g.day){
    const item=option==='share'?profile(a).supply:missionRules.lastRound.reserve[a.round?.ending]
    if(!item)return
    if(weight(g.cache[a.id])+items[item].weight>task.capacity){
      g.message('Make room in their pack first');return
    }
    a.shared=g.day
    change(g.cache[a.id],item,1)
    g.log(a.name+' has new supplies.');g.sound('take')
    // Opening the pack keeps the panel active. Save the day's claim and
    // the item together before the player can move it between inventories.
    g.onSave()
    speak(g,'packs')
    return
  }else{
    if(!roundAction(g,option,posts))return
    if(a.memory)delete a.memory.event
    g.updateContext()
    return true
  }
  if(a.memory&&option!=='aid')delete a.memory.event
  g.message(status(g));g.updateContext()
  return true
}

export function canTalk(g,a){
  if(!a||g.driving||a.ride||g.swimming||a.immersion>.34||Math.abs(a.y-g.y)>1.26||dist2(a.p,g.p)>3.27**2)return false
  return g.space.cast(g.p,g.y+1.23,a.p,a.y+1.2,.04)>.991
}
export function settle(g){
  const a=g.partner
  if(!a?.joined||a.settled||g.driving||a.ride||a.health<=0||dist2(g.p,a.home.p)>3.88**2||
    dist2(a.p,a.home.p)>6.5**2||Math.abs(g.y-a.home.y)>1.53||Math.abs(a.y-a.home.y)>1.53)return
  if(g.space.cast(g.p,g.y+1,a.home.p,a.home.y+1,.05)<.99||g.space.cast(a.p,a.y+1,g.p,g.y+1,.05)<.99)return
  a.settled=true
  if(a.memory)delete a.memory.event
  const pack=g.cache[a.id],spill={}
  for(const [key,n] of Object.entries(task.reward)){
    if(weight(pack)+items[key].weight*n<=task.capacity)change(pack,key,n)
    else spill[key]=n
  }
  if(Object.keys(spill).length)g.addDrop(a.home.p,'cache',null,spill)
  g.train(task.training.skill,task.training.points);g.sound('radio')
  g.mood=100
  g.message('Pack recovered  ·  Talk to '+a.name,6)
  g.log('Recovered '+a.name+'’s pack at '+a.home.name+'. Ask for supplies once a day.')
  g.onSave()
}

