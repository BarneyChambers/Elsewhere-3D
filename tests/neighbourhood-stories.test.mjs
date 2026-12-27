import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,dist,sub,tile} from '../src/geo.js'
import {bindings} from '../src/key-bindings.js'
import {journalPoint} from '../src/finds.js'
import {findsPanel,bindFinds} from '../src/journal-panel.js'
import {markedPicture,pictureSubject} from '../src/interior-art.js'
import {items,skills} from '../src/items.js'
import {stamp} from '../src/inventory-art.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {applyShared,checkpoint,restoreCheckpoint} from '../src/coop-save.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {action,keyAction} from '../src/server-actions.js'
import {choiceIntent,choiceKey,cycleChoice} from '../src/interaction-choice.js'
import {editions} from '../src/neighbourhood/editions.js'
import {nextEdition,storyAt} from '../src/neighbourhood/records.js'
import {clearFrame,otherImprint} from '../src/neighbourhood/streets.js'
import {pictureHint} from '../src/neighbourhood/stories.js'
import {beginFlightView,eye,flightURL,toggleFlight} from '../src/flight.js'
import {readLocation} from '../src/location.js'
import {walkingRoute} from '../src/walking-route.js'
import {aimAt} from './fixture.mjs'

const visits=[
  ['Salt-1XQQGTC',[10,135],'Cabinet médical Lorier','24 Rue de Neuvaumont','bell','medical'],
  ['Architecture-55',[-278.623,278.542],'6 松宮小路','明野スーパー','initials','pines'],
  ['Halcyon',[-86849.43,28005.46],'12 The Batch','The Old Tea Room','jug','pastoral']
]
const wire=v=>JSON.parse(JSON.stringify(v))
const sectors=new Map()
function sector(seed,i,j){
  const key=seed+'/'+i+'/'+j
  if(!sectors.has(key))sectors.set(key,new Land(new World(seed)).generate(i,j,0))
  return structuredClone(sectors.get(key))
}
function start(index=0,saved,stream=true){
  const [seed,p,name]=visits[index]
  const g=new Game({seed,p,centre:p,town:'Test',yaw:0},{mode:'explore',nonce:47,saved})
  const data=sector(seed,...p.map(tile))
  g.integrate(data)
  if(index===2&&stream)g.integrate(sector(seed,-678,219))
  g.readyAtSpawn(!!saved)
  function face(site){
    const r=data.rooms.find(r=>site?r.id===site.id:r.name===name)
    const plate=markedPicture(r)
    assert.ok(plate&&clearFrame(g.space,r,plate))
    g.p=plate.stand.slice()
    g.y=r.y
    aimAt(g,plate.p,plate.y)
    assert.equal(g.room,r)
    return plate
  }
  face()
  return {g,face,data}
}
function offer(g,step){
  const f=g.interactionChoices.find(v=>v.action==='corner'&&v.item.step===step)
  assert.ok(f,'missing '+step)
  return f
}
function activate(g,step){
  const f=offer(g,step)
  for(let n=0;n<g.interactionChoices.length&&choiceKey(g.prompt)!==choiceKey(f);n++)assert.ok(cycleChoice(g))
  assert.equal(choiceKey(g.prompt),choiceKey(f))
  const intent=choiceIntent(g)
  assert.ok(g.interact(false,intent))
  return intent
}

// Check the actual capsule sweep separately from the room planner. A
// shop aisle can be narrower than the outdoor route checker's .82 m grid.
function walkIn(g,r){
  const space=g.space,door=space.nearby(r.door,'doors',4).find(d=>d.id===r.id)
  const inside=add(door.p,door.out,-.87),outside=add(door.p,door.out,1.06)
  const move=(p,to)=>space.move(p,sub(to,p),r.y,.34,1.74)
  const goal=markedPicture(r).stand
  space.open.add(door.id)
  assert.ok(dist(move(outside,inside),inside)<1e-6)
  space.open.delete(door.id)
  const reach=p=>dist(p,goal)<.78&&dist(move(p,goal),goal)<1e-6
  if(walkingRoute(space,inside,r.y,goal,reach,240).p)return
  const queue=[inside],seen=new Set(),step=.22
  for(let i=0;i<queue.length&&i<1500;i++){
    const p=queue[i]
    if(reach(p))return
    for(const v of [[1,0],[0,1],[-1,0],[0,-1]]){
      const q=add(p,v,step),key=sub(q,inside).map(x=>Math.round(x/step)).join('/')
      if(seen.has(key))continue
      seen.add(key)
      if(space.room(q,r.y)===r&&!space.solid(q,r.y,.34,1.74)&&dist(move(p,q),q)<1e-6)queue.push(q)
    }
  }
  assert.fail('unreachable frame at '+r.name)
}

for(const [i,[seed,,name,other,id,art]] of visits.entries())test(seed+' · a real pair survives a wrong answer and rewards each return once',()=>{
  const {g,face}=start(i),room=g.room
  const book=()=>findsPanel(g,{corner:room.id})
  const before=structuredClone(g.bag)
  const doors=[...g.space.open]
  assert.equal(pictureSubject(room),art)
  walkIn(g,room)
  assert.ok(pictureHint(g))
  assert.match(book(),/Read gold corner/)
  const first=activate(g,'open'),s=g.localStories[0],e=editions[id],copy=e.copies[s.edition]
  assert.deepEqual([s.id,s.from.name,s.from.art,s.to.name],[id,name,art,other])
  assert.deepEqual([...g.space.open],doors)
  assert.equal(storyAt(g,s.to.id),s)
  assert.ok(!pictureHint(g))
  assert.equal(g.interact(false,first),false)
  assert.equal(g.localStories.length,1)
  assert.ok(book().includes(name)&&book().includes(other)&&!book().includes(copy.clue))
  for(const k of ['from','to']){
    const key='c.'+id+'.'+k,p=journalPoint(g,key)
    assert.deepEqual(p,s[k].p)
    assert.notEqual(p,s[k].p)
    assert.ok(book().includes('journalMap:'+key))
  }
  assert.ok(dist(s.from.p,s.to.p)<=112)
  assert.equal(journalPoint(g,'c.'+id+'.constructor'),null)
  face(s.to)
  walkIn(g,g.room)
  assert.ok(pictureHint(g))
  activate(g,'clue')
  assert.ok(book().includes(copy.clue))
  assert.doesNotMatch(book(),/data-corner-pick/)
  face(s.from)
  assert.ok(pictureHint(g))
  assert.equal((book().match(/data-corner-pick/g)||[]).length,2)
  g.mood=67;g.wellbeing.stress=38
  activate(g,1-s.edition)
  assert.equal(s.stage,1)
  assert.ok(s.hint&&book().includes(e.hint)&&!book().includes(copy.ending))
  assert.deepEqual([g.mood,g.wellbeing.stress],[67,38])
  const answer=activate(g,s.edition)
  assert.equal(g.interact(false,answer),false)
  activate(g,'review')
  assert.deepEqual([g.mood,g.wellbeing.stress],[75,28])
  assert.ok(book().includes(copy.ending)&&!book().includes(copy.after))
  const prior=g.skills[e.skill]||0
  face(s.to)
  const seal=activate(g,'seal'),practice=g.skills[e.skill]
  assert.ok(practice>prior&&book().includes(copy.after))
  assert.equal(g.interact(false,seal),false)
  activate(g,'review')
  assert.equal(g.skills[e.skill],practice)
  assert.ok(!pictureHint(g))
  assert.deepEqual(g.bag,before)
  assert.equal(s.stage,3)
  validateSurvivor(wire(g.snapshot()))
})

test('all six camera fragments land in the right rooms. Streaming a missing sector never moves an existing lead',()=>{
  for(const i of [0,1,2]){
    const {g,face}=start(i),to=otherImprint(g,g.room)
    for(const site of [{id:g.room.id},to]){
      const plate=face(site)
      g.pitch=Math.atan2(g.y+eye-plate.y,dist(g.p,plate.p))
      const {point,view}=readLocation(flightURL(g,'file:///game.html'))
      assert.ok(beginFlightView(g,point,view))
      toggleFlight(g)
      g.updateContext()
      assert.ok(!g.flight)
      assert.equal(g.room.id,site.id)
      assert.equal(g.prompt.action,'corner')
    }
  }
  const {g,face}=start(2,undefined,false)
  activate(g,'open')
  const s=g.localStories[0]
  assert.equal(s.to.name,'34 The Batch')
  g.integrate(sector(g.seed,-678,219))
  face(s.to);activate(g,'clue')
  assert.equal(s.stage,1)
  assert.equal(s.to.name,'34 The Batch')
})

test('an exported half-pair survives travel, language-neutral storage and a full log',async()=>{
  const {g}=start()
  const old=wire(g.snapshot())
  assert.ok(!('localStories' in old))
  validateSurvivor(old)
  activate(g,'open')
  const s=g.localStories[0]
  for(let i=0;i<90;i++)g.log('More news')
  const file=await saveWorld(new World(g.seed),{progress:wire(g.snapshot())})
  const {progress,seed}=await readWorldSave(file)
  validateSurvivor(progress,seed)
  assert.deepEqual(progress.localStories,wire(g.localStories))
  assert.ok(!JSON.stringify(progress.localStories).includes(editions[s.id].title))
  const {g:again,face}=start(0,progress)
  again.p=[5000,1000];again.updateContext()
  assert.deepEqual(journalPoint(again,'c.bell.to'),s.to.p)
  assert.ok(findsPanel(again).includes(editions[s.id].title))
  face(s.to);activate(again,'clue')
  face(s.from);activate(again,s.edition)
  assert.equal(again.localStories[0].stage,2)
})

test('occupied, absent and barricaded targets cannot become a new pair. A solo fold has a complete ending',()=>{
  const {g,data}=start(),room=g.room
  const first=otherImprint(g,room)
  assert.ok(first)
  g.localStories=[{id:'spare',from:first}]
  assert.notEqual(otherImprint(g,room)?.id,first.id)
  delete g.localStories
  for(const door of data.doors)if(door.id!==room.id)g.space.blocked.add(door.id)
  assert.ok(!otherImprint(g,room))
  activate(g,'open')
  const s=g.localStories[0]
  assert.equal(s.to,undefined)
  assert.equal(journalPoint(g,'c.bell.to'),null)
  assert.match(findsPanel(g),/Lift the paper fold/)
  activate(g,'clue')
  const before=structuredClone(g.skills)
  g.mood=99;g.wellbeing.stress=3
  activate(g,s.edition)
  assert.deepEqual([g.mood,g.wellbeing.stress],[100,0])
  assert.ok(findsPanel(g).includes(editions[s.id].copies[s.edition].after))
  assert.deepEqual(g.skills,before)
  assert.ok(!g.interactionChoices.some(f=>f.item.step==='seal'))
  validateSurvivor(wire(g.snapshot()))
})

test('all twenty original titles can be discovered, and every edition has distinct evidence, an illustration and an ending',()=>{
  const g={nonce:47,seedInt:12,localStories:[]}
  const business={bell:'pharmacy',saucer:'cafe',scales:'grocery',cuff:'tailor',wheel:'car_repair',
    signal:'electronics',library:'library',curtain:'townhall',ledger:'post_office',onward:'hotel',
    relay:'sports_hall',negative:'art'}
  const settings={jug:{rural:true},lamp:{coast:true},climb:{hillside:true}}
  const titles=new Set(),lines=new Set()
  for(const [id,e] of Object.entries(editions)){
    assert.ok(items[e.art]&&skills[e.skill]&&stamp(e.art).includes('painted'))
    assert.ok(e.question('Four Oaks').includes('Four Oaks'))
    assert.equal(e.copies.length,2)
    assert.notEqual(e.copies[0].answer,e.copies[1].answer)
    for(const c of e.copies)for(const text of [c.clue,c.ending,c.after])lines.add(text)
    titles.add(e.title)
    const variants=new Set()
    for(let i=0;i<100;i++){
      const room={id:'lot'+i,brief:settings[id]||{},type:'home',business:business[id]||'house'}
      const next=nextEdition(g,room)
      if(next?.id===id)variants.add(next.edition)
    }
    assert.equal(variants.size,2,id)
    g.localStories.push({id})
  }
  assert.equal(titles.size,20)
  assert.equal(lines.size,120)
  assert.equal(nextEdition(g,{id:'house',brief:{}}),undefined)
})

test('a full two-address archive travels intact, offers no duplicates and retrieves its oldest story with the letters still visible',()=>{
  const {g}=start(),{g:client}=start()
  activate(g,'open')
  const first=wire(g.localStories[0])
  g.localStories=Object.keys(editions).map((id,i)=>({
    ...first,id,stage:3,from:{...first.from,id:'building/'+i,name:'House '+i},
    to:{...first.to,id:'destination/'+i,name:'Shop '+i}
  }))
  g.updateContext()
  assert.match(offer(g,'open').label,/View picture label/)
  activate(g,'open')
  assert.equal(g.localStories.length,20)
  validateSurvivor(wire(g.snapshot()))
  assert.ok(applyFrame(client,wire(makeFrame(g)),{}))
  assert.deepEqual(client.localStories,g.localStories)
  client.finds=[{item:'letter',title:'A faded note',where:'Harbour',day:1,time:'11:00',text:'First thing Monday.'}]
  const html=findsPanel(client,{}, {cornerId:first.id,cornerOpen:true})
  assert.match(html,/20 of 20 restored/)
  assert.match(html,/40 different doors/)
  assert.match(html,/First thing Monday/)
  assert.ok(html.includes(editions[first.id].title))
  assert.ok(html.includes('journalMap:c.bell.to'))
  assert.ok(html.includes('Shop 0'))
  assert.ok(!html.includes('undefined')&&!html.includes('Where to look next'))
})

// Minimal document fixture for the actual touch handlers. The second press
// is delivered to a new page, as in a browser that resets the click count.
function bind(app){
  const status={},content={contains:b=>b.live}
  const book={querySelector:key=>({'.cornerStatus':status,'.cornerCurrent':content})[key]}
  bindFinds(app,{querySelector:key=>key==='.cornerBook'?book:undefined})
  const tap=(id,timeStamp,detail=1,x=30)=>{
    const b={dataset:{cornerPick:id},live:true}
    const target={closest:()=>b}
    let blocked=false
    book.onclick({target,timeStamp,detail,clientX:x,clientY:10,preventDefault(){blocked=true},stopPropagation(){}})
    return blocked
  }
  return {book,status,tap}
}

test('touch confirmation respects stale focus, remaps and repeated input across rebuilt pages',()=>{
  const {g,face}=start()
  const app={game:g,panelId:'journal',group:'Finds'}
  const old=bindings.map
  try{
    for(const [key,to] of [['use','F9'],['before','F10'],['after','Shift+KeyN']])assert.ok(bindings.assign(key,0,to,true).ok)
    g.space.blocked.add(g.room.id)
    assert.match(findsPanel(g),/press F9/)
    const here=bind(app),open=offer(g,'open').item.id
    here.tap(open,100)
    const same=bind(app),fold=offer(g,'clue').item.id
    assert.ok(same.tap(fold,153))
    assert.ok(same.tap(fold,500,2))
    assert.equal(g.localStories[0].stage,0)
    same.tap(fold,1000)
    assert.match(findsPanel(g),/F10 and Shift \+ N.*F9/)
    const s=g.localStories[0],pick=offer(g,s.edition).item.id
    const {book,status,tap}=bind(app)
    let held=false
    book.onkeydown({repeat:true,code:'Enter',target:{closest:()=>true},preventDefault(){held=true}})
    assert.ok(held)
    g.p=add(g.p,[20,20])
    tap(pick,1600)
    assert.equal(s.stage,1)
    assert.match(status.textContent,/out of reach/)
    face(s.from)
    book.isConnected=false
    tap(pick,2000)
    assert.equal(s.stage,1)
    bind(app).tap(pick,2700)
    assert.equal(s.stage,2)
  }finally{bindings.commit(old)}
})

test('a new host owns the corner channel. No local prediction, stale intent, shared checkpoint or omitted delta pays twice',()=>{
  const {g:server}=start(),{g:client}=start(),{g:guest}=start()
  const tx={},rx={},changes=[]
  activate(client,'open')
  client.serverReplica=true
  rx.refresh=reason=>changes.push(reason)
  const legacy=wire(makeFrame(server,tx))
  delete legacy.localStories
  assert.ok(applyFrame(client,legacy,rx))
  assert.equal(client.localStories,undefined)
  const sent=[]
  const app={game:client,panelId:'journal',group:'Finds',online:{dedicated:true,command:c=>sent.push(c)}}
  client.updateContext()
  const frameOffer=offer(client,'open')
  assert.equal(choiceKey(frameOffer),choiceKey({...frameOffer,label:'Lire le cadre'}))
  assert.notEqual(choiceKey(frameOffer),choiceKey({...frameOffer,item:{...frameOffer.item,id:'another frame'}}))
  const pre=client.mood
  bind(app).tap(offer(client,'open').item.id,1000)
  assert.equal(sent.length,1)
  assert.equal(sent[0].cmd,'key')
  assert.equal(client.localStories,undefined)
  assert.equal(client.mood,pre)
  assert.ok(action(server,sent[0]))
  assert.equal(action(server,sent[0]),false)
  assert.ok(applyFrame(client,wire(makeFrame(server,tx)),rx))
  assert.deepEqual(client.localStories,wire(server.localStories))
  const delta=wire(makeFrame(server,tx))
  assert.equal(delta.localStories,undefined)
  assert.ok(applyFrame(client,delta,rx))
  assert.deepEqual(client.localStories,wire(server.localStories))
  const {personal,shared}=wire(checkpoint(server,true))
  assert.equal(shared.localStories,undefined)
  applyShared(guest,shared)
  assert.equal(guest.localStories,undefined)
  assert.deepEqual(restoreCheckpoint(server,personal,shared).localStories,personal.localStories)
  assert.ok(changes.includes('localStories'))
  delete server.localStories
  assert.ok(applyFrame(client,wire(makeFrame(server,tx)),rx))
  assert.equal(client.localStories,undefined)
})

test('malformed lists, addresses and impossible story stages are rejected before touching a save or server replica',()=>{
  const {g}=start(),{g:client}=start()
  activate(g,'open')
  const saved=wire(g.snapshot()),frame=wire(makeFrame(g)),[s]=saved.localStories
  const badSite=[{id:'constructor'},{id:s.to.id},{p:[1]},{p:[2**42,0]},{name:'\n'},{name:'q'.repeat(73)},
    {year:2026},{art:'constructor'},{offset:[1,2.2]},{offset:[0,-5000]},{label:'forged'}]
  const invalid=[{},['not a record'],[s,s],Array(21).fill(s),...[{stage:4},{minute:-1},{minute:.5},{edition:2},
    {id:'constructor'},{id:'unknown'},{stage:3,to:undefined},{award:true},{hint:true},{hint:3,stage:1},
    {to:{...s.to,p:s.from.p}},{to:{...s.to,p:[0,500]}}].map(change=>[{...s,...change}]),
    ...badSite.map(change=>[{...s,from:{...s.from,...change}}])]
  for(const localStories of invalid){
    assert.throws(()=>validateSurvivor({...saved,localStories}))
    assert.throws(()=>applyFrame(client,{...frame,localStories},{}))
    assert.equal(client.localStories,undefined)
  }
  g.localStories[0].from.name='<b>North & West</b>'
  assert.match(findsPanel(g),/&lt;b&gt;North &amp; West&lt;\/b&gt;/)
  assert.doesNotMatch(findsPanel(g),/<b>North/)
})

test('a changed view, intervening wall, Horde, benchmark and flight all suppress reading, leaving the original focus intact',()=>{
  const {g,face}=start(2)
  const plate=face()
  const picked=choiceIntent(g),side=g.interactionChoices.find(f=>f.action==='search')
  assert.ok(side)
  g.pinnedChoice=choiceKey(side)
  g.updateContext()
  assert.equal(g.prompt.action,'search')
  g.pinnedChoice=null
  const {cast}=g.space
  g.space.cast=()=>0
  assert.ok(!pictureHint(g))
  assert.equal(action(g,keyAction('KeyE',false,picked)),false)
  g.space.cast=cast
  g.camYaw+=Math.PI
  assert.equal(g.interact(false,picked),false)
  assert.ok(!g.localStories&&!g.interaction)
  face()
  for(const [key,value] of [['mode','horde'],['flight',{p:g.p}],['benchmark',true]]){
    const old=g[key]
    g[key]=value
    assert.ok(!pictureHint(g))
    g.updateContext()
    assert.ok(!g.interactionChoices.some(f=>f.action==='corner'))
    g[key]=old
  }
  assert.ok(plate)
})
