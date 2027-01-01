import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,heavyCargo,input,world} from './fixture.mjs'
import {pockets} from '../src/packing.js'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {dist,heading,sub,tileAt} from '../src/geo.js'
import {standardRules} from '../src/world-rules.js'
import {fieldWalk} from '../src/ground-walk.js'
import {fieldNeeds,gatheringHere,gatherWalk,currentPick} from '../src/gather-walk.js'
import {fieldLink,beginGatherWalk,gatherAtHand,gatheringAction,receiveGathering} from '../src/gather-guide.js'
import {gatheringMarker} from '../src/gather-marker.js'
import {groundReading} from '../src/wild-sign-guide.js'
import {tradeAction,tradePanel} from '../src/trade-school.js'
import {editList,planOrder} from '../src/shopping.js'
import {shoppingPage} from '../src/shopping-panel.js'
import {makeOrderedItem,nextCraft} from '../src/assembly.js'
import {markSurvey,rememberTrip,returnTrips} from '../src/map-return.js'
import {applyRoute,routeIntent} from '../src/itinerary.js'
import {FieldMap} from '../src/map.js'
import {action,menuAction} from '../src/server-actions.js'
import {makeFrame,applyFrame,refreshAfterAction} from '../src/server-frame.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {journalClickGuard,navigateMenu} from '../src/input-keys.js'
import {bindings} from '../src/key-bindings.js'

const wire=o=>JSON.parse(JSON.stringify(o))
const save=g=>validateSurvivor(wire(g.snapshot()))
const request=(g,id,n=1)=>assert(editList(g,planOrder(g,id,n).token))
const page=g=>shoppingPage(g,new Map(),new Map())
function site(i,j,materials){
  const t=flat(i,j)
  t.fieldwork={centre:t.origin,materials:{clay:1,gravel:1,sand:2,rush:2,...materials}}
  return t
}
function field(){
  const g=world({mode:'survival',testKit:false},site(0,0,{gravel:2}))
  g.integrate(site(1,0))
  g.readyAtSpawn(false)
  g.p=[55,0];g.y=0
  g.bag={};g.equip={}
  return g
}
function desk(g){
  const app={game:g,panelId:'journal',group:'Trades',saves:0,
    show(id,data){this.panelId=id;this.data=data;this.group=data?.group},
    close(){this.panelId='pack'},save(){this.saves++;save(g)}}
  app.send=k=>gatheringAction(app,k,()=>{},tradeAction,menuAction)
  app.visit=()=>app.show('journal',gatherAtHand(g))
  app.pick=()=>app.send('take-'+app.data.gather.token)
  app.go=()=>app.send('lead-'+app.data.gather.token)
  app.page=()=>tradePanel(g,app.data?.gather)
  return app
}
function spent(){
  const g=field()
  assert(tradeAction(g,'gravel'))
  request(g,'brick')
  return g
}

test('the brick walk saves the one good gravel square and prices both whole picks before spending anything',()=>{
  const g=field(),app=desk(g)
  request(g,'brick')
  const before=save(g)
  assert.match(page(g),/gatherWalk:list/)
  assert.match(app.page(),/Plan gathering walk/)
  app.panelId='supplies'
  app.send('list')
  assert.equal(app.group,'Trades')
  const plan=app.data.gather
  assert.deepEqual(plan.legs.map(l=>[l.square,l.id,l.amount]),[['0:0','gravel',2],['1:0','clay',1]])
  assert.equal(plan.slots,2)
  assert.equal(plan.load,.34*2+.29)
  assert.equal(plan.complete,2)
  assert.match(app.page(),/Gather River gravel × 2 · 10 min/)
  assert.match(app.page(),/20 min gathering/)
  assert.match(app.page(),/Dashed lines/)
  assert.deepEqual(save(g),before)
  assert(!beginGatherWalk(g,plan))
  app.pick()
  assert.deepEqual(g.bag,{gravel:2})
  assert.deepEqual(g.tradeskills.squares,['0:0'])
  assert.equal(g.clock,before.clock+10)
  assert.equal(app.saves,1)
  assert.match(app.page(),/Gathered River gravel × 2/)
  assert.match(app.page(),/Guide me to the first stop/)
  app.send('take-'+plan.token)
  assert.equal(app.saves,1)
  assert(!g.marker)
})

test('an exhausted square still gives a fresh trail without making shopping or exposing loot mandatory',()=>{
  const g=field(),app=desk(g)
  assert.equal(fieldLink(g),'')
  assert.equal(fieldLink(g,'wire'),'')
  assert.match(fieldLink(g,'sand'),/gatherWalk:sand/)
  assert(tradeAction(g,'clay'))
  g.peekLoot=()=>assert.fail('Unsearched contents')
  assert.match(app.page(),/Find a fresh square/)
  app.send('sand')
  assert.deepEqual(app.data.gather.legs.map(l=>l.id),['sand'])
  app.go()
  assert.equal(app.panelId,'map')
  assert.deepEqual(g.bag,{clay:1})
  assert(!g.shopping)
  g.p=g.marker.slice()
  g.updateGuidance()
  app.visit()
  app.pick()
  assert.match(app.page(),/Pick complete/)
  assert.deepEqual(g.bag,{clay:1,sand:2})
  assert(!g.shopping)
  assert.deepEqual(g.cache,{})
})

test('full stacks send the walker to a smaller yield, and blocked picks never reserve the day',()=>{
  const g=field()
  g.bag={seed:16*(pockets-1),gravel:3}
  assert(editList(g,'item~gravel~0~4'))
  const plan=gatherWalk(g)
  assert.equal(plan.legs[0].square,'1:0')
  assert.equal(plan.legs[0].amount,1)
  assert.equal(plan.slots,pockets)
  g.space.remove('1:0')
  assert(!beginGatherWalk(g,plan))
  assert.match(gatherWalk(g).reason,/Pockets full/)
  g.bag={...heavyCargo,water:2}
  assert.match(gatherWalk(g).reason,/Weight limit/)
  assert(!g.tradeskills)
  assert(!g.marker)
})

test('mixed-age fruit can fill the last pocket during work, so quote the split before spending time or using the square',()=>{
  const g=field(),app=desk(g),start=g.clock
  g.bag={seed:16*(pockets-2),apple:2}
  g.perishable={apple:[[start+3,1],[start+70,1]]}
  const before=save(g)
  app.send('sand')
  assert.match(app.page(),/Food may spoil during the walk. Pockets full/)
  assert(!app.data.gather.legs.length)
  assert.deepEqual(save(g),before)
  g.bag.seed=16*(pockets-3)
  app.send('sand')
  const quote=app.data.gather
  assert.deepEqual(quote.loss,{apple:1})
  assert.equal(quote.slots,pockets)
  assert.match(app.page(),/May spoil before the last pick · .* × 1/)
  assert.deepEqual(g.perishable.apple,[[start+3,1],[start+70,1]])
  app.pick()
  assert.deepEqual(g.bag,{seed:16*(pockets-3),apple:1,spoiled:1,sand:2})
  assert.equal(g.perishable.apple,start+70)
  assert.equal(g.clock,start+10)
  assert.equal(app.saves,1)
})

test('the spoilage forecast covers later legs and an expiry entering the current pick forces a fresh confirmation',()=>{
  const g=field(),app=desk(g),start=g.clock
  request(g,'brick')
  g.bag={seed:16*(pockets-3),apple:2}
  g.perishable={apple:[[start+17,1],[start+70,1]]}
  app.send('list')
  assert.deepEqual(app.data.gather.legs.map(l=>l.id),['gravel'])
  assert(!app.data.gather.loss)
  assert.match(app.page(),/Still needed after this walk · Damp clay × 1/)
  g.clock+=8
  app.pick()
  assert.equal(app.saves,0)
  assert.equal(g.clock,start+8)
  assert(!g.tradeskills)
  assert.deepEqual(g.bag,{seed:16*(pockets-3),apple:2})
  assert.match(app.page(),/pick changed/)
  assert.match(app.page(),/May spoil before the last pick/)
  app.pick()
  assert.equal(app.saves,1)
  assert.deepEqual(g.bag,{seed:16*(pockets-3),apple:1,spoiled:1,gravel:2})
  assert.match(app.page(),/Pockets full/)
})

test('partial plans quote up to three different squares and respect outstanding co-op receipts',()=>{
  const g=field()
  g.integrate(site(0,1))
  g.integrate(site(1,1))
  g.p=[60,60]
  assert(editList(g,'item~rush~0~12'))
  g.coopWorld={pending:new Map([['r',{id:'rush',n:2}]])}
  assert.deepEqual(fieldNeeds(g),{rush:10})
  const plan=gatherWalk(g)
  assert.equal(plan.legs.length,3)
  assert.equal(new Set(plan.legs.map(l=>l.square)).size,3)
  assert.equal(plan.complete,0)
  assert.equal(plan.goods.rush,6)
  assert.equal(plan.slots,2)
  assert.match(tradePanel(g,plan),/Still needed after this walk · River rushes × 4/)
  g.coopWorld.pending.clear()
  assert(!currentPick(g,plan))
  g.coopWorld.pending.set('pending',{id:'rush',n:12})
  assert.deepEqual(fieldNeeds(g),{})
  assert.equal(fieldLink(g),'')
})

test('a stale quantity, list, threatened position or crossing of midnight cannot take or pin a different offer',()=>{
  for(const change of [
    g=>{g.p[0]+=.5},
    g=>{g.space.get(g.p).fieldwork.materials.gravel=3},
    g=>{g.shopping[0].n=2},
    g=>{g.clock+=1440},
    g=>{g.bag.wood=2},
    g=>{g.enemies.push({p:[55,1],hp:100})},
    g=>{g.tradeskills={known:[],day:g.day,squares:['0:0']}}
  ]){
    const g=field(),app=desk(g)
    request(g,'brick')
    app.send('list')
    change(g)
    const {clock,bag,skills}=wire(g.snapshot())
    app.pick()
    assert.equal(app.saves,0)
    assert.equal(g.clock,clock)
    assert.deepEqual(g.bag,bag)
    assert.deepEqual(g.skills,skills)
    assert(!g.marker)
    assert.match(app.page(),/pick changed/)
  }
})

test('even a tiny movement across a boundary cannot turn a quoted pick into a different square or yield',()=>{
  const g=field(),app=desk(g)
  g.p=[63.998,0]
  app.send('gravel')
  assert.equal(app.data.gather.legs[0].amount,2)
  g.p=[64.002,0]
  app.pick()
  assert.equal(app.saves,0)
  assert(!g.tradeskills&&!g.bag.gravel)
  assert.match(app.page(),/pick changed/)
  assert.equal(app.data.gather.legs[0].amount,1)
  app.pick()
  assert.equal(g.bag.gravel,1)
  assert.deepEqual(g.tradeskills.squares,['1:0'])
})

test('a daily limit, night rollover, wrong floor and disabled modes cannot start a false walk',()=>{
  const g=field()
  request(g,'brick')
  for(const flag of ['seat','driving','board','passenger','swimming','flight','air','vault','support','descent','pilot','helm','trainTrip','evading']){
    const was=g[flag]
    g[flag]=true
    assert.match(gatherWalk(g).reason,/ground/,flag)
    g[flag]=was
  }
  g.y=3
  assert.match(gatherWalk(g).reason,/ground/)
  g.y=0
  g.tradeskills={known:[],day:g.day,squares:Array.from({length:143},(_,i)=>i+':7')}
  assert.equal(gatherWalk(g).legs.length,1)
  g.tradeskills.squares.push('144:8')
  assert.match(gatherWalk(g).reason,/tomorrow/)
  g.tradeskills.squares=[]
  g.clock=1437
  assert.equal(gatherWalk(g).legs.length,1)
  assert.match(tradePanel(g),/towards tomorrow/)
  assert(tradeAction(g,'clay'))
  assert.equal(g.day,2)
  assert.equal(g.tradeskills.day,2)
  assert(!tradeAction(g,'gravel'))
  g.mode='horde'
  assert(!fieldLink(g,'rush'))
  assert(!gatherWalk(g).legs.length)
  g.mode='survival';g.benchmark=true
  assert(!fieldLink(g))
})

test('dry steps find a bend around an obstacle and reject a sealed channel, wall or missing sector',()=>{
  const g=spent()
  g.p=[50,0]
  g.space.water=p=>p[0]>55&&p[0]<60&&Math.abs(p[1])<4
  const plan=gatherWalk(g),first=plan.legs[0]
  assert(first.path.p.length>2)
  assert(fieldWalk(g,first.path.p,'gather'))
  const old=g.marker=[-40,0]
  g.space.water=p=>p[0]>55&&p[0]<60
  assert(!beginGatherWalk(g,plan))
  assert.equal(g.marker,old)
  assert.match(gatherWalk(g).reason,/No short dry walk/)
  g.space.water=()=>false
  g.space.solid=p=>p[0]>53&&p[0]<58
  assert(!gatherWalk(g).legs.length)
  g.space.solid=()=>false
  g.space.room=p=>p[0]>53&&p[0]<58?{id:'house'}:null
  assert(!gatherWalk(g).legs.length)
  g.space.room=()=>null
  g.space.remove('1:0')
  assert(!gatherWalk(g).legs.length)
})

function corner(){
  const g=field()
  g.p=[56,55]
  g.tradeskills={day:g.day,known:[],squares:['0:0']}
  g.integrate(site(0,1,{gravel:2}))
  g.space.water=p=>p[0]>59&&p[1]>59
  request(g,'brick')
  return g
}

test('two banks separated by a flooded corner share a safe junction and keep the numbered stops when approached off centre',()=>{
  const g=corner(),app=desk(g)
  app.send('list')
  const initial=app.data.gather
  assert.equal(initial.complete,2)
  assert.deepEqual(initial.legs.map(l=>l.id),['clay','gravel'])
  const second=initial.legs[1].path
  assert.deepEqual(second.p[1],initial.origin)
  assert.match(app.page(),/along the trail/)
  assert(!fieldWalk(g,[second.p[0],second.p.at(-1)],'gather'))
  app.go()
  g.p=[g.marker[0]-.55,g.marker[1]]
  g.updateGuidance()
  app.show('journal',{group:'Trades'})
  assert.match(app.page(),/Check this stop/)
  app.send('here')
  assert.equal(app.data.gather.legs[0].id,'clay')
  assert.deepEqual(app.data.gather.legs[1].path.p.at(-1),second.p.at(-1))
  app.pick()
  const next=app.data.gather.legs[0]
  assert.equal(next.id,'gravel')
  assert.deepEqual(next.path.p[0],g.p)
  assert.deepEqual(next.path.p.at(-1),second.p.at(-1))
  assert(fieldWalk(g,next.path.p,'gather'))
  app.go()
  g.p=g.marker.slice()
  g.updateGuidance()
  app.visit();app.pick()
  assert.deepEqual(g.bag,{clay:1,gravel:2})
})

test('a changed bank or a delivery while travelling invalidates the remaining sketch without taking a substitute',()=>{
  for(const change of ['flood','delivery']){
    const g=corner(),app=desk(g)
    app.send('list');app.go()
    g.p=g.marker.slice();g.updateGuidance()
    if(change==='flood'){
      app.visit()
      g.space.water=p=>p[1]>59
      app.pick()
      assert.deepEqual(g.bag,{clay:1})
      assert(!app.data.gather.legs.length)
      assert.match(app.page(),/No short dry walk/)
    }else{
      g.bag.clay=1
      app.visit()
      assert.match(app.page(),/That material is covered/)
      assert(!app.data.gather.legs.length)
      assert.equal(app.saves,0)
      app.send('list')
      assert.equal(app.data.gather.legs[0].id,'gravel')
      assert.deepEqual(g.tradeskills.squares,['0:0'])
    }
    assert(!g.marker)
    assert(!g.bag.gravel)
  }
})

test('a dry bank that would flood before the pick finishes is excluded on planning and on acceptance',()=>{
  const g=spent()
  const t=g.space.get([75,0])
  t.bands=new Uint8Array(128*128).fill(103)
  g.clock=350
  const plan=gatherWalk(g)
  assert.equal(plan.legs[0].id,'clay')
  // The bank stays dry for ten minutes but not for the walk plus work.
  g.clock=355
  assert(!beginGatherWalk(g,plan))
  assert.match(gatherWalk(g).reason,/Water rising/)
  g.clock=362.3
  assert(!beginGatherWalk(g,plan))
  assert(!gatherWalk(g).legs.length)
  assert.deepEqual(g.tradeskills.squares,['0:0'])
})

test('the forecast includes previous stops, midnight and the actual exploration clock rate',()=>{
  const g=field()
  request(g,'brick')
  g.space.get([75,0]).bands=new Uint8Array(128*128).fill(103)
  g.clock=350
  // Take the tidal clay first and walk back, rather than suggesting
  // the shorter gravel-first order that would miss the low water.
  const early=gatherWalk(g)
  assert.deepEqual(early.legs.map(l=>l.id),['clay','gravel'])
  assert.deepEqual(early.legs.map(l=>l.square),['1:0','0:0'])
  assert(tradeAction(g,'gravel'))
  g.clock=1420
  const last=gatherWalk(g)
  assert.equal(last.legs.length,1)
  g.clock=1438
  assert(!beginGatherWalk(g,last))
  assert.match(gatherWalk(g).reason,/midnight/)
  g.mode='explore';g.climateControl={rate:0}
  const paused=gatherWalk(g)
  assert.equal(paused.legs.length,1)
  g.climateControl.rate=60
  assert(!beginGatherWalk(g,paused))
  assert.match(gatherWalk(g).reason,/midnight/)
  assert.deepEqual(g.bag,{gravel:2})
})

test('field guidance, return history and native saves leave an ordinary waypoint without the transient quote',()=>{
  const g=spent(),app=desk(g)
  const old=[-30,-4]
  markSurvey(g,old,'Old road')
  applyRoute(g,{mode:'walk',p:[g.p.slice(),old.slice()]})
  rememberTrip(g,'Old road')
  assert.equal(routeIntent(g).mode,'walk')
  app.send('list')
  assert.deepEqual(g.marker,old)
  app.go()
  g.updateGuidance()
  assert.match(g.directions.text,/Damp clay × 1/)
  assert.match(FieldMap.prototype.routeStatus.call({g},null),/Journal → Trades/)
  assert(!routeIntent(g))
  const trip=[...returnTrips(g)].find(t=>t.name==='Old road'&&!t.origin)
  assert.deepEqual(trip.p,old)
  assert.equal(trip.mode,'walk')
  const saved=save(g)
  assert.deepEqual(saved.marker,g.marker)
  assert(!Object.hasOwn(saved,'route'))
  assert(!Object.hasOwn(saved,'navigation'))
  const h=world({saved},site(0,0))
  h.integrate(site(1,0))
  assert.deepEqual(h.marker,g.marker)
  assert(!h.route&&!gatheringMarker(h))
  assert.deepEqual(h.tradeskills,g.tradeskills)
  assert.equal(gatherWalk(h).legs[0].id,'clay')
  markSurvey(g,trip.p,trip.name)
  app.show('journal',{group:'Trades'})
  app.send('end')
  assert.deepEqual(g.marker,old)
  assert(!g.route)
  assert(!gatheringMarker(g))
})

test('live blockage and arrival agree with the remapped shortcut and collecting early clears the stake',()=>{
  const g=spent(),app=desk(g),keys=bindings.save()
  try{
    assert(bindings.assign('journal',0,'IntlBackslash',true).ok)
    bindings.layout='fr'
    app.send('list');app.go()
    g.space.water=p=>p[0]>58&&p[0]<60
    g.updateGuidance()
    assert(g.directions.blocked)
    assert.match(g.directions.text,/Trades/)
    assert.match(FieldMap.prototype.routeStatus.call({g},null),/Trail blocked/)
    assert(!gatherAtHand(g))
    g.space.water=()=>false
    g.p=[65,0]
    g.crouch=true
    assert.equal(gatheringHere(g).id,'clay')
    assert.match(groundReading(g,false),/&lt;<\/kbd> → Trades/)
    app.visit()
    app.pick()
    assert.deepEqual(g.bag,{gravel:2,clay:1})
    assert(!g.route&&!g.marker&&!gatheringMarker(g))
    assert(!gatherAtHand(g))
    assert.match(app.page(),/findGoods:planning/)
    assert(!fieldLink(g))
  }finally{bindings.load(keys)}
})

test('ending, leaving, picking something else or changing the day drops only this walk',()=>{
  for(const how of ['end','leave','take','day']){
    const g=spent(),app=desk(g)
    app.send('list');app.go()
    assert(gatheringMarker(g))
    if(how==='end'){
      app.show('journal',{group:'Trades'})
      assert.match(app.page(),/End gathering walk/)
      app.send('end')
    }
    if(how==='leave'||how==='take'){
      g.p=g.marker.slice()
      g.updateGuidance()
      assert(!g.marker)
      assert(gatheringHere(g))
      assert(gatheringMarker(g))
      if(how==='leave')g.p[0]+=7
      else assert(tradeAction(g,'sand'))
    }
    if(how==='day')g.clock+=1440
    g.updateGuidance()
    assert(!g.marker&&!g.route&&!g.routePlan,how)
    assert(!gatheringMarker(g))
    assert(!gatherAtHand(g))
    assert(!g.bag.clay)
  }
})

test('a route set independently of the old walk keeps its marker and guidance',()=>{
  const g=spent()
  assert(beginGatherWalk(g,gatherWalk(g)))
  const marker=g.marker=[-10,0],route=g.route=[g.p.slice(),marker]
  g.updateGuidance()
  assert(!g.routePlan)
  assert.strictEqual(g.marker,marker)
  assert.strictEqual(g.route,route)
  assert(g.directions)
  assert(!gatheringMarker(g))
})

test('a dedicated field pick sends only the old trade key, never predicts pack or XP, and survives host rejection',()=>{
  const g=field(),server=field(),other=field()
  for(const actor of [g,server])request(actor,'brick')
  const app=desk(g),sent=[],context={},remote={},client={refresh:()=>receiveGathering(app)}
  g.serverReplica=true
  app.online={dedicated:true,command:m=>sent.push(wire(m))}
  applyFrame(g,wire(makeFrame(server,context)),client)
  makeFrame(other,remote)
  const start=g.clock,skills={...g.skills}
  app.send('list')
  app.pick()
  assert.deepEqual(sent,[{cmd:'trade',k:'gravel'}])
  assert.match(app.page(),/Waiting for the host/)
  assert.doesNotMatch(app.page(),/data-do="trade:gravel"/)
  assert.deepEqual(g.bag,{})
  assert.equal(g.clock,start)
  assert.deepEqual(g.skills,skills)
  server.enemies.push({p:server.p,hp:20})
  assert(!action(server,sent[0]))
  server.enemies.pop()
  refreshAfterAction(context,sent[0])
  applyFrame(g,wire(makeFrame(server,context)),client)
  assert.deepEqual(g.bag,{})
  assert(!g.tradeskills)
  assert(!receiveGathering(app))
  assert.match(app.page(),/Recheck walk/)
  app.send('list');app.pick()
  assert(action(server,sent[1]))
  refreshAfterAction(context,sent[1])
  applyFrame(g,wire(makeFrame(server,context)),client)
  assert.deepEqual(g.tradeskills.squares,['0:0'])
  assert.equal(g.bag.gravel,2)
  assert.equal(g.clock,start+10)
  assert.match(app.page(),/Gathered River gravel × 2/)
  assert.match(app.page(),/Guide me to the first stop/)
  assert(!receiveGathering(app))
  assert.equal(sent.length,2)
  assert(!action(server,sent[1]))
  const frame=makeFrame(other,remote)
  for(const field of ['tradeskills','pack','shopping','routePlan','marker'])assert(!Object.hasOwn(frame,field))
  assert.equal(app.saves,0)
})

test('a disconnected pick or an unrelated host update never completes a different request or changes another page',()=>{
  const g=field(),app=desk(g)
  app.online={dedicated:true,command:()=>false}
  app.send('clay')
  app.pick()
  assert.match(app.page(),/Could not send this pick/)
  assert(!app.data.gather.pending)
  assert(!g.tradeskills)
  app.online.command=()=>true
  app.pick()
  const pending=app.data.gather
  g.bag.clay=1
  assert(!receiveGathering(app))
  g.tradeskills={day:g.day,known:[],squares:['0:0']}
  g.bag.clay=2
  assert(!receiveGathering(app))
  g.bag.clay=1
  app.group='Posts'
  assert(!receiveGathering(app))
  app.group='Trades';app.panelId='supplies'
  assert(!receiveGathering(app))
  assert.strictEqual(app.data.gather,pending)
  app.panelId='journal'
  assert(receiveGathering(app))
  assert.match(app.page(),/Pick complete/)
  assert.equal(app.saves,0)
})

test('confirming a dedicated pick just inside the square removes the temporary route before the next simulation tick',()=>{
  const g=spent(),app=desk(g)
  app.online={dedicated:true,command:()=>true}
  app.send('list');app.go()
  g.p=[65,0]
  app.visit();app.pick()
  assert(g.marker&&gatheringMarker(g))
  g.tradeskills.squares.push('1:0')
  g.bag.clay=1
  assert(receiveGathering(app))
  assert(!g.routePlan&&!g.route&&!g.marker&&!gatheringMarker(g))
  assert.match(app.page(),/No field materials left/)
})

test('a walk or pick changing the sheet underneath a double tap or held Enter never spends another daily choice',()=>{
  const guard=journalClickGuard(),click=timeStamp=>({timeStamp,clientX:12,clientY:58,detail:1})
  assert(!guard('gatherWalk:list',click(10)))
  assert(guard('gatherWalk:take-1',click(116)))
  assert(!guard('gatherWalk:take-1',click(690)))
  assert(guard('trade:read/weaving',click(804)))
  let blocked=false
  const target={dataset:{do:'gatherWalk:take-1'}}
  assert(navigateMenu({}, {id:'confirm'},{target,code:'Enter',repeat:true,preventDefault(){blocked=true}}))
  assert(blocked)
})

test('a three-square walk in Halcyon yields a woven satchel from a standing start using ordinary movement and crafting',()=>{
  const seed='Halcyon',p=[-86862,27976],land=new Land(new World(seed))
  const g=new Game({seed,p:p.slice(),centre:p.slice(),town:'The Batch',yaw:0},
    {mode:'survival',nonce:47,testKit:false,rules:{...standardRules,population:0}})
  for(const i of [-679,-678])for(const j of [218,219])g.integrate(land.generate(i,j,0,'survival'))
  g.readyAtSpawn(false)
  assert(g.give('book')&&tradeAction(g,'read/weaving'))
  request(g,'satchel-weaving')
  const app=desk(g),bag={...g.bag}
  app.send('list')
  assert.deepEqual(app.data.gather.need,{rush:6})
  assert.equal(app.data.gather.legs.length,3)
  app.pick()
  for(const square of ['-679:218','-678:218']){
    app.go()
    const path=g.route.slice()
    const stake=gatheringMarker(g)
    assert.equal(tileAt(stake.p),square)
    assert.equal(stake.y,g.space.ground(stake.p,g.y))
    for(const dest of path.slice(1)){
      for(let i=0;i<750&&dist(dest,g.p)>.08;i++){
        g.camYaw=heading(sub(dest,g.p))
        g.update(1/60,{...input,w:true})
        assert(!g.swimming&&!g.dead&&!g.room)
      }
      assert(dist(dest,g.p)<.1)
    }
    assert.equal(tileAt(g.p),square)
    assert(!g.marker)
    assert.match(g.messages.at(-1).text,/River rushes × 2 · .*Trades/)
    app.visit()
    app.pick()
    assert(!gatheringMarker(g))
  }
  assert.equal(g.bag.rush,6)
  assert.equal(g.tradeskills.squares.length,3)
  assert.match(app.page(),/No field materials left/)
  assert.match(page(g),/Make Rush braid × 3/)
  for(const id of ['braid','linen','satchel']){
    const offer=nextCraft(g)
    assert.equal(makeOrderedItem(g,offer.token).id,id)
  }
  assert.deepEqual(g.bag,{...bag,satchel:1})
  assert(!g.shopping)
  assert.equal(save(g).bag.satchel,1)
})
