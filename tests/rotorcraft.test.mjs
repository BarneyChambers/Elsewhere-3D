import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {aircraftKey,aircraftStep,movedPlanes,parkBeforeTravel} from '../src/aircraft.js'
import {aircraftHud} from '../src/aircraft-hud.js'
import {FlightYoke} from '../src/air-input.js'
import {basis,dist,tile} from '../src/geo.js'
import {militaryPlan} from '../src/military-plan.js'
import {aimAt,flat,world} from './fixture.mjs'

function cockpit(solids=[],p=[0,0]){
  const sector=flat(0,0,solids)
  sector.planes=[{type:'kestrel',paint:0,id:'lift',p,u:[0,-1],yaw:0}]
  const g=world({mode:'explore'},sector)
  g.p=[p[0]+3.31,p[1]]
  aimAt(g,p,1.6)
  assert.equal(g.prompt?.action,'pilot')
  g.interact()
  assert.equal(g.pilot.id,'lift')
  return g
}

function fly(g,seconds,controls={},rate=30){
  for(let i=0;i<Math.round(seconds*rate);i++){
    g.time+=1/rate
    aircraftStep(g,controls,1/rate)
  }
}

test('both military pads provide boardable helicopters with one persistent position after a midair save',()=>{
  const seed='Halcyon',atlas=new World(seed),land=new Land(atlas)
  const base=atlas.startingFacilities().find(f=>f.kind==='military')
  const camps=militaryPlan(base.zone).camps.filter(c=>c.lots.some(l=>l.type==='landing'))
  assert.equal(camps.length,2)
  for(const camp of camps){
    const raw=land.generate(...camp.p.map(tile),0,'survival')
    const [v]=raw.planes
    assert.equal(v.type,'kestrel')
    assert.equal(v.paint,camp.kind==='aid'?1:0)
    const q=basis(v.p,v.u),start={seed,town:'Field',centre:camp.p,p:q(0,3.4),yaw:0}
    function load(saved){
      const g=new Game(start,{mode:'survival',testKit:false,nonce:67,saved})
      g.integrate(structuredClone(raw))
      g.readyAtSpawn(!!saved)
      return g
    }
    const g=load()
    assert(g.space.solid(v.p,v.y))
    assert(!g.space.solid(start.p,v.y))
    assert(!g.snapshot().planes)
    g.p=start.p.slice();g.y=g.space.ground(g.p)
    aimAt(g,v.p,v.y+1.61)
    assert.equal(g.prompt?.item.id,v.id)
    g.interact()
    assert.equal(g.pilot.id,v.id)
    assert(!g.space.dynamic.some(s=>s.entity===v.id))
    fly(g,3,{rise:true});fly(g,1.1,{w:true,d:true})
    assert(g.pilot.airborne&&g.pilot.agl>19&&g.pilot.bank>.21&&g.pilot.slip<0)
    const snap=JSON.parse(JSON.stringify(g.snapshot()))
    validateSurvivor(snap)
    const n=load(snap)
    for(const k of ['p','y','v','slip','spin','bank','pitch','yaw','throttle'])assert.deepEqual(n.pilot[k],g.pilot[k])
    aircraftKey(n,'KeyT')
    assert(n.pilot.hover)
    fly(n,10)
    assert(!n.pilot.airborne)
    assert.equal(n.pilot.y,n.space.ground(n.p))
    aircraftKey(n,'KeyE')
    assert(!n.pilot&&!n.space.solid(n.p,n.y))
    const parked=n.snapshot()
    validateSurvivor(parked)
    const restored=load(parked)
    assert.equal(restored.planes.size,1)
    assert.deepEqual(movedPlanes(restored,true),[v.id])
    assert(dist(v.p,restored.planes.get(v.id).p)>5)
    assert(!restored.space.solid(v.p,v.y))
    assert(restored.space.solid(restored.planes.get(v.id).p,n.y))
  }
})

test('collective spools up, stabilises hands-off and turns without a runway or fixed-wing stall',()=>{
  for(const rate of [20,60]){
    const g=cockpit(),v=g.pilot
    const hud=aircraftHud(v,0)
    assert.match(hud.guide,/Lift off/)
    assert.match(hud.hints,/Brake to hover/)
    assert.doesNotMatch(hud.hints,/RMB/)
    fly(g,.4,{rise:true},rate)
    assert(!v.airborne&&v.throttle>0)
    fly(g,1.6,{rise:true},rate);fly(g,3,{},rate)
    assert(v.airborne&&v.agl>11&&v.agl<13)
    const level=v.y
    assert.match(aircraftHud(v).gauge,/Hover/)
    assert.deepEqual(g.p,[0,0])
    aircraftKey(g,'KeyE')
    assert.equal(g.pilot,v)
    fly(g,1,{d:true},rate)
    assert(v.yaw>.89&&v.yaw<1.19)
    assert.deepEqual(g.p,[0,0])
    fly(g,1.2,{w:true},rate)
    assert(v.v>7&&v.pitch<-.07)
    assert.match(aircraftHud(v).hint,/Return/)
    fly(g,2,{slow:true},rate)
    assert.equal(g.speed,0)
    assert.equal(v.y,level)
    fly(g,.7,{s:true},rate)
    assert(v.v<0)
    fly(g,6,{sink:true},rate)
    assert(!v.airborne&&v.y===0)
    assert(g.messages.some(m=>m.text.startsWith('Touchdown')))
  }
})

test('pilot can cancel assisted landing, look around, switch to the nose and return before travelling',()=>{
  const g=cockpit(),v=g.pilot,yoke=new FlightYoke()
  fly(g,2.4,{rise:true})
  const first=v.p.slice()
  yoke.move(v,81,-56,false,{flightMouse:1,sensitivity:1})
  fly(g,.7,{yoke,w:true})
  assert(v.yaw>0&&v.climb>0)
  aircraftKey(g,'KeyV',yoke)
  assert(v.nose)
  g.camYaw+=.42
  fly(g,.2,{looking:true,yoke})
  assert(Math.abs(g.camYaw-v.yaw-.42)<1e-8)
  aircraftKey(g,'KeyR',yoke)
  assert.equal(g.camYaw,v.yaw)
  assert.equal(yoke.bank,0)
  aircraftKey(g,'KeyT',yoke)
  fly(g,.5,{yoke})
  assert(v.hover)
  fly(g,.1,{rise:true,yoke})
  assert(!v.hover)
  parkBeforeTravel(g)
  assert(!g.pilot&&!v.airborne)
  assert.deepEqual(v.p,first)
  for(const k of ['v','bank','spin','slip','climb','throttle'])assert.equal(v[k],0)
})

test('a rotor tip waits for collision data beyond the loaded pad before movement commits',()=>{
  const g=cockpit([],[0,-56]),v=g.pilot
  fly(g,2,{rise:true});fly(g,1,{w:true})
  assert(v.airborne&&v.waiting&&v.p[1]>-57)
  assert.deepEqual(g.waitingTerrain.map(tile),[0,-1])
  const p=v.p.slice(),level=v.y
  fly(g,.2,{w:true,sink:true})
  assert.deepEqual(p,v.p)
  assert.equal(v.y,level)
  g.integrate(flat(0,-1))
  fly(g,.2,{w:true})
  assert(!v.waiting&&v.p[1]<p[1])
})

test('unsafe descents hold clear of deep water, steep ground and rotor-height obstacles',()=>{
  for(const reason of ['Water','Slope']){
    const g=cockpit(),v=g.pilot
    fly(g,2,{rise:true});fly(g,3)
    if(reason==='Water')g.space.water=()=>true
    else g.space.ground=p=>p[0]>.5?1:0
    aircraftKey(g,'KeyT')
    fly(g,8)
    assert(v.airborne&&v.agl>1&&!v.hover)
    assert.equal(v.caution,reason)
    assert(aircraftHud(v).hint.includes(reason))
    fly(g,1,{rise:true})
    assert(v.agl>6&&!v.caution)
  }
  const g=cockpit([{a:[5,-15],b:[6,-15],y:0,h:60,r:.25}]),v=g.pilot
  fly(g,2,{rise:true});fly(g,3);fly(g,2,{w:true})
  assert.equal(v.caution,'Obstruction')
  assert(v.p[1]>-10&&v.airborne)
  fly(g,1.2,{s:true})
  assert(v.p[1]>-7&&!v.caution)
})

test('auto landing ignores a held forward key but yields to a new control input',()=>{
  const g=cockpit(),v=g.pilot
  fly(g,2,{rise:true})
  fly(g,.6,{w:true})
  aircraftKey(g,'KeyT')
  fly(g,.5,{w:true})
  assert(v.hover&&v.v<.01)
  fly(g,.1)
  fly(g,.1,{w:true})
  assert(!v.hover&&v.v>0)
})

test('a neighbouring rotor keeps both blades and descending skids clear of a parked Kestrel',()=>{
  for(const separation of [5,13,16]){
    const g=cockpit(),v=g.pilot
    const other={...v,id:'medic',p:[separation,0]}
    fly(g,3,{rise:true})
    g.planes.set(other.id,other)
    g.reindex()
    fly(g,9,{sink:true})
    if(separation===16){
      assert(!v.airborne)
      assert.equal(v.y,0)
    }else{
      assert.equal(v.caution,'Obstruction')
      assert(v.airborne&&v.agl>(separation===5?4:.5))
      fly(g,2,{rise:true})
      assert(v.agl>10&&!v.caution)
    }
  }
})

test('the approach gauge surveys the landing site without changing flight state',()=>{
  const g=cockpit(),v=g.pilot,display=()=>aircraftHud(v,0,true,g).gauge
  assert(!display().includes('skidCheck'))
  fly(g,2,{rise:true});fly(g,1)
  const before=structuredClone(v)
  assert.match(display(),/Below · Clear/)
  assert.deepEqual(v,before)
  fly(g,.8,{w:true})
  assert.match(display(),/Brake ≈ [1-9]/)
  g.space.water=()=>true
  fly(g,.25)
  assert.match(display(),/Below · Water/)
  assert(!v.caution)
  v.agl=46
  assert(!display().includes('skidCheck'))
})
