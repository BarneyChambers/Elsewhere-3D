import test from 'node:test'
import assert from 'node:assert/strict'
import {route,World} from '../Elsewhere/src/index.js'
import {line} from '../Elsewhere/src/math.js'
import {validWorldReply,validWorldRequest,validWorldResult} from '../src/worker-contract.js'
import {Generator} from '../src/files.js'
import {FieldMap} from '../src/map.js'
import {Game} from '../src/game.js'
import {add,unit,sub} from '../src/geo.js'
import {applyRoute,atlasRoute} from '../src/itinerary.js'

const query={op:'route',id:1,seed:'Survey-a27172ef',mode:'drive',a:[9274.013,1759.167],b:[9423.211,1588.173]}
const player=p=>({tick:0,p,driving:'car',vehicles:{car:{id:'car',model:2}}})
const update=g=>Game.prototype.updateGuidance.call(g)

test('the real worker, pending request, field map and driving cue agree on the signed M74 slip',async t=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'self')
  t.after(()=>{if(prior)Object.defineProperty(globalThis,'self',prior);else delete globalThis.self})
  let reply
  const worker={postMessage(q){self.onmessage({data:q})},terminate(){}}
  globalThis.self={postMessage:m=>{reply=structuredClone(m);worker.onmessage({data:reply})}}
  await import('../src/worker.js')
  const world=new Generator({prepare:async()=>'local',create:()=>worker})
  t.after(()=>world.close())
  assert.ok(validWorldRequest(query))
  await world.init()
  const plan=await world.ask('route',query)
  assert.ok(validWorldReply(reply)&&validWorldResult(query,plan))
  assert.ok(!validWorldResult({...query,mode:'walk'},plan))
  assert.ok(validWorldResult(query,{p:plan.p}),'older traces still work')
  const [main,exit]=plan.roadbook.steps
  assert.equal(main.speed,100)
  assert.equal(exit.speed,50)
  assert.equal(exit.sign,'Woodcastle Road')
  const g=player(plan.p[0]),map=new FieldMap({game:g})
  g.marker=query.b
  map.setRoute(plan)
  update(g)
  for(const note of [g.directions.text,map.routeStatus()])assert.match(note,/100 km\/h · To Woodcastle Road in \d+ m/)
  assert.match(map.itinerary().details,/Road guide[\s\S]*50 km\/h · 1 lane · one way/)
  g.p=exit.p
  update(g)
  assert.match(g.directions.text,/50 km\/h · To Woodcastle Road/)
  g.p=[exit.p[0]+200,exit.p[1]+200]
  update(g)
  assert.match(g.directions.text,/Rejoin route/)
  assert.doesNotMatch(g.directions.text,/Woodcastle|km\/h/)
  assert.doesNotMatch(map.routeStatus(),/Woodcastle|km\/h/)
  applyRoute(g,null)
  assert.equal(map.itinerary(),null)
  assert.equal(g.directions,null)

  for(const corrupt of [
    b=>{b.measured=-1},b=>{b.ascent=NaN},b=>{b.steps.push(b.steps[0])},b=>{b.steps.pop()},
    b=>{b.steps[1].from+=1},b=>{b.steps[1].p=[0,0]},b=>{b.steps[0].to=Infinity},
    b=>{b.steps[0].speed='100'},b=>{b.steps[1].lanes=.1},b=>{b.steps[0].metres=0},
    b=>{b.steps[0].kind='Ferry'},b=>{b.steps[0].oneWay=1},b=>{b.steps[1].sign={}}
  ]){
    const broken=structuredClone(plan.roadbook)
    corrupt(broken)
    assert.equal(validWorldResult(query,{...plan,roadbook:broken}),false,String(corrupt))
  }
})

test('an Atlas pass remains a single drive trace with a detailed grade and no directions on foot',()=>{
  const w=new World('Survey-76b9edeb'),a=[-498787,198615],b=[-499081,198636]
  const plan=route(w,a,b,{roadbook:true,maxSnap:2,buffer:450})
  assert.ok(validWorldResult({...query,seed:w.seed,a,b},plan))
  const g=player(a)
  atlasRoute(g,structuredClone({journey:plan.p,plan,mode:'drive'}))
  update(g)
  const map=new FieldMap({game:g})
  assert.deepEqual(g.marker,plan.p.at(-1))
  assert.equal(g.routePlan.p,g.route)
  assert.equal(g.routePlan.roadbook,g.navigator.roadbook)
  const menu=map.itinerary().details
  assert.match(menu,/N-297/)
  assert.match(menu,/Tunnel · layer -1/)
  assert.match(menu,/Bridge · layer \+1/)
  assert.match(menu,/22 m descent · 300 m sampled/)
  g.driving=null
  update(g)
  assert.doesNotMatch(g.directions.text,/km\/h/)
  atlasRoute(g,{journey:plan.p,mode:'drive'})
  assert.equal(map.itinerary(),null)
})

test('the road guide escapes sign text and estimates time using only the remaining limits',()=>{
  const way=(id,a,b,kph)=>line(id,[[a,0],[b,0]],{highway:'primary',lanes:'2',maxspeed:kph,destination:'<Old & New>'})
  const w={query:()=>[way('express',0,1000,100),way('town',1000,2000,20)],groundAt:()=>0}
  const plan=route(w,[0,0],[2000,0],{roadbook:true})
  const g=player([0,0]),map=new FieldMap({game:g})
  g.marker=plan.p.at(-1)
  map.setRoute(plan)
  assert.match(map.itinerary().details,/&lt;Old &amp; New&gt;/)
  assert.doesNotMatch(map.itinerary().details,/<Old/)
  assert.match(map.routeStatus(),/~4 min/)
  g.p=[1000,0]
  update(g)
  assert.match(map.routeStatus(),/~3 min/)
})

test('a submillimetre snap on either side of a junction cannot invalidate a guide',()=>{
  const w={query:()=>[0,1,2].map(i=>line('main'+i,[[i*100,0],[i*100+100,0]],{highway:'secondary'}))}
  const plan=route(w,[99.99995,0],[200.00005,0],{roadbook:true})
  assert.equal(plan.roadbook.steps.length,1)
  assert.ok(validWorldResult(query,plan))
  const sparse=plan.p.slice()
  delete sparse[0]
  assert.equal(validWorldResult(query,{...plan,p:sparse}),false)
})


test('Marham Road keeps the right turn until the Getaway driver turns onto Crowood Place',()=>{
  const start=[-19.7,-33],sunray=[-122.75017507623507,41.26857363931827]
  const plan=route(new World('Halcyon'),start,sunray,{mode:'drive',buffer:500,maxSnap:160,roadbook:true})
  const [a,b,c]=plan.p,incoming=unit(sub(b,a)),outgoing=unit(sub(c,b))
  for(const take of [false,true]){
    const g=player(start),map=new FieldMap({game:g})
    const drive=(p,u=incoming)=>{g.p=p;g.vehicles.car.u=u;update(g);return g.directions}
    g.marker=sunray;map.setRoute(plan)
    assert.match(drive(start).text,/Right · 11 m · 40 km\/h · Marham Road/)
    for(const distance of [5,8,10,11,13]){
      const cue=drive(add(start,incoming,distance))
      assert.match(cue.text,/Right .*40 km\/h/)
      assert.doesNotMatch(cue.text+map.routeStatus(),/Crowood Place/)
      assert.deepEqual(cue.next,b)
    }
    if(take){
      assert.match(drive(add(b,outgoing,5),outgoing).text,/Left .*Crowood Place/)
      assert.match(map.routeStatus(),/Crowood Place/)
    }else{
      for(const distance of [18,23,29,43]){
        const cue=drive(add(start,incoming,distance))
        assert.match(cue.text,/Rejoin route/)
        assert.doesNotMatch(cue.text,/Crowood Place/)
        assert.match(map.routeStatus(),/Rejoin route/)
      }
      assert.match(drive(add(b,outgoing,8),outgoing).text,/Left .*Crowood Place/)
    }
  }
})
