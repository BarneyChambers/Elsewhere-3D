import {cattleHealth,sheepHealth} from './cattle.js'
import {domestic,species} from './habitats.js'
import {add,dist,sub,tileAt,unit} from './geo.js'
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
// Groups are reseeded every day. The pasture belongs to the herd's
// original sector, even if an animal wanders across a streaming seam.
const pasture=a=>a.sector??tileAt(a.home||a.p)
export function careHistory(g,raw=g.livestock){
  const fed={},hurt={},pastures={}
  for(const [key,day] of Object.entries(raw?.pastures||{})){
    if(Number.isSafeInteger(day)&&day>=g.day-2&&day<=g.day)pastures[key]=day
  }
  if(raw?.day===g.day&&raw.ids&&typeof raw.ids==='object'){
    for(const key of Object.keys(raw.ids).slice(0,640))if(/^\d{1,10}$/.test(key)&&raw.ids[key]===true)fed[key]=true
  }
  if(raw?.day===g.day&&raw.hurt&&typeof raw.hurt==='object'){
    for(const [key,damage] of Object.entries(raw.hurt).slice(0,640)){
      if(/^\d{1,10}$/.test(key)&&Number.isFinite(damage)&&damage>0)hurt[key]=Math.min(maxHurt,damage)
    }
  }
  return {day:g.day,ids:fed,hurt,pastures}
}

function exchange(g,a){
  if(a.down)return {reason:'Animal has fallen'}
  if(a.alert||a.speed>.81)return {reason:'Give the animal some space'}
  const productInfo=product[a.kind]
  const watered=g.livestock.pastures?.[pasture(a)]
  const ready=watered<g.day&&watered>=g.day-2
  if(g.livestock.day===g.day&&g.livestock.ids[a.id]){
    if(watered===g.day)return {reason:'Pasture watered · Return tomorrow'}
    if(ready)return {reason:'Extra produce ready · Feed another animal'}
    if(!g.bag.water)return {reason:'Fed · Bring water for the pasture'}
    const delta={water:-1,empty:1}
    return {reason:roomFor(g,delta),water:true,delta}
  }
  const snack=feed.find(k=>g.bag[k]>0)
  if(!snack)return {reason:'Bring greens, carrots, an apple or a pear'}
  const bottle=a.kind==='dairy-cow'
  if(bottle&&!g.bag.empty)return {reason:'Bring an empty bottle for milk'}
  const delta={[snack]:-1,...(bottle&&{empty:-1}),[productInfo.id]:productInfo.count}
  if(ready){
    const extra={...delta,[productInfo.id]:productInfo.count+1,...(bottle&&{empty:-2})}
    if(!roomFor(g,extra))return {delta:extra,snack,productInfo,bonus:true}
  }
  // Keep the normal exchange available when a second bottle or extra
  // pocket is missing. Another animal can still yield the bonus.
  return {reason:roomFor(g,delta),delta,snack,productInfo,ready}
}

export function farmPrompt(g,push){
  for(const a of g.wildlife.animals){
    if(a.down||!domestic(a.kind)||a.alert||dist(a.p,g.p)>3.16||Math.abs(a.y-g.y)>1.2)continue
    const t=exchange(g,a)
    const name=species[a.kind].label
    const label=t.reason?name+'  ·  '+t.reason:t.water?'Water pasture · 1 bottle for extra produce':
      t.productInfo.verb+(t.bonus?(a.kind==='dairy-cow'?' × 2':' × 3'):'')+'  ·  Feed '+food[t.snack]+
      (t.ready?(a.kind==='dairy-cow'&&g.bag.empty<2?' · Extra needs two bottles':' · Extra needs space'):'')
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
  return {feedTarget:a,care:t,p,y:a.y+species[a.kind].focus*a.size}
}
export function finishCare(g,a,planned){
  if(a.down||!g.wildlife.animals.includes(a)||dist(g.p,a.p)>3.05||a.alert||g.dead||g.stagger>0)return
  const t=exchange(g,a)
  if(t.reason){g.message(t.reason);return}
  if(planned&&(planned.water!==t.water||planned.bonus!==t.bonus||planned.snack!==t.snack))return
  if(g.livestock.day!==g.day)g.livestock=careHistory(g)
  for(const [k,qty] of Object.entries(t.delta))g.give(k,qty)
  if(t.water){
    g.livestock.pastures[pasture(a)]=g.day
    g.sound('pour',a.p)
    g.message('Pasture watered · Feed here in the next two days for extra produce',6)
    g.log('Watered the pasture. Return on Day '+(g.day+1)+' or '+(g.day+2)+' for extra produce.')
    g.onSave()
    return
  }
  if(t.bonus)delete g.livestock.pastures[pasture(a)]
  g.livestock.ids[a.id]=true
  a.stay=5.1
  a.feeding=true
  noteAnimal(g,{a,label:species[a.kind].label,d:dist(g.p,a.p),activity:'Fed by hand'},false,true)
  g.sound(a.kind==='dairy-cow'?'refill':'eat',a.p,.73)
  g.sound({sheep:'bleat',pig:'oink','dairy-cow':'moo'}[a.kind],a.p,.86,a.y,a)
  g.message(t.bonus?{pig:'Found three mushrooms',sheep:'Gathered three reels of thread','dairy-cow':'Filled two bottles with milk'}[a.kind]+
    ' · Watered pasture':t.productInfo.result)
  g.onSave()
}
