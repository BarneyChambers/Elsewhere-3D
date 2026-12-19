import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,advance} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {switchGun} from '../src/field-kit.js'
import {getawayDriver} from '../src/getaway.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {facing,normal,add,sub,heading,dist2} from '../src/geo.js'
import {driverMount} from '../src/coach/plan.js'
import {validateSurvivor} from '../src/survivor-save.js'

function shot(g,p,y,weapon='Digit7',from=g.p){
  if(g.equip.gun!==(weapon==='Digit7'?'warden':'courier'))switchGun(g,weapon)
  g.cooldown=0
  const h=g.y+1.37,dx=p[0]-from[0],dz=p[1]-from[1],dy=y-h,len=Math.hypot(dx,dy,dz)
  g.camYaw=heading(sub(p,from))
  g.aim={p:from,y:h,axis:[dx/len,dy/len,dz/len]}
  g.horde.shoot()
  return g.shotFX
}
function group(){
  const g=world({},house())
  g.raids.update(0)
  const a=g.raids.groups.values().next().value.members[0]
  return {g,a}
}

test('closed walls stop actual player shots, an open door exposes guards, a hit provokes the crew',()=>{
  const {g,a}=group()
  g.p=[0,-12];a.p=[0,-19]
  assert.equal(shot(g,a.p,1.24).surface,'wall')
  assert.equal(a.hp,124)
  g.space.open.add('willow/5')
  const wound=shot(g,a.p,1.23,'Digit6')
  assert.ok(wound.hit&&!wound.down)
  assert.ok(a.hp>0&&a.hp<124)
  assert.equal(g.raids.groups.get(a.group).phase,'hostile')
  assert.ok(shot(g,a.p,1.22).down)
  assert.equal(a.hp,0)
  assert.equal(g.drops.length,1)
})

test('melee hits people on foot and does not reach through solid cover',()=>{
  const {g,a}=group()
  a.p=[0,-16.55];g.p=[0,-15.45];g.yaw=g.camYaw=0
  g.equip.blade='sword'
  g.horde.strike()
  advance(g,.38)
  assert.equal(a.hp,124)
  advance(g,.32)
  g.space.open.add('willow/5')
  g.horde.strike()
  advance(g,.42)
  assert.ok(a.hp<124)
})

test('explosives affect raiders only on the exposed side of a wall',()=>{
  const {g,a}=group()
  a.p=[0,-17.23]
  g.effects.detonate(g,{p:[0,-15.26],y:1})
  assert.equal(a.hp,124)
  g.effects.detonate(g,{p:a.p.slice(),y:.9})
  assert.equal(a.hp,0)
  assert.equal(g.stats.raiders,[...g.raids.actors.values()].filter(a=>!a.hp).length)
  assert.equal(g.stats.raiders,g.drops.length)
})

function driver(tile=flat()){
  const g=world({},tile),yaw=0
  const v={id:'street/1',type:'car',getaway:true,traffic:true,driverHP:100,p:[0,-9],
    u:facing(yaw),yaw,model:0,v:2,fuel:56,hp:94,y:0,travel:4}
  g.traffic.sim.serial=1
  g.traffic.cars.set(v.id,v)
  g.reindex()
  return {g,v,head:getawayDriver(v)}
}

test('the driver is targetable through the glass, not the engine, a wall or a displaced camera',()=>{
  const shield=driver(flat(0,0,[{a:[-5,-4],b:[5,-4],r:.1,h:3,y:0}]))
  const h=shield.head
  assert.ok(!shot(shield.g,h.p,h.y).hit)
  assert.ok(!shot(shield.g,h.p,h.y,'Digit7',[0,-5]).hit)
  assert.equal(shield.v.driverHP,100)
  const {g,v,head}=driver()
  assert.ok(!shot(g,v.p,.28).hit)
  assert.equal(v.driverHP,100)
  const fx=shot(g,head.p,head.y)
  assert.equal(fx.surface,'actor')
  assert.equal(fx.down,1)
  assert.ok(!g.traffic.cars.has(v.id))
  assert.equal(g.vehicles[v.id],v)
  assert.ok(g.rolling.has(v.id))
  assert.equal(g.stats.drivers,1)
  assert.equal(g.drops.length,1)
  assert.ok(g.drops[0].name.includes('driver'))
  assert.ok(dist2(g.drops[0].p,v.p)<16)
  assert.ok(!g.space.solid(g.drops[0].p,0,.31))
  validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
})

test('a moving carjack revalidates the prompt, preserves wounds and allows the former driver to be killed',()=>{
  const {g,v}=driver(),[x,,z]=driverMount(v)
  g.p=add(add(v.p,v.u,x),normal(v.u),Math.sign(z)*1.61)
  g.camYaw=heading(sub(v.p,g.p))
  v.driverHP=41
  g.updateContext()
  assert.equal(g.prompt?.action,'carjack')
  const intent=choiceIntent(g)
  v.v=12
  assert.equal(g.interact(false,intent),false)
  assert.ok(!g.driving&&g.traffic.cars.has(v.id))
  v.v=2
  g.interact(false,intent)
  assert.equal(g.driving,v.id)
  assert.equal(g.stats.carjacks,1)
  const a=g.raids.actors.get('driver/'+v.id)
  assert.equal(a.hp,41)
  assert.equal(a.state,'flee')
  assert.equal(g.drops.length,0)
  assert.ok(g.raids.hurt(a,50))
  assert.equal(g.stats.drivers,1)
  assert.equal(g.drops.length,1)
  assert.equal(g.vehicles[v.id].fuel,56)
  assert.equal(g.vehicles[v.id].hp,94)
  validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
})
