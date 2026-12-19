import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,world} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {dist,heading,sub} from '../src/geo.js'
import {switchGun} from '../src/field-kit.js'

function guard(){
  const g=world({},house())
  g.raids.update(0)
  const [team]=g.raids.groups.values(),[a,...others]=team.members
  for(const b of others)g.raids.hurt(b,500,{infected:true})
  a.p=a.post=[0,-21]
  a.yaw=Math.PI
  return {g,a,team}
}

const grenade=(source,p,stage)=>({source,p,stage,y:.09,age:0,rise:0,fast:false,bounced:true,v:[0,0]})

test('a visible rolling grenade causes an evasive sprint before the blast, not through a solid door',()=>{
  for(const blocked of [false,true]){
    const {g,a}=guard()
    a.p=a.post=[0,-18.5]
    const point=blocked?[0,-15.4]:[0,-17.3]
    g.effects.flying.push(grenade('fw151',point))
    advance(g,.1)
    assert.equal(a.travel,0,'no instantaneous reaction')
    advance(g,.94)
    if(blocked){
      assert.equal(a.travel,0)
      continue
    }
    assert.equal(a.state,'retreat')
    assert(a.travel>1)
    assert(dist(a.p,point)>3)
    assert(!g.space.solid(a.p,a.y,.33,1.75))
    advance(g,.7)
    assert(a.hp>0,'got away in time')
    assert.equal(g.effects.flying.length,0)
  }
})

test('a sentry can leave a burning patch or tear gas and stays clear while it lasts',()=>{
  for(const id of ['fw154','fw159']){
    const {g,a}=guard(),origin=[0,-19.1]
    g.effects.flying.push(grenade(id,origin,'zone'))
    advance(g,2.1)
    assert(a.hp>0)
    assert(dist(a.p,origin)>4.2)
    const hp=a.hp
    advance(g,2)
    assert.equal(a.hp,hp)
    assert(dist(a.p,origin)>4.2)
  }
})

test('a pressure mine catches a guard crossing from the blind side, while a vehicle mine does not',()=>{
  for(const vehicle of [true,false]){
    const {g,a}=guard()
    const mine=grenade(vehicle?'fw162':'fw161',[0,-22.65],'set')
    mine.age=.55
    g.effects.flying.push(mine)
    advance(g,.31)
    assert.equal(g.effects.flying.includes(mine),vehicle)
    assert.equal(a.hp<124,!vehicle)
  }
})

test('a nearby rifle miss makes a defender duck, a wall blocks the pressure and neither costs HP',()=>{
  for(const blocked of [false,true]){
    const {g,a,team}=guard()
    if(!blocked)g.space.open.add('willow/5')
    g.p=[0,-12]
    team.phase='hostile';team.remaining=7
    const p=[.6,-21],y=1.37
    const d=dist(g.p,p)
    switchGun(g,'Digit7')
    g.camYaw=heading(sub(p,g.p))
    g.aim={p:g.p,y,axis:[p[0]/d,0,(p[1]-g.p[1])/d]}
    g.horde.shoot()
    assert(g.shotFX)
    advance(g,.31)
    assert.equal(a.hp,124)
    if(blocked)assert(!a.crouched)
    else{
      assert(a.crouched)
      assert.equal(a.shots,0)
      advance(g,1.6)
      assert(!a.crouched)
      assert(a.shots>0)
    }
  }
})
