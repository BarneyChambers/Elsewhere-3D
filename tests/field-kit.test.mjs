import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {world,input} from './fixture.mjs'
import {guns,gunIds,starterIds,weapons,quickCode,switchGun} from '../src/field-kit.js'
import {propMesh} from '../src/field-props.js'
import {infected} from '../src/horde.js'
import {contents,items} from '../src/items.js'
import {stamp} from '../src/inventory-art.js'
import {bindable,bindAction,binding,useAction,validBar} from '../src/action-bar.js'
import {packing,usedSlots} from '../src/packing.js'
import {selectGun,reserve,reloadField,updateField} from '../src/field-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {action,packAction} from '../src/server-actions.js'

test('a new test survivor owns the whole rack, opting out leaves Survival unchanged and benchmarking stays hands-only',()=>{
  for(const mode of ['survival','explore','horde']){
    const g=world({mode})
    assert.deepEqual(gunIds.filter(id=>g.bag[id]),starterIds)
    assert(starterIds.every(id=>g.bag[id]===1))
    assert(g.load<=g.capacity)
    assert.equal(g.bag.ammo,mode==='horde'?540:360)
  }
  const normal=world({testKit:false})
  assert(!gunIds.some(id=>normal.bag[id]))
  assert(!normal.bag.ammo)
  const h=world({mode:'horde',benchmark:true})
  assert(!h.equip.gun&&!h.testKit&&!h.bag.courier)
})
test('test gear is granted once, switching is reversible and older saves migrate nested container contents',()=>{
  const g=world()
  switchGun(g,'Digit6');switchGun(g,'Digit8')
  assert.equal(g.equip.gun,'grouse')
  g.drop('warden')
  assert.equal(g.equip.gun,'grouse')
  switchGun(g,'KeyX')
  assert(!g.equip.gun)
  g.give('ammo',-47)
  const h=world({saved:structuredClone(g.snapshot())})
  switchGun(h,'KeyX')
  assert.equal(h.equip.gun,'grouse')
  assert(!h.bag.warden)
  assert.equal(h.bag.ammo,313)
  const saved={...structuredClone(g.snapshot()),bag:{pulse:1,spark:5},equip:{pulse:'pulse'},cache:{cupboard:{pulse:1,spark:34}}}
  const k=world({saved})
  assert.deepEqual(k.bag,{warden:1,ammo:5})
  assert.deepEqual(k.equip,{gun:'warden'})
  assert.deepEqual(k.cache.cupboard,{warden:1,ammo:34})
})
test('each item has a distinct mesh and all 190 additions appear in ordinary world loot',()=>{
  const samples=new Set()
  const seen=new Set(),pool=new Set([...starterIds,...Object.keys(weapons)])
  for(const id of pool){
    const m=propMesh(id)
    m.computeBoundingBox()
    assert(m.boundingBox.max.z>0)
    samples.add(createHash('sha256').update(m.attributes.position.array).digest('hex'))
    m.dispose()
  }
  for(let i=0;i<24000&&seen.size<pool.size;i++){
    for(const id of Object.keys(contents(String(i),'crate',180)))if(pool.has(id))seen.add(id)
  }
  assert.equal(samples.size,pool.size)
  assert.deepEqual(seen,pool)
})
test('arcade hits stay bounded in a crowd and never activate from vehicles, flight or water',()=>{
  for(const id of starterIds.filter(id=>id!=='comet')){
    const g=world()
    switchGun(g,quickCode[id])
    g.enemies=[0,.53,-.74,1,-1,6].map((x,i)=>infected('t'+i,[x,-7],22))
    const hp=g.enemies.map(z=>z.hp)
    for(const flag of ['driving','flight','swimming','seat','vault','board']){
      g[flag]=true;g.horde.shoot();g[flag]=false
      assert.equal(g.bag.ammo,360)
    }
    g.horde.shoot();g.horde.shoot()
    assert.equal(g.bag.ammo,359)
    assert.equal(g.enemies.filter((z,j)=>z.hp<hp[j]).length,id==='grouse'?3:1)
    g.cooldown=0;delete g.bag.ammo;g.horde.shoot()
    assert(!g.equip.gun)
  }
})

test('all 190 numbered items have inventory artwork, can be selected and survive a save',()=>{
  const keys=Object.keys(weapons)
  assert.deepEqual(keys,Array.from({length:190},(_,i)=>'fw'+String(i+1).padStart(3,'0')))
  assert.equal(new Set(keys.map(id=>weapons[id].name)).size,190)
  assert.equal(new Set(keys.map(id=>stamp(id))).size,190)
  assert.equal(gunIds.length,121)
  assert.equal(weapons.fw001.name,'Glock 17')
  assert.equal(weapons.fw100.name,'M134 Minigun')
  assert.equal(weapons.fw101.name,'Combat knife')
  assert.equal(weapons.fw150.name,'Fire extinguisher')
  assert.equal(weapons.fw151.name,'Fragmentation grenade')
  assert.equal(weapons.fw175.name,'High-explosive artillery shell')
  assert.equal(weapons.fw176.name,'RPG-7')
  assert.equal(weapons.fw190.name,'Tactical crossbow')
  const g=world()
  g.readyAtSpawn()
  const {load}=g,{used}=packing(g)
  const baseline={...g.bag}
  for(const [i,id] of keys.entries()){
    const item=items[id],style=weapons[id]
    assert.equal(item.name,style.name)
    assert(item.note.includes(style.category))
    assert(item.weight===style.mass&&style.mass>0)
    assert(stamp(id).includes('var(--armory)'))
    assert(bindable(id))
    assert(selectGun(g,id),id)
    assert(selectGun(g,id),'selecting the same entry should keep it equipped')
    const n=i>=150&&i<175?3:1
    assert.deepEqual(g.bag,{...baseline,[id]:n})
    assert.equal(g.loan,id)
    assert.equal(g.loanCount,n)
    assert.equal(packing(g).used,used)
    assert.equal(usedSlots(g.bag,g.equip,g.testKit,g.loan,g.loanCount),used)
    assert(Math.abs(g.load-load)<1e-8,id)
    assert(validBar(g.actionBar))
    const h=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
    assert.equal(h.loan,id)
    assert.equal(h.loanCount,n)
    assert.deepEqual(h.loaded,g.loaded)
    assert.deepEqual(h.bag,g.bag)
    if(n===3){
      assert(item.throwable)
      assert.equal(binding(h,id),'G')
      assert(!h.effects.toss)
    }else{
      const slot=i>=100&&i<150?'blade':'gun'
      assert.equal(h.equip[slot],id)
      if(slot==='gun')assert.equal(h.loaded[id],guns[id].size)
      switchGun(h,'KeyX')
      assert(!h.equip[slot])
      switchGun(h,'KeyX')
      assert.equal(h.equip[slot],id)
    }
  }
})

test('the test rack preserves ordinary copies, paid ammo, custom bindings and capacity under swaps',()=>{
  const g=world()
  g.readyAtSpawn()
  const start=g.bag.ammo,drops=g.drops.length
  assert(selectGun(g,'fw001'))
  assert(bindAction(g,1,'fw001'))
  g.update(1/60,{...input,tap:true})
  assert.equal(g.bag.ammo,start-1)
  assert(reloadField(g))
  updateField(g,.42,input)
  assert(selectGun(g,'fw042'))
  assert(!g.reload&&!g.shotFX)
  assert(!Object.hasOwn(g.loaded,'fw001'))
  assert.equal(binding(g,'fw042'),'2')
  assert.equal(g.bag.ammo,start-1)
  assert(g.give('fw042'))
  const storage={id:'locker',storage:true}
  g.cache.locker={}
  assert.equal(g.transfer(storage,'fw042',2,true),1)
  assert.equal(g.transfer(storage,'fw042',1,true),0)
  assert.equal(g.transfer(storage,'fw042'),1)
  assert(selectGun(g,'fw149'))
  assert.equal(g.bag.fw042,1)
  assert.equal(binding(g,'fw042'),'2')
  assert.equal(g.loaded.fw042,guns.fw042.size)
  assert.equal(reserve(g)+Object.values(g.loaded).reduce((a,n)=>a+n,0),start-1)
  assert.equal(Object.keys(g.loaded).length,starterIds.length+1)
  assert(g.drop('fw149'))
  assert(!g.loan&&!g.equip.blade&&!g.bag.fw149)
  assert.equal(g.drops.length,drops)
  assert(useAction(g,1))
  assert.equal(g.equip.gun,'fw042')
  const s=validateSurvivor(g.snapshot())
  for(const fields of [{loan:'fw042',loanCount:2},{loan:'fw007',loanCount:1},{loan:'water',loanCount:1},
    {loan:'fw042',loanCount:1,testKit:false},{loanCount:1}]){
    assert.throws(()=>validateSurvivor({...s,...fields}),/playtest rack/)
  }
})

test('the server checks ownership and permits a field find without the test rack',()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  const equip=id=>action(g,packAction('selectGun',id))
  for(const id of ['fw001','fw118','fw169','fw189','fw191','constructor','water',null])assert(!equip(id))
  assert(!g.loan)
  assert(g.give('fw118')&&equip('fw118'))
  assert.equal(g.equip.blade,'fw118')
  assert(g.give('fw189')&&g.give('ammo',8)&&equip('fw189'))
  assert.equal(g.loaded.fw189,0)
  assert(reloadField(g))
  updateField(g,guns.fw189.reload+.01,input)
  assert.equal(g.loaded.fw189,guns.fw189.size)
  assert.equal(g.bag.ammo,8)
  assert.equal(reserve(g),8-guns.fw189.size)
  assert(g.give('fw158',2)&&equip('fw158'))
  assert.equal(binding(g,'fw158'),'G')
  assert.equal(g.bag.fw158,2)
  assert(!g.loan)
  assert(useAction(g,12))
  assert.equal(g.effects.toss.id,'fw158')
  assert.equal(g.bag.fw158,2)
  g.time+=.38
  g.effects.update(g,.38)
  assert.equal(g.bag.fw158,1)
})

test('Return keeps the found copy in hand and restores the standard throw binding for empty loans',()=>{
  const g=world()
  g.readyAtSpawn()
  const drops=g.drops.length
  assert(selectGun(g,'fw008')&&g.give('fw008')&&g.drop('fw008'))
  assert.equal(g.bag.fw008,1)
  assert.equal(g.equip.gun,'fw008')
  assert(!g.loan)
  assert(selectGun(g,'fw155')&&g.drop('fw155'))
  assert.equal(binding(g,'grenade'),'G')
  assert(!g.loan&&!g.bag.fw155)
  assert.equal(g.drops.length,drops)
})

test('throwable loans spend only on release and preserve a partial stack across a save',()=>{
  const g=world()
  g.readyAtSpawn()
  assert(selectGun(g,'fw151'))
  assert(g.use('fw151'))
  assert(!selectGun(g,'fw002'))
  assert.equal(g.bag.fw151,3)
  g.time+=.38;g.effects.update(g,.38)
  const h=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.equal(h.loanCount,2)
  assert.equal(h.bag.fw151,2)
  assert.equal(binding(h,'fw151'),'G')
  assert(selectGun(h,'fw004'))
  assert.equal(binding(h,'grenade'),'G')
  assert(!h.bag.fw151)
  assert.equal(h.bag.grenade,5)
})
