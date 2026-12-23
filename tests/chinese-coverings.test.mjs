import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {recordDwelling} from '../Elsewhere/src/dwellings.js'
import {add,centerBox,centroid} from '../src/geo.js'
import {districtRoof} from '../src/district-roofs.js'
import {cityRoof} from '../src/city-roofs.js'
import {architecture,massing} from '../src/regions.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {Land} from '../src/tiles.js'
import {streetFeatures} from '../src/street-lots.js'
import {STRIDE,T} from '../src/mesh.js'

function covering(material,{district='lilong',year=1886,city={},extra={},form='row',main}={}){
  const tags={building:'house','roof:material':material,...extra}
  recordDwelling({lang:'zh',wet:.4,heat:.58,density:.47,wealth:.33,year},7,tags)
  const a={block:287534,seed:91285,city,quarter:{region:'zh',district,form}}
  return districtRoof({tags},a,{rise:material==='concrete'?0:1.9,main})
}

test('a common firing of grey tile ages differently from the replacement roofs of work-unit housing',()=>{
  const estate={district:'workUnits'},newer={year:2010}
  assert.equal(covering('roof_tiles',estate).skin,T.greyTile)
  assert.equal(covering('roof_tiles',{...estate,...newer}).skin,T.clay)
  assert.equal(covering('roof_tiles',newer).skin,T.greyTile)
  for(const [material,skin] of [['roof_tiles',T.greyTile],['slate',T.roof],['metal',T.seam],['concrete',T.concrete]]){
    const old=covering(material),recent=covering(material,newer)
    assert.equal(old.skin,skin)
    assert.equal(recent.skin,skin)
    assert.notEqual(recent.colour,old.colour)
    assert.deepEqual(old,covering(material))
    const wet=covering(material,{city:{humid:true,port:true}})
    assert.notEqual(wet.colour,old.colour)
  }
  assert.notEqual(covering('slate').colour,covering('slate',{city:{frozen:true}}).colour)
  assert.notEqual(covering('concrete').colour,covering('concrete',{city:{arid:true}}).colour)
})

test('authored colours, rare materials, industrial roofs, landmarks and tower crowns retain their finishes',()=>{
  for(const material of ['copper','wood','thatch','earth','fabric','grass'])assert.equal(covering(material),undefined)
  for(const options of [{extra:{'roof:colour':'#38634d'}},{extra:{building:'warehouse'}},{main:{}},
    {form:'tower'},{district:'mill'},{extra:{'building:split_level':'yes'}}])assert.equal(covering('metal',options),undefined)
})

test('Shungang roof slopes meet the same crest tiles and use the same finishes from the street to the horizon',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.12})
  const {base:{data},rooms,origin}=new Land(world).generate(-117120,46130,0,'explore')
  const box=centerBox(add(origin,[64,64]),165),finishes=new Map()
  const lots=[
    ['bbabbaaaa/lot0-0',T.greyTile],['bbabbaaaa/lot0-2',T.roof,true],
    ['bbabbbbbaa/lot2-2',T.greyTile,true],['bbabbbbbaa/lot1-16',T.concrete],
    ['bbabbbbbab/lot1-0',T.clay],['bbabbbbbba/lot1-13',T.seam,true]
  ]
  const matches=([x,y,z],skin,colour,r)=>{
    for(let i=0;i<data.length;i+=STRIDE){
      if(data[i+8]!==skin||data[i+9]!==colour)continue
      if(Math.hypot(x-data[i],y-data[i+1],z-data[i+2])<r)return true
    }
    return false
  }
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,box,zoom)
    for(const [lot,expected,crest] of lots){
      const id='p1/-955/376/b9wr4qm~'+lot
      const f=fs.find(t=>t.id===id),room=rooms.find(r=>r.id===id)
      const p=centroid(f.p),a=architecture(world,f,p),base=roofPlan(f,p)
      const plan=cityRoof(f,p,a,massing(f).levels)
      const {skin,colour}=plan.finish
      assert.equal(skin,expected,id)
      if(finishes.has(id))assert.deepEqual(plan.finish,finishes.get(id))
      finishes.set(id,plan.finish)
      for(const key of ['ps','rise','left','right','shell'])assert.deepEqual(plan[key],base[key])
      for(const end of plan.fireWalls??[])assert.equal(end.cap,a.roof)
      const points=[]
      if(plan.rise)skyline(plan,room.top,origin,(...v)=>points.push(v)-1,[])
      else for(const q of f.p)points.push([q[0]-origin[0],room.top,q[1]-origin[1],colour])
      const upper=points.filter(v=>v[1]>=room.top+plan.rise-.001&&v[3]===colour)
      assert(upper.length&&upper.every(v=>matches(v,skin,colour,.001)),id)
      if(crest)assert(upper.some(v=>matches(v,T.clay,a.roof,.216)),id)
    }
  }
})
