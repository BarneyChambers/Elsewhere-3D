import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {roofOutlet} from '../src/aat-foundations.js'
import {attic,cottageSurvey} from '../src/attics.js'
import {cityRoof} from '../src/city-roofs.js'
import {add,centerBox,centroid,dist,hash,normal,sub,unit} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {homeStory} from '../src/places.js'
import {architecture,massing} from '../src/regions.js'
import {brickStack,shopStack} from '../src/russian-flues.js'
import {stoveStack} from '../src/russian-stoves.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {tenantIndex} from '../src/venues/sites.js'

const seed='Salt-1XQQGTC'
const left='p2/5042/2095/bhscyol~ba/lot0-10',shop='p2/5042/2095/binjdlm~bba/lot0-0'

function survey(world,fs,id,origin,top){
  const f=fs.find(g=>g.id===id),a=architecture(world,f),p=centroid(f.p)
  const plan=cityRoof(f,p,a,massing(f).levels)
  const tenant=tenantIndex(fs).get(id)
  const points=[],indices=[]
  const vertex=(...v)=>points.push(v)-1
  assert.equal(plan.finish.gable,a.c)
  plan.finish.outline(f,a,plan,world.s,top,origin,vertex,indices,tenant)
  const limit=a.quarter.form==='cottage'?42:72
  assert(points.length<=limit&&points.every(v=>v.every(Number.isFinite)))
  assert(indices.length>0&&indices.every(i=>i>=0&&i<points.length))
  return {f,a,plan,points,indices,loft:cottageSurvey(f,plan,world.s,tenant)}
}

function inMesh(data,points){
  for(const [x,y,z] of points){
    let seen=false
    for(let k=0;k<data.length;k+=STRIDE){
      if(Math.abs(data[k]-x)<.001&&Math.abs(data[k+1]-y)<.001&&Math.abs(data[k+2]-z)<.001){
        seen=true
        break
      }
    }
    assert(seen,'unsupported roof corner '+[x,y,z].join())
  }
}

test('Мостинск keeps its central flue, household stove and dormers through the street and both map surveys',()=>{
  const world=new World(seed,{cacheScale:.06}),land=new Land(world),cell=[164658,68424,0,'explore']
  const tile=land.generate(...cell),box=centerBox(tile.origin,172)
  const street=streetFeatures(world,box,19)
  for(const id of [left,shop]){
    const room=tile.rooms.find(r=>r.id===id)
    const full=survey(world,street,id,tile.origin,room.top)
    if(id===left){
      assert.equal(full.loft.lights.length,3)
      const {p,w}=full.loft.chimney
      assert(room.roofObstacles.some(([q,,a,b])=>dist(p,q)<.001&&Math.abs(2*a-w-.138)<.001&&b===.675/2))
    }else{
      assert(room.store)
      assert.equal(full.loft,undefined)
      assert.equal(full.points.length,8)
    }
    for(const zoom of [14,16]){
      const map=survey(world,streetFeatures(world,box,zoom),id,tile.origin,room.top)
      assert.deepEqual(map.points,full.points)
      assert.deepEqual(map.indices,full.indices)
    }
    inMesh(tile.base.data,full.points)
  }
  assert.deepEqual(land.generate(...cell,'near'),tile.near)
})

test('estate rows, apartment walkups and a market café keep only surveyed street roof details on the horizon',()=>{
  const world=new World(seed,{cacheScale:.06}),land=new Land(world)
  const lots=[
    ['p1/1183/571/b18sh7oc~ba/lot2-8',145150,70016,'row',true],
    ['p1/1183/571/bnwpwlx~abaab/lot0-2',145151,70016,'walkup',false],
    ['p1/-283/613/b11lkl1d~b/lot0-0',-34691,75174,'walkup',true],
    ['p2/-6008/-2905/b16t4q5u~abab/lot4-1',-196207,-94855,'market']
  ]
  for(const [id,x,z,form,paired] of lots){
    const tile=land.generate(x,z,0,'explore'),box=centerBox(tile.origin,172)
    const room=tile.rooms.find(r=>r.id===id)
    const full=survey(world,streetFeatures(world,box,19),id,tile.origin,room.top)
    const {a,f,plan,points,indices}=full
    assert.equal(a.quarter.form,form)
    if(form==='market'){
      assert.equal(room.business,'cafe')
      assert.equal(plan.finish.stack,undefined)
      assert.equal(plan.finish.outlet,shopStack)
      assert.equal(points.length,24)
      assert.equal(indices.length,90)
    }else{
      assert(!room.store)
      if(form==='walkup')assert.equal(full.loft,undefined) // Standard cottage selection excludes apartments.
      assert.equal(plan.finish.stack,brickStack)
      // Three dormers plus a single stack, or two banks of paired flues.
      assert.equal(!!plan.finish.hearth,paired)
      assert.equal(points.length,paired?72:32)
      assert.equal(indices.length,paired?261:111)
      const suppressed=[]
      plan.finish.outline(f,a,plan,world.s,room.top,tile.origin,()=>assert.fail(),suppressed,{shop:'bakery'})
      assert.deepEqual(suppressed,[])
    }
    inMesh(tile.base.data,points)
    for(const zoom of [14,16]){
      const map=survey(world,streetFeatures(world,box,zoom),id,tile.origin,room.top)
      assert.deepEqual(map.points,points)
      assert.deepEqual(map.indices,indices)
    }
  }
})

test('an asymmetric cottage keeps its surveyed brick chimney through changes of distance',()=>{
  const world=new World(seed,{cacheScale:.06}),land=new Land(world)
  const cases=[
    ['p1/1183/571/b1b4zdpu~baab/lot6-8',145148,70015,'gambrel','pots'],
    ['p1/1183/571/b1b4zdpu~baab/lot0-4',145148,70015,'mansard','stack'],
    ['p1/1183/571/bnwpwlx~aabbb/lot5-6',145152,70017,'saltbox','stack']
  ]
  for(const [id,x,z,shape,kind] of cases){
    const tile=land.generate(x,z,0,'explore'),box=centerBox(tile.origin,160)
    const room=tile.rooms.find(r=>r.id===id)
    const full=survey(world,streetFeatures(world,box,19),id,tile.origin,room.top)
    assert.equal(full.plan.shell.shape,shape)
    assert.equal(fabricFor(full.f.tags).outlet,kind)
    assert.equal(full.loft,undefined)
    assert.equal(full.points.length,8)
    assert.equal(full.indices.length,30)
    inMesh(tile.base.data,full.points)
    for(const zoom of [14,16]){
      const distant=survey(world,streetFeatures(world,box,zoom),id,tile.origin,room.top)
      assert.deepEqual(distant.points,full.points)
    }
  }
})

test('hipped cottages and folded town wings keep the valley returns on the surveyed roof',()=>{
  const world=new World(seed,{cacheScale:.06})
  for(const [id,p] of [['p2/1838/5500/b1tat683/lot2-7',[7683298,22989956]],
    ['p1/1183/571/b1b4zdpu~baaa/lot7-3',[18578867,8961868]]]){
    const fs=streetFeatures(world,centerBox(p,72),16)
    const {f,a,plan,points,loft}=survey(world,fs,id,p,18.8)
    assert(plan.inset||plan.parts?.length>1)
    assert(loft.lights.length>0)
    const tile={base:new Batch(p),near:new Batch(p),seed:world.s}
    const material=fabricFor(f.tags)
    if(material)roofOutlet(tile,f,material,plan,18.8)
    const scene=homeStory({id,salt:hash(id+'/layout',world.s)})
    const boxes=[]
    const face=normal(unit(sub(f.p[1],f.p[0]))).map(x=>-x)
    attic(tile,f,plan,18.8,face,{paint:a.trim,stain:a.ink},scene,T.seam,(...box)=>boxes.push(box))
    const positions=loft.lights.map(d=>add(d.p,d.out,-d.returnAt/2))
    assert(positions.every(point=>boxes.some(([q])=>dist(q,point)<.001)))
    inMesh(tile.base.bake().data,points)
  }
})

test('one, two and three flues fit inside their survey and keep the height of the existing pot tops',()=>{
  for(let k=1;k<=3;k++){
    const site={p:[8,-11],w:.273+.301*k,brick:0x915140,height:1.41,pots:[.317,.338,.411].slice(0,k)}
    const plan={rise:3.7,u:[1,0]},ridge=plan.rise+7
    const draw=C=>{
      const tile={base:new C(site.p),near:new C(site.p)}
      stoveStack(tile,plan,7,site)
      return tile
    }
    const live=draw(Batch),layout=draw(BatchLayout)
    for(const key of ['base','near']){
      const {data,indices}=live[key].bake()
      assert.equal(data.length,layout[key].n*STRIDE)
      assert.equal(indices.length,layout[key].indices.length)
      let peak=0
      for(let i=0;i<data.length;i+=STRIDE){
        assert(Math.abs(data[i])<site.w*.5+.0691&&Math.abs(data[i+2])<.3376)
        peak=Math.max(peak,data[i+1])
      }
      const old=ridge+site.height+Math.max(...site.pots)
      if(key==='base')assert(Math.abs(peak-old-.096)<.001)
      else assert(peak<=old+.116)
    }
  }
})
