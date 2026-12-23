import test from 'node:test'
import assert from 'node:assert/strict'
import {dir,dot,normal} from '../src/geo.js'
import {householdFinds} from '../src/households.js'
import {counterModel} from '../src/item-models/counter.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {activities,displayFor,displays,visiblePickup} from '../src/stock/displays.js'
import {specialties} from '../src/stock/specialties.js'
import {placeFind,dressFurniture} from '../src/interior-props.js'
import {items} from '../src/items.js'
import {stockFor,restricted} from '../src/local-stock.js'
import {sourceIndex,surfaceGoods} from '../src/stock/sources.js'
import {checkSource} from '../tools/stock-audit.mjs'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'
import {world,flat} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'

const shown=new Set(Object.values(displays).flatMap(d=>d.ids))
const table={type:'bench',w:1.78,d:.74,h:.805,p:[-2731183.25,7417280.75],u:[1,0]}
const style={scene:'civic',ink:0x346452,spot:0xb84e2f}

test('the venue takes precedence over broad civic and healthcare plans without reaching into a tenant upstairs',()=>{
  for(const [venue,business,place,line] of [
    ['gymnasium','sports_hall','civic','sports'],['boxing','sports_hall','civic','boxing'],
    ['billiards','sports_hall','civic','billiards'],['firehouse','fire_station','civic','rescue'],
    ['police','police','civic','patrol'],['reading','library','civic','library'],['mall','mall','civic','mall'],
    ['emergency','hospital','medical','ambulance'],['children','hospital','medical','paediatric'],
    ['dental','dentist','medical','dentist'],['optician','optician','medical','optician'],
    ['tickets','station','transit','terminal'],['smokehouse','farm','farm','smokehouse'],
    ['seed-bank','industrial','hardware','greenhouse'],['gelato','ice_cream','coffee','gelato']
  ]){
    const picks=new Set()
    for(let salt=1;salt<=160;salt++){
      const room={id:'test/'+salt,venue,business,salt,y:3,fittings:[table]}
      const choice=displayFor(room,place)
      assert.equal(choice.line,line,venue)
      assert.deepEqual(displayFor(structuredClone(room),place),choice)
      assert.deepEqual(displayFor({...room,venue:undefined,storageFor:venue},place),choice)
      assert.equal(displayFor({...room,level:1},'meal'),undefined)
      assert.notEqual(displayFor({...room,level:1},'civic')?.item,'ticket')
      const f=generate(room,place)
      assert.equal(f.id,room.id+'/display')
      assert.equal(f.pickup,choice.item)
      assert.equal(f.name,items[choice.item].name)
      assert.equal(f.displayLine,line)
      assert.equal(room.display.item,f.pickup)
      assert.deepEqual(stockFor(f,601,10),{[choice.item]:1})
      assert.deepEqual(surfaceGoods(f),[choice.item])
      checkSource(f,stockFor(f,601))
      picks.add(f.pickup)
    }
    assert.deepEqual(picks,new Set(displays[line].ids),venue)
  }
})

function generate(room,scene){
  let found
  placeFind({loot(id,p,y,kind,name,room,fields){found={id,p,y,kind,name,room,...fields}}},room,scene)
  return found
}

test('every visible item has one pickup, a source description and a bounded, removable model at different rotations',()=>{
  assert.ok(shown.size>=300)
  for(const [line,{label,ids}] of Object.entries(displays))for(const id of ids){
    assert.ok(sourceIndex().get(id).get('On tables').has(label),id)
    assert.ok(items[id]&&!restricted(id)&&!items[id].exclusive,id)
    if(specialties[line])assert.ok(specialties[line].stock[id],id)
  }
  const silhouettes=new Set()
  for(const id of [...shown,'spoiled'])for(const salt of [5,33,50,97]){
    const u=dir(.11+salt*.449),f={...table,u}
    const room={id:'table',y:0,salt,fittings:[f],display:{id:'table/display',line:'test',item:id}}
    const build=empty=>{
      const batch=new Batch(f.p)
      dressFurniture(batch,room,style,empty)
      return batch.bake()
    }
    const a=build(false),b=build(true)
    assert.ok(a.indices.length>b.indices.length&&b.indices.length,id)
    assert.ok(a.indices.length/3<640,id)
    assert.ok(a.data.every(Number.isFinite),id)
    assert.deepEqual(a.data.slice(0,b.data.length),b.data)
    assert.ok(a.indices.every(i=>i<a.data.length/STRIDE),id)
    const points=a.data.slice(b.data.length)
    if(salt===5)silhouettes.add(points.join(','))
    for(let i=0;i<points.length;i+=STRIDE){
      const p=[points[i],points[i+2]]
      assert.ok(Math.abs(dot(p,u))<=f.w/2&&Math.abs(dot(p,normal(u)))<=f.d/2,id+' overhang')
      assert.ok(points[i+1]>=f.h-.0001&&points[i+1]<f.h+.4,id+' height '+points[i+1])
    }
  }
  assert.equal(silhouettes.size,shown.size+1)
})

test('home activities and tailors keep their tools, work surface and target with different items',()=>{
  assert.deepEqual(Object.keys(activities).sort(),Object.keys(householdFinds).sort())
  for(const [scene,{ids}] of Object.entries({...activities,haberdashery:displays.haberdashery})){
    const tailor=scene==='haberdashery'
    const [original]=householdFinds[tailor?'sewingRoom':scene]
    assert.ok(ids.includes(original)&&ids.length>=4)
    const visits=new Set()
    for(let salt=0;salt<(tailor?600:180);salt++){
      const u=dir(.29+salt*.345),f={...table,u,w:1.39}
      const room={salt,y:0,id:'flat/'+salt,fittings:[f]}
      if(tailor)room.business=room.venue='tailor'
      const pickup=generate(room,tailor?'clothes':scene)
      assert.ok(ids.includes(pickup.pickup))
      if(visits.has(pickup.pickup))continue
      visits.add(pickup.pickup)
      const build=empty=>{
        const m=new Batch(pickup.p)
        dressFurniture(m,room,{...style,scene},empty)
        return m.bake()
      }
      const full=build(false),empty=build(true)
      assert.deepEqual(full.data.slice(0,empty.data.length),empty.data)
      assert.ok(full.indices.length>empty.indices.length&&empty.indices.length>0)
      assert.ok(full.indices.length/3<640,scene+'/'+pickup.pickup)
      const points=full.data.slice(empty.data.length)
      for(const axis of [0,2]){
        const offsets=points.filter((_,i)=>i%STRIDE===axis)
        assert.ok(Math.min(...offsets)<=0&&Math.max(...offsets)>=0,pickup.pickup)
      }
      const y=points.filter((_,i)=>i%STRIDE===1)
      assert.ok(Math.min(...y)>=f.h+(scene==='pieDay'?.0539:-.0001))
      assert.ok(Math.max(...y)<f.h+.43)
      if(tailor){
        const sewing={...room,display:{...room.display,line:'sewingRoom'}}
        const bare=new Batch(pickup.p)
        dressFurniture(bare,sewing,{...style,scene},true)
        assert.deepEqual(empty,bare.bake())
      }else if(pickup.pickup===original){
        delete room.display
        assert.deepEqual(build(false),full)
        assert.deepEqual(build(true),empty)
      }
    }
    assert.deepEqual(visits,new Set(ids))
  }
})

test('small goods retain a bounded surface mesh and private stock or oversize items cannot be displayed',()=>{
  for(const id of ['filmFlash','clockWorks','chilliSeeds','teaBrew','pumpkinPie','repairOrder','oldClamp']){
    const m=counterModel(id)
    assert.ok(m?.data?.length,id)
    assert.equal(counterModel(id),m)
    assert.ok(m.indices.length<=1530,id)
    let low=Infinity
    for(let i=0;i<m.data.length;i+=STRIDE){
      const [x,y,z]=m.data.subarray(i,i+3)
      assert.ok(Math.abs(x)<.18&&y>=0&&y<.38&&Math.abs(z)<.19,id)
      low=Math.min(low,y)
    }
    assert.equal(low,0,id)
  }
  for(const id of ['__proto__','fw010','found_polo','spare','wall','workLight','costume121','ironBell'])
    assert.equal(counterModel(id),undefined,id)
})

test('breakfast shops, electronics, restaurants and repair counters remain distinct',()=>{
  const services={coffee:['latte','coffee','pastry'],bakery:['bread','ryeBread','raisinLoaf'],
    electronics:['tapeDeck','pagerShell','coilPhone'],restaurant:['menuCard','ratatouille','sandwich'],
    auto:['repairOrder','carHorn','tailLight'],hardware:['wrench','hingeSet','trayHandle']}
  for(const [place,expected] of Object.entries(services)){
    const found=new Set()
    for(let salt=1;salt<=360;salt++){
      const room={id:'merchant/'+salt,salt,y:0,fittings:[table]}
      const f=generate(room,place)
      found.add(f.pickup)
      assert.deepEqual(stockFor(f,973),{[f.pickup]:1})
      assert.ok(!['signalFlag','ammo','ticket','serum','clogs'].includes(f.pickup))
      assert.equal(displayFor({...room,level:1},'meal'),undefined)
    }
    for(const id of expected)assert.ok(found.has(id),place+'/'+id)
  }
})

test('the pickup sits inside the footprint of the object that disappears from the real supporting table',()=>{
  for(let salt=0;salt<100;salt++){
    const f={...table,u:dir(salt*.81)}
    const room={id:'shop',y:0,salt,fittings:[f],business:'sports_hall',venue:'boxing'}
    const pick=generate(room,'civic')
    const visible=new Batch(pick.p),empty=new Batch(pick.p)
    dressFurniture(visible,room,style);dressFurniture(empty,room,style,true)
    const points=visible.bake().data.slice(empty.n*STRIDE)
    for(const axis of [0,2]){
      const offsets=points.filter((_,i)=>i%STRIDE===axis)
      assert.ok(Math.min(...offsets)<0&&Math.max(...offsets)>0)
    }
    assert.equal(pick.y,f.h+.066)
  }
  const machine={...table,machine:'press'}
  assert.equal(generate({id:'plant',fittings:[machine],business:'sports_hall'},'civic'),undefined)
})

test('restored displays spend the old cached item once, including spoilage, and never respawn',()=>{
  const f={id:'parcel/display',p:[0,-1],y:.87,kind:'display',pickup:'coldPack',displayLine:'boxing',name:'Snap ice pack'}
  for(const id of ['ticket','coldPack','spoiled']){
    const tile=flat()
    tile.containers.push(f)
    const g=world({testKit:false},tile)
    g.bag={}
    if(id!=='coldPack')g.cache[f.id]={[id]:1}
    assert.equal(visiblePickup(f.pickup,g.cache[f.id]),id)
    assert.deepEqual(g.peekLoot(f),{[id]:1})
    const copy=validateSurvivor(structuredClone(g.snapshot()))
    const h=world({saved:copy},tile)
    h.openLoot(f)
    assert.equal(h.bag[id],1)
    assert.deepEqual(h.cache[f.id],{})
    assert.equal(visiblePickup(f.pickup,h.cache[f.id]),undefined)
    assert.deepEqual(h.peekLoot(f),{})
    const back=world({saved:validateSurvivor(structuredClone(h.snapshot()))},tile)
    assert.deepEqual(back.cache[f.id],{})
    assert.equal(back.bag[id],1)
  }
})

test('content checks reject restricted, mismatched, duplicate and unmodelled worktop stock',()=>{
  const f=generate({id:'club',salt:5,y:0,business:'sports_hall',venue:'boxing',fittings:[table]},'civic')
  assert.throws(()=>checkSource(f,{[f.pickup]:1,coins:2}),/mismatch/)
  assert.throws(()=>checkSource({...f,pickup:'kit'},{kit:1}),/unexpected display/)
  assert.throws(()=>checkSource({...f,pickup:'ticket'},{ticket:1}),/railway ticket/)
  assert.throws(()=>checkSource({...f,name:'Empty table'},{[f.pickup]:1}),/wrong displayed name/)
  for(const [line,ids] of [['sports',['grenade']],['ambulance',['dice']],['games',['soda','soda']],['sports',['trainers']]]){
    const data=contentCatalogue()
    data.supply.departments.displays[line].ids=ids
    assert.throws(()=>checkContent(data),new RegExp('displays.'+line))
  }
})
