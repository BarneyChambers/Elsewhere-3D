import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {FABRIC_VERSION,fabricCatalog,fabricDefects,fabricFor} from '../Elsewhere/src/fabric.js'
import {studyParcel,readArchive,taxonomyIndex} from '../Elsewhere/tools/fabric-lab.mjs'
import {INSTALLATION_VERSION} from '../Elsewhere/src/installation.js'
import {STAIR_VERSION,stairCatalog,stairConcepts} from '../Elsewhere/src/stair-concepts.js'
import {stairExample,stairExamples} from '../tools/stair-study.mjs'
import {roomBatch} from '../src/interior.js'
import {examples,replay} from '../tools/installed-study.mjs'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {chooseSpawn} from '../src/spawn.js'
import {advance,aimAt} from './fixture.mjs'
import {STRIDE} from '../src/mesh.js'
import {add,area,centroid,centerBox,dist,tile,tileAt} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {undercroft} from '../src/aat-foundations.js'
import {construct,pixelDigest,imageCount,findBuilding,streetStart} from '../tools/architecture-study.mjs'

const root=new URL('../',import.meta.url)
const manifest=readArchive('coverage')

test('the study search follows branches and requires a real fitted stair',()=>{
  const tree=taxonomyIndex()
  const terms=['300005694','300014107'].map(id=>tree.descendants(id))
  assert.equal(findBuilding({terms}).parcel.design.type,'ger')
  const stair=tree.descendants('300003299')
  const fit=findBuilding({terms:[stair]})
  assert(fit.model.room.stairs.railing)
  assert(fit.model.concepts.includes('300003299'))
  assert.equal(findBuilding({terms:[...terms,stair],trials:512}),undefined)
})

test('the pinned schema and every registered renderer and test agree',async()=>{
  assert.equal(FABRIC_VERSION,1)
  assert.equal(manifest.version,FABRIC_VERSION)
  assert.equal(manifest.installationVersion,INSTALLATION_VERSION)
  assert.equal(manifest.stairVersion,STAIR_VERSION)
  assert.equal(manifest.digest,'37bf44047ed826346a78a27c2ec9221b51ac3bd85272c6df1f8b42630f150cf4')
  for(const {geometry,test} of [...manifest.local,...Object.values(manifest.rows).flatMap(r=>r.generators)]){
    const [path,fn]=geometry.split('#')
    const module=await import(new URL(path,root))
    assert.equal(typeof module[fn],'function',geometry)
    assert(existsSync(new URL(test,root)),test)
  }
})

test('a live worker tile has the same lot, entrance, plan and roof as the atlas',()=>{
  let count=0
  for(const [seed,p] of [['Unbound',[363,-407]],['Audit-ce088572',[3180,-3744]],['Audit-138bdcf2',[104,3916]]]){
    const w=new World(seed),land=new Land(new World(seed))
    const source=new Map(w.query(centerBox(p,210),19).map(f=>[f.id,f]))
    const x=tile(p[0]),z=tile(p[1])
    const data=land.generate(x,z,256)
    const index=new Map(data.features.map(f=>[f.id,f]))
    for(const room of data.rooms){
      const f=source.get(room.id)
      if(!f)continue
      const d=fabricFor(f.tags)
      if(!d)continue
      const label=seed+' '+room.id
      assert.deepEqual(index.get(f.id)?.tags,f.tags,label)
      assert.deepEqual(room.p,f.p,label)
      assert.equal(room.fabricPlan,d.plan,label)
      const entry=source.get(f.id+'/door')
      if(entry)assert(dist(room.door,entry.p[0])<.001,label)
      const roof=roofPlan(f,centroid(f.p))
      assert.equal(roof.rise>0,d.roof!=='flat',label)
      count++
    }
    const coarse=land.generate(x,z,256,'coarse')
    assert.deepEqual(coarse.detailLayout,[data.near.data.length/STRIDE,data.near.indices.length])
  }
  assert(count>10,'real parcels compared: '+count)
})

test('architecture links start outside each finished entrance and let the player walk in and out',()=>{
  const places=JSON.parse(readFileSync(new URL('tools/architecture-places.json',root)))
  assert(places.some(p=>p.id==='p2/-2429/1430/b4p0sgg~aa/lot1-7'),'retain the refitted terrace')
  for(const place of places){
    const {seed,id,address}=place,nonce=47
    // The viewer writes millimetres. Replay the link with an independent worker world.
    const p=streetStart(new World(seed),place).map(x=>+x.toFixed(3))
    const world=new World(seed),land=new Land(world)
    const g=new Game({seed,...chooseSpawn(world,nonce,p)},{mode:'explore',nonce})
    const sector=land.generate(...place.p.map(tile),0)
    const door=sector.doors.find(d=>d.id===id)
    assert(door,address)
    assert(dist(p,add(door.p,door.out,2.7))<.001,'street position at '+address)
    g.integrate(sector)
    if(tileAt(p)!==sector.key)g.integrate(land.generate(...p.map(tile),0))
    g.readyAtSpawn()
    assert.deepEqual(g.p,p,address)
    assert(!g.room&&!g.space.solid(g.p,g.y,.33),address)
    aimAt(g,door.p,door.y+1.2)
    for(let i=0;i<46&&dist(g.p,door.p)>1.55;i++)advance(g,1/60,{w:true})
    advance(g,.28)
    aimAt(g,door.p,door.y+1.2)
    assert.equal(g.prompt?.item?.id,id,address)
    g.interact()
    advance(g,1.25)
    assert(g.space.open.has(id),address)
    aimAt(g,door.p,door.y+1.2)
    for(let i=0;i<140&&g.room?.id!==id;i++)advance(g,1/60,{w:true})
    advance(g,.28)
    assert.equal(g.room?.id,id,address)
    assert(!g.space.solid(g.p,g.y,.33),address)
    aimAt(g,p,door.y+1.2)
    for(let i=0;i<120&&dist(g.p,p)>.5;i++)advance(g,1/60,{w:true})
    assert(!g.room&&dist(g.p,p)<=.5&&!g.space.solid(g.p,g.y,.33),address)
  }
})

test('terrain release preserves the approach and increases with depth for piers and piles',()=>{
  const f={p:[[-4,0],[4,0],[4,11],[-4,11]]}
  for(const kind of ['piers','posts']){
    assert.equal(undercroft(f,[0,1],kind),0)
    const mid=undercroft(f,[0,4],kind),back=undercroft(f,[0,9],kind)
    assert(mid>0&&mid<back&&back<=1)
    assert.equal(undercroft(f,[0,10],'bank'),0)
  }
})

test('4,096 rendered parcels match their pixel baselines and cover the full selector set',t=>{
  const expected=JSON.parse(readFileSync(new URL('tests/architecture-pixels.json',root)))
  assert.equal(expected.length,imageCount)
  const seen=new Set(),choices=new Set(),changes=[]
  for(let i=0;i<imageCount;i++){
    const parcel=studyParcel(i),{f,design:d,origin}=parcel
    assert.deepEqual(fabricDefects(f.tags,f.holes),[],f.id)
    const {batches,door,room,concepts}=construct(parcel)
    assert(dist(door.p,origin)<.001&&area(room.p)>8,f.id)
    const plan=roofPlan(f)
    assert.equal(plan.rise>0,d.roof!=='flat',f.id+' '+d.roof)
    assert.equal(room.fabricPlan,d.plan)
    for(const c of concepts)seen.add(c)
    for(const k in fabricCatalog)choices.add(k+'.'+d[k])
    for(const {data,indices} of batches){
      assert(data.every(Number.isFinite),f.id)
      assert.equal(indices.length%3,0)
      assert(indices.every(k=>k*STRIDE<data.length),f.id)
    }
    const digest=pixelDigest(batches)
    if(expected[i]!==digest)changes.push(i)
    if(i%257===0)assert.equal(pixelDigest(construct(studyParcel(i)).batches),digest)
  }
  assert.equal(changes.length,0,'changed seeds: '+changes.slice(0,20).join(', '))
  assert(new Set(expected).size>imageCount*.99)
  for(const [facet,values] of Object.entries(fabricCatalog))
    for(const key of Object.keys(values))assert(choices.has(facet+'.'+key),facet+'.'+key)
  const exterior=seen.size
  const rooms=new Map(Object.values(examples()).map(ref=>[JSON.stringify(ref),ref]))
  for(const ref of rooms.values()){
    const installed=[]
    roomBatch(replay(ref).room,false,null,0,null,{installed})
    for(const {id} of installed)seen.add(id)
  }
  const stairs=new Map()
  for(const [key,ref] of Object.entries(stairExamples())){
    if(!stairs.has(ref.seed))stairs.set(ref.seed,stairExample(ref.seed))
    const {s,batch}=stairs.get(ref.seed)
    const id=String(stairCatalog[key])
    assert.equal(ref.id,id)
    assert(batch.indices.length&&stairConcepts(s).includes(id),key)
    assert(manifest.rows[id].generators.some(g=>g.example==='tests/stair-witnesses.json#'+key),key)
    seen.add(id)
  }
  for(const [id,row] of Object.entries(manifest.rows))if(row.status==='implemented')assert(seen.has(id),id)
  t.diagnostic(seen.size+' Getty IDs including '+exterior+' on '+imageCount+' parcels plus '+rooms.size+' furnished floors and '+stairs.size+' staircase studies')
})
