import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {outletSurvey,roofOutlet} from '../src/aat-foundations.js'
import {districtFor} from '../Elsewhere/src/districts.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {centerBox,centroid,dir,dist} from '../src/geo.js'
import {architecture,massing} from '../src/regions.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {cityRoof} from '../src/city-roofs.js'
import {worksPlan,worksRoof} from '../src/roof-works.js'
import {coveredTank} from '../src/russian-roof-services.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'

const block='p0/74/-25/b1g6twrv~'
const parcels=[['baababab/lot2-0','point'],['baababab/lot2-1','walkup'],['babaabbb/lot1-1','slab']]
function apartment(lot,district){
  return {id:block+lot,kind:'area',p:[[0,0],[18,0],[18,-14],[0,-14]],box:[0,-14,18,0],
    tags:{building:'apartments','building:levels':'12','roof:shape':'flat',
      'roof:colour':'#777777','elsewhere:district':district}}
}
const key=(x,y,z)=>[x,y,z].map(Math.fround).join()

test('the municipal survey still selects the same tank, radius, apex and deck reservations',()=>{
  for(const tag of ['ru/estate/point','ru/estate/slab','ru/timber/walkup','zh/gardens/point','ar/hillside/walkup']){
    const f=apartment(parcels[0][0],tag),p=centroid(f.p),quarter=districtFor(f.tags)
    const plain=roofPlan(f,p).utility
    const regional=cityRoof(f,p,{quarter,city:{lang:quarter.region},family:'stone'},12).utility
    assert.equal(plain.type,'tank')
    if(quarter.region==='ru')assert.deepEqual(regional,{...plain,russian:quarter.form})
    else assert.deepEqual(regional,plain)
    const fixtures=t=>{
      const reservations=[]
      worksRoof({base:new BatchLayout(),near:new BatchLayout()},t,18,(...args)=>reservations.push(args))
      return reservations
    }
    const wide={...plain,room:10}
    assert(fixtures(wide).length>1)
    assert.deepEqual(fixtures({...regional,room:10}),fixtures(wide))
  }
})

test('flat houses in Малиново keep their mapped vents without climate-generated wind towers',()=>{
  const w=new World('Survey-cad824e92050',{cacheScale:.045})
  const fs=streetFeatures(w,centerBox([16645497.324,22655653.328],118))
  for(const suffix of ['aaaaa/lot4-4','aabbb/lot1-26','aabbb/lot1-27']){
    const f=fs.find(lot=>lot.id==='p0/312/424/b1pl4hqj~'+suffix)
    const a=architecture(w,f),p=centroid(f.p),{levels}=massing(f)
    assert.equal(fabricFor(f.tags).outlet,'vent')
    assert.deepEqual(a.quarter,{region:'ru',district:'estate',form:'row'})
    const plan=cityRoof(f,p,a,levels)
    assert(!plan.accent&&!plan.utility&&!plan.rise)
    // An ordinary hot-climate court without that district still has its catcher.
    const shared={...a,quarter:null,family:'court'}
    assert.equal(cityRoof(f,p,shared,levels).accent.feature,'wind')
  }
})

test('the two mapped Сосновополь air shafts retain their aperture, cap limits and roof position',()=>{
  const w=new World('Survey-b9954f978ad0',{cacheScale:.045})
  const fs=streetFeatures(w,centerBox([-25313903.099,-10589145.335],128))
  for(const suffix of ['5-2','2-0']){
    const f=fs.find(lot=>lot.id==='p0/-474/-198/bfh57xw~bbbaab/lot'+suffix)
    const p=centroid(f.p),roof=cityRoof(f,p,architecture(w,f),massing(f).levels)
    const d=fabricFor(f.tags),door={p:f.p[0],out:roof.u}
    assert.equal(d.outlet,'wind')
    assert(!roof.rise)
    const {p:site,code}=outletSurvey(f,roof,w.s,door)
    const draw=(Mesh,house=f)=>{
      const tile={seed:w.s,base:new Mesh(site),near:new Mesh(site)}
      roofOutlet(tile,house,d,roof,0,door)
      return tile
    }
    const actual=draw(Batch),expected=draw(BatchLayout)
    let highest=-Infinity,vent=false
    for(const level of ['base','near']){
      const {data,indices}=actual[level].bake()
      assert.equal(actual[level].n,expected[level].n)
      assert.equal(indices.length,expected[level].indices.length)
      for(let i=0;i<data.length;i+=STRIDE){
        const x=data[i],z=data[i+2],u=roof.u
        assert(Math.max(Math.abs(x*u[0]+z*u[1]),Math.abs(x*u[1]-z*u[0]))<.667)
        highest=Math.max(highest,data[i+1])
        if(data[i+8]===T.louver)vent=true
      }
    }
    assert(vent&&Math.abs(highest-(2.35+code%135*.01+.27))<.00001)
    const ordinary=draw(Batch,{...f,tags:{...f.tags,'elsewhere:district':'ar/courts/court'}})
    assert.notEqual(ordinary.near.n,actual.near.n)
  }
})

test('enclosed tanks, paired vents and aerials fit the service disk and match every distant corner',()=>{
  const p=[3967981.267,-1349239.933],forms=new Set()
  for(const [lot,form] of parcels)for(const clearance of [4.251,5.1,6.53,9.775,12.243]){
    const f=apartment(lot,'ru/estate/'+form),t=worksPlan(f,p,dir(clearance),clearance)
    t.russian=form
    const draw=Mesh=>{
      const tile={base:new Mesh(p),near:new Mesh(p)}
      coveredTank(tile,t,0)
      return tile
    }
    const local=draw(Batch),layout=draw(BatchLayout),points=new Set()
    for(const level of ['base','near']){
      const {data,indices}=local[level].bake()
      assert.equal(local[level].n,layout[level].n)
      assert.equal(indices.length,layout[level].indices.length)
      assert(indices.every(i=>i<local[level].n))
      for(let i=0;i<data.length;i+=STRIDE){
        const x=data[i],y=data[i+1],z=data[i+2]
        assert(y>=0&&y<=t.apex+.00001)
        assert(Math.hypot(x,z)<1.2*t.r)
        assert(![T.light,T.tube,T.glass,T.neon].includes(data[i+8]))
        if(level==='base')points.add(key(x,y,z))
      }
    }
    const far=[],indices=[]
    skyline({utility:t},0,p,(...args)=>far.push(args)-1,indices)
    assert(far.length<=32&&indices.length<=40*3&&indices.every(i=>i>=0&&i<far.length))
    assert.equal(Math.max(...far.map(v=>v[1])),t.apex)
    for(const [x,y,z] of far)assert(points.has(key(x,y,z)))
    const [a,b]=far.filter(v=>v[1]===t.apex)
    forms.add(Math.round(100*Math.hypot(b[0]-a[0],b[2]-a[2])/t.r))
  }
  assert.equal(forms.size,3)
})

test('Малинка keeps both roof exclusions, service taps and detail replay',()=>{
  const w=new World('Salt-1XQQGTC',{cacheScale:.045}),land=new Land(w)
  const tile=land.generate(31000,-10541,0,'explore')
  const lots=streetFeatures(w,centerBox(tile.origin,144),16)
  for(const [lot,form] of parcels.slice(0,2)){
    const id=block+lot,f=lots.find(g=>g.id===id),p=centroid(f.p)
    const t=cityRoof(f,p,architecture(w,f),massing(f).levels).utility
    assert.equal(t.russian,form)
    const home=tile.rooms.find(r=>r.id===id)
    assert.deepEqual(home.roofObstacles[0],[p,t.u,t.r*1.2,t.r*1.2])
    const tap=tile.fixtures.find(r=>r.id===id+'/utility')
    assert.equal(tap.type,'water')
    assert.equal(tap.site,id)
    assert(dist(tap.p,home.service.p)<.001)
  }
  assert.deepEqual(land.generate(31000,-10541,0,'explore','near'),tile.near)
})
