import test from 'node:test'
import assert from 'node:assert/strict'
import {world,advance,flat} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {mobility} from '../src/pace.js'
import {freshCondition,personalAction,balanced,staminaRecovery,areas,injury,nextDressing} from '../src/wellbeing.js'
import {conditionPanel,practicePanel} from '../src/wellbeing-panel.js'

const survivor=()=>world({testKit:false})
const near=(x,y)=>assert(Math.abs(x-y)<1e-7,`${x} differs from ${y}`)
function press(g,command,html){
  assert(html.includes('data-do="personal:'+command+'"'),command)
  assert(personalAction(g,command),command)
}

test('a permanent choice leaves a named focus stop before any further selections',()=>{
  const g=survivor()
  for(const [kind,key,name] of [['background','cook','Galley cook'],['trait','restless','Restless']]){
    const id=kind+'/'+key
    assert(!practicePanel(g).includes('id="chosen-'+kind+'"'))
    assert(practicePanel(g).includes('data-do="select:'+id+'"'))
    press(g,id,practicePanel(g,id))
    const html=practicePanel(g)
    assert(html.includes('id="chosen-'+kind+'" tabindex="0" role="group" aria-label="'+name+' · Chosen"'))
    assert(!html.includes('data-do="personal:'+kind+'/'))
    assert(!html.includes('data-do="select:'+kind+'/'))
    if(kind==='background'){
      assert(html.includes('data-do="select:trait/'))
      assert(!html.includes('data-do="personal:trait/'))
    }
  }
})

test('a journal preview is reversible and permanent choices only affect relevant learning',()=>{
  const g=survivor()
  assert.match(practicePanel(g),/select:background\/keeper/)
  assert.doesNotMatch(practicePanel(g),/personal:background\/keeper/)
  press(g,'background/keeper',practicePanel(g,'background/keeper'))
  press(g,'trait/studious',practicePanel(g,'trait/studious'))
  assert(!personalAction(g,'background/cook'))
  assert(!personalAction(g,'trait/steady'))
  assert.equal(g.wellbeing.background,'keeper')
  g.rules={...g.rules,learning:.5}
  g.train('care',8);g.train('fitness',8)
  assert.equal(g.skills.care,5);assert.equal(g.skills.fitness,4)
  assert(g.give('book'))
  assert(!personalAction(g,'study/constructor'))
  press(g,'study/craft',practicePanel(g))
  assert(!g.bag.book)
  assert(!personalAction(g,'study/craft'))
  assert.equal(g.skills.craft,22*.5*1.25)
  assert.equal(g.wellbeing.until,g.clock+360)
  g.train('craft',4)
  assert.equal(g.skills.craft,(22+4*1.5)*.5*1.25)
  g.advance(360)
  assert.equal(g.wellbeing.focus,'')
  g.train('craft',4)
  assert.equal(g.skills.craft,(22+4*1.5+4)*.5*1.25)
})

test('the pack still picks a random unmastered subject, while a failed study spends nothing',()=>{
  const g=survivor()
  g.give('book',2)
  g.skills.fitness=800
  assert(!personalAction(g,'study/fitness'))
  assert.equal(g.bag.book,2)
  assert(g.use('book'))
  assert.notEqual(g.wellbeing.focus,'fitness')
  assert.equal(g.skills[g.wellbeing.focus],22)
  assert.equal(g.bag.book,1)
})

test('practice improves movement noise, meals, construction and field repairs at their existing actions',()=>{
  const tile=flat()
  tile.vehicles=[{p:[0,-2.96],yaw:0,id:'v',y:0,model:2}]
  const g=world({testKit:false},tile),car=g.vehicles.v
  g.skills.drive=32;g.bag={wrench:1,scrap:1}
  car.hp=20
  assert(g.use('wrench'))
  assert.equal(car.hp,36)
  const camp=survivor()
  camp.skills.cook=camp.skills.craft=32
  camp.bag={stew:1,wall:1}
  camp.mood=50
  assert(camp.use('stew'))
  assert.equal(camp.mood,70)
  assert(camp.use('wall'))
  assert.equal(camp.structures[0].hp,155)
  const trained=survivor(),untrained=survivor()
  trained.skills.stealth=32
  for(const h of [trained,untrained]){
    h.crouch=true
    advance(h,.5,{w:true})
  }
  near(trained.volume,untrained.volume*.95)
})

test('circuit training spends surviving world minutes, pauses under pressure and recovers during sleep',()=>{
  const g=survivor(),start=g.clock
  g.enemies=[{hp:20,p:[8,2]}]
  assert.match(practicePanel(g),/away from the infected/)
  assert(!personalAction(g,'exercise'))
  assert.equal(g.clock,start)
  g.enemies=[]
  press(g,'exercise',practicePanel(g))
  assert.equal(g.clock,start+15)
  assert.equal(g.skills.fitness,8)
  assert.equal(g.stamina,75)
  assert.equal(g.energy,82)
  assert(staminaRecovery(g)<1)
  assert(personalAction(g,'exercise'))
  assert(!personalAction(g,'exercise'))
  assert.equal(g.clock,start+30)
  assert.equal(g.skills.fitness,16)
  assert.equal(g.sleep(180),180)
  assert.equal(g.wellbeing.strain,0)
  assert(personalAction(g,'exercise'))
})

test('meals supply real ingredient groups, expire on the world clock and support training',()=>{
  const g=world({mode:'explore',testKit:false})
  g.food=g.water=10
  g.give('stew');g.give('apple')
  assert(g.use('stew'))
  assert(!balanced(g))
  assert(g.use('apple'))
  assert(balanced(g))
  assert.match(conditionPanel(g),/Balanced diet/)
  assert.equal(staminaRecovery(g),1.2)
  assert(personalAction(g,'exercise'))
  assert.equal(g.skills.fitness,12)
  g.advance(704)
  assert(balanced(g))
  g.advance(1)
  assert(!balanced(g))
  assert.equal(staminaRecovery(g),1)
  g.food=g.water=100
  assert(!g.use('beans'))
  assert(g.wellbeing.protein<=g.clock)
})

test('the same time under pressure raises stress less for steady survivors but strain lingers',()=>{
  const calm=survivor(),restless=survivor()
  assert(personalAction(calm,'trait/steady'))
  assert(personalAction(restless,'trait/restless'))
  for(const g of [calm,restless]){
    g.horde.pressure=2;g.wellbeing.strain=30
    assert(g.advance(5))
    assert(staminaRecovery(g)<1)
  }
  near(restless.wellbeing.stress,calm.wellbeing.stress*3)
  assert(restless.wellbeing.strain<calm.wellbeing.strain)
  const was=restless.wellbeing.stress
  restless.horde.pressure=0;restless.room={id:'porch'}
  restless.advance(5)
  assert(restless.wellbeing.stress<was)
  restless.health=.37;restless.food=0
  const before=restless.wellbeing.strain
  assert(!restless.advance(20))
  near(before-restless.wellbeing.strain,.16*1.5)
})

test('actual injuries affect the relevant activity, and targeted care spends exactly one dressing',()=>{
  const visited=new Set()
  for(let i=0;i<50&&visited.size<3;i++){
    const g=survivor()
    g.bite({id:'lane/'+i,p:[0,-1]})
    const w=g.wellbeing,key=Object.keys(areas).find(k=>w[k])
    assert(key);visited.add(key)
    assert(w.stress>0)
    if(key==='legs')assert(mobility(g)<1-g.pain*.0032)
    if(key==='hands'){g.train('craft',10);assert(g.skills.craft<10)}
    if(key==='chest')assert(staminaRecovery(g)<1-w.stress*.003)
    const other=key==='legs'?'chest':'legs'
    w[other]=64
    press(g,'dress/'+key,conditionPanel(g))
    assert.equal(g.heldItem,'bandage')
    assert(w[key]>0)
    press(g,'dress/'+key,conditionPanel(g))
    assert.equal(w[key],0)
    assert.equal(w[other],64)
    assert(!personalAction(g,'dress/'+key))
    assert.equal(g.bag.bandage,1)
    assert(g.use('bandage'))
    assert.equal(w[other],16)
    assert(!g.bag.bandage)
    assert(!personalAction(g,'dress/'+other))
  }
  assert.equal(visited.size,3)
})

test('a validated save resumes active effects, accepts legacy snapshots and rejects invalid selections',()=>{
  const g=survivor()
  g.give('book');g.use('beans')
  assert(personalAction(g,'background/courier'))
  assert(personalAction(g,'study/drive'))
  assert(personalAction(g,'exercise'))
  g.bite({id:'lane',p:[0,-1]})
  const s=structuredClone(g.snapshot())
  const h=world({saved:validateSurvivor(s)})
  assert.deepEqual(h.wellbeing,g.wellbeing)
  assert(!personalAction(h,'background/tracker'))
  for(const delta of [{legs:300},{stress:-2},{strain:'5'},{protein:-1},{focus:'unknown'},{trait:'constructor'},
    {background:'toString'},{focus:'',until:230},{until:0}]){
    assert.throws(()=>validateSurvivor({...s,wellbeing:{...s.wellbeing,...delta}}),/personal condition/)
  }
  delete s.wellbeing
  const old=world({saved:validateSurvivor(s)})
  assert.deepEqual(old.wellbeing,freshCondition())
  advance(old,.1)
  validateSurvivor(old.snapshot())
})

test('injuries precede meters and keep distinct named treatments and descriptions through healing',()=>{
  const g=world({mode:'horde',testKit:false})
  Object.assign(g.wellbeing,{hands:64,legs:100,chest:32})
  const treated=new Map()
  let html=conditionPanel(g,'METERS',treated)
  assert.ok(html.indexOf('Injury severity')<html.indexOf('METERS'))
  assert.match(html,/Higher percentages mean worse injuries/)
  for(const [key,[label]] of Object.entries(areas)){
    assert.ok(html.indexOf('personal:dress/'+key)<html.indexOf('METERS'))
    assert.ok(html.includes('aria-label="Take in hands · Sterile bandage for '+label+'" aria-describedby="injury-'+key+'"'))
    assert.ok(html.includes('id="injury-'+key+'">'+g.wellbeing[key]+'% severity'))
  }
  assert.match(html,/Take in hands/)
  assert.ok(personalAction(g,'dress/hands'))
  assert.equal(g.bag.bandage,5)
  assert.match(conditionPanel(g),/Apply/)
  for(const left of [4,3]){
    assert.ok(personalAction(g,'dress/hands'))
    treated.set('hands','bandage')
    assert.equal(g.messages.at(-1).group,'treatment')
    assert.equal(g.messages.at(-1).text,'Hands · Used Sterile bandage · '+left+' left')
    html=conditionPanel(g,'METERS',treated)
    assert.ok(html.includes(left===4?'Applied · 4 left':'Bandage used · 3 left'))
    if(left===4)assert.match(html,/id="injury-hands">16% severity/)
  }
  assert.match(html,/aria-label="Treated for Hands" aria-describedby="injury-hands" aria-disabled="true"/)
  assert.ok(html.indexOf('Treated for Hands')<html.indexOf('Sterile bandage for Legs'))
  assert.equal(personalAction(g,'dress/hands'),false)
  assert.equal(g.wellbeing.legs,100)
  assert.equal(g.bag.bandage,3)
  assert.ok(personalAction(g,'dress/legs'))
  assert.equal(g.wellbeing.legs,52)
  assert.equal(g.wellbeing.chest,32)
  assert.doesNotMatch(conditionPanel(g),/dress\/hands/)
})

test('the injury control stays in place through a fallback and the last dressing',()=>{
  const g=survivor(),treated=new Map()
  g.bag={bandage:1,wrap:1,cloth:2}
  Object.assign(g.wellbeing,{hands:100,legs:64})
  assert.match(conditionPanel(g),/1 available/)
  for(const id of ['bandage','wrap']){
    assert.equal(nextDressing(g),id)
    assert.ok(g.holdItem(id))
    assert.ok(personalAction(g,'dress/hands'))
    treated.set('hands',id)
    const html=conditionPanel(g,'',treated)
    assert.equal(g.wellbeing.legs,64)
    if(id==='bandage'){
      assert.match(html,/aria-label="Take in hands · Cloth wrap for Hands".*Bandage used · 0 left/)
      assert.doesNotMatch(html,/Crafting → Care/)
    }else{
      assert.match(html,/data-do="personal:dress\/hands" aria-label="Needs dressing for Hands" aria-describedby="injury-hands" aria-disabled="true".*Cloth wrap used · 0 left/)
      assert.match(html,/Craft a wrap from spare cloth\. Backpack → Crafting → Care/)
    }
  }
  assert.equal(personalAction(g,'dress/hands'),false)
  assert.ok(g.craft('wrap'))
  assert.doesNotMatch(conditionPanel(g),/Crafting → Care/)
  assert.match(conditionPanel(g),/Cloth wrap for Hands/)
})

test('wrap guidance respects actual injuries, ingredients and pack space for the batch',()=>{
  const g=survivor()
  g.bag={cloth:2}
  assert.doesNotMatch(conditionPanel(g),/Crafting → Care/)
  g.bleed=1
  assert.match(conditionPanel(g),/Craft a wrap/)
  g.bag={radio:119,cloth:2}
  assert.match(conditionPanel(g),/Make 2 cloth wraps together/)
  assert.equal(g.craft('wrap'),false)
  assert.ok(g.craft('wrap',2))
  g.bag={}
  assert.doesNotMatch(conditionPanel(g),/Crafting → Care/)
})

test('the circuit receipt shows the actual Fitness gain, resulting level and current strain',()=>{
  const g=world({mode:'explore',testKit:false})
  assert.ok(personalAction(g,'exercise'))
  const first=g.messages.at(-1).text
  assert.equal(first,'Fitness level 1 · +8 XP · 35% strain')
  assert.ok(practicePanel(g,null,first).includes(first))
  g.wellbeing.background='courier'
  Object.assign(g.wellbeing,{protein:g.clock+60,produce:g.clock+60,starch:g.clock+60})
  assert.ok(personalAction(g,'exercise'))
  const next=g.messages.at(-1).text
  assert.equal(next,'Fitness level 1 · +15 XP · 68% strain')
  assert.equal(g.skills.fitness,23)
  assert.ok(practicePanel(g,null,next).includes(next))
})

test('consecutive blows share one treatment prompt, newest area first',()=>{
  const g=survivor()
  g.message('Unrelated warning')
  for(const roll of [.45,.1,.88,.45])injury(g,roll)
  assert.deepEqual(g.messages.map(m=>m.text),[
    'Unrelated warning','Injured · Legs, Hands, Chest · Treat in Journal → Condition'
  ])
  g.wellbeing.hands=0
  g.time+=1
  injury(g,.8)
  assert.equal(g.messages.length,2)
  assert.equal(g.messages[1].text,'Injured · Chest, Legs · Treat in Journal → Condition')
  assert.ok(g.messages[1].until>4)
})
