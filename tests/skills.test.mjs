import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,advance} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {skills,contents} from '../src/items.js'
import {exert} from '../src/pace.js'
import {skillPanel} from '../src/wellbeing-panel.js'
import {skillProgress} from '../src/skills.js'
import {validateSurvivor} from '../src/survivor-save.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)
function restored(level,tile=flat()){
  const g=world({testKit:false},tile)
  g.skills=Object.fromEntries(Object.keys(skills).map(key=>[key,8*level*level]))
  const h=world({testKit:false,saved:validateSurvivor(structuredClone(g.snapshot()))},tile)
  for(const key of Object.keys(skills))assert.equal(h.skill(key),level,key)
  return h
}
for(const level of [0,5,10]){
  test('eight skills at level '+level+' retain their effects in the journal and after loading',()=>{
    const g=restored(level),html=skillPanel(g)
    assert.equal(Object.keys(skills).length,8)
    for(const [key,name] of Object.entries(skills)){
      const row=skillProgress(key,g.skills[key],level)
      assert.ok(html.includes(name)&&html.includes(row.effect)&&html.includes(row.train),key)
      assert.equal(row.percent,level===10?100:0)
      if(level<10){
        assert.ok(html.includes(row.next))
        assert.equal(row.remaining,8+16*level)
      }else assert.equal(row.next,null)
    }
    assert.equal((html.match(/Mastered/g)||[]).length,level===10?8:0)
    g.equip={}
    close(g.capacity,17+.6*level)
    g.stamina=100
    exert(g,1)
    close(100-g.stamina,.839/(1+.035*level))
    g.health=20
    assert.ok(g.use('bandage'))
    close(g.health,20+17*(1+.035*level))
    g.bag={stew:1};g.food=10;g.mood=20
    assert.ok(g.use('stew'))
    close(g.mood,38+level)
    const builder=restored(level)
    builder.readyAtSpawn()
    builder.p=[0,0];builder.camYaw=0;builder.bag={wall:1}
    builder.build('wall')
    assert.equal(builder.structures.at(-1).hp,145+5*level)
    const driverTile=flat()
    driverTile.vehicles=[{p:[0,-2.96],yaw:0,id:'v',y:0,model:2}]
    const driver=restored(level,driverTile)
    driver.bag={wrench:1,scrap:1}
    driver.vehicles.v.hp=30
    assert.ok(driver.use('wrench'))
    close(driver.vehicles.v.hp,44+level)
    const quiet=restored(level)
    quiet.crouch=true;quiet.equip={}
    advance(quiet,.25,{w:true})
    close(quiet.volume,2.7*(1-.025*level))
    const fighter=restored(level),z=infected('guest0',[0,-1.39],42,true)
    fighter.equip={}
    Object.assign(z,{hp:98,yaw:Math.PI,wait:8,scale:1})
    fighter.enemies.push(z)
    advance(fighter,.17,{hit:true})
    assert.equal(fighter.melee.event.kind,'jab')
    close(98-z.hp,fighter.melee.active.move.damage+level*1.87)
  })
}
test('foraging improves the same unopened stashes and leaves infected and woodland draws alone',()=>{
  const levels=[0,5,10].map(n=>restored(n).skill('forage'))
  const totals=[0,0,0]
  for(let i=0;i<2000;i++){
    const id='stash/'+i
    const amount=n=>Object.values(contents(id,'bag',12345,n)).reduce((a,b)=>a+b,0)
    const counts=levels.map(amount)
    for(let k=0;k<3;k++)totals[k]+=counts[k]
    if(i<12)for(const kind of ['woodland','infected'])
      assert.deepEqual(contents(id,kind,12345,0),contents(id,kind,12345,10))
  }
  assert.ok(totals[0]<totals[1]&&totals[1]<totals[2])
})
