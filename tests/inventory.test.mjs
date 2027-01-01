import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {flat,heavyCargo,world} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {items,contents} from '../src/items.js'
import {fits,incomingSpace,packing,roomFor,slotLimit,storedCount,placeStack} from '../src/packing.js'
import {equipmentComparison} from '../src/equipment-comparison.js'
import {withinReach,vicinity,takeNearby,collectNearby} from '../src/vicinity.js'
import {inventory,requestCampTake} from '../src/inventory.js'
import {menuAction} from '../src/server-actions.js'
import {panel} from '../src/panels.js'
import {actionSlots,useHint} from '../src/hud.js'
import {stamp,packStamp} from '../src/inventory-art.js'
import {clothingManifest,inventoryGear} from '../src/wardrobe/ratings.js'
import {visibleWardrobe} from '../src/wardrobe/gameplay.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {scale} from '../src/geo.js'

function openPack(t,bag,setup){
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  let root
  const panel={
    querySelector:()=>root,
    set innerHTML(html){
      root={html,addEventListener(){},querySelector:()=>({dataset:{}})}
    }
  }
  const controls={}
  globalThis.document={getElementById:id=>id==='panel'?panel:controls[id]??={}}
  const g=world({mode:'explore'}),app={game:g,panelId:'pack',selected:'water'}
  g.bag=bag
  setup?.(g)
  inventory(app)
  function click(inv,detail=1,timeStamp=100,clientX=100,shiftKey=false){
    assert.ok(root.html.includes('data-inv="'+inv+'"'),inv)
    const source=/^(take|carry|outfit):/.test(inv)?vicinity(g)[Number(inv.split(':')[1])]:null
    const target={dataset:{inv},closest(q){
      if(q==='[data-inv]'||q==='.invActions'&&!source)return target
      if(q==='[data-source-id]'&&source)return {dataset:{sourceId:source.f.id}}
      return null
    }}
    root.onclick({target,detail,timeStamp,clientX,clientY:50,shiftKey,preventDefault(){}})
  }
  return {app,g,click,html:()=>root.html,root:()=>root,notice:()=>controls.packNote?.textContent}
}
test('a second click on Drop cannot open Recipes when the last stack action disappears',t=>{
  const {app,g,click}=openPack(t,{water:2})
  app.show=id=>{app.panelId=id}
  click('drop:water')
  click('recipes:water',1,190,101)
  assert.equal(app.panelId,'pack')
  assert.equal(g.bag.water,1)
  assert.deepEqual(vicinity(g).map(s=>s.bag),[{water:1}])
  click('recipes:water',1,650)
  assert.equal(app.panelId,'craft')
})
test('one double-click changes Footwear once, even when the browser resets its click count',t=>{
  const {g,click}=openPack(t,{boots:1})
  assert.equal(g.equip.feet,'boots')
  click('use:boots')
  click('use:boots',2,150)
  assert.equal(g.equip.feet,undefined)
  click('use:boots',1,600)
  click('use:boots',1,710)
  assert.equal(g.equip.feet,'boots')
  assert.equal(g.bag.boots,1)
  click('use:boots',0,720)
  assert.equal(g.equip.feet,undefined)
})
test('a second click on a taken row leaves the next item alone',t=>{
  const {g,click}=openPack(t,{},g=>{
    place(g,'a',[0,0],{water:1})
    place(g,'b',[0,0],{beans:1})
  })
  click('take:0:water')
  click('take:0:beans',2,160)
  assert.deepEqual(g.bag,{water:1})
  assert.deepEqual(vicinity(g).map(s=>s.bag),[{beans:1}])
  click('take:0:beans',1,190,60)
  assert.equal(g.bag.beans,1)
})
test('rapid Shift-clicks can still take one at a time from the same source',t=>{
  const {g,click,html}=openPack(t,{},g=>place(g,'a',[0,0],{water:3}))
  assert.match(html(),/aria-label="Carried weight"[^>]*aria-valuetext="0 of 170 kg"/)
  click('take:0:water',1,100,100,true)
  assert.equal(g.bag.water,1)
  assert.match(html(),/aria-valuetext="0\.5 of 170 kg"/)
  click('take:0:water',2,150,100,true)
  assert.equal(g.bag.water,2)
  assert.match(html(),/aria-valuetext="1 of 170 kg"/)
  assert.deepEqual(vicinity(g).map(s=>s.bag),[{water:1}])
})
test('a closed cupboard appears in Vicinity without search credit and a pickup rechecks visibility',t=>{
  const f={id:'cupboard',name:'Cupboard',p:[0,1.35],y:1.1,kind:'food'}
  const {g,html,click}=openPack(t,{},g=>{
    const d=flat(0,0,[{a:[-.85,.6],b:[.85,.6],r:.05,h:2.6,y:0,door:'pantry'}])
    d.containers.push(f)
    const scene=world({},d)
    g.space=scene.space
    g.space.open.add('pantry')
    g.camYaw=Math.PI/2
  })
  const id=Object.keys(g.peekLoot(f))[0]
  assert(id)
  assert.match(html(),/Cupboard/i)
  assert.match(useHint(g,{action:'search',label:'Search cupboard',item:f},{hints:true}),/Vicinity/)
  assert.equal(g.stats.searched,0)
  assert(!Object.hasOwn(g.cache,f.id))
  g.space.open.delete('pantry')
  click('carry:0:'+id)
  assert.equal(g.stats.searched,0)
  assert(!g.bag[id]&&!g.heldItem)
  assert(!Object.hasOwn(g.cache,f.id))
})

test('all reachable parked vehicles appear regardless of aim, with a fresh check as they move',()=>{
  const g=world({mode:'explore'})
  const vehicle=(id,x)=>({id,model:0,p:[x,-2.4],y:0,yaw:0,u:[0,-1],v:0,hp:100,fuel:100})
  g.vehicles={east:vehicle('east',2.15),west:vehicle('west',-2.15)}
  g.reindex()
  g.cache['boot/east']={water:2};g.cache['boot/west']={beans:1}
  for(const yaw of [0,Math.PI/2,Math.PI]){
    g.camYaw=yaw
    g.updateContext()
    assert.deepEqual(vicinity(g).map(s=>s.f.id).sort(),['boot/east','boot/west'])
  }
  g.vehicles.west.v=14
  assert(!takeNearby(g,'boot/west','beans'))
  assert.equal(g.cache['boot/west'].beans,1)
  assert.equal(takeNearby(g,'boot/east','water'),1)
  g.vehicles.west.v=0
  g.driving='east'
  assert.deepEqual(vicinity(g).map(s=>s.f.id),['boot/east'])
})

test('the same item at the same index in another container is a different pickup',t=>{
  const {g,click}=openPack(t,{},g=>{
    place(g,'a',[0,0],{water:1})
    g.vehicles.car={id:'car',model:0,p:[0,-2.96],y:0,yaw:0,u:[0,-1],v:0,hp:100,fuel:100}
    g.reindex()
    g.cache['boot/car']={water:1}
  })
  click('take:0:water')
  click('take:0:water',1,200)
  assert.equal(g.bag.water,1)
  assert.equal(g.cache['boot/car'].water,1)
  click('take:0:water',1,700)
  assert.equal(g.bag.water,2)
})
test('a double-click on Drop stack cannot drop the automatically selected item',t=>{
  const {app,g,click}=openPack(t,{water:2,beans:1})
  click('stack:water')
  assert.equal(app.selected,'beans')
  click('drop:beans',2,150)
  assert.deepEqual(g.bag,{beans:1})
  assert.deepEqual(vicinity(g).map(s=>s.bag),[{water:2}])
  click('drop:beans',1,700)
  assert.deepEqual(g.bag,{})
})
test('Drink can repeat on the same item, but a quick tap on its replacement cannot use a bandage',t=>{
  const {app,g,click}=openPack(t,{water:2,bandage:2})
  g.water=10
  click('hold:water',0)
  assert.equal(g.heldItem,'water')
  assert.equal(g.water,10)
  click('use:water')
  click('use:water',2,150)
  assert.equal(app.selected,'bandage')
  click('hold:bandage',1,210,101)
  assert.ok(!g.heldItem)
  assert.equal(g.bag.bandage,2)
  click('hold:bandage',0,220)
  click('use:bandage',0,230)
  assert.equal(g.bag.bandage,1)
})
test('an adjacent action stays available immediately after a stack disappears',t=>{
  const {g,click}=openPack(t,{water:2,beans:1})
  click('stack:water')
  click('hold:beans',1,150,40)
  click('use:beans',0,170,40)
  assert.ok(!g.bag.beans)
})

test('moving a nearby bottle to Hands takes exactly one without drinking, then allows drinking or stowing',t=>{
  const {g,click,html}=openPack(t,{},g=>place(g,'bottle',[0,1],{water:2}))
  g.water=15
  click('carry:0:water')
  assert.equal(g.heldItem,'water')
  assert.equal(g.bag.water,1)
  assert.equal(g.water,15)
  assert.equal(vicinity(g)[0].bag.water,1)
  assert.match(html(),/data-inv="use:water"/)
  click('hold:water',0,400)
  assert.ok(!g.heldItem)
  assert.doesNotMatch(html(),/data-inv="use:water"/)
  click('hold:water',1,600)
  click('hold:water',2,640)
  assert.equal(g.heldItem,'water')
  click('use:water',0,900)
  assert.ok(g.water>15)
  assert.ok(!g.heldItem)
  assert.ok(!g.bag.water)
})

function place(g,id,p,loot){
  const f={id,p,kind:'bag',y:.2,name:'Travel bag'}
  g.addDrop(p,'bag',id,loot)
  return {...f,id:'drop/'+id}
}
test('field inventory keeps carried stacks, Hands and worn storage distinct',t=>{
  const {html}=openPack(t,{water:2,pack:1},g=>{
    g.testKit=false
    g.equip={back:'pack'}
    place(g,'bottle',[0,0],{water:3})
  })
  const view=html()
  assert.match(view,/data-source-id="drop\/bottle"[\s\S]*?data-inv="carry:0:water"/)
  assert.match(view,/id="packActor"[\s\S]*?data-zone="hands"[^>]*>[\s\S]*?Drag an item here/)
  assert.match(view,/data-inv="hold:water"/)
  assert.doesNotMatch(view,/data-inv="use:water"/)
  assert.match(view,/data-section="gear"[\s\S]*?data-slot="back" data-held="pack"/)
  assert.match(view,/data-section="cargo-pack"[\s\S]*?0 \/ 180/)
  assert.match(view,/data-section="cargo-pockets"[\s\S]*?1 \/ 120/)
  assert.equal((view.match(/data-zone="bar"/g)||[]).length,13)
  for(const label of ['Health','Stamina','Food','Water','Energy','Warmth'])
    assert.ok(view.includes('role="meter" aria-label="'+label+'"'))
})
test('the held item keeps its use and stow controls when another item is selected',t=>{
  const {html}=openPack(t,{water:2,beans:1},g=>{g.equip={};g.heldItem='beans'})
  const view=html()
  assert.match(view,/data-zone="hands"[\s\S]*?data-held="beans"/)
  assert.match(view,/data-inv="use:beans"[^>]*>Eat</)
  assert.match(view,/data-inv="hold:beans"[^>]*>Stow</)
  assert.match(view,/data-inv="hold:water"[^>]*>Take in hands</)
  assert.doesNotMatch(view,/data-inv="use:water"/)
})
test('new Survival starts with pockets and a separate shoulder position per long prop',()=>{
  const g=world(),layout=packing(g)
  assert.equal(layout.limit,120)
  assert.equal(layout.used,9)
  assert.equal(g.equip.back,undefined)
  assert(g.bag.warden&&g.bag.grouse)
  assert.equal(storedCount('warden',g.bag,g.equip),0)
  assert.equal(packing(world({testKit:false})).used,7)
})
test('compact pockets keep distant stacks visible and expand without moving anything',t=>{
  const {g,app,click,html}=openPack(t,{water:1,radio:1,pack:1},g=>{
    g.equip={back:'pack'}
    g.order=['water']
    g.order[299]='radio'
  })
  const cells=()=>[...html().matchAll(/data-cell="(\d+)"/g)].map(m=>Number(m[1]))
  const before=g.order.slice()
  assert.match(html(),/2 \/ 300 slots/)
  assert.match(html(),/298 free/)
  assert.match(html(),/data-cell="299"[^>]+data-held="radio"/)
  assert.deepEqual(cells(),[0,1,2,3,4,5,120,121,122,123,124,125,294,295,296,297,298,299])
  click('rows')
  assert.deepEqual(cells(),Array.from({length:300},(_,i)=>i))
  assert.match(html(),/aria-expanded="true"/)
  click('rows')
  assert.equal(cells().length,18)
  assert.deepEqual(g.order,before)
  assert.equal(app.packChanged,undefined)
})
test('a full twelve-slot save can take more loot without moving its old stacks',()=>{
  const g=world({testKit:false})
  g.bag={water:1,radio:11}
  const old=JSON.parse(JSON.stringify(g.snapshot()))
  old.order=packing(g).order.slice(0,12).reverse()
  const h=world({saved:validateSurvivor(old)})
  assert.equal(packing(h).used,12)
  assert(h.give('radio',108))
  assert.equal(packing(h).used,120)
  assert.deepEqual(packing(h).order.slice(0,12),old.order)
  assert.equal(packing(h).order[119],'radio:118')
  assert(!h.give('radio'))
})
test('each wearable storage tier is obtainable in ordinary generated loot',()=>{
  const seen=new Set()
  for(let i=0;i<180;i++){
    const a=contents(String(i),'clothes',342)
    assert.deepEqual(a,contents(String(i),'clothes',342))
    Object.keys(a).forEach(id=>seen.add(id))
  }
  const g=world()
  for(const id of ['satchel','pack','ruck','cargo','coat','jacket','vest']){
    assert(seen.has(id))
    assert(g.give(id));assert(g.use(id))
    assert.equal(packing(g).limit,120+items[id].slots)
    assert(g.drop(id))
  }
  assert(g.give('jacket'));assert(g.use('jacket'))
  assert(g.give('cargo'));assert(g.use('cargo'))
  assert(g.give('ruck'));assert(g.use('ruck'))
  assert.equal(slotLimit(g.equip),540)
  assert.equal(g.capacity,290)
})
test('equip directly from Vicinity when full, never lose contents on downgrade, stow or drop',()=>{
  const g=world()
  assert(g.give('radio',111))
  const f=place(g,'south',[0,1],{satchel:1,berries:2,vest:1})
  assert.equal(packing(g).used,120)
  assert.equal(takeNearby(g,f.id,'satchel'),0)
  assert.equal(takeNearby(g,f.id,'satchel',1,true),1)
  assert.equal(packing(g).limit,180)
  assert.equal(takeNearby(g,f.id,'berries',2),2)
  assert.equal(g.use('satchel'),false)
  const store={id:'locker',storage:true}
  g.cache.locker={}
  assert.equal(g.transfer(store,'satchel',1,true),0)
  assert(!g.drop('satchel'))
  assert.equal(g.equip.back,'satchel')
  assert.equal(g.bag.berries,2)
  assert(g.drop('berries',2));assert(g.transfer(store,'satchel',1,true))
  assert(!g.equip.back)
  assert.equal(g.cache.locker.satchel,1)
})
test('taking from a visible source is not directional or repeatable, and previews do not award search credit',()=>{
  const d=flat(),f={id:'closet',name:'Closet',p:[0,1.7],y:1.3,kind:'clothes'}
  d.containers.push(f)
  const g=world({},d)
  const preview=vicinity(g)
  assert.equal(preview.length,1)
  assert.deepEqual(vicinity(g)[0].bag,preview[0].bag)
  assert.equal(g.stats.searched,0)
  const [id,n]=Object.entries(preview[0].bag)[0]
  const had=g.bag[id]||0
  assert.equal(takeNearby(g,'closet',id,n),n)
  assert.equal(g.stats.searched,1)
  assert.equal(takeNearby(g,'closet',id,n),0)
  assert.equal(g.bag[id],had+n)
  g.p=[44,5]
  assert.equal(takeNearby(g,'closet',id),0)
  assert.equal(vicinity(g).length,0)
})
test('nearby items respect walls, open and boarded doors, floors, elevation and interaction distance',()=>{
  const d=flat(0,0,[{a:[-.81,-.4],b:[.81,-.4],r:.052,h:2.6,y:0,door:'front'}])
  const g=world({},d)
  const f=place(g,'a',[0,-.67],{soda:1})
  assert(!withinReach(g,f));assert.equal(vicinity(g).length,0)
  g.space.open.add('front')
  assert(withinReach(g,f))
  g.space.blocked.add('front')
  assert(!withinReach(g,f));g.space.blocked.clear()
  assert(!withinReach(g,{...f,story:1}))
  assert(!withinReach(g,{...f,y:2.7}))
  assert(!withinReach(g,{...f,room:'outside'}))
  assert(!withinReach(g,{...f,p:[2.8,0]}))
  assert.equal(takeNearby(g,f.id,'soda'),1)
  assert.equal(g.drops.length,0)
  assert.equal(takeNearby(g,f.id,'soda'),0)
})
test('Take all fills partial stacks without overfilling or destroying the remainder',()=>{
  const g=world()
  assert(g.give('radio',111))
  const f=place(g,'x',[0,0],{water:5,beans:8,book:2})
  assert.equal(collectNearby(g),4)
  assert.equal(g.bag.water,3)
  assert.equal(g.bag.beans,4)
  assert.deepEqual(g.cache[f.id],{water:4,beans:5,book:2})
  assert.equal(collectNearby(g),0)
  assert.equal(packing(g).used,120)
})
test('Take all counts units on the ground even if several share a stack',()=>{
  for(const n of [1,2]){
    const g=world()
    place(g,'x',[0,0],{beans:n})
    assert.equal(collectNearby(g),n)
    assert.equal(g.messages.at(-1).text,n===1?'Took 1 item':'Took 2 items')
  }
})
test('Search exposes the slot budget, compatible stacks and auto-wear before the first transfer',t=>{
  const {g,html}=openPack(t,{water:2,radio:119})
  g.testKit=false
  g.equip={}
  const f=place(g,'x',[0,-1],{cell:1,water:1,boots:1,wire:2,empty:1,cloth:1,fuse:1})
  f.kind='dropped'
  const show=()=>panel({game:g,panelId:'loot',data:f})
  show()
  assert.match(html(),/aria-valuetext="50\.98 of 170 kg"/)
  assert.match(html(),/120 \/ 120 slots · 0 free/)
  assert.match(html(),/7 stacks<span>More below ↓/)
  assert.match(html(),/data-do="take:cell"[^>]+disabled/)
  assert.match(html(),/Pockets full · free 1 slot/)
  assert.match(html(),/data-do="takeAmount:wire"[^>]+disabled/)
  assert.doesNotMatch(html(),/data-do="take:(water|boots)"[^>]+disabled/)
  assert.equal(g.give('radio',-1),true)
  show()
  assert.match(html(),/aria-valuetext="50\.56 of 170 kg"/)
  assert.match(html(),/119 \/ 120 slots · 1 free/)
  assert.doesNotMatch(html(),/data-do="take:cell"[^>]+disabled/)
  g.cache[f.id]={cell:1}
  show()
  assert.match(html(),/1 stack<span>/)
})
test('filtered luggage still counts hidden gear, and a stale deposit cannot follow a moving boot',t=>{
  const boot={id:'case',name:'Luggage',kind:'crate',storage:true,p:[0,-1],capacity:1.5}
  const {app,g,click,html,notice}=openPack(t,{water:3},g=>{
    g.bootSource=()=>boot
    g.nearbyBoots=()=>[g.bootSource()]
    g.cache.case={coat:1,wire:1}
  })
  app.packScope='supplies'
  inventory(app)
  assert.doesNotMatch(html(),/data-inv="take:0:coat"/)
  assert.match(html(),/Storage weight limit/)
  assert.match(html(),/data-inv="deposit:0" disabled/)
  assert.match(html(),/data-inv="storeAmount:0"[^>]+disabled/)
  panel({game:g,panelId:'loot',data:boot})
  assert.match(html(),/aria-valuetext="1\.5 of 170 kg"/)
  assert.match(html(),/id="stowRows" role="group"/)
  assert.match(html(),/data-do="stow:water"[^>]+disabled/)
  assert.match(html(),/data-do="stowAmount:water"[^>]+disabled/)
  boot.capacity=2
  inventory(app)
  assert.match(html(),/1 fit · Storage weight limit/)
  assert.doesNotMatch(html(),/data-inv="deposit:0" disabled/)
  const sent=[]
  app.online={command:m=>sent.push(m)}
  g.bootSource=()=>({...boot,id:'other'})
  g.cache.other={}
  click('deposit:0')
  assert.equal(g.bag.water,3)
  assert.equal(g.cache.case.water,undefined)
  assert.deepEqual(g.cache.other,{})
  assert.deepEqual(sent,[])
  assert.match(notice(),/out of reach/)
})
test('a right click cannot skip the dehydration warning on a salty ration',t=>{
  const {g,app,root,html,click}=openPack(t,{water:1,crackers:1},g=>{
    g.mode='survival';g.water=2;g.food=26
  })
  const target={closest:selector=>selector==='[data-held]'?{dataset:{held:'crackers'}}:null}
  root().oncontextmenu({target,preventDefault(){}})
  assert.equal(app.selected,'crackers')
  assert.equal(g.bag.crackers,1)
  assert.equal(g.water,2)
  assert.match(html(),/leave you dehydrated/)
  assert.match(html(),/Eat anyway/)
  click('use:crackers',0)
  assert.equal(g.bag.crackers,undefined)
  assert.equal(g.water,0)
})
test('using a final copy follows the next arranged pocket instead of acquisition order',t=>{
  const {g,app,click}=openPack(t,{cloth:1,water:1,wire:1},g=>{
    g.testKit=false;g.equip={};g.order=['cloth','water','wire']
  })
  click('drop:water')
  assert.equal(app.selected,'wire')
  assert.deepEqual(g.bag,{cloth:1,wire:1})
})
test('gear comparisons use the displaced piece, effective condition and actual post-swap capacity',()=>{
  const g=world({testKit:false})
  g.bag={satchel:1,radio:120};g.equip={back:'satchel'}
  const before=structuredClone([g.bag,g.equip])
  const text=equipmentComparison(g,'ruck','source')
  assert.match(text,/Canvas satchel/)
  assert.match(text,/\+180 slots · \+90 kg limit · 121 \/ 360 slots after/)
  assert.match(equipmentComparison(g,'satchel'),/Pockets full/)
  assert.deepEqual([g.bag,g.equip],before)
  const f=place(g,'worn',[0,-1],{ruck:1})
  assert.equal(takeNearby(g,f.id,'ruck',1,true),1)
  assert.equal(packing(g).used,121)
  assert.equal(packing(g).limit,360)
  assert.equal(g.capacity,290)
  g.equip.body='jacket';g.bag.jacket=1
  assert.match(equipmentComparison(g,'coat','source'),/-60 slots · \+11 insulation/)
  g.garments.jacket={wet:100,dirt:0,wear:0}
  assert.match(equipmentComparison(g,'coat','source'),/\+11.9 insulation/)
  assert.match(equipmentComparison(g,'vest','source'),/Infected damage reduction 0% → [1-9]/)
})
test('snapshot row quotes match live transactions for full, partial, hooked and legacy packs',()=>{
  const g=world({testKit:false})
  for(const [bag,equip,testKit] of [
    [{},{},false],[{wire:7,radio:119},{},false],[{lantern:1,warden:1,radio:121},{},false],
    [{...heavyCargo,water:2,wire:2},{},false],[{...heavyCargo,water:3,wire:2},{},false],
    [{satchel:1,radio:179,water:1},{back:'satchel'},false],
    [{wire:2},{back:'ruck'},false],[{radio:8,ammo:50},{},true]
  ]){
    Object.assign(g,{bag,equip,testKit})
    const incoming=incomingSpace(g)
    for(const id of ['water','wire','radio','warden','grouse','lantern','coins','ruck','satchel','ammo','seed','boots','cell']){
      for(const n of [1,2,17,10000]){
        const max=fits(g,id,n)
        const reason=max===n?'':roomFor(g,{[id]:max+1})
        assert.deepEqual(incoming(id,n),{max,reason},JSON.stringify([id,n,bag,equip]))
      }
    }
  }
})
test('spare clothing leaves the worn item in place and reordering survives a save',()=>{
  const g=world()
  g.give('vest');g.use('vest');g.give('coat')
  g.drop('coat')
  assert.equal(g.equip.armour,'vest')
  const slots=packing(g).order
  assert(placeStack(g,'radio',slots.indexOf('water'),slots.indexOf('radio')))
  const h=world({saved:structuredClone(g.snapshot())})
  assert.equal(packing(h).groups[0].cells[0].id,'radio')
  assert.equal(h.equip.armour,'vest')
  assert.equal(vicinity(h)[0].bag.coat,1)
})
test('old weight-only saves expose overflow and can be repaired without losing any stack',()=>{
  const g=world()
  g.bag={radio:123}
  const before=structuredClone(g.snapshot())
  const h=world({saved:before})
  assert.equal(packing(h).groups.at(-1).id,'overflow')
  assert.equal(h.bag.radio,123)
  assert(!h.give('water'))
  assert(h.drop('radio',4))
  assert(h.give('water'))
  assert.equal(packing(h).limit,packing(h).used)
})
test('crafting checks the entire exchange, including slot capacity',()=>{
  const g=world()
  g.bag={cloth:8,radio:119}
  assert(!g.craft('thread'))
  assert.deepEqual(g.bag,{cloth:8,radio:119})
  g.bag.cloth=2
  assert(g.craft('thread'))
  assert.deepEqual(g.bag,{thread:2,radio:119})
  assert(roomFor(g,{thread:-111}))
})
test('a full load keeps the empty bottle on drink, or places it at the feet when slots are exhausted',()=>{
  const g=world()
  g.bag={...heavyCargo,water:2}
  assert.equal(g.load,170)
  assert(g.use('water'));assert.equal(g.bag.empty,1)
  g.water=40;g.bag={water:2,radio:119}
  assert(g.use('water'))
  assert.equal(vicinity(g)[0].bag.empty,1)
})
test('expiry survives container, ground and save transfers, including spoilage while away',()=>{
  const g=world({mode:'explore'})
  const s={id:'crate',storage:true}
  g.cache.crate={};g.give('berries',3)
  const expiry=g.perishable.berries
  g.transfer(s,'berries',2,true)
  g.drop('berries');g.advance(150)
  const h=world({saved:structuredClone(g.snapshot())})
  const f=vicinity(h)[0].f
  takeNearby(h,f.id,'berries')
  assert.equal(h.perishable.berries,expiry)
  assert.equal(h.transfer(s,'berries'),1)
  assert.equal(h.perishable.berries,expiry)
  h.advance(expiry-h.clock+1)
  assert.equal(h.transfer(s,'berries'),0)
  assert.equal(h.cache.crate.spoiled,1)
  assert.equal(h.bag.spoiled,2)
})
test('rest never heals a lethal depletion and spending a relay item returns the mission to collection',()=>{
  const g=world()
  g.health=1;g.food=g.water=0;g.sleep(240)
  assert.equal(g.health,1)
  g.advance(3);g.sleep(240)
  assert.equal(g.health,0)
  const h=world()
  h.readyAtSpawn()
  h.give('cell');h.give('fuse');h.checkMission()
  assert.equal(h.mission.phase,1)
  assert(h.use('cell'))
  assert.equal(h.mission.phase,0)
})

test('collecting with two slots left takes relay parts before mundane loot, even beside a closer case',()=>{
  const tile=flat()
  const caseFile={id:'supplies/4',p:[1.9,0],kind:'clothes',y:.4,name:'Relay supplies'}
  tile.containers.push(caseFile)
  const g=world({},tile)
  g.mission={cache:caseFile.id,phase:0}
  const nearer=place(g,'near',[.2,0],{soap:3})
  assert(g.give('rag'))
  assert(g.give('radio',108))
  assert.equal(packing(g).used,118)
  collectNearby(g)
  assert(g.bag.fuse&&g.bag.cell)
  assert.equal(g.cache[nearer.id].soap,3)
  assert.equal(packing(g).used,120)
})
test('Exploration keeps camping materials by the start once and leaves the bag slot free',()=>{
  const g=world({mode:'explore'})
  g.readyAtSpawn()
  assert(!g.equip.back)
  assert.equal(slotLimit(g.equip),120)
  const camp=g.drops.find(f=>f.name==='Camping supplies')
  assert(camp&&g.cache[camp.id].bedroll)
  g.readyAtSpawn(false,true)
  assert.equal(g.drops.filter(f=>f.id===camp.id).length,1)
})

test('stacks keep exact cells across empty spaces and saves, reflow after closing a bag and never duplicate',()=>{
  const g=world()
  g.bag={satchel:1,water:4,radio:1}
  g.equip={back:'satchel'}
  g.order=packing(g).order
  assert(placeStack(g,'water',179,1))
  assert.equal(packing(g).groups[1].cells[59].n,1)
  assert.equal(packing(g).groups[0].cells[1],null)
  assert(g.give('scrap'))
  assert(placeStack(g,'scrap',9))
  assert(g.give('scrap'))
  assert(!placeStack(g,'scrap',11))
  assert(!placeStack(g,'water',180,0))
  const h=world({saved:validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))})
  assert.equal(packing(h).groups[0].cells[9].n,2)
  assert.equal(packing(h).groups[1].cells[59].key,'water:1')
  assert(h.use('satchel'))
  assert.equal(packing(h).groups.length,1)
  assert.equal(packing(h).used,5)
  h.order=Array(12).fill('water')
  const cells=packing(h).groups[0].cells.filter(Boolean)
  assert.equal(cells.filter(s=>s.id==='water').reduce((a,s)=>a+s.n,0),4)
  assert.equal(new Set(cells.map(s=>s.key)).size,5)
})

test('the single-column Backpack keeps Close and Vicinity above the fold when it overflows',()=>{
  const css=readFileSync(new URL('../src/inventory.css',import.meta.url),'utf8')
  const locker=css.match(/@media\(max-width:685px\)\s*\{\s*\.locker\{([^}]+)\}/)?.[1]||''
  assert.match(locker,/flex-direction:column/)
  assert.match(locker,/align-self:(?:safe center|start)/)
})

test('Vicinity passes vertical scrolling to the Backpack when empty or too short to scroll',t=>{
  const {click,html}=openPack(t,{water:2})
  const empty=/<div class="invScroll" id="nearList"><div class="noVic">.*?Nothing in reach/s
  assert.match(html(),empty)
  click('drop:water')
  assert.doesNotMatch(html(),empty)
  assert.match(html(),/<div class="invScroll" id="nearList"><section class="vicSource".*?data-inv="take:0:water"/s)
  click('take:0:water',1,650)
  assert.match(html(),empty)
  const css=readFileSync(new URL('../src/inventory.css',import.meta.url),'utf8')
  assert.match(css,/\.invScroll\{[^}]*overflow-y:auto[^}]*overscroll-behavior:contain/)
  assert.match(css,/#nearList\{[^}]*overscroll-behavior-y:auto/)
})

test('base clothes explain a visible slot without granting a droppable item or pockets',t=>{
  const {g,click,html}=openPack(t,{},g=>{
    g.outfit='hiker'
    g.equip={}
    place(g,'a',[0,0],{found_jeans:1})
  })
  assert.match(html(),/Trousers · Base outfit · Cargos/)
  assert.match(html(),/Outerwear · Base outfit · Field jacket/)
  assert.match(html(),/Hands · Empty/)
  assert.doesNotMatch(html(),/data-held="cargo"/)
  assert.deepEqual(g.bag,{})
  const start=slotLimit(g.equip)
  click('take:0:found_jeans')
  assert.match(html(),/Trousers · Jeans/)
  assert.equal(slotLimit(g.equip),start+20)
  click('use:found_jeans',1,800)
  assert.match(html(),/Trousers · Base outfit · Cargos/)
  assert.deepEqual(g.bag,{found_jeans:1})
  assert.equal(slotLimit(g.equip),start)
})

test('cosmetic bags and coveralls are labelled without increasing capacity',t=>{
  for(const [preset,cut] of [[5,'Daypack'],[26,'Coveralls']]){
    const {g,html}=openPack(t,{},g=>{
      g.wardrobe=dress(preset,48,-1)
      g.equip={}
    })
    assert(html().includes((preset===5?'Bag':'Trousers')+' · Base outfit · '+cut))
    assert.equal(slotLimit(g.equip),120)
    assert.deepEqual(g.bag,{})
  }
})

test('both loot views preserve a second fabric, displaying the one just equipped',t=>{
  const id='found_jeans',held={color:0x405260,pattern:'plain'}
  const {g,click,html}=openPack(t,{[id]:1},g=>{
    g.equip={}
    g.fabrics={[id]:held}
    const first=place(g,'first',[0,0],{[id]:1}),second=place(g,'second',[0,1],{[id]:1})
    g.storedFabrics[first.id]={[id]:{...held,color:0x5b3955}}
    g.storedFabrics[second.id]={[id]:{...held}}
  })
  const warning='Both fabrics kept'
  assert.match(html(),/aria-label="Take Jeans · Take and equip · Both fabrics kept/)
  assert.equal(html().split('<small class="stackNote">'+warning+'</small>').length,2,'show once and only on the different pair')
  click('take:0:'+id)
  assert.equal(g.bag[id],2)
  assert.equal(g.equip.legs,id)
  assert.deepEqual(g.fabrics[id],{color:0x5b3955,pattern:'plain',spares:[{...held,n:1}]})
  assert(html().includes(warning))
  const source=g.drops[0]
  const show=()=>panel({game:g,panelId:'loot',data:{...source,storage:true}})
  g.storedFabrics[source.id][id].pattern='check'
  show()
  assert.match(html(),/data-do="take:found_jeans".*?<small class="stackNote">Both fabrics kept<\/small>/s)
  assert.match(html(),/data-do="stow:found_jeans".*?<small class="stackNote">Both fabrics kept<\/small>/s)
  g.storedFabrics[source.id][id].color++
  show()
  assert(html().includes(warning))
})

test('a sealed outfit explains hidden gear without losing the item or its pockets',t=>{
  const {g,html}=openPack(t,{found_hoodie:1},g=>{
    g.wardrobe=dress(17,48,-1)
    g.equip={mid:'found_hoodie'}
  })
  assert.match(html(),/Mid layer · Hoodie · Hidden by Coveralls/)
  assert.match(html(),/<strong>Hidden by Coveralls<\/strong>/)
  assert.match(html(),/data-inv="use:found_hoodie"/)
  assert.equal(slotLimit(g.equip),140)
})

test('Take all preserves two different dyes even before picking up the first pair',t=>{
  const id='found_jeans'
  const {g,click,html}=openPack(t,{},g=>{
    for(const i of [1,2]){
      const f=place(g,'pair'+i,[0,i],{[id]:1})
      g.storedFabrics[f.id]={[id]:{color:0x405260+i,pattern:'plain'}}
    }
  })
  assert.match(html(),/Take all keeps each fabric/)
  assert(!html().includes('Both fabrics kept'))
  click('all')
  assert.equal(g.bag[id],2)
  assert.equal(g.fabrics[id].color,0x405261)
  assert.deepEqual(g.fabrics[id].spares,[{color:0x405262,pattern:'plain',n:1}])
  assert(!html().includes('Take all keeps'))
})

test('a wardrobe change refreshes the dye of a shortcut without rebinding it',()=>{
  const g=world({mode:'explore'})
  g.outfit='hiker'
  g.bag={found_hoodie:1}
  g.actionBar[0]='found_hoodie'
  const first=actionSlots(g)
  assert(first.includes(packStamp(g,'found_hoodie')))
  g.wardrobe=dress(110,77,-1)
  const current=actionSlots(g)
  assert.notEqual(current,first)
  assert(current.includes(packStamp(g,'found_hoodie')))
  delete g.wardrobe
  assert.equal(actionSlots(g),first)
})

test('recovered clothing has the same dye before and after pickup for each survivor',t=>{
  const swatches=[]
  for(const rig of ['hiker','female-mechanic','fisherman']){
    const {g,click,html}=openPack(t,{},g=>{
      g.outfit=rig
      g.equip={}
      place(g,'a',[0,0],{found_hoodie:1})
    })
    const art=packStamp(g,'found_hoodie')
    assert(html().includes(art))
    click('take:0:found_hoodie')
    const worn=visibleWardrobe(g).items.find(i=>i.id==='hoodie')
    const dark=scale(worn.color,.78).toString(16).padStart(6,'0')
    assert(decodeURIComponent(art).includes('#'+dark))
    assert(html().includes('Mid layer · Hoodie'))
    assert(html().split(art).length>=3,'same drawing in equipped and detail')
    assert.equal(packStamp(g,'water'),stamp('water'))
    swatches.push(art)
  }
  assert.notEqual(swatches[0],swatches[1])
})

test('original supplies use the same pattern and cut in the pack and on the survivor',()=>{
  const g=world({mode:'explore'})
  for(const rig of ['hiker','female-mechanic','fisherman']){
    g.outfit=rig
    for(const id of ['cargo','scarf','coat','jacket','gloves','boots','trainers','vest']){
      g.equip={[items[id].slot]:id}
      const art=packStamp(g,id),worn=visibleWardrobe(g).items.find(i=>i.id===inventoryGear[id])
      const dark=scale(worn.color,.78).toString(16).padStart(6,'0')
      assert(decodeURIComponent(art).includes('#'+dark),rig+' '+id)
      g.fabrics={[id]:{color:worn.color^0xffffff,pattern:worn.pattern}}
      assert.notEqual(art,packStamp(g,id))
      g.fabrics={}
    }
  }
})

test('Vicinity takes the two missing relay parts across different sources before extra batteries',()=>{
  const g=world()
  g.mission={phase:0,tower:[80,0]}
  assert(g.give('rag'))
  assert(g.give('radio',108))
  assert.equal(packing(g).used,118)
  const near=place(g,'near',[.2,0],{soap:2,cell:7})
  const far=place(g,'far',[1.9,0],{matches:1,fuse:1})
  assert.equal(collectNearby(g),7)
  assert.equal(g.bag.cell,5)
  assert.equal(g.bag.fuse,1)
  assert.equal(g.mission.phase,1)
  assert.deepEqual(g.cache[near.id],{soap:2,cell:2})
  assert.equal(g.cache[far.id],undefined)
  assert.equal(packing(g).used,120)
  assert.equal(collectNearby(g),0)
})

test('Wear set previews replacements, keeps a spare in the bag and a fast second click cannot take the next row',t=>{
  const {g,app,click,html}=openPack(t,{jacket:1},g=>{
    g.equip={body:'jacket'}
    const clothes=clothingManifest(dress(19,20))
    const f=place(g,'chef',[.1,0],Object.fromEntries(Object.keys(clothes).map(id=>[id,1])))
    g.storedFabrics[f.id]=clothes
    place(g,'water',[1,0],{water:1})
  })
  assert.match(html(),/Wear set<\/strong><span>4 pieces · 2\.17 kg · 1 to pack/)
  const code=html().match(/data-inv="(outfit:0:[a-z0-9]+)"/)[1]
  const messages=[]
  app.online={command:m=>messages.push(m)}
  click(code)
  assert.equal(g.equip.body,'found_chefJacket')
  assert.equal(g.bag.jacket,1)
  assert.equal(messages[0].source,'drop/chef')
  assert.equal(messages[0].kind,'outfit')
  assert.equal(messages[0].k,code.split(':')[2])
  assert(!html().includes('data-inv="outfit:'))
  click('take:0:water',2,164)
  assert(!g.bag.water)
  click('take:0:water',1,505)
  assert.equal(g.bag.water,1)
})

test('filtering a mixed pile keeps source selection and bulk actions aligned until the filter is cleared',t=>{
  const {g,app,click,html}=openPack(t,{},g=>{
    place(g,'head',[0,0],{found_toque:1})
    place(g,'body',[1,0],{found_clogs:1,bandage:1,water:2})
    place(g,'food',[2,0],{apple:1})
  })
  assert.match(html(),/Filter nearby stacks/)
  const messages=[]
  app.online={command:m=>messages.push(m)}
  click('filter:supplies')
  assert(!html().includes('take:0:found_toque'))
  assert(!html().includes('take:0:found_clogs'))
  assert(html().includes('Take shown'))
  click('sort:unit')
  click('take:0:bandage')
  assert.equal(messages[0].source,'drop/body')
  assert.equal(g.bag.bandage,1)
  click('all',1,651,240)
  assert.equal(messages[1].k,'supplies')
  assert.equal(g.bag.water,2)
  assert.equal(g.bag.apple,1)
  assert(!g.bag.found_clogs&&!g.bag.found_toque)
  assert(!html().includes('data-inv="all"'))
  assert.match(html(),/No supplies in reach/)
  assert.equal(g.cache['drop/head'].found_toque,1)
  click('filter:clothing')
  assert(!html().includes('take:0:bandage'))
  click('all',1,1575,240)
  assert.equal(g.bag.found_toque,1)
  assert.equal(g.bag.found_clogs,1)
  assert.equal(messages[2].k,'clothing')
  assert.equal(g.drops.length,0)
  click('filter:all')
  assert.match(html(),/Nothing in reach/)
})

test('a supplies pass leaves a clothing-only source unsearched, including its original dye cache',()=>{
  const d=flat()
  const f={id:'linen',p:[0,0],kind:'bag',y:.1,fitting:'wardrobe'}
  d.containers.push(f)
  const g=world({testKit:false},d)
  const peek=g.peekLoot.bind(g)
  g.peekLoot=source=>source===f?{found_toque:1}:peek(source)
  place(g,'mixed',[1,0],{found_clogs:1,bandage:1})
  assert.equal(collectNearby(g,undefined,'supplies'),1)
  assert(!Object.hasOwn(g.cache,f.id))
  assert(!g.storedFabrics[f.id])
  assert.equal(collectNearby(g,undefined,'invalid'),0)
  assert(!g.bag.found_clogs)
})

test('the shopping filter leaves unlisted supplies, possible salvage and excess units for someone else',t=>{
  const {g,app,click,html}=openPack(t,{wire:1},g=>{
    g.equip={}
    g.shopping=[{kind:'item',id:'wire',n:3},{kind:'item',id:'found_clogs',n:1}]
    place(g,'near',[0,0],{coilPhone:1,wire:1,tape:1})
    place(g,'more',[1,0],{wire:5,found_clogs:2})
    place(g,'last',[2,0],{wire:1})
  })
  assert.match(html(),/List · yields Wire/)
  const messages=[]
  app.online={command:m=>messages.push(m)}
  click('filter:needed')
  assert.match(html(),/Take needed/)
  assert.ok(!html().includes('take:0:coilPhone'))
  assert.ok(!html().includes('take:0:tape'))
  click('all',1,900,280)
  assert.equal(messages[0].k,'needed')
  assert.deepEqual(g.bag,{wire:3,found_clogs:1})
  assert.equal(g.equip.feet,undefined)
  assert.deepEqual(g.cache['drop/near'],{coilPhone:1,tape:1})
  assert.deepEqual(g.cache['drop/more'],{wire:4,found_clogs:1})
  assert.equal(g.cache['drop/last'].wire,1)
  assert.match(html(),/No listed items in reach/)
  assert.ok(!html().includes('data-inv="all"'))
  click('filter:all')
  assert.ok(html().includes('take:0:coilPhone'))
})

test('a closer find satisfies the target without opening a second drawer',()=>{
  const d=flat()
  const drawers=[1,2].map(x=>({id:'drawer'+x,p:[x,0],kind:'tools',fitting:'drawers',y:.3}))
  d.containers.push(...drawers)
  const g=world({testKit:false},d)
  g.bag={}
  g.shopping=[{kind:'item',id:'tape',n:1}]
  g.peekLoot=()=>({tape:2})
  g.reveal=f=>{g.cache[f.id]={tape:2}}
  assert.equal(collectNearby(g,undefined,'needed'),1)
  assert.deepEqual(g.bag,{tape:1})
  assert.deepEqual(g.cache.drawer1,{tape:1})
  assert.equal(g.cache.drawer2,undefined)
  assert.equal(collectNearby(g,undefined,'needed'),0)
  assert.equal(g.cache.drawer1.tape,1)
})

test('choosing the spare jacket changes the worn fabric without adding storage or a second item',t=>{
  const id='found_chefJacket',blue={color:0x195388,pattern:'check'},ivory={color:0xf3e9c8,pattern:'plain'}
  const {g,app,click,html}=openPack(t,{[id]:2},g=>{
    g.equip={body:id}
    g.fabrics={[id]:{...blue,spares:[{...ivory,n:1}]}}
  })
  const before=slotLimit(g.equip)
  assert.match(html(),/data-dye="f3e9c8-plain"/)
  click('shade:'+id+':f3e9c8-plain')
  assert.equal(app.selected,id)
  assert.equal(g.bag[id],2)
  assert.equal(g.equip.body,id)
  assert.equal(slotLimit(g.equip),before)
  assert.deepEqual(g.fabrics[id],{...ivory,spares:[{...blue,n:1}]})
  assert.match(html(),/data-dye="195388-check"/)
  click('drop:'+id,1,820)
  assert.deepEqual(g.fabrics[id],blue)
  assert.deepEqual(g.storedFabrics[g.drops.at(-1).id][id],ivory)
  assert(!html().includes('data-inv="shade:'))
})

test('a room-owned Search waits for one host result and leaves other loot on its original path',()=>{
  const game=world({mode:'explore'})
  const source={id:'camp/kit'}
  game.cache[source.id]={wall:1,fire:1}
  const before=structuredClone({bag:game.bag,cache:game.cache})
  const single=menuAction('take','wall',source,1)
  const bulk=menuAction('all','supplies',source)
  for(const accepted of [true,false]){
    const sent=[],notes=[]
    const offer=message=>message?.source===source.id&&(message.cmd==='all'||message.cmd==='take'&&message.k==='wall')
    const app={game,online:{ownsCampTake:offer,command(message){sent.push(message);return accepted}}}
    const request=message=>requestCampTake(app,message,text=>notes.push(text))
    for(const other of [null,menuAction('stow','wall',source),menuAction('take','fire',source),
      menuAction('take','wall',{id:'other'})])assert.equal(request(other),false)
    assert.equal(request(single),true)
    assert.equal(request(bulk),true)
    assert.deepEqual(sent,[single,bulk])
    assert.equal(sent[0].count,1)
    assert.equal(sent[1].k,'supplies')
    assert.deepEqual(notes,Array(2).fill(accepted?'Waiting for supplies':'Pickup unavailable'))
    assert.deepEqual({bag:game.bag,cache:game.cache},before)
  }
  for(const online of [undefined,{command(){assert.fail('ordinary pickup was sent early')}}]){
    assert.equal(requestCampTake({game,online},single,()=>assert.fail('no room owner')),false)
  }
})
