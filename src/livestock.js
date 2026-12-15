import {cattleHealth,sheepHealth} from './cattle.js'
import {domestic,species} from './habitats.js'
import {add,dist,sub,unit} from './geo.js'
import {roomFor} from './packing.js'
import {noteAnimal} from './observations.js'

const feed=['greens','carrot','apple','pear']
const maxHurt=Math.max(cattleHealth,sheepHealth)
const food={greens:'greens',carrot:'carrots',apple:'apple',pear:'pear'}
const product={
  sheep:{id:'thread',count:2,verb:'Gather loose wool',result:'Wound the loose fleece into two reels'},
  pig:{id:'mushroom',count:2,verb:'Find mushrooms',result:'The pig rooted up two mushrooms'},
  'dairy-cow':{id:'milk',count:1,verb:'Collect milk',result:'Filled a bottle with milk'}
}
export function careHistory(g,raw){
  const fed={},hurt={}
  if(raw?.day===g.day&&raw.ids&&typeof raw.ids==='object'){
    for(const key of Object.keys(raw.ids).slice(0,640))if(/^\d{1,10}$/.test(key)&&raw.ids[key]===true)fed[key]=true
  }
  if(raw?.day===g.day&&raw.hurt&&typeof raw.hurt==='object'){
    for(const [key,damage] of Object.entries(raw.hurt).slice(0,640)){
      if(/^\d{1,10}$/.test(key)&&Number.isFinite(damage)&&damage>0)hurt[key]=Math.min(maxHurt,damage)
    }
  }
  return {day:g.day,ids:fed,hurt}
}

function exchange(g,a){
  if(a.down)return {reason:'Animal has fallen'}
  if(a.alert||a.speed>.81)return {reason:'Give the animal some space'}
  const productInfo=product[a.kind]
  if(g.livestock.day===g.day&&g.livestock.ids[a.id])return {reason:'Already fed today'}
  const snack=feed.find(k=>g.bag[k]>0)
  if(!snack)return {reason:'Bring greens, carrots, an apple or a pear'}
  const bottle=a.kind==='dairy-cow'
  if(bottle&&!g.bag.empty)return {reason:'Bring an empty bottle for milk'}
  const delta={[snack]:-1,...(bottle&&{empty:-1}),[productInfo.id]:productInfo.count}
  return {reason:roomFor(g,delta),delta,snack,productInfo}
}

export function farmPrompt(g,push){
  for(const a of g.wildlife.animals){
    if(a.down||!domestic(a.kind)||a.alert||dist(a.p,g.p)>3.16||Math.abs(a.y-g.y)>1.2)continue
    const t=exchange(g,a)
    const name=species[a.kind].label
    const label=t.reason?name+'  ·  '+t.reason:t.productInfo.verb+'  ·  Feed '+food[t.snack]
    push(a,'feed',label,2.91)
  }
}
export function offer(g,a){
  const t=exchange(g,a)
  if(t.reason){g.message(t.reason);return null}
  if(g.air||g.swimming||g.attack||g.horde.nearest<2.16||g.speed>1.2){
    g.message('Stand still in a safe spot')
    return null
  }
  a.stay=2.7
  const p=add(a.p,unit(sub(g.p,a.p)),a.radius*1.18)
  // Bring the reach target out to the near side of the animal so the
  // interaction planner never walks into the middle of the body.
  return {feedTarget:a,p,y:a.y+species[a.kind].focus*a.size}
}
export function finishCare(g,a){
  if(a.down||!g.wildlife.animals.includes(a)||dist(g.p,a.p)>3.05||a.alert||g.dead||g.stagger>0)return
  const t=exchange(g,a)
  if(t.reason){g.message(t.reason);return}
  if(g.livestock.day!==g.day)g.livestock=careHistory(g)
  for(const [k,qty] of Object.entries(t.delta))g.give(k,qty)
  g.livestock.ids[a.id]=true
  a.stay=5.1
  a.feeding=true
  noteAnimal(g,{a,label:species[a.kind].label,d:dist(g.p,a.p),activity:'Fed by hand'},false,true)
  g.sound(a.kind==='dairy-cow'?'refill':'eat',a.p,.73)
  g.sound({sheep:'bleat',pig:'oink','dairy-cow':'moo'}[a.kind],a.p,.86,a.y,a)
  g.message(t.productInfo.result)
  g.onSave()
}
