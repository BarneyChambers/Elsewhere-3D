import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {boatSites} from '../Elsewhere/src/boat-sites.js'
import {Space} from '../src/space.js'
import {Game} from '../src/game.js'
import {input} from './fixture.mjs'
import {Land,transferList} from '../src/tiles.js'
import {boatPlan} from '../src/boats/plan.js'
import {boatIndex,validBoatOrder} from '../src/boats/catalogue.js'
import {boatSpawns,berthOrder,boatSwimStart} from '../src/boat-sites.js'
import {boatWater,boatClearance,boatFootprint,boatLanding} from '../src/boat-water.js'
import {add,centerBox,dist,normal,ringsIntersect,tileAt} from '../src/geo.js'
import {surveyBoats} from '../tools/boat-survey.mjs'

const w=new World('Halcyon'),land=new Land(w)
function deliver(space,i,j){
  const generated=land.generate(i,j,0,'coarse')
  const received=structuredClone(generated,{transfer:transferList(generated)})
  space.add(received)
  return received
}

test('Claymoor gates survive worker transfer, arrival in reverse order and removal of a neighbouring sector',()=>{
  const space=new Space(),owner=deliver(space,2608,260)
  const first=boatSpawns(space,owner)
  const id='boat/cape/2/waterfront/pier1/2/144'
  const s=first.find(b=>b.id===id)
  assert.ok(s)
  assert.equal(s.site,'marina')
  assert.equal(s.water,'sea')
  assert.equal(s.order.key,'skiff')
  assert.ok(dist(s.p,[333803,33300])<1)
  const other=deliver(space,2608,261)
  const all=()=>[...boatSpawns(space,owner),...boatSpawns(space,other)]
  const boats=all()
  assert.ok(boatSpawns(space,owner).length>first.length)
  assert.ok(boats.some(b=>b.site==='harbour')&&boats.some(b=>b.site==='pier'))
  assert.equal(new Set(boats.map(b=>b.id)).size,boats.length)
  const chart=boatSites(w,centerBox([333824,33344],130))
  const rings=[]
  for(const b of boats){
    const {p,y,yaw,order,u,boarding}=b,plan=boatPlan(order)
    assert.ok(validBoatOrder(order))
    const source=chart.find(s=>s.id===b.id)
    assert.ok(source)
    assert.deepEqual(order,berthOrder(source))
    assert.equal(tileAt(p),tileAt(source.p))
    assert.deepEqual(boarding,boatLanding(space,p,yaw,plan))
    assert.equal(boarding.side,-source.gate.side)
    assert.equal(space.water(boarding.p),false)
    assert.equal(space.solid(boarding.p,boarding.y,.34,1.84),false)
    assert.equal(space.solid(add(source.edge,u,1.6),y,.2,1.1),true,'the adjacent rail remains solid')
    assert.equal(space.solid(source.edge,y,.2,1.1),false,'the opening reaches the placed hull')
    const hull=boatFootprint(p,yaw,plan)
    assert.ok(rings.every(r=>!ringsIntersect(hull,r)))
    rings.push(hull)
    for(let step=0;step<=3;step+=.5){
      const q=add(p,u,step),sounding=boatClearance(space,q,yaw,plan)
      assert.ok(sounding.ok&&sounding.depth>plan.draft)
    }
  }
  space.remove(other.key)
  assert.deepEqual(boatSpawns(space,owner),first)
  space.remove(owner.key)
  space.add(other);space.add(owner)
  assert.deepEqual(all(),boats)
})

test('open sea has a deterministic, seaworthy drifting find with a clear swimming ladder',()=>{
  const space=new Space(),tile=deliver(space,-4440,-21354)
  const [b]=boatSpawns(space,tile)
  assert.equal(b.id,'boat/drift/-836/-4020')
  assert.ok(boatIndex.get(b.order.key).offshore)
  assert.equal(b.site,'mooring')
  assert.equal(b.boarding,null)
  assert.equal(b.water,'sea')
  const plan=boatPlan(b.order)
  const [x,,z]=plan.ladder
  const swimmer=add(add(b.p,b.u,-z),normal(b.u),x-.7)
  assert.ok(space.water(swimmer)&&!space.solid(swimmer,b.y-.7,.35,1.85))
  assert.ok(boatWater(space,b.p).depth>100)
  assert.equal(boatClearance(space,b.p,b.yaw,plan).ok,true)
  assert.deepEqual(boatSpawns(space,tile),[b])
})

test('a shoreline berth respects its site, water, dimensions and rarity cap when a class is unavailable',()=>{
  const site={seed:360,site:'fishing',water:'river',tier:'legendary'}
  const order=berthOrder(site),type=boatIndex.get(order.key)
  assert.ok(type.sites.includes(site.site)&&type.waters.includes(site.water))
  assert.ok(type.length<=6&&type.beam<=2.15&&type.draft<=.42)
  assert.deepEqual(berthOrder({...site,tier:'common'}),order)
})

test('a river fishing boat draws less than the measured column and offers a dry walk-on step',()=>{
  const space=new Space(),d=deliver(space,8,-19)
  const boat=boatSpawns(space,d).find(b=>b.id==='boat/river/1/0/bank/552')
  assert.ok(boat)
  assert.equal(boat.site,'fishing')
  assert.equal(boat.water,'river')
  assert.ok(boat.depth>boatPlan(boat.order).draft+.08)
  assert.ok(!space.water(boat.boarding.p))
  assert.equal(boatWater(space,boat.p).estimated,undefined)
})

test('walk from dry land across a real volcanic lake shelf to a clear port-side ladder',()=>{
  const space=new Space(),d=deliver(space,-1848,-961)
  deliver(space,-1847,-961)
  const chart=d.boatSites.find(s=>s.id==='boat/formation/-24/-13/maar/water/bank/165')
  const b=boatSpawns(space,d).find(b=>b.id===chart.id),plan=boatPlan(b.order)
  assert.equal(b.site,'mooring')
  assert.equal(b.water,'lake')
  assert.equal(b.boarding,null)
  const start=boatSwimStart(space,chart,plan)
  assert.ok(start&&!space.water(start.p)&&space.water(start.swimmer))
  const g=new Game({seed:w.seed,town:'Maar',p:start.p,centre:start.p,yaw:start.yaw},{mode:'explore'})
  g.space=space;g.y=start.y
  // Use the complete beam and length as a conservative parked collider.
  space.setDynamic([{id:b.id,p:b.p,u:b.u,y:b.y-plan.draft-.35,w:plan.length,d:plan.beam,
    h:plan.draft+plan.freeboard+.74}])
  const keys={...input,w:true}
  let waded=false
  for(let i=0;i<600&&dist(g.p,start.swimmer)>.08;i++){
    g.walk(keys,1/60)
    if(g.swimming&&g.immersion<.8)waded=true
  }
  assert.ok(waded&&g.swimming&&g.immersion>.95)
  assert.ok(dist(g.p,start.swimmer)<.1)
  const [x,y,z]=plan.ladder,to=add(add(b.p,b.u,-z),normal(b.u),x)
  assert.ok(dist(to,g.p)<1)
  assert.equal(space.cast(g.p,g.y+1.19,to,b.y+y+.38,.18,b.id),1)
})

test('the discovery survey finds a real legendary harbour berth and a dry arrival in Talon',()=>{
  const result=surveyBoats({seed:'Talon',near:[323881,18861],radius:60,tier:'legendary',board:true})
  assert.equal(result.checked,1)
  const [b]=result.boats
  assert.equal(b.code,'EW1-trimaran-344efdea-0a')
  assert.equal(b.departure.boat,b.id)
  assert.ok(b.departure.metres>.5&&b.departure.underKeel>0)
  assert.equal(b.departure.helm,'Take helm')
  assert.equal(b.site,'harbour')
  assert.ok(b.depth>b.draft&&b.start.from==='land')
  assert.ok(dist(b.start.point,[323883.54,18861.12])<.05)
  assert.throws(()=>surveyBoats({radius:NaN}))
  assert.throws(()=>surveyBoats({near:[1]}))
  assert.throws(()=>surveyBoats({tier:'unknown'}))
})
