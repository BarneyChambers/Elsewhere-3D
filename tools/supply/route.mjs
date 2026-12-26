import {input,walk,followSketch} from './ground.mjs'
import {dist,add,heading,sub,facing,tileAt} from '../../src/geo.js'
import {items} from '../../src/items.js'
import {postDesk,postAction} from '../../src/relief/work.js'
import {surveyPost,acceptSurvey} from '../../src/relief/survey.js'
import {besidePost} from '../../src/relief/posts.js'
import {currentPost} from '../../src/relief/book.js'
import {takeNearby,withinReach} from '../../src/vicinity.js'
import {wildPatches,patchOffer,wildPicks} from '../../src/wild-signs.js'
import {tradeAction} from '../../src/trade-school.js'
import {campContact} from '../../src/camp-contact.js'
import {planCamp,campRequest} from '../../src/camp-plan.js'
import {campSurvey,useCampSurvey} from '../../src/camp/survey.js'
import {workOrders,campWork} from '../../src/camp/work.js'
import {planLadder} from '../../src/shore/ladders.js'
import {bankPlan,bankStroke} from '../../src/shore/routes.js'
import {firstExpiry} from '../../src/food/freshness.js'
import {project} from '../../src/outlook/projection.js'
import {harvestTime,fishingStock} from '../../src/fieldwork.js'
import {roomFor} from '../../src/packing.js'

// A travelling courier tries one daily delivery. A settled survivor visits
// the first post, sources its order locally and returns to camp to eat.
// Both choose actions from live offers and use the same spending checks.
export function route(g,world,ledger,nomad){
  const {action,skip,tally}=ledger
  function bankOut(){
    if(!g.swimming||g.dead)return
    const plan=bankPlan(g)||(planLadder(g)?{ladder:true,p:g.p}:null)
    if(!plan||plan.ladder&&skip.has('ladder')){tally('bankMiss');return}
    for(let i=0;i<30*120&&g.swimming&&!g.dead;i++){
      if(plan.ladder&&dist(g.p,plan.p)<.38&&planLadder(g)){
        for(let rest=0;rest<180&&(rest<10||g.stamina<18);rest++)g.update(1/30,{...input})
        if(!g.dead)g.update(1/30,{...input,jump:true})
        if(g.vault?.kind==='ladder'){
          while(g.vault&&!g.dead)g.update(1/30,{...input})
          if(!g.swimming&&!g.dead)tally('ladders')
        }
        break
      }
      const stroke=bankStroke(g,plan)
      if(!stroke)break
      g.camYaw=stroke.yaw
      g.update(1/30,{...input,w:true})
    }
    for(let i=0;i<15&&!g.dead;i++)g.update(1/30,{...input})
    tally(g.swimming?'bankMiss':'exits')
  }
  const feet=(p,f,r)=>{
    const reached=walk(g,p,f,r)
    if(!g.swimming)return reached
    bankOut()
    return !g.swimming&&(f?f(g.p,g.y):dist(g.p,p)<1.2)
  }
  const follow=plan=>{
    if(plan.traverse!==undefined){
      if(skip.has('contour'))return false
      tally('contours')
      if(followSketch(g,plan))return true
      bankOut()
      return false
    }
    for(const q of plan.points.slice(1))if(!feet(q,r=>dist(q,r)<.47,{limit:860}))break
    return dist(g.p,plan.p)<.57
  }
  const back=p=>feet(p,x=>dist(x,p)<.86,{limit:2600})
  function turn(f){
    const start=g.camYaw
    for(let i=0;i<18;i++){
      g.camYaw=start+i*Math.PI/9
      const ready=f()
      if(ready)return ready
    }
    return false
  }
  function option(action,id){
    return postDesk(g)?.offers.find(o=>o.action===action&&!o.reason&&(id===undefined||o.id===id))
  }
  function post(key,id){
    let o
    if(['start','deliver','move'].includes(key)&&!skip.has('survey')){
      o=option(key,id)
      for(let i=0;i<3&&!o;i++){
        const plan=surveyPost(g)
        if(!plan)break
        if(plan.metres){
          tally('walkHint')
          if(!follow(plan))break
        }else if(acceptSurvey(g,plan,'face'))tally('turned')
        else break
        o=option(key,id)
      }
    }else o=turn(()=>option(key,id))
    if(!o)return false
    if(!action('post',key,()=>postAction(g,o.key)))return false
    if(key==='draw'||key==='serve')tally('spent',o.cost)
    if(key==='serve')tally('served')
    if(key==='deliver'||key==='stores'||key==='yard'){
      tally('earned',o.change)
      if(key==='deliver')ledger.stuck=0
    }
    if(key==='yard')tally('shifts')
    return true
  }
  function findPost(){
    if(!g.postRun){
      if(post('start'))return true
      const s=g.p
      for(const r of [4,8,14,26]){
        for(let a=0;a<6;a++)if(feet(add(s,facing(a*Math.PI/3),r))&&post('start'))return true
      }
      return false
    }
    return !!besidePost(g)||back(g.postRun.posts.toSorted((a,b)=>dist(g.p,a.p)-dist(g.p,b.p))[0].p)
  }
  // Bias the next leg toward unvisited ground. Keep the same parcel
  // overnight after one failed leg. After two failures try withdrawing
  // it and moving the post, if the desk actually offers both actions.
  function goPost(){
    if(!g.postRun?.letter&&!post('carry'))return false
    const origin=currentPost(g.postRun)
    const {job}=postDesk(g)
    let dir=ledger.dir
    const first=g.p
    const trail=[]
    for(let legs=0;legs<25&&!g.dead;legs++){
      if(post('deliver')){
        ledger.dir=heading(sub(g.p,first))
        return true
      }
      world.populate(g)
      const left=job.metres+6-dist(g.p,origin.p)
      let ok=false
      const start=g.p
      trail.push(start)
      for(const length of [Math.min(85,Math.max(7,left)),32,12]){
        if(ok)break
        for(const angle of [0,.17,-.17,.36,-.36,.69,-.69,.96,-.96,1.25,-1.25,1.54,-1.54,2,-2]){
          const to=add(start,facing(dir+angle),length)
          if(dist(to,origin.p)<dist(start,origin.p)-(length<=32?12:1))continue
          if(trail.some(p=>dist(p,to)<Math.min(5,length*.6)))continue
          const y=g.space.ground(to,g.y)
          if(g.space.solid(to,y,.4,1.75)||g.space.water(to,y)||g.space.room(to,y))continue
          const reached=feet(to,p=>dist(p,to)<1.45,{limit:legs<12?710:1480,retries:2,run:true})
          if(g.dead)return false
          if(reached||dist(g.p,start)>4){
            dir=heading(sub(g.p,origin.p))
            ok=true
            break
          }
        }
      }
      if(!ok)break
    }
    // A failed walk can continue in another direction on the next day.
    ledger.dir=dir+Math.PI*.78
    tally('missed')
    ledger.stuck=(ledger.stuck||0)+1
    if(ledger.stuck>=2){
      if(!skip.has('move')&&!besidePost(g)&&post('return')&&post('move')){
        tally('moved');ledger.stuck=0
        ledger.dir=dir+2.47
        return stores(g.p)
      }
    }
    return false
  }
  function travel(){
    bankOut()
    if(!g.dead&&g.water<63&&!g.bag.water&&besidePost(g)&&g.postRun?.stamps>=3)post('draw','water')
    if(g.postRun?.letter)return goPost()
    if(!findPost()&&(skip.has('move')||!post('move')))return false
    return goPost()
  }
  function stores(origin=ledger.here){
    const loads=postDesk(g).job.loads
    if(post('stores'))return true
    for(const load of loads){
      const test=Object.keys(load).filter(id=>!(g.bag[id]>=load[id]))
      const missing=test.filter(id=>id!=='water'&&id!=='beans'&&id!=='cloth'&&!items[id].place)
      if(test.length!==1||!missing.length)continue
      get(missing[0],load[missing[0]],92)
      if(!back(origin))return false
      if(post('stores'))return true
    }
    if(!skip.has('yard')){
      if(post('yard'))return true
      const work=postDesk(g).offers.find(o=>o.action==='yard'&&o.id===0)
      if(work){
        const id=Object.keys(work.load)[0]
        if(!post('gather'))action('gather',id,()=>tradeAction(g,id))
        if(post('yard'))return true
      }
    }
    return post('relief')
  }
  function collect(container,accept){
    const fits=(p,y)=>withinReach({p,y,space:g.space},container)&&dist(p,container.p)<2.48
    if(!feet(container.p,fits,{limit:940})||g.dead)return false
    let total=0
    for(const [id,count] of Object.entries({...g.peekLoot(container)})){
      const want=Math.min(accept(id),count)
      if(!want)continue
      const taken=action('find',container.kind,()=>takeNearby(g,container.id,id,want))
      total+=taken||0
    }
    return total>0
  }
  // Informed outdoor search. Exact contents can shape the destination,
  // but the survivor must walk into reach and fit the goods in the pack.
  function get(id,n=1,radius=60){
    if(g.bag[id]>=n)return true
    const sites=g.space.nearby(g.p,'containers',radius).filter(f=>!f.room&&g.peekLoot(f)[id])
      .sort((a,b)=>dist(a.p,g.p)-dist(b.p,g.p))
    for(const f of sites.slice(0,5)){
      collect(f,key=>key===id?n-(g.bag[id]||0):0)
      if(g.bag[id]>=n)return true
    }
    return false
  }
  function patch(want){
    const list=wildPatches(g,g.p,62).filter(p=>Object.keys(wildPicks[p.crop].goods).some(want))
    for(const f of list.slice(0,8)){
      const fits=(p,y)=>tileAt(p)===f.key&&dist(p,f.p)<1.85&&Math.abs(f.y-y)<1.1
      if(!feet(f.p,fits,{limit:700})||g.dead||patchOffer(g,f))continue
      if(action('gather',f.crop,()=>tradeAction(g,f.command)))return true
    }
    return false
  }
  function make(id){
    return id!=='cloth'&&g.bag[id]||action('make',id,()=>g.craft(id))
  }
  function use(id){
    return action('use',id,()=>g.use(id))
  }
  function pitch(id){
    if(!g.bag[id])return false
    bankOut()
    if(turn(()=>!planCamp(g,id).reason)&&use(id))return g.structures.at(-1)
    for(let i=0;i<4;i++){
      const plan=campSurvey(g,id)
      if(!plan)return false
      if(plan.metres){
        tally('campDetours')
        if(!follow(plan))return false
        continue
      }
      const ok=useCampSurvey({game:g,data:{groundPlan:plan},startPlacement(type,key,turn){
        const layout=planCamp(g,type,turn)
        return action('pitch',id,()=>g.use(id,{placement:campRequest(layout)}))
      }},'preview')
      if(ok){tally('guidedCamps');return g.structures.at(-1)}
      break
    }
    return false
  }
  const structure=type=>g.structures.find(obj=>obj.type===type&&campContact(g,obj))
  function tend(type,pack=false){
    const b=structure(type)
    if(!b)return false
    const ripe=type==='plot'&&harvestTime(b)<=g.clock
    if(ripe&&roomFor(g,{greens:b.greens??3,seed:2})){
      tally('full')
      if(!skip.has('sort')){
        for(const [id,n] of [['spoiled',0],['seed',3],['clay',0],['gravel',0],['rush',0],['sand',0],['empty',1],['thread',0]]){
          if(!(g.bag[id]>n))continue
          action('drop',id,()=>g.drop(id,g.bag[id]-n))
          if(!roomFor(g,{greens:b.greens??3,seed:2}))break
        }
      }
    }
    return action(pack?'pack':'tend',type,()=>{
      const was=b.created
      g.useBuild(b,pack)
      if(ripe&&b.created===was){tally('missedHarvest');return false}
      return !pack||!g.structures.includes(b)
    })
  }
  function bed(){
    if(structure('bedroll'))return true
    if(!g.bag.bedroll){
      if(!g.bag.thread&&!make('thread'))return false
      if(!make('bedroll'))return false
    }
    return !!pitch('bedroll')
  }
  function bank(origin){
    if(g.nearWater())return true
    const wet=p=>{
      for(let i=0;i<8;i++)if(g.space.water(add(p,facing(i*Math.PI/4),2.7)))return true
    }
    const choices=[]
    for(let r=5;r<=85;r+=3){
      for(let i=0;i<32;i++){
        const to=add(origin,facing(Math.PI*(i*2+r*.032)/32),r)
        if(!g.space.get(to)||g.space.water(to)||!wet(to))continue
        const y=g.space.ground(to,g.y)
        if(!g.space.room(to,y)&&!g.space.solid(to,y,.38,1.74))choices.push(to)
      }
      if(choices.length>=12)break
    }
    for(const q of choices.slice(0,9)){
      if(feet(q,p=>dist(q,p)<1.6&&wet(p),{limit:900})&&g.nearWater())return true
    }
    return false
  }
  function timber(base,n){
    while(!(g.bag.wood>=n)){
      if(!patch(k=>k==='wood'))break
    }
    if(!(g.bag.wood>=n))get('wood',n,120)
    back(base)
    if(!nomad&&!skip.has('yard')&&g.food>38&&g.water>38){
      while(!(g.bag.wood>=n)&&g.postRun?.stamps>=2){
        if(!post('draw','wood'))break
      }
    }
    return g.bag.wood>=n
  }
  function flame(){
    if(g.atFire)return true
    if(!structure('fire')&&!pitch('coldFire')&&make('fire'))pitch('fire')
    if(structure('fire')?.until<=g.clock&&g.bag.wood)tend('fire')
    return g.atFire
  }
  // Use one tray for a surplus pair. Leave fresh greens to eat today and
  // enough stamps for drinking water. Pay for every fire and every log.
  // A travelling player still packs up in the morning, never committing
  // fuel or leaving a half-finished batch behind on this route.
  function preserve(base){
    if(nomad||skip.has('rack')||g.dead||!(g.bag.greens>=3)||g.bag.leafCrisps>=2||
      g.water<48||g.food<41||structure('fire')?.rack)return
    const fire=structure('fire')
    if(!fire&&!g.bag.fire&&!g.bag.coldFire&&!g.bag.matches){
      if(!(g.postRun?.stamps>=4)||!post('draw','matches'))return
    }
    const n=fire?(fire.until>=g.clock+90?0:1):g.bag.fire?0:g.bag.coldFire?1:2
    if(n&&!(g.bag.wood>=n)){
      if(!(g.postRun?.stamps>=n+2)||!timber(base,n))return
    }
    if(!fire&&!pitch('coldFire')&&make('fire'))pitch('fire')
    const s=structure('fire')
    if(!s)return
    if(s.until-g.clock<90){
      const heat=workOrders(g,s).find(o=>!o.reason&&['light','feed'].includes(o.task))
      if(!heat||!action('heat',heat.task,()=>campWork(g,heat.key)))return
    }
    const job=workOrders(g,s).find(o=>!o.source&&o.id==='leafCrisps'&&o.n===1&&!o.reason)
    if(job&&action('load',job.id,()=>campWork(g,job.key)))tally('trays')
  }
  function waterwork(base){
    const fish=!!g.bag.line&&!!g.bag.worms&&g.food<80
    const bottle=g.bag.empty&&g.water<77&&!g.bag.water
    if(!fish&&!bottle)return
    if(bank(base)){
      if(fish){
        const stock=fishingStock(g,g.space.get(g.p)?.fieldwork)
        if(stock.available)use('line')
        else tally('emptyPool')
      }
      if(bottle)use('empty')
    }
    back(base)
  }
  function service(){
    if(g.dead)return
    if(!nomad&&!skip.has('rack')){
      const s=structure('fire')
      if(s?.rack){
        const take=workOrders(g,s).find(o=>o.task==='rack'&&!o.crate&&!o.reason)
        if(take)action('take',s.rack.id,()=>campWork(g,take.key))
      }
    }
    if(g.water<=35&&!g.bag.water)post('serve','water')
    if(g.food<=35&&!g.bag.beans)post('serve','beans')
    const heat=g.warmth<52&&g.degrees<10
    if((heat||g.bag.dirty||g.bag.freshfish)&&flame()){
      if(g.bag.dirty)action('make','water',()=>g.craft('water'))
      if(g.bag.freshfish)action('make','cookedfish',()=>g.craft('cookedfish'))
    }
  }
  // Prioritise sleep, then weather protection. Settled runs invest in
  // growing and collecting during the first six days. All runs eat and
  // refill from available stock, with post service as a last resort.
  function supplies(day){
    const base=nomad?g.p:ledger.here
    const cold=project(g,720)?.low<46||g.degrees<5
    if(!g.bag.bedroll&&!structure('bedroll')){
      const need=g.bag.thread?3:5
      if(!(g.bag.cloth>=need)){
        if(get('rag',1,76))make('cloth')
        get('cloth',need)
      }
      if(!back(base))return
      while(!(g.bag.cloth>=need)){
        if(!post('draw','cloth'))break
      }
    }
    if(cold){
      if(!g.bag.coat){
        if(!get('coat',1,76)&&get('rag',1,71)){
          if(!(g.bag.cloth>=2)&&get('rag',2,84))make('cloth')
          if(!g.bag.thread)make('thread')
          make('coat')
        }
        back(base)
      }
      if(g.bag.coat&&!Object.values(g.equip).includes('coat'))use('coat')
      timber(base,3)
    }
    if(!nomad&&day<=6){
      if(!structure('plot')&&!g.bag.plot){
        timber(base,2)
        if(!get('seed',1)){
          patch(id=>id==='seed')
          back(base)
          if(!g.bag.seed)post('draw','seed')
        }
        make('plot')
      }
      if(!structure('collector')&&!g.bag.collector&&g.bag.empty){
        if(get('tape',1)&&get('scrap',3,103))make('collector')
      }
      back(base)
    }
    if(!nomad&&day>=3&&day%3===0&&g.food<83){
      if(!g.bag.line){
        if(g.bag.thread&&get('wire',1,78))make('line')
        back(base)
        if(!g.bag.line)post('draw','line')
      }
      if(g.bag.line&&!g.bag.worms){
        get('worms',1,115)
        back(base)
      }
    }
    if(!g.dead&&(g.bag.worms||!g.bag.water&&g.bag.empty)&&
      (structure('fire')||g.bag.matches||g.bag.coldFire)){
      waterwork(base)
      if(!g.dead&&(g.bag.dirty||g.bag.freshfish))timber(base,2)
    }
    if(g.water<=60&&!g.bag.water){
      if((!g.bag.dirty||!g.atFire&&!g.bag.wood||g.water<45)&&!get('water')&&!get('berries',2,84)){
        back(base);if(!post('draw','water'))post('serve','water')
      }
    }
    if(g.food<=58&&!g.bag.beans&&!structure('plot')){
      if(!patch(id=>items[id].food>=8&&!items[id].ingredient&&!items[id].risk)&&!get('berries',2,88)&&!get('beans')){
        back(base);post('draw','beans')
      }
    }
    back(base)
    if(!nomad){
      pitch('plot')
      pitch('collector')
      const bottle=structure('collector')
      if(bottle?.litres>=1&&g.bag.empty)tend('collector')
      const plot=structure('plot')
      const hungry=g.food<(g.bag.leafCrisps&&g.water>48?55:77)
      if(plot&&harvestTime(plot)<=g.clock&&hungry&&!g.bag.greens)tend('plot')
      else if(plot&&harvestTime(plot)>g.clock&&g.bag.spoiled){
        if(make('compost'))tend('plot')
      }
    }
    bed()
    preserve(base)
    service()
  }
  function eat(){
    const expiry=id=>firstExpiry(g.perishable[id])??Infinity
    const safe=Object.keys(g.bag).filter(id=>{
      const t=items[id]
      return t.group==='Provisions'&&!t.ingredient&&!t.risk
    }).sort((a,b)=>expiry(a)-expiry(b))
    let n=0
    for(const id of safe){
      const {food=0,water=0}=items[id]
      if(g.food+food>100&&!(g.water<46&&water>3)||g.water+water>100&&!(g.food<46&&food>5)||food<=0&&water<=0)continue
      const reserve=id==='leafCrisps'&&!g.bag.greens&&g.food<77&&g.water>48
      if(!reserve&&g.food>50&&g.water>50&&expiry(id)-g.clock>500)continue
      if(id==='leafCrisps'&&g.water<=37)continue
      if(g.food>65&&water<4&&g.water<50)continue
      if(use(id)&&++n===2)return
    }
  }
  // Two ordinary bedroll rests make an eight-hour night. The rest of
  // an uneventful day passes in bounded awake intervals with food checks.
  function night(target){
    bankOut()
    const b=structure('bedroll')
    const awakeEnd=b?target-480:target
    while(!g.dead&&g.clock<awakeEnd){
      eat()
      service()
      if(!action('awake','',()=>g.advance(Math.min(90,awakeEnd-g.clock))))break
    }
    if(g.dead)return
    if(b){
      for(let i=0;i<2;i++){
        if(g.clock>target-240)break
        eat()
        service()
        const t=g.clock
        tend('bedroll')
        tally('sleep',g.clock-t)
      }
    }
    if(g.clock<target&&!g.dead)action('awake','',()=>g.advance(target-g.clock))
  }
  return {supplies,stores,travel,findPost,night,eat,tend,structure,back}
}
