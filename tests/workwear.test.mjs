import test from 'node:test'
import assert from 'node:assert/strict'
import {Game} from '../src/game.js'
import {add,basis,inShape} from '../src/geo.js'
import {items} from '../src/items.js'
import {packStamp} from '../src/inventory-art.js'
import {stockFor,restricted} from '../src/local-stock.js'
import {inWell} from '../src/stair-frame.js'
import {acceptsClothes,byBusiness,byVenue,clothingLabel,fabricAt,ranges,staffClothes,uniformStock} from '../src/stock/workwear.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {withinReach,takeNearby} from '../src/vicinity.js'
import {dutyRole} from '../src/wardrobe/distributions.js'
import {visibleWardrobe} from '../src/wardrobe/gameplay.js'
import {validFabrics} from '../src/wardrobe/recovery.js'
import {inspectVisit} from '../tools/venue-survey.mjs'
import {world} from './fixture.mjs'

const kitchen={room:'restaurant/8',business:'restaurant',place:'restaurant',kind:'food',fitting:'cabinet',workwear:'kitchen',id:'restaurant/8/interior/cabinet/1'}
const chef=['found_toque','found_chefJacket','found_workPants','found_clogs']
test('fresh workplace colours are stable before and after first search without refilling old or empty drawers',()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  const bag=g.peekLoot(kitchen)
  const before=Object.fromEntries(chef.map(id=>[id,packStamp(g,id,undefined,kitchen)]))
  assert.deepEqual(Object.keys(bag),chef)
  assert(chef.every(id=>bag[id]===1))
  assert.equal(fabricAt(g,kitchen,'found_workPants').pattern,'check')
  assert.deepEqual(g.peekLoot(kitchen),bag)
  assert(!g.cache[kitchen.id]&&!g.storedFabrics[kitchen.id])
  g.reveal(kitchen)
  assert(validFabrics(g.storedFabrics[kitchen.id],bag))
  for(const id of chef){
    assert.equal(g.wearFrom(kitchen,id),1)
    assert.equal(packStamp(g,id),before[id])
    assert.equal(g.wearFrom(kitchen,id),0)
  }
  assert(!g.storedFabrics[kitchen.id])
  const h=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.equal(visibleWardrobe(h).items.find(i=>i.id==='workPants').pattern,'check')
  h.reveal(kitchen)
  assert(chef.every(id=>!h.cache[kitchen.id]?.[id]))
  for(const saved of [{},{rag:1},{found_workPants:1}]){
    h.cache[kitchen.id]=saved
    h.reveal(kitchen)
    assert.deepEqual(h.peekLoot(kitchen),saved)
    assert(!fabricAt(h,kitchen,'found_workPants'))
    assert(!h.storedFabrics[kitchen.id])
  }
  assert(validFabrics(uniformStock(kitchen,g.seedInt),bag),'taking stock cannot mutate a shared recipe')
})

test('a single marked fixture follows the actual tenant and the room layout',()=>{
  const rack={type:'rack'},drawer={type:'cabinet'},shelf={type:'counter'},wardrobe={type:'wardrobe'}
  const room={business:'restaurant',fittings:[rack,drawer,shelf,wardrobe],salt:43,id:'kitchen/4'}
  let staff=staffClothes(room,shelf)
  assert.equal(staff.fitting,wardrobe)
  assert.deepEqual(clothingLabel(staff,wardrobe,room),{workwear:'kitchen',issueName:'Chef’s uniform'})
  assert(!clothingLabel(staff,drawer,room))
  room.fittings.pop()
  staff=staffClothes(room,shelf)
  assert.equal(staff.fitting,drawer)
  room.fittings=[shelf]
  assert.equal(staffClothes(room,shelf).fitting,shelf)
  assert(!staffClothes(room,shelf,{issue:'police'}))
  for(const change of [{level:1},{ghost:'store'},{hall:'nave'},{business:'house'},{business:'constructor'}])
    assert(!staffClothes({...room,...change},shelf))
  for(const change of [{fitting:'desk'},{fitting:'fridge'},{fitting:'washbasin'},{fitting:'till'},
    {post:true},{vehicle:'car'},{storage:true},{issue:'police'},{room:null},{business:'pharmacy'},
    {workwear:'constructor'},{metro:true},{pickup:'water'}]){
    const f={...kitchen,...change}
    assert(!acceptsClothes(f))
    assert(!uniformStock(f,42))
    assert(!stockFor(f,42).found_toque)
  }
})

test('all staff and retail suppliers issue real items with working slots and no restricted rewards',()=>{
  const seen=new Set()
  for(const [key,table] of [['business',byBusiness],['venue',byVenue],['personal',{rail:'rail',shoes:'shoes',wardrobe:'wardrobe',hall:'hall'}]]){
    for(const [name,workwear] of Object.entries(table))for(let i=0;i<24;i++){
      const f={id:key+'/'+name+'/'+i,room:name,[key]:name,fitting:key==='personal'?'clothing':'cabinet',workwear}
      const dyes=uniformStock(f,891),bag=stockFor(f,891)
      assert(dyes&&validFabrics(dyes,bag),f.id)
      if(workwear==='shoes')assert(Object.keys(bag).every(k=>items[k].slot==='feet'))
      seen.add(workwear)
      assert.deepEqual(uniformStock({...f},891),dyes)
      for(const id of Object.keys(dyes)){
        assert(items[id].slot&&!items[id].exclusive&&!restricted(id))
        if(workwear==='shoes')assert.equal(items[id].slot,'feet')
      }
    }
  }
  assert.deepEqual(seen,new Set(Object.keys(ranges)))
})

test('working outfits carry occupational pocket loot while preserving rare roles and specialities',()=>{
  for(const [preset,job] of [[19,'KIT-01'],[17,'GAR-01'],[21,'PST-01'],[36,'CIV-04'],[38,'MED-04'],[109,'REC-04']]){
    assert.equal(dutyRole('NBR-08',preset),job)
    assert.equal(dutyRole('MED-10',preset),'MED-10')
  }
  assert.equal(dutyRole('KIT-05',19),'KIT-05')
  assert.equal(dutyRole('KIT-04',19),'KIT-04')
})

// Approach from the public door with the same capsule and last-metre
// checks as a real pickup. A fixture isolated behind a partition fails.
function approach({space,door,room},f){
  const q=basis(add(door.p,door.out,-.9),room.u),cells=[],seen=new Set()
  function visit(x,z){
    const key=x+','+z
    if(seen.has(key))return
    seen.add(key)
    const p=q(x*.195,z*.195)
    if(!inShape(p,room)||room.stairs&&inWell(room.stairs,p,.013)||space.solid(p,room.y,.334))return
    cells.push({x,z,p})
  }
  visit(0,0)
  for(const {x,z,p} of cells){
    if(withinReach({p,y:room.y,space},f,room))return p
    visit(x-1,z);visit(x+1,z);visit(x,z-1);visit(x,z+1)
  }
}

test('the real restaurant, boxing hall and firehouse put clean workwear within walking reach',()=>{
  for(const [name,line,key] of [['restaurant','kitchen','found_toque'],['boxing','boxing','found_boxingGloves'],['firehouse','turnout','found_fireHelmet']]){
    const visit=inspectVisit(name),{room,seed,sector,space}=visit
    const rows=sector.containers.filter(f=>f.room===room.id&&f.workwear===line)
    assert.equal(rows.length,1,name)
    const [f]=rows
    assert.equal(f.venue,name)
    const p=approach(visit,f)
    assert(p,f.id)
    const g=new Game({seed,town:name,p,centre:p,yaw:0})
    g.space=space;g.p=p;g.y=room.y
    assert.equal(takeNearby(g,f.id,key),1,name)
    assert.equal(g.equip[items[key].slot],key)
    assert.equal(takeNearby(g,f.id,key),0)
  }
})
