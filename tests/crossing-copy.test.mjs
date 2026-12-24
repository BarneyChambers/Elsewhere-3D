import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,dist,heading,line,polygon,rect,SIZE} from '../src/geo.js'
import {startingSectors} from '../src/travel-load.js'
import {checkMapCopy} from '../src/recovery.js'
import {copyCrossing} from '../src/copy-crossing.js'
import {validateLocalRun,copyStart} from '../src/run-session.js'
import {bankChoice} from '../src/save-status.js'
import {hitch,makeCaravan,socket} from '../src/caravan.js'
import {advanceTow,towLoad} from '../src/tow.js'
import {moveCar} from '../src/car-impact.js'
import {carSpec} from '../src/range.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan} from '../src/coach/plan.js'
import {advanceBike} from '../src/cycles/contact.js'
import {dismount} from '../src/cycles/access.js'
import {flat,world} from './fixture.mjs'

// Coordinates, tangent and road height sampled on the earlier village map.
// The two roads shared an intersection above the river. Lockbridge survives,
// Brierworth has a new approach on either bank.
const weald={seed:'Weald',town:'Fairbury'}
const wide={...weald,street:'Brierworth Road',p:[-9351832.0285,-9876130.8206],u:[-.8436012,.5369702],y:733.67155}
const through={...weald,street:'Lockbridge Road',p:[-9351826.4349,-9876160.6207],u:[-.9999868,.0051413],y:732.82475}
const tee={...wide,p:[-9351792.20876,-9876157.49407],u:[-.7816335,.6237379],y:731.48822}

function checkpoint({p,u,seed,street,town,y,floor},type){
  const g=world({mode:'explore',testKit:false})
  g.readyAtSpawn()
  g.p=p.slice();g.y=y;g.yaw=heading(u)
  if(type){
    const order=type==='tow'?{id:'car/test',model:0}:orderVehicle(buildOrder('trial',type),'car/test')
    const v=g.vehicles[order.id]={...order,type:'car',p:p.slice(),u:u.slice(),y,yaw:g.yaw,
      v:0,modified:true,hp:92,fuel:41,paint:0x587ea1}
    g.driving=v.id
    g.cache['boot/'+v.id]={water:1}
    if(type==='tow'){
      const t=makeCaravan(v,'caravan/test')
      g.caravans[t.id]=t;v.tow=t.id
      g.cache[t.id]={wood:2}
    }
    g.reindex()
  }
  return validateLocalRun({...structuredClone(g.snapshot()),seed,town,street,centre:p,
    floor:floor&&{id:floor,y},savedGenerator:'0'.repeat(64)})
}

function survey(location){
  const land=new Land(new World(location.seed,{cacheScale:.1}))
  const ring=startingSectors(location.p).map(([i,j])=>land.generate(i,j,0,'explore','coarse'))
  return (site,type,bank=true)=>{
    const saved=checkpoint(site,type),before=structuredClone(saved)
    const options=copyStart(saved,bank),g=new Game(saved,options)
    g.integrateRing(structuredClone(ring))
    g.readyAtSpawn(true)
    checkMapCopy(g,options.mapCopy)
    assert.deepEqual(saved,before)
    if(bank){
      assert.ok(!g.swimming&&!g.space.water(g.p,g.y))
      assert.ok(dist(g.p,before.p)<=SIZE)
      if(type)assert.deepEqual(g.cache['boot/'+g.driving],{water:1})
    }
    return g
  }
}

function pullAway(g){
  const v=g.vehicles[g.driving],t=g.caravans[v.tow],old=structuredClone(v)
  const next=add(v.p,v.u,.3)
  assert.ok(!g.space.water(t.p,t.y)&&Math.abs(t.y-v.y)<1.12)
  assert.ok(dist(hitch(v),socket(t))<1e-6)
  assert.deepEqual(g.cache[t.id],{wood:2})
  assert.ok(moveCar(g,v,v.u,next,carSpec(v)))
  advanceTow(g,v,towLoad(g,t),old,.1)
  assert.ok(dist(v.p,next)<1e-6&&dist(hitch(v),socket(t))<1e-6)
  assert.ok(!g.space.water(t.p,t.y))
}

test('both banks of the removed Fairbury span are beyond the ordinary search radius',()=>{
  const open=survey(wide),g=open(wide)
  assert.ok(dist(g.p,wide.p)>38)
  assert.equal(g.space.road(g.p).name,wide.street)
  assert.ok(!g.space.solid(g.p,g.y,.42,1.84))
  assert.ok(open(wide,undefined,false).swimming)
  const car=open(wide,'tow')
  assert.ok(dist(car.p,wide.p)>48)
  assert.equal(car.space.road(car.p).name,wide.street)
  pullAway(car)
})

test('the retained bridge carries the car and caravan at its new grade without a lateral move',()=>{
  const g=survey(through)(through,'tow')
  assert.ok(dist(g.p,through.p)<1e-6)
  assert.ok(Math.abs(g.y-through.y)>1)
  assert.ok(Math.abs(g.y-g.space.height(g.p))<.01)
  pullAway(g)
})

test('a bicycle or motorcycle facing the closed junction resumes on the matching approach',()=>{
  const open=survey(tee)
  for(const type of ['citybike','superbike']){
    const g=open(tee,type),v=g.vehicles[g.driving]
    assert.equal(g.space.road(g.p).name,tee.street)
    const q=add(v.p,v.u,.3)
    assert.ok(dismount(g,v))
    assert.ok(advanceBike(g,v,coachPlan(v),q,v.u))
    assert.ok(dist(v.p,q)<.01)
  }
})

test('a renamed bridge still carries the original rider when the heading fits the lane',()=>{
  const shared={seed:'Quay',town:'Eastley',street:'Sandcliff Road',
    floor:'p2/-1321/-2639~p2/-1322/-2639/bridge/346399',
    p:[-5522958.32443,-11029660.60239],u:[-.97270859,.23203017],y:806.84767}
  const open=survey(shared),g=open(shared,'citybike')
  assert.equal(g.space.road(g.p).name,'Bishopwell Road')
  assert.deepEqual(g.p,shared.p)
  const v=g.vehicles[g.driving],target=add(v.p,v.u,.3)
  assert.ok(advanceBike(g,v,coachPlan(v),target,v.u))
  assert.ok(dist(v.p,target)<.01)
})

test('a shallow bank below a raised bridge cannot receive a rider on the old road',()=>{
  const bank={seed:'Silver',town:'Barnwell',street:'Hartfield Road',
    p:[1900700.18368,18789858.61061],u:[.93622615,.35139807],y:646.38285}
  const g=survey(bank)(bank,'superbike'),v=g.vehicles[g.driving]
  assert.ok(dist(v.p,bank.p)<.01)
  assert.ok(Math.abs(v.y-g.space.height(v.p))<.05)
  const target=add(v.p,v.u,.3)
  assert.ok(advanceBike(g,v,coachPlan(v),target,v.u))
  assert.ok(dist(v.p,target)<.01)
})

test('a caravan can take a continuous bend made of short road samples without blocking the bridge',()=>{
  const bend={seed:'Weald',town:'Hartwall',street:'Hartwall Road',
    p:[-11393290.1446,-9965444.69518],u:[.28337147,-.95901022],y:401.05454}
  const g=survey(bend)(bend,'tow')
  assert.equal(g.space.road(g.p).name,bend.street)
  assert.ok(!g.space.road(g.p).feature.tags.bridge)
  pullAway(g)
})

test('a retained surveyed viaduct can change floor keys, while a swimmer or building resident stays put',()=>{
  const site={seed:'Cotswold',town:'Glenmill',street:'Glenheath Road',
    floor:'p0/-12/179~p1/-39/609:0/grade/2/bridge/236153',
    p:[-628732.9742,9560902.59976],u:[.989818,-.14234],y:592.62393}
  const original=checkpoint(site)
  assert.ok(bankChoice(original))
  assert.ok(!bankChoice({...original,swimming:true}))
  assert.ok(!bankChoice({...original,floor:{id:'cottage',above:3}}))
  const open=survey(site),g=open(site)
  assert.deepEqual(g.p,site.p)
  assert.equal(g.space.publicFloor(g.p,g.y).kind,'viaduct')
  pullAway(open(site,'tow'))
})

test('a river by itself does not authorize a longer search along a private or unrelated street',()=>{
  const d=flat(),street='Chapel Lane',p=[0,0]
  const bridge=line('b',[[-52,14],[52,14]],{highway:'secondary',bridge:'yes',name:'Old Road'})
  d.features.push(polygon('river',rect(p,[1,0],85,110),{natural:'water'}),bridge)
  d.crossings=[{id:bridge.id,p:bridge.p,r:3,road:true,overWater:true,box:[-55,11,55,17],
    structure:{path:bridge.p,heights:[3,3]}}]
  for(const [x,extra] of [[50,{access:'private'}],[55,{name:'Service Road'}],[-50,{foot:'no'}],[-56,{ford:'yes'}]])
    d.features.push(line('lane/'+x,[[x,-47],[x,46]],{name:street,highway:'residential',...extra}))
  const g=world({},d)
  assert.equal(copyCrossing(g.space,p,street),undefined)
  assert.equal(copyCrossing(g.space,p,''),undefined)
})
