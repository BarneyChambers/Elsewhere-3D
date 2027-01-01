import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {flat,world,input} from './fixture.mjs'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {SIZE,HALF,dist2,heading,sub,tile,tileAt} from '../src/geo.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {items} from '../src/items.js'
import {wildPatches,wildPicks,patchOffer,visibleSign,minutesToFlood} from '../src/wild-signs.js'
import {sourceIndex} from '../src/stock/sources.js'
import {matchingGoods} from '../src/stock/guide.js'
import {checkSource} from '../tools/stock-audit.mjs'
import {drawWildPatch,wildObjects} from '../src/wild-sign-mesh.js'
import {groundReading} from '../src/wild-sign-guide.js'
import {wildlifePanel} from '../src/wildlife-panel.js'
import {tradeAction,tradePanel} from '../src/trade-school.js'
import {bindings} from '../src/key-bindings.js'
import {packColumn} from '../src/waterscapes.js'
import {fishingStock} from '../src/fieldwork.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {checkpoint} from '../src/coop-save.js'
import {action,menuAction} from '../src/server-actions.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'

function terrain(biome='forest',i=0,j=0){
  const d=flat(i,j)
  d.env={biome,temperature:.47,moisture:.56}
  d.fieldwork={centre:d.origin,materials:{sand:2,rush:2,gravel:2,clay:2},stock:3,fishHours:4}
  return d
}
function field(d=terrain(),mode='survival'){
  const g=world({testKit:false,mode},d)
  g.p=d.origin.slice();g.y=0;g.bag={};g.equip={}
  return g
}
function stand(g,f,offset=0){
  g.p=[f.p[0],f.p[1]+offset];g.y=g.space.ground(g.p)
  g.camYaw=offset?heading(sub(f.p,g.p)):0
}
const picks=g=>wildPatches(g,g.p,96)
const save=g=>validateSurvivor(structuredClone(g.snapshot()))
const wire=o=>JSON.parse(JSON.stringify(o))

function waterTile(kind='river',bank=0,i=0){
  const d=terrain('grass',i),x=d.origin[0],box=[x+bank,-HALF,x+HALF,HALF]
  d.features.push({kind:'area',tags:{natural:'water',water:kind},box,id:kind,
    p:[[x+bank,-HALF],[x+HALF,-HALF],[x+HALF,HALF],[x+bank,HALF]]})
  return d
}
function tideTile(){
  const d=terrain('wetland')
  d.stages=[53]
  d.shore=new Uint8Array(SIZE*SIZE)
  d.bands=Uint8Array.from(d.shore,(_,k)=>k%SIZE<HALF-6?1:k%SIZE<HALF+12?53:2)
  d.waterColumns=Uint16Array.of(packColumn({water:'sea',depth:1}))
  return d
}

test('all wild choices pass the stock audit and teach searchable habitats without adding shared loot',()=>{
  const index=sourceIndex()
  assert.equal(Object.keys(wildPicks).length,13)
  for(const [crop,{name,goods,where}] of Object.entries(wildPicks)){
    checkSource({id:'wild/'+crop,name},goods)
    assert.ok(Object.values(goods).reduce((sum,n)=>sum+n,0)<=2)
    for(const id of Object.keys(goods)){
      assert.ok(index.get(id).get('Gather').has(name+' '+where+' · Journal → Trades'))
      assert.ok(matchingGoods({query:name}).some(r=>r.id===id))
    }
  }
  assert.ok(matchingGoods({query:'tangled wrack'}).some(r=>r.id==='worms'))
})

test('the same 32 m stands follow opposite solar seasons and distinguish five habitats',()=>{
  const north=field(terrain('taiga',0,-35000)),south=field(terrain('taiga',0,35000))
  const cold=new Map(),sites=picks(north).map(f=>f.p)
  for(let day=0;day<96;day+=4){
    north.clock=south.clock=day*1440+650
    const a=picks(north),b=picks(south)
    assert.deepEqual(a.map(f=>f.p),sites)
    assert.equal({Winter:'Summer',Summer:'Winter',Spring:'Autumn',Autumn:'Spring'}[a[0].season],b[0].season)
    cold.set(a[0].season,new Set(a.map(f=>f.crop)))
  }
  assert.equal(cold.size,4)
  assert.deepEqual(cold.get('Winter'),new Set(['cones']))
  assert.ok(cold.get('Summer').has('cloud'))
  for(const [biome,allowed] of [
    ['grass',['flowers','leaves','pods']],['rainforest',['gold','mulberry']],
    ['desert',['pods','flowers']],['forest',['gold','hazel','sticks','flowers','bramble']]
  ]){
    const g=field(terrain(biome))
    assert.ok(picks(g).length)
    assert.ok(picks(g).every(f=>allowed.includes(f.crop)))
    assert.deepEqual(picks(field(terrain(biome))),picks(g))
  }
  assert.deepEqual(picks(field(terrain('ice'))),[])
  assert.deepEqual(picks(field(terrain(),'horde')),[])
})

test('bank clues use the actual water column at cell and sector seams and vanish after unloading',()=>{
  for(const kind of ['river','lake','sea']){
    const g=field(waterTile(kind))
    const edges=picks(g).filter(f=>f.bank)
    assert.equal(edges.length,4)
    for(const f of edges){
      assert.equal(f.bank,kind)
      assert.equal(f.p[0],-1.5)
      assert.equal(f.key,tileAt(f.p))
      assert.equal(g.space.water(f.p),false)
      assert.equal(g.space.water([f.p[0]+2.1,f.p[1]]),true)
      assert.ok(kind==='sea'?['wrack','log'].includes(f.crop):f.crop==='reeds')
    }
  }
  const g=field(terrain('grass',-1))
  assert(!picks(g).some(f=>f.bank))
  const next=waterTile('sea',-HALF)
  g.integrate(next)
  const edges=picks(g).filter(f=>f.bank)
  assert.equal(edges.length,4)
  assert.ok(edges.every(f=>f.p[0]===-HALF-1.5&&f.key==='-1:0'))
  g.space.remove(next.key)
  assert(!picks(g).some(f=>f.bank))
})

test('a patch cannot occupy a railway, driveway, paved court, field crop or town plaza',()=>{
  const target=picks(field())[0].p
  const [x,z]=target,p=[[x-4,z-4],[x+4,z-4],[x+4,z+4],[x-4,z+4]],box=[x-4,z-4,x+4,z+4]
  const line={kind:'line',p:[[x-4,z],[x+4,z]],box,tags:{railway:'rail'}}
  for(const change of [
    {features:[line]},{drives:[{...line,tags:{highway:'service'}}]},
    {homeCourts:[{p,box}]},{features:[{p,box,kind:'area',tags:{landuse:'farmland'}}]},
    {junctions:[{p,box}]}
  ]){
    const g=field(Object.assign(terrain(),change))
    assert.equal(wildPatches(g,target,1).length,0)
    assert.ok(picks(g).length>0)
  }
})

test('the strand follows the tide and refuses a pick that would flood before work finishes',()=>{
  const g=field(tideTile())
  g.clock=0
  const low=picks(g).find(f=>f.bank)
  stand(g,low)
  assert.equal(low.p[0],10.5)
  assert.equal(low.crop,'wrack')
  assert.equal(patchOffer(g,low),'')
  g.clock=161.25
  assert.equal(minutesToFlood(g,low.p,60),25)
  assert.match(tradePanel(g),/Water reaches this patch in 25 min/)
  g.clock=181.25
  assert.match(patchOffer(g,low),/Water rising/)
  assert(!tradeAction(g,low.command))
  assert.equal(g.clock,181.25)
  assert.equal(g.tradeskills,undefined)
  g.clock=372
  assert(g.space.water(low.p))
  assert(!picks(g).some(f=>f.id===low.id))
  const high=picks(g).find(f=>f.bank)
  assert.equal(high.p[0],-7.5)
  stand(g,high)
  assert(!tradeAction(g,low.command))
  assert(tradeAction(g,high.command))
  assert.deepEqual(g.bag,wildPicks[high.crop].goods)
})

test('fractional clocks cannot miss the brief crest of a spring tide or river flood',()=>{
  for(const [band,peak] of [[103,372],[210,4320]]){
    const d=tideTile()
    d.stages=[band]
    d.bands=d.bands.map(b=>b===53?band:b)
    const g=field(d)
    g.clock=peak-10.2
    assert.equal(minutesToFlood(g,g.p),Infinity)
    g.clock=peak-9.7
    assert.equal(minutesToFlood(g,g.p),10)
    g.clock=peak+.2
    assert.equal(minutesToFlood(g,g.p),Infinity)
  }
})

test('a patch competes with materials, keeps the same XP and time, then recovers after a save and a day',()=>{
  const g=field(waterTile()),h=field(waterTile())
  const f=picks(g).find(f=>f.bank)
  stand(g,f,1);stand(h,f,1)
  const before=g.clock
  const panel=tradePanel(g)
  assert.ok(panel.includes('trade:'+f.command))
  assert.match(panel,/Each survivor gets one pick/)
  assert.match(panel,/Bait × 1/)
  assert.match(panel,/3 fish left/)
  assert.deepEqual(g.cache,{})
  assert.equal(g.tradeskills,undefined)
  assert.deepEqual(g.bag,{})
  assert(tradeAction(g,f.command))
  assert(tradeAction(h,'clay'))
  assert.equal(g.clock,before+10)
  assert.equal(g.clock,h.clock)
  assert.equal(g.skills.forage,h.skills.forage)
  assert.deepEqual(g.bag,{worms:1,herbs:1})
  assert(!tradeAction(h,f.command))
  assert(!tradeAction(g,'rush'))
  assert(!tradeAction(g,f.command))
  assert.equal(picks(g).length,0)
  assert.deepEqual(g.harvest,{regrowth:{},shoals:{}})
  assert.deepEqual(g.cache,{})
  const saved=save(g)
  const loaded=world({saved},waterTile())
  assert.equal(picks(loaded).length,0)
  loaded.clock+=1440
  const next=picks(loaded).find(s=>s.id===f.id)
  assert.ok(next)
  assert(!tradeAction(loaded,f.command))
  assert(tradeAction(loaded,next.command))
  loaded.bag.line=1
  assert(loaded.use('line'))
  assert.equal(loaded.bag.freshfish,1)
  assert.equal(fishingStock(loaded,loaded.space.get(loaded.p).fieldwork).available,2)
})

test('blocked, hidden, occupied, unsafe, interrupted and overweight gathers never award a partial bundle',()=>{
  const g=field(waterTile()),f=picks(g).find(f=>f.bank),before=g.clock
  assert(!tradeAction(g,f.command))
  stand(g,f,1.8)
  g.bag={radio:120}
  assert(!tradeAction(g,f.command))
  g.bag={}
  for(const key of ['seat','swimming','support','air','driving','vault']){
    g[key]=true
    assert(!tradeAction(g,f.command))
    g[key]=null
  }
  g.enemies.push({hp:100,p:g.p})
  assert(!tradeAction(g,f.command))
  g.enemies.length=0
  g.structures.push({p:f.p,y:f.y,type:'stash'})
  assert(!tradeAction(g,f.command))
  g.structures.length=0
  const [x,z]=f.p
  const wall={a:[x-3,z+.87],b:[x+3,z+.87],y:0,h:3,r:.05}
  g.space.index(g.space.get(g.p),[wall])
  assert(!visibleSign(g,f))
  assert(!tradeAction(g,f.command))
  assert.equal(g.clock,before)
  stand(g,f)
  g.advance=()=>false
  assert(!tradeAction(g,f.command))
  assert.equal(g.tradeskills,undefined)
  assert.deepEqual(g.bag,{})
})

test('the authoritative menu handles only a live stand and keeps the pick in the personal checkpoint',()=>{
  const g=field(waterTile(),'explore'),client=field(waterTile(),'explore'),other=field(waterTile(),'explore')
  for(const seat of [g,client,other])seat.readyAtSpawn()
  const f=picks(g).find(f=>f.bank)
  for(const seat of [g,client,other])stand(seat,f)
  const tx={},rx={},send=()=>applyFrame(client,wire(makeFrame(g,tx)),rx)
  send()
  const invalid=menuAction('trade',f.command.replace('/reeds/','/wrack/'))
  assert(!action(g,invalid))
  const m=wire(menuAction('trade',f.command))
  assert(action(g,{...m,count:400}))
  assert(!action(g,m))
  assert.deepEqual(g.bag,{herbs:1,worms:1})
  send()
  assert.deepEqual(client.tradeskills,g.tradeskills)
  const {shared,personal}=checkpoint(g,true)
  assert(!Object.hasOwn(shared,'tradeskills'))
  assert.deepEqual(shared.cache,{})
  assert.deepEqual(personal.tradeskills.squares,[f.key])
  assert(action(other,m))
})

test('each crop has a finite, planted procedural mesh and at most five objects can be in view',()=>{
  const examples=new Set()
  for(const [crop,{goods}] of Object.entries(wildPicks)){
    for(const [id,count] of Object.entries(goods))assert.ok(items[id]&&count>=1&&count<=2)
    const m=new Batch()
    drawWildPatch(m,{crop,seed:731,slope:[.13,-.12]})
    const {data,indices}=m.bake()
    examples.add(data.join(','))
    assert.ok(data.length<1500*STRIDE&&data.every(Number.isFinite))
    assert.ok(indices.length>0&&indices.every(i=>i<data.length/STRIDE))
    let root=Infinity,height=0
    for(let i=0;i<data.length;i+=STRIDE){
      assert.ok(Math.hypot(data[i],data[i+2])<.77)
      const h=data[i+1]-.13*data[i]+.12*data[i+2]
      root=Math.min(root,h);height=Math.max(height,h)
      assert.ok(Math.abs(Math.hypot(...data.subarray(i+3,i+6))-1)<.001)
    }
    assert.ok(root<=0&&height>.14&&height<1.1,crop)
  }
  assert.equal(examples.size,Object.keys(wildPicks).length)
  const g=field(waterTile()),out=[]
  const f=picks(g).find(s=>s.bank)
  stand(g,f)
  wildObjects(g,out)
  assert.ok(out.length>0&&out.length<=5)
  assert.ok(out.every(o=>dist2(o.p,g.p)<=27**2))
  assert(tradeAction(g,f.command))
  out.length=0;wildObjects(g,out)
  assert.deepEqual(out,[])
})

test('readings respect daytime, crouch and journal bindings, combat and hints without granting a sighting',()=>{
  const g=field(terrain(),'explore'),f=picks(g)[0]
  const keys=bindings.save()
  try{
    stand(g,f,1.5)
    assert.equal(groundReading(g,false),'')
    assert.match(groundReading(g,true),/C<\/kbd>/)
    assert(bindings.assign('crouch',0,'IntlBackslash',true).ok)
    bindings.layout='fr'
    assert.match(groundReading(g,true),/&lt;<\/kbd>/)
    assert.match(tradePanel(g),/Crouch with &lt;/)
    assert.match(wildlifePanel({selected:'red-fox'},g),/Four toes/)
    g.crouch=true
    assert.ok(groundReading(g,false).includes(wildPicks[f.crop].name))
    assert.match(groundReading(g,false),/Trades/)
    for(const key of ['attack','focus','driving','room','board','swimming','photo']){
      g[key]=true
      assert.equal(groundReading(g,true),'')
      g[key]=null
    }
    assert.deepEqual(g.sightings,{})
    assert.deepEqual(g.cache,{})
    assert.equal(g.tradeskills,undefined)
  }finally{bindings.load(keys)}
})

test('four postcard walks reach visible, gatherable supplies without an animal spawn or map jump',()=>{
  const land=new Land(new World('Halcyon'))
  for(const [id,crop,metres] of [['ponor','gold',4],['horsetail','reeds',5],['frostheath','cloud',42],['estuary','wrack',100]]){
    const s=JSON.parse(readFileSync(new URL('../assets/postcards/'+id+'.json',import.meta.url)))
    const g=new Game(s,{mode:s.mode,nonce:s.nonce,saved:s})
    g.integrate(land.generate(...s.p.map(tile),0,s.mode))
    g.readyAtSpawn(true)
    g.wildlife.reset();g.wildlife.refresh=120
    const f=wildPatches(g,g.p,metres).find(r=>r.crop===crop)
    assert.ok(f,id)
    for(let i=0;i<42*30;i++){
      const d=dist2(g.p,f.p)
      g.camYaw=heading(sub(f.p,g.p));g.crouch=d<7**2
      g.update(1/30,{...input,w:d>1.24**2})
      if(d<=1.24**2)break
    }
    assert.equal(g.wildlife.animals.length,0)
    assert.ok(dist2(g.p,f.p)<1.35**2,id)
    assert.equal(g.swimming,false)
    const out=[]
    wildObjects(g,out)
    assert.ok(out.includes(f))
    assert.match(groundReading(g,true),/Trades/)
    assert.ok(tradePanel(g).includes('trade:'+f.command))
    const start=g.clock
    assert.ok(tradeAction(g,f.command))
    assert.ok(Math.abs(g.clock-start-10)<1e-5)
    assert.deepEqual(save(g).tradeskills.squares,[f.key])
  }
})
