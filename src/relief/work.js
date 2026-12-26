import {dist,dist2} from '../geo.js'
import {items} from '../items.js'
import {firstExpiry} from '../food/freshness.js'
import {roomFor} from '../packing.js'
import {nourish} from '../wellbeing.js'
import {phrase} from '../message-format.js'
import {besidePost,postSite} from './posts.js'
import {currentPost,day,opens,postLimit,serial,stampWindow,postTime,receiptLimit} from './book.js'
import {cashLimit,dispatch,stages,stock,signedRun} from './dispatches.js'
import {yardFor,yardMinutes} from './yard.js'
import {depositOffer,tradeAction} from '../trade-school.js'

const available=g=>g.mode==='survival'&&!g.benchmark&&!g.dead&&g.health>0&&!g.trainTrip
const replace=(arr,i,s)=>arr.map((q,j)=>j===i?s:q)
export const startPost=5,carryPost=5,dropPost=5,stockPost=10,lateShift=60,redirect=20

// One stamp buys half the same provisions here or two buy the whole
// bottle or tin to carry. Crockery stays behind, even in a full pack.
const counter=['water','beans']
function serving(g,id){
  const item=items[id]
  const food=(item.food||0)/2,water=(item.water||0)/2
  const full=food?g.food>100-food:g.water>100-water
  return {food,water,reason:full?phrase('post.full','Come back when you need a full serving.'):
    !g.postRun.stamps?phrase('post.price','Need {n} more stamps',{n:1}):''}
}

export function supplies(load){
  return Object.entries(load).map(([id,n])=>items[id].name+(n>1?' × '+n:'')).join(' + ')
}
function shortage(g,load,minutes=stockPost){
  const changes={}
  for(const [id,n] of Object.entries(load)){
    if((g.bag[id]||0)<n)return phrase('post.need','Need {item} × {n}',{item:items[id].name,n:n-(g.bag[id]||0)})
    if(firstExpiry(g.perishable[id])<=g.clock+minutes)
      return phrase('post.spoils','The oldest portion would spoil before handover.')
    changes[id]=-n
  }
  return roomFor(g,changes)
}

// Show the precise price, carry limit and site that the authority checks
// again on receipt. A button from an earlier book cannot place or spend
// anything in the current one. Position is rechecked on real ground.
export function postDesk(g){
  if(!available(g))return
  const book=g.postRun,near=besidePost(g),offers=[],now=Math.floor(g.clock)
  const site=near?{}:postSite(g)
  const unsafe=g.enemies.some(z=>z.hp>0&&dist2(z.p,g.p)<12**2)||g.raids?.danger()
  const danger=unsafe?phrase('post.danger','Get clear of nearby threats first.'):''
  const option=(action,minutes,details={})=>{
    const {place=near,reward=0,id='',reason=''}=details
    const position=place===near?near?.no||0:place?[...place.p,place.y].map(Math.round).join('_'):0
    const key=[serial(g),action,position,id,reward].join('/')
    const change=Math.min(cashLimit-(book?.stamps||0),reward)
    offers.push({...details,key,place,action,minutes,change,reason:reason||danger})
  }
  if(!book){
    option('start',startPost,{place:site.site,reason:site.reason})
    return {offers,danger}
  }
  const job=dispatch(book.count),origin=currentPost(book)
  const ready=opens(book),until=Math.max(0,ready-now)
  if(origin){
    const place=near||site.site
    const metres=Math.floor(dist(origin.p,place?.p||g.p))
    const early=postTime(g)+dropPost-book.letter.sent<=stampWindow
    const reason=site.reason||(metres<job.metres?
      phrase('post.short','The next post must be at least {m} m from departure.',{m:job.metres}):'')
    option('deliver',dropPost,{place,metres,reason,reward:early?2:1,newSite:!near})
    option('return',0)
  }else if(near&&!until){
    job.loads.forEach((load,i)=>option('stores',stockPost,{id:i,load,reward:2,reason:shortage(g,load)}))
    option('carry',carryPost)
    const yard=yardFor(book.count)
    yard?.loads.forEach((load,i)=>option('yard',yardMinutes(i),{
      id:i,load,reward:1,reason:shortage(g,load,yardMinutes(i))
    }))
    if(yard&&(g.bag[yard.id]||0)<yard.loads[0][yard.id]&&!g.bag[yard.prepared]){
      const {square,amount,minutes,reason}=depositOffer(g,yard.id)
      // A confirmation cannot spend the pick on a different square, day
      // or quantity if the player has moved since reading the slip.
      const id=[yard.id,square.replace(':','_'),g.day,amount].join('_')
      option('gather',minutes,{id,material:yard.id,amount,reason})
    }
    if(now-ready>=day)option('relief',lateShift)
  }else if(!near){
    option('move',redirect,{place:site.site,reason:site.reason})
  }
  if(near)for(const id of counter)option('serve',0,{id,cost:1,...serving(g,id)})
  if(near)for(const [id,cost,required] of stock){
    const reason=required>book.count?phrase('post.locked','Opens after {n} handovers',{n:required}):
      book.stamps<cost?phrase('post.price','Need {n} more stamps',{n:cost-book.stamps}):roomFor(g,{[id]:1})
    option('draw',0,{id,cost,reason})
  }
  return {offers,near,job,origin,until,ready,danger}
}

function insertStop(b,site){
  // Retain the home post. On a long route the oldest road stop folds up.
  const [home,...last]=b.posts
  return [home,...last.slice(2-postLimit),site]
}

function receipt(g,work,desk,b){
  const {place,action,change}=work,isRoad=action==='deliver'
  const row={at:postTime(g),place:place.name,method:isRoad?'road':action}
  if(isRoad){
    row.sent=b.letter.sent
    row.metres=work.metres
    b.distance+=row.metres
    if(work.newSite)b.posts=insertStop(b,place)
  }else if(action==='stores'||action==='yard')row.load=work.id
  b.letter=null
  b.count++
  b.stamps+=change
  b.log=[...b.log,row].slice(-receiptLimit)
  g.train(isRoad?'fitness':action==='yard'?'craft':desk.job.skill,action==='relief'?2:5)
  g.mood=Math.min(100,g.mood+(b.count%stages?3:9))
  g.log(desk.job.title+' · '+row.place+' · '+(isRoad?desk.job.road:action==='stores'?desk.job.home:action==='yard'?yardFor(b.count-1).reply:
    phrase('post.watch','You took the spare shift and the workers caught up.')))
  if(b.count%signedRun===0)g.log(phrase('post.complete','All three district cards are signed. Read the reply in Posts → Letters. The high street has opened another round.'))
  if(b.count%stages===0)return phrase('post.reply','Signed card {card} · +{n} stamps · Read Letters',{card:b.count/stages,n:change})
  return phrase('post.signed','Signed · {title} · +{n} stamps',{title:desk.job.title,n:change})
}

export function postAction(g,key){
  if(g.serverReplica||typeof key!=='string'||!available(g))return false
  const desk=postDesk(g),work=desk.offers.find(v=>v.key===key)
  if(!work||work.reason){
    g.message(work?.reason||phrase('post.check','The post changed. Check the current request.'))
    return false
  }
  const {minutes,action,id,place}=work
  if(action==='gather'){
    if(!tradeAction(g,work.material))return false
    g.message(phrase('yard.gathered','Gathered {load} · Choose a shift to sign.',{
      load:supplies({[work.material]:work.amount})
    }),4,'relief')
    return true
  }
  if(minutes&&!g.advance(minutes,'post'))return false
  const b=g.postRun?{...g.postRun,revision:serial(g)+1}:
    {opened:Math.floor(g.clock),revision:1,posts:[place],log:[],count:0,stamps:0,distance:0,letter:null}
  let note
  if(action==='start'){
    note=phrase('post.started','Home post opened · {place}',{place:place.name})
    g.log(note)
  }else if(action==='move'){
    b.posts=replace(b.posts,0,place)
    note=phrase('post.moved','Home pennant moved to {place}',{place:place.name})
  }else if(action==='carry'){
    b.letter={from:place.no,sent:postTime(g)}
    note=phrase('post.depart','Dispatch collected · Go at least {n} m',{n:desk.job.metres})
  }else if(action==='return'){
    b.letter=null
    note=phrase('post.recalled','Dispatch withdrawn. The same request is still open.')
  }else if(action==='serve'){
    g.food=Math.min(100,g.food+work.food)
    g.water=Math.min(100,g.water+work.water)
    nourish(g,id)
    b.stamps-=work.cost
    note=work.food?phrase('post.lunch','A bowl of beans · +{n} food',{n:work.food}):
      phrase('post.drink','A mug of spring water · +{n} water',{n:work.water})
  }else if(action==='draw'){
    if(!g.give(id,1))return false
    b.stamps-=work.cost
    note=phrase('post.taken','Collected · {name}',{name:items[id].name})
  }else{
    if(work.load&&!g.exchange(Object.fromEntries(Object.entries(work.load).map(([k,n])=>[k,-n]))))return false
    note=receipt(g,work,desk,b)
  }
  g.postRun=b
  g.message(note,4,'relief')
  return true
}
