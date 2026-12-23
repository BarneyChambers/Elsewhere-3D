import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector4} from 'three'
import {world,flat,aimAt} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {activeRadius,coveringLight,fireRadius,lampRadius,lamps} from '../src/camp-light.js'
import {campRequest,planCamp,confirmCamp,refreshCamp} from '../src/camp-plan.js'
import {action} from '../src/server-actions.js'
import {packing} from '../src/packing.js'
import {renderCraft} from '../src/recipe-panel.js'
import {LampPool} from '../src/local-lights.js'
import {buildLantern,lanternSource} from '../src/watch-lantern.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {infected} from '../src/horde.js'
import {canSeedPursuit} from '../src/getaway-chase.js'

test('a Survival lantern rides on a hook, leaves all pockets available and can be crafted on older saves',()=>{
  for(const testKit of [false,true]){
    const g=world({testKit})
    assert.equal(g.bag.lantern,1)
    const {used}=packing(g)
    assert.equal(used,testKit?9:7)
    const old=structuredClone(g.snapshot())
    delete old.bag.lantern
    const legacy=world({saved:validateSurvivor(old)})
    assert(!legacy.bag.lantern)
    assert(legacy.give('wire')&&legacy.give('cell')&&legacy.give('scrap'))
    const page=renderCraft({group:'Camp',selected:'lantern'},legacy)
    assert.match(page,/Watch lantern/)
    assert.match(page,/data-do="make:lantern"/)
    assert(legacy.craft('lantern'))
    assert.equal(legacy.bag.lantern,1)
    assert(!legacy.bag.cell&&!legacy.bag.wire&&!legacy.bag.scrap)
    assert.equal(packing(legacy).used,used)
    assert(legacy.give('lantern'))
    assert.equal(packing(legacy).used,used+1)
  }
})

test('the preview secures nothing, placement survives a blackout and a save, packing removes its protection',()=>{
  const g=world()
  g.rules.power=0
  g.placement={type:'lantern',turn:5}
  refreshCamp(g)
  assert(!g.placement.plan.reason)
  assert(!coveringLight(g))
  assert(confirmCamp(g))
  assert.equal(g.bag.lantern,undefined)
  assert.equal(g.structures.length,1)
  const [lamp]=g.structures
  assert.equal(coveringLight(g),lamp)
  g.clock+=35*1440
  const copy=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  const restored=coveringLight(copy)
  assert.equal(restored.id,lamp.id)
  assert.equal(lampRadius,24)
  assert(coveringLight(copy,[lamp.p[0]+lampRadius,lamp.p[1]],lamp.y))
  assert(!coveringLight(copy,[lamp.p[0]+lampRadius+.001,lamp.p[1]],lamp.y))
  assert(!coveringLight(copy,lamp.p,lamp.y+3.1))
  assert(!coveringLight(copy,lamp.p,lamp.y-8))
  aimAt(copy,restored.p,restored.y+.27)
  assert.match(copy.prompt.label,/Pack watch lantern/i)
  assert(copy.useBuild(restored))
  assert(!copy.useBuild(restored))
  assert.equal(copy.bag.lantern,1)
  assert(!coveringLight(copy))
})

test('the server checks the actual lantern site and refuses a second claim on a single lantern',()=>{
  const g=world()
  g.readyAtSpawn()
  const request=campRequest(planCamp(g,'lantern',2))
  assert.equal(action(g,{...request,point:[0,-30]}),false)
  assert(!coveringLight(g))
  assert(action(g,request))
  assert.equal(action(g,request),false)
  assert.equal(coveringLight(g).type,'lantern')
  assert.equal(g.structures.length,1)
})

test('a lit fire prevents spawns until the exact minute it goes cold, then can be relit',()=>{
  const g=world()
  g.bag={fire:1,wood:1}
  assert(g.use('fire'))
  const [fire]=g.structures
  assert.equal(coveringLight(g),fire)
  assert.equal(activeRadius(fire,g.clock,g.y),fireRadius)
  g.clock=fire.until
  assert(!coveringLight(g))
  g.useBuild(fire)
  assert(coveringLight(g))
})

test('a placed light prevents an admission at the final group offset without deleting inhabitants',()=>{
  const d=flat(),g=world({},d)
  const visitor=infected('passing',[2,-1],g.seedInt)
  g.enemies.push(visitor)
  assert(g.use('lantern'))
  assert(g.enemies.includes(visitor))
  const lamp=g.structures[0]
  g.p=[-20,34]
  const spot=[23.8+lamp.p[0],lamp.p[1]]
  d.spawns.push({id:'street',p:spot},{id:'outside',p:[26+lamp.p[0],lamp.p[1]]})
  const offset=[24.3+lamp.p[0],lamp.p[1]]
  // The blocked centre is outside the halo. Its first usable sample is inside.
  d.cluster={id:'station',spots:[{id:'crowd',p:offset,angle:Math.PI-2.4}]}
  const solid=g.space.solid.bind(g.space)
  g.space.solid=(q,...args)=>q===offset||solid(q,...args)
  g.horde.seedArea()
  assert.deepEqual(g.enemies.map(z=>z.id),['passing','outside'])
  assert(!d.spawned.has('crowd')&&!d.spawned.has('street'))
  g.p=[0,0]
  assert(g.useBuild(lamp))
  g.p=[-20,34]
  g.horde.seedArea()
  assert(g.enemies.some(z=>z.id==='street'))
  assert(g.enemies.some(z=>z.id==='crowd'))
})

test('a lit district protects against relay reinforcements and both stages of a street chase',()=>{
  const g=world()
  const car={id:'street/16',p:[0,-34],y:0,u:[0,1],v:12,getaway:true}
  g.traffic.trail=()=>Array.from({length:9},(_,i)=>[0,-39-i*2.7])
  assert(canSeedPursuit(g,car,g.traffic.trail()))
  g.structures.push({type:'lantern',p:[0,-39],y:0})
  assert(!canSeedPursuit(g,car,g.traffic.trail()))
  g.getawayPursuit(car,true)
  assert.equal(g.enemies.length,0)
  g.horde.wave(130)
  assert.equal(g.enemies.length,130)
  assert(g.enemies.every(z=>!coveringLight(g,z.p,0)))
  const challenge=world({mode:'horde'})
  challenge.structures=g.structures
  assert(!coveringLight(challenge,[0,-39],0))
})

test('the model fits the preview and the lamp stays in the six-light pool on a dark unpowered floor',()=>{
  const g=world()
  g.rules.power=0
  const plan=planCamp(g,'lantern')
  const m=new Batch()
  buildLantern(m)
  const {data,indices}=m.bake()
  assert(data.every(Number.isFinite)&&indices.every(i=>i<data.length/STRIDE))
  let lit=0
  for(let i=0;i<data.length;i+=STRIDE){
    assert(Math.abs(data[i])<=plan.w/2&&Math.abs(data[i+2])<=plan.d/2)
    assert(data[i+1]>=0&&data[i+1]<=plan.h)
    if(data[i+8]===T.light)lit++
  }
  assert(lit>24)
  g.space.room=()=>({box:[-4,-4,4,4]})
  const light=lanternSource(g,plan),pool=new LampPool()
  const vectors=()=>({value:Array.from({length:6},()=>new Vector4())})
  const u={pools:vectors(),paintLight:vectors(),lampBounds:vectors(),day:{value:0}}
  pool.write(u,[light,...Array.from({length:12},(_,i)=>({kind:'room',p:[3+i,0],y:2}))],g,[0,0])
  assert.equal(pool.slots[0].lamp.kind,'lantern')
  assert(u.pools.value[0].w>1)
  assert(u.paintLight.value[0].w< -24)
  assert.deepEqual(u.lampBounds.value[0].toArray(),[-4,-4,4,4])
})

test('three sizes of electric light protect only their floor, keep the exact boundary on reload and pack once',()=>{
  for(const [type,r] of [['markerLamp',12],['workLight',34],['lightMast',48]]){
    const g=world({testKit:false})
    g.readyAtSpawn()
    g.rules.power=0
    g.bag={[type]:1}
    const plan=planCamp(g,type,4)
    assert.equal(plan.reason,'')
    const request=campRequest(plan)
    assert(!action(g,{...request,point:[24,45]}))
    assert(action(g,request))
    assert(!action(g,request))
    assert.equal(g.bag[type],undefined)
    const copy=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
    copy.clock+=12*1440
    const b=coveringLight(copy)
    assert.equal(b.type,type)
    assert.equal(activeRadius(b,copy.clock,0),r)
    assert(coveringLight(copy,[b.p[0]+r,b.p[1]],0))
    assert(!coveringLight(copy,[b.p[0]+r+.001,b.p[1]],0))
    assert(!coveringLight(copy,b.p,3.1))
    aimAt(copy,b.p,b.y+Math.min(.8,b.h*.6))
    assert.equal(copy.prompt.label,'Pack '+lamps[type].name.toLowerCase())
    assert(copy.useBuild(b))
    assert(!copy.useBuild(b))
    assert.equal(copy.bag[type],1)
    assert(!coveringLight(copy))
  }
})

test('all four mesh footprints fit their placement outline and have the bulb inside luminous geometry',()=>{
  const g=world()
  const colours=new Set(),shapes=new Set()
  for(const type in lamps){
    const plan=planCamp(g,type)
    const m=new Batch()
    buildLantern(m,type)
    const {data,indices}=m.bake()
    assert(data.length&&data.every(Number.isFinite)&&indices.every(i=>i<data.length/STRIDE))
    shapes.add(data.length)
    const light=lanternSource(g,plan)
    let lo=Infinity,hi=-Infinity
    for(let i=0;i<data.length;i+=STRIDE){
      const [x,y,z]=data.subarray(i,i+3)
      assert(Math.abs(x)<=plan.w/2&&Math.abs(z)<=plan.d/2&&y>=0&&y<=plan.h,[type,x,y,z])
      if(data[i+8]===T.light){lo=Math.min(lo,y);hi=Math.max(hi,y)}
    }
    assert(light.y>lo&&light.y<hi,type)
    const vectors=()=>({value:Array.from({length:6},()=>new Vector4())})
    const u={pools:vectors(),paintLight:vectors(),lampBounds:vectors(),day:{value:0}}
    const pool=new LampPool()
    pool.write(u,[light],g,[0,0])
    assert(u.pools.value[0].w>0)
    const rgba=u.paintLight.value[0].toArray()
    assert.equal(rgba[3],0)
    colours.add(rgba.slice(0,3).join(','))
  }
  assert.equal(shapes.size,4)
  assert.equal(colours.size,4)
})

test('one battery makes three markers and the two larger models require a workbench',()=>{
  const g=world({testKit:false})
  g.bag={cell:1,wire:1,tape:1,lantern:2,parts:1,scrap:3,powerStation:1}
  assert(g.craft('markerLamp'))
  assert.equal(g.bag.markerLamp,3)
  assert(!g.craft('workLight'))
  assert.equal(g.bag.lantern,2)
  assert(!g.craft('lightMast'))
  const t=flat()
  t.containers=[{id:'tools',kind:'tools',fitting:'bench',p:[0,-1],y:1,name:'Workbench'}]
  const h=world({testKit:false},t)
  h.bag={...g.bag}
  assert(h.craft('workLight'))
  assert.deepEqual(h.bag,{workLight:1,powerStation:1,scrap:2,markerLamp:3})
  assert(h.craft('lightMast'))
  assert.deepEqual(h.bag,{lightMast:1,markerLamp:3})
})
