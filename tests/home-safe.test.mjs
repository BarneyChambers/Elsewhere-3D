import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {centerBox} from '../Elsewhere/src/math.js'
import {chooseSpawn} from '../src/spawn.js'
import {Land} from '../src/tiles.js'
import {add,hash} from '../src/geo.js'
import {walkingGrid} from '../src/floor-space.js'
import {livingSpace} from '../src/garage-space.js'
import {roomBatch,roomStock} from '../src/interior.js'
import {homeSafe,wantsSafe,safeChance,safePistols} from '../src/stock/home-safe.js'
import {restricted,stockFor} from '../src/local-stock.js'
import {equipmentLeads,equipmentHint} from '../src/stock/locations.js'
import {supplyLeads,surfaceGoods} from '../src/stock/sources.js'
import {stopOdds} from '../src/stock/stop-odds.js'
import {takeNearby,withinReach} from '../src/vicinity.js'
import {blades} from '../src/melee-kit.js'
import {guns} from '../src/field-kit.js'
import {checkpoint} from '../src/coop-save.js'
import {checkSource} from '../tools/stock-audit.mjs'
import {drawGunSafe} from '../src/gun-safe.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {aimAt} from './fixture.mjs'

const room='town/block/lot2-3'
const safe={id:room+'/interior/gunSafe/1',room,kind:'gunSafe',fitting:'gunSafe',name:'Gun safe',p:[0,0]}
test('the household has one chance in twenty regardless of storage, floors or visit order',()=>{
  const home={installation:{building:'house'}}
  let chosen=0,example
  for(let i=0;i<40000;i++){
    const r={...home,salt:hash('home/'+i,31)}
    if(!wantsSafe(r))continue
    example=r
    chosen++
  }
  assert.equal(safeChance,.05)
  assert.ok(chosen>1840&&chosen<2160,chosen)
  assert.ok(wantsSafe({...example,fittings:Array(80)}))
  for(const details of [{level:1},{store:true},{hall:'community'},{abbey:'dormitory'},{campus:'residence'},
    {subdivision:{}},{propertyId:room},{installation:{building:'commercial'}}])
    assert.equal(wantsSafe({...example,...details}),false)
})

test('only the separate safe carries one modest pistol and a few rounds, even at maximum foraging',()=>{
  const counts={}
  const chances=stopOdds(10)(safe)
  const possible=surfaceGoods(safe)
  assert.deepEqual(new Set(possible),new Set(['fw020','fw004','fw011','ammo']))
  for(let i=0;i<1024;i++){
    const bag=stockFor(safe,i,10)
    assert.deepEqual(bag,stockFor(safe,i,0))
    checkSource(safe,bag)
    const [gun,other]=Object.keys(bag)
    assert.equal(other,'ammo')
    assert.equal(guns[gun].family,'pistol')
    assert.equal(bag[gun],1)
    assert.ok(bag.ammo>=6&&bag.ammo<=10)
    counts[gun]=(counts[gun]||0)+1
  }
  for(const id of new Set(safePistols)){
    assert.match(equipmentHint(id),/Gun safes/)
    const p=chances(id)[1]
    assert.ok(Math.abs(counts[id]/1024-p)<.06)
  }
  assert.equal(chances('fw020')[1],.5)
  assert.deepEqual(chances('comet'),[1])
  assert.deepEqual(chances('ammo'),[0,0,0,0,0,0,.2,.2,.2,.2,.2])
  for(const edit of [{kind:'home'},{id:room+'/shelf'},{fitting:'cabinet'},{storage:true},{room:'another'}])
    assert.ok(!homeSafe({...safe,...edit}))
  for(const key of ['cabinet','desk','fridge','wardrobe','shelf']){
    const f={id:room+'/'+key,room,kind:'home',fitting:key,place:'radio',name:'Gun safe'}
    for(let i=0;i<100;i++)for(const k of Object.keys(stockFor(f,i,10))){
      if(restricted(k))assert.ok(key==='shelf'&&blades[k],k)
    }
  }
  for(const bag of [{comet:1,ammo:7},{fw011:2,ammo:6},{fw020:1,fw004:1,ammo:8},{fw020:1,ammo:11}])
    assert.throws(()=>checkSource(safe,bag),/Gun safe/)
  const nearby={cache:{},p:[0,0],space:{nearby:()=>[safe]}}
  assert.equal(equipmentLeads(nearby).size,0)
  assert.equal(supplyLeads(nearby).size,0)
})

test('a real safe can be reached, searched, emptied and reloaded exactly once',()=>{
  const seed='Kestrel-1UVGLZD',id='p0/-244/-249/beu23tw~babbba/lot5-2'
  const land=new Land(new World(seed)),make=pass=>land.generate(-101827,-103898,0,'survival',pass)
  const tile=make('full'),base=tile.rooms.find(r=>r.id===id)
  const door=tile.doors.find(d=>d.id===id)
  const boxes=t=>t.containers.filter(f=>f.room===id&&homeSafe(f))
  const [box]=boxes(tile)
  assert.equal(boxes(tile).length,1)
  assert.deepEqual(boxes(make('coarse')),[box])
  const part=base.fittings.find(p=>p.type==='gunSafe')
  assert.equal(base.stockKeys[part.stock],box.id)
  const entry=add(door.p,door.out,-.87)
  const grid=walkingGrid(livingSpace(base,base.garage),entry)
  assert.ok(grid.walk(base.fittings,base.pockets))
  const stand=grid.approach(part)
  assert.ok(stand)
  const start={seed,p:stand,centre:entry,yaw:0,town:'Göktepe'}
  const g=new Game(start,{mode:'survival',nonce:4})
  g.integrate(tile)
  g.p=stand;g.y=base.y;g.room=g.space.room(stand,g.y)
  assert.ok(!g.space.solid(stand,g.y,.32))
  assert.ok(withinReach(g,box))
  aimAt(g,box.p,box.y)
  assert.equal(g.prompt?.item?.id,box.id)
  assert.match(g.prompt.label,/Gun safe/)
  assert.deepEqual(g.peekLoot(box),{fw011:1,ammo:10})
  const closed=roomStock(base,g.cache)
  assert.equal(closed[part.stock],0)
  assert.ok(!Object.hasOwn(g.cache,box.id))
  assert.equal(takeNearby(g,box.id,'fw011',1,true),1)
  assert.equal(g.equip.gun,'fw011')
  const opened=roomStock(base,g.cache,closed)
  assert.equal(opened[part.stock],1)
  assert.equal(takeNearby(g,box.id,'ammo',10),10)
  assert.equal(takeNearby(g,box.id,'fw011'),0)
  const empty=roomStock(base,g.cache,opened)
  assert.equal(empty[part.stock],2)
  assert.deepEqual(checkpoint(g,true).shared.cache[box.id],{})
  const h=new Game(start,{saved:structuredClone(g.snapshot())})
  assert.deepEqual(h.peekLoot(box),{})
  assert.equal(h.bag.fw011,1)
  assert.equal(h.bag.ammo,10)
  for(const stock of [closed,empty]){
    const mesh=roomBatch(base,false,undefined,0,stock)
    assert.ok(mesh.indices.length&&mesh.data.every(Number.isFinite))
  }
})

test('new survivors retry empty streets but keep deliberate map pins',()=>{
  for(const [seed,nonce] of [['Kestrel-1BB6WVY',8446],['Kestrel-VWTRJD',9297]]){
    const w=new World(seed),start=chooseSpawn(w,nonce)
    assert.ok(w.query(centerBox(start.centre,310),19).some(f=>f.tags.entrance))
    const p=[-14980223.9,12675648.26]
    assert.deepEqual(chooseSpawn(w,nonce,p).p,p)
  }
})

test('the seal, dial and handle stay inside the safe at both detail levels',()=>{
  const f={p:[0,0],u:[1,0],w:.52,d:.38,h:.68}
  for(const coarse of [true,false]){
    const shapes=[]
    for(const state of [0,1,2]){
      const batch=new Batch()
      drawGunSafe(batch,f,0,state,coarse)
      const {data}=batch.bake()
      shapes.push(data)
      for(let i=0;i<data.length;i+=STRIDE){
        assert.ok(Math.abs(data[i])<=f.w/2+.001)
        assert.ok(data[i+1]>=0&&data[i+1]<=f.h+.001)
        assert.ok(Math.abs(data[i+2])<=f.d/2+.001)
      }
    }
    assert.notDeepEqual(shapes[0],shapes[1])
    assert.notDeepEqual(shapes[1],shapes[2])
  }
})
