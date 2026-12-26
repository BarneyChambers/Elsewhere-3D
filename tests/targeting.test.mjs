import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world,advance} from './fixture.mjs'
import {add,heading,sub} from '../src/geo.js'
import {objectTarget} from '../src/targeting.js'
import {sideTarget,cycleChoice,cancelChoice,choiceIntent,choiceCaption,offeredChoice} from '../src/interaction-choice.js'
import {action,keyAction} from '../src/server-actions.js'
import {doorHandle} from '../src/interaction.js'

test('missed fittings skip reach casts while centre and side candidates still check obstructions',()=>{
  const p=[0,-1.6],u=[1,0],view={p:[0,0],y:.75,axis:[0,0,-1]}
  for(const fixture of [{type:'switch'},{type:'seat',front:[0,1],floor:0,stand:[0,0],depth:.5},{type:'water'},{type:'desk'}]){
    const item={p,u,y:.75,id:'f',...fixture},room={y:0}
    if(item.type==='desk')room.fittings=[{...item,w:1,h:1,d:1.45,chair:true}]
    const calls=[]
    let blocked=false
    const g={p:view.p,y:0,room,space:{cast:(a,b,to)=>{calls.push(to);return blocked?0:1}}}
    const side={...view,axis:[.8,0,-.6]}
    assert.equal(objectTarget(g,side,item,'fixture',2.5),undefined)
    assert.equal(calls.length,0)
    assert.equal(objectTarget(g,view,item,'fixture',2.5).tier,0)
    assert.deepEqual(calls,[p])
    assert.equal(sideTarget(g,side,item,'fixture',2.5).tier,4)
    blocked=true
    assert.equal(objectTarget(g,view,item,'fixture',2.5),undefined)
    assert.equal(sideTarget(g,side,item,'fixture',2.5),undefined)
  }
})

function entrance(t,id,p,w=1.42,sign=1){
  const u=[sign,0],a=add(p,u,-w/2),b=add(p,u,w/2)
  const f={id,p,w,u,out:[0,-1],a,b,y:0,name:id}
  t.doors.push(f)
  t.solids.push({a,b,y:0,h:2.37,r:.055,door:id})
  return f
}
function look(g,target,y=1.2){
  const [x,z]=sub(target,g.p)
  g.camYaw=heading([x,z])
  g.pitch=Math.atan2(1.23-y,Math.hypot(x,z))
  g.updateContext()
  return g.prompt?.item
}
test('the reticle can select a farther door past a nearer door and a bag at knee height',()=>{
  const t=flat(),near=entrance(t,'Hall',[-1,-.76]),far=entrance(t,'Kitchen',[.16,-2.31])
  const bag={p:[.06,-1.02],id:'bag',y:.22,kind:'bag',name:'Holdall'}
  t.containers.push(bag)
  const g=world({mode:'explore'},t)
  assert.equal(look(g,near.p),near)
  assert.equal(look(g,bag.p,bag.y),bag)
  assert.equal(look(g,far.p),far)
  assert.match(g.prompt.label,/^Open.*Kitchen/)
  g.interact()
  advance(g,2.5)
  assert(g.space.open.has(far.id))
  assert(!g.space.open.has(near.id))
})
test('both door widths and hinge directions require the swung leaf or handle',()=>{
  for(const sign of [1,-1])for(const w of [1.42,1.83]){
    const t=flat(),door=entrance(t,'Market',[0,-4.45],w,sign)
    t.containers.push({p:[.77,-.8],id:'crate',y:.42,kind:'crate',name:'Crate'})
    const g=world({mode:'explore'},t)
    g.space.open.add(door.id)
    assert.equal(look(g,door.p),undefined)
    assert.equal(look(g,door.p,1.8),undefined)
    const handle=doorHandle(door,1,sign)
    assert.equal(look(g,handle.p,handle.y),door)
    assert.match(g.prompt.label,/^Close/)
    assert.notEqual(look(g,[0,1]),door)
    g.p=[0,1]
    assert.notEqual(look(g,door.p),door)
  }
})
test('a visible object through an open frame wins, closing the door hides it again',()=>{
  const t=flat(),door=entrance(t,'Entry',[0,-1.46])
  const pack={p:[0,-2.3],id:'supply',y:.59,kind:'bag',name:'Pack'}
  t.containers.push(pack)
  const g=world({mode:'explore'},t)
  assert.equal(look(g,pack.p,pack.y),door)
  g.space.open.add(door.id)
  assert.equal(look(g,pack.p,pack.y),pack)
  assert.equal(look(g,door.p,1.8),undefined)
  const handle=doorHandle(door,1)
  assert.equal(look(g,handle.p,handle.y),door)
  g.interact()
  advance(g,2.5)
  assert(!g.space.open.has(door.id))
  assert.notEqual(look(g,pack.p,pack.y),pack)
})
test('a wall, a sealed entrance and a door behind the player cannot be used through the camera',()=>{
  const t=flat(),front=entrance(t,'Inside',[0,-2.18])
  entrance(t,'Behind',[0,.92])
  t.solids.push({a:[-3,-1.1],b:[3,-1.1],r:.055,y:0,h:3})
  const g=world({mode:'explore'},t)
  g.aim={p:[0,2.8],y:1.2,axis:[0,0,-1]}
  g.updateContext()
  assert.equal(g.prompt,null)
  g.interact()
  assert(!g.interaction&&!g.space.open.size)
  const a=flat(),blocked=entrance(a,front.id,[0,-1.46])
  const b=world({mode:'explore'},a)
  b.space.blocked.add(blocked.id)
  assert.equal(look(b,blocked.p),undefined)
})
test('nearby surfaces cannot capture E after the centre ray moves off them',()=>{
  const t=flat(),door=entrance(t,'Front',[0,-1.6])
  t.containers.push({id:'bag',p:[.36,-.95],name:'Supplies',kind:'bag',y:.18})
  const g=world({mode:'explore'},t)
  for(const open of [false,true]){
    if(open)g.space.open.add(door.id)
    const handle=doorHandle(door,Number(open))
    assert.equal(look(g,handle.p,handle.y),door)
    g.camYaw=.72
    g.interact() // E has to re-evaluate the old prompt too
    assert(!g.interaction&&!g.prompt)
    assert.equal(g.space.open.has(door.id),open)
    assert.equal(look(g,door.p,3.2),undefined)
    assert.equal(look(g,[.86,-1.6]),undefined)
    if(open)assert.equal(look(g,door.p),undefined)
  }
  const h=doorHandle(door,1)
  g.aim={p:h.p,y:h.y,axis:[0,0,-1],hiddenDoors:new Set([door])}
  g.aim.p=[h.p[0],h.p[1]+2]
  g.updateContext()
  assert.equal(g.prompt,null)
})
test('a shoulder ray behind a wall cannot use a latch clear of the player',()=>{
  const t=flat(),door=entrance(t,'Market',[0,-2])
  t.solids.push({a:[.34,-.8],b:[1,-.8],r:.055,y:0,h:2.7})
  const g=world({mode:'explore'},t)
  assert.equal(look(g,door.p),door)
  g.aim={p:[.56,1.42],y:1.24,axis:[0,0,-1]}
  g.interact()
  assert(!g.prompt&&!g.interaction)
})
test('a post between shoulder and target hides both the direct and cycled offers without blocking the other shoulder',()=>{
  for(const kind of ['bag','raider','collector','partner']){
    const t=flat(),item={p:[.56,-1.95],y:1.24,id:'stock',name:'Supplies',kind,u:[1,0]}
    if(kind==='bag'||kind==='raider')t.containers.push(item)
    const g=world({mode:'explore'},t)
    if(kind==='collector'){
      g.structures=[{...item,type:kind,id:'camp/1',litres:1,y:0,h:1.45,d:.54,w:.65,hp:100,created:g.clock}]
      g.reindex()
    }
    if(kind==='partner')g.partner={...item,y:0,health:90}
    g.aim={p:[.56,1.42],y:1.24,axis:[0,0,-1]}
    g.updateContext()
    const command=choiceIntent(g)
    assert.match(command,/^aim\//)
    g.space.index(t,[{a:[.36,-.8],b:[1,-.8],r:.05,y:0,h:2.7}])
    assert.equal(g.interact(false,command),false,kind)
    assert.equal(g.interactionChoices.length,0)
    g.aim.p=[-.56,1.42]
    g.updateContext()
    assert.ok(offeredChoice(g),kind)
    if(kind==='collector')assert.equal(g.structures[0].litres,1)
  }
})
test('the selected pin and distance point at the open leaf on the left, even with its frame on the right',()=>{
  const t=flat(),door=entrance(t,'Shop',[.29,-2.02],1.83)
  const g=world({mode:'explore'},t)
  g.space.open.add(door.id)
  look(g,[0,-2],1.12)
  const offer=offeredChoice(g)
  assert.equal(offer.item,door)
  assert.ok(offer.doorHit.p[0]<-.35&&door.p[0]>0)
  assert.ok(offer.d<.6)
  assert.match(choiceCaption(g),/^left · 0\.5 m$/)
})
test('two reachable parked cars use the one in view for both E and its boot',()=>{
  const t=flat()
  t.vehicles=[{id:'left',p:[-1.56,-.14],y:0,yaw:0,model:0},{id:'right',p:[1.89,-1.55],y:0,yaw:0,model:1}]
  const g=world({mode:'explore'},t)
  assert.equal(look(g,g.vehicles.left.p),g.vehicles.left)
  assert.equal(look(g,g.vehicles.right.p),g.vehicles.right)
  assert.equal(g.bootSource().vehicle,'right')
  g.interact()
  assert.equal(g.driving,'right')
})

function crowded(){
  const t=flat()
  entrance(t,'Front',[0,-2])
  for(const x of [-.57,.57])t.containers.push({id:'bag'+x,p:[x,-1.34],y:.62,kind:'bag',name:'Holdall'})
  const g=world({mode:'explore'},t)
  g.readyAtSpawn()
  g.p=[0,0];g.y=0
  look(g,[0,-2],1.12)
  return g
}

test('a lone side offer names the reachable door or bag without a one-entry selector',()=>{
  for(const door of [true,false]){
    const t=flat(),p=[.6,-1.65]
    const target=door?entrance(t,'Market',p):{id:'bag',p,y:.64,kind:'bag',name:'Holdall'}
    if(!door)t.containers.push(target)
    const g=world({mode:'explore'},t)
    g.readyAtSpawn()
    g.p=[0,0];g.y=0
    look(g,[-.4,-2])
    assert.equal(g.prompt,null,'the centre ray missed')
    assert.equal(offeredChoice(g)?.item,target)
    assert.match(offeredChoice(g).label,door?/Open.*Market/:/Search.*Holdall/)
    assert.match(choiceCaption(g),/^right · [\d.]+ m$/)
    assert.equal(cycleChoice(g),false)
    assert.equal(cycleChoice(g,-1),false)
    assert.equal(cancelChoice(g),false)
    const command=keyAction('KeyE',false,choiceIntent(g))
    assert(action(g,command))
    assert.equal(g.interaction.obj,target)
  }
})

function openedCrate(){
  const t=flat(),crate={id:'box',name:'Salvage bin',kind:'crate',p:[0,-2.14],y:.28}
  t.containers.push(crate)
  const g=world({mode:'explore'},t),opened=[]
  g.readyAtSpawn()
  g.p=[0,0];g.y=0
  g.cache.box={fuse:1,cell:1}
  g.onPanel=(panel,obj)=>opened.push([panel,obj.id])
  look(g,crate.p,crate.y)
  g.interact(false,choiceIntent(g))
  for(let i=0;i<180&&!opened.length;i++)advance(g,1/60)
  assert.deepEqual(opened,[['loot','box']])
  assert.ok(g.interaction?.done)
  assert.ok(g.p[1]<-1,'the survivor approached the lid')
  assert.equal(g.transfer(crate,'fuse',1),1)
  return {g,opened,crate}
}
test('use after a partial search reopens the same low bin during release and after the clip',()=>{
  const {g,opened}=openedCrate()
  const searched=g.stats.searched
  for(const immediate of [true,false]){
    if(!immediate)advance(g,1)
    g.updateContext()
    assert.equal(offeredChoice(g)?.item.id,'box')
    assert.equal(offeredChoice(g)?.repeat,true)
    assert.ok(action(g,keyAction('KeyE',false,choiceIntent(g))))
    advance(g,1)
    assert.equal(opened.length,immediate?2:3)
    assert.deepEqual(g.cache.box,{cell:1})
    assert.equal(g.stats.searched,searched)
  }
})
test('an empty, blocked or distant search cannot reopen through the previously shown offer',()=>{
  for(const change of ['empty','blocked','distance','turn']){
    const {g,opened}=openedCrate()
    const command=keyAction('KeyE',false,choiceIntent(g))
    if(change==='empty')g.cache.box={}
    if(change==='blocked')g.space.cast=()=>0
    if(change==='distance')g.p=[6,6]
    if(change==='turn')g.camYaw+=Math.PI
    assert.equal(action(g,command),false,change)
    assert.equal(g.lastSearch,null)
    assert.equal(opened.length,1)
  }
})
test('in a crowded doorway cycle either way, cancel for free and use the named object even if order changes',()=>{
  const g=crowded()
  assert.equal(g.prompt.item.id,'Front')
  const before=structuredClone(g.snapshot())
  assert.ok(cycleChoice(g))
  const first=g.prompt.item.id
  assert.match(choiceCaption(g),/left|right/)
  const side=choiceCaption(g).includes('left')
  assert.match(first,/^bag/)
  assert.ok(cycleChoice(g))
  assert.notEqual(g.prompt.item.id,first)
  assert.notEqual(choiceCaption(g).includes('left'),side)
  assert.match(g.prompt.item.id,/^bag/)
  assert.ok(cycleChoice(g,-1))
  assert.equal(g.prompt.item.id,first)
  assert.ok(cancelChoice(g))
  assert.equal(g.prompt.item.id,'Front')
  assert.deepEqual(g.snapshot(),before)
  assert.ok(cycleChoice(g))
  g.camYaw=.1
  g.interact()
  assert.equal(g.interaction.obj.id,first)
  assert.ok(!g.space.open.has('Front'))
})
test('a disappeared or changed offer never redirects Use to the new winner',()=>{
  const g=crowded()
  const offer=choiceIntent(g)
  g.space.open.add('Front')
  look(g,[.57,-1.34],.62)
  assert.equal(g.prompt.item.id,'bag0.57')
  assert.equal(g.interact(false,offer),false)
  assert.ok(!g.interaction&&g.space.open.has('Front'))
  assert.equal(action(g,keyAction('KeyE',false,offer)),false)
  assert.ok(!g.interaction&&g.space.open.has('Front'))
})
test('the selected side offer survives a missing neighbour but releases when its own availability changes',()=>{
  const t=flat()
  for(const x of [-.57,.57])t.containers.push({id:'bag'+x,p:[x,-1.34],y:.62,kind:'bag',name:'Holdall'})
  const g=world({mode:'explore'},t)
  look(g,[0,-2],.65)
  assert.ok(cycleChoice(g))
  const choice=choiceIntent(g),selected=g.prompt.item
  const other=t.containers.find(f=>f!==selected)
  g.cache[other.id]={}
  g.updateContext()
  assert.equal(choiceIntent(g),choice)
  delete g.cache[other.id]
  g.updateContext()
  assert.equal(choiceIntent(g),choice)
  g.cache[selected.id]={}
  assert.equal(g.interact(false,choice),false)
  assert.ok(!g.pinnedChoice&&!g.interaction)
  assert.equal(offeredChoice(g).item,other)
})
test('dedicated play rechecks the selected ID against live reach and never acts on another object',()=>{
  const client=crowded(),server=crowded()
  assert.ok(cycleChoice(client,-1))
  const cmd=keyAction('KeyE',false,choiceIntent(client))
  assert.equal(action(server,cmd),true)
  assert.equal(server.interaction.obj.id,client.prompt.item.id)
  const distant=crowded()
  distant.p=[8,0]
  assert.equal(action(distant,cmd),false)
  assert.equal(action(distant,{...cmd,choice:42}),false)
  assert.ok(!distant.interaction)
})

test('a crowded camp lets the player deliberately collect water or rekindle a fire, without spending on cancel',()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  g.p=[0,0];g.y=0;g.bag={wood:1,empty:1}
  const build=(id,type,x)=>({id,type,p:[x,-1.68],u:[1,0],y:0,h:.64,d:.5,w:.65,hp:100,name:type,created:g.clock})
  const rain={...build('camp/1','collector',.71),litres:1}
  const fire={...build('camp/2','fire',-.71),until:0}
  g.structures=[rain,fire];g.reindex()
  look(g,[0,-1.68],.32)
  assert.equal(g.prompt,null)
  assert.ok(cycleChoice(g))
  assert.ok(cancelChoice(g))
  assert.deepEqual(g.bag,{wood:1,empty:1})
  assert.ok(cycleChoice(g))
  if(g.prompt.item!==rain)cycleChoice(g)
  assert.equal(g.prompt.item,rain)
  g.interact()
  assert.equal(rain.litres,0)
  assert.equal(g.bag.water,1)
  assert.equal(g.bag.wood,1)
  assert.ok(cycleChoice(g))
  if(g.prompt.item!==fire)cycleChoice(g)
  assert.equal(g.prompt.item,fire)
  g.interact()
  assert.ok(fire.until>g.clock)
  assert.ok(!g.bag.wood)
})

test('an empty prompt cannot be turned into an unseen action by movement or delayed delivery',()=>{
  const g=crowded()
  assert.equal(action(g,keyAction('KeyE',false,'')),false)
  assert.ok(!g.interaction)
})
