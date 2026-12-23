import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {recordDwelling} from '../Elsewhere/src/dwellings.js'
import {districtRoof} from '../src/district-roofs.js'
import {architecture,massing} from '../src/regions.js'
import {cityRoof} from '../src/city-roofs.js'
import {roofPlan,skyline} from '../src/roofline.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {STRIDE,T} from '../src/mesh.js'
import {add,centerBox,centroid,polygon} from '../src/geo.js'

function resolve(cover,options={}){
  const {year=1880,city={hot:true},district='courts',extra={}}=options
  const t={building:'house','roof:shape':cover==='concrete'?'flat':'hipped','roof:material':cover,...extra}
  recordDwelling({year,heat:.62,wet:.3,wealth:.43,density:.58,lang:'ar'},175,t)
  const f=polygon('courts/roof',[[0,0],[10,0],[10,15],[0,15]],t)
  const a={quarter:{region:'ar',form:'row',district},city,seed:3227,block:92373}
  return districtRoof(f,a,roofPlan(f))
}

test('surveyed slate, concrete, clay and standing seams retain their material through changes of climate and age',()=>{
  const cold={city:{frozen:true}}
  for(const [cover,skin] of [['slate',T.roof],['metal',T.seam],['concrete',T.concrete],['roof_tiles',T.clay]]){
    const old=resolve(cover),recent=resolve(cover,{year:2008})
    assert.equal(old.skin,skin)
    assert.equal(recent.skin,skin)
    assert.deepEqual(old,resolve(cover))
    assert.notEqual(old.colour,recent.colour)
  }
  assert.notEqual(resolve('roof_tiles').colour,resolve('roof_tiles',cold).colour)
  assert.notEqual(resolve('slate',cold).colour,resolve('slate',{district:'coastal'}).colour)
  assert.notEqual(resolve('concrete',{year:2008}).colour,resolve('concrete',cold).colour)
  assert.equal(resolve('copper'),undefined)
  assert.equal(resolve('wood'),undefined)
  assert.equal(resolve('metal',{district:'depot'}),undefined)
  assert.equal(resolve('slate',{extra:{'roof:colour':'#304052'}}),undefined)
})

const towns=[
  ['cold',[181222,-62493],'p0/434/-150/b1r7x6u0~',['aababbb/lot1-0','aababa/lot3-3','aababbaa/lot1-3']],
  ['inland',[-93914,25911],'p1/-766/211/b',['ge7bpx~aba/lot3-4','zteimo~abab/lot4-1',
    'zteimo~abaa/lot7-0','zteimo~abaa/lot8-0','zteimo~abaa/lot6-2']]
]
for(const [town,sector,prefix,lots] of towns)test(town+' roofs keep the same corners and paint from the street to the horizon',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.12})
  const block=new Land(world).generate(...sector,0),origin=block.origin
  const box=centerBox(add(origin,[64,64]),207),finishes=new Map()
  for(const z of [14,16,19]){
    const fs=streetFeatures(world,box,z)
    for(const lot of lots){
      const id=prefix+lot,room=block.rooms.find(r=>r.id===id)
      const f=fs.find(g=>g.id===id),record=JSON.stringify(f)
      const {levels}=massing(f),p=centroid(f.p),base=roofPlan(f,p)
      const plan=cityRoof(f,p,architecture(world,f,p),levels)
      assert.equal(JSON.stringify(f),record)
      assert.equal(plan.rise,base.rise)
      assert.deepEqual(plan.ps,base.ps)
      assert.deepEqual(plan.parts,base.parts)
      assert.equal(plan.colour,base.colour)
      assert.equal(plan.skin,base.skin)
      assert(plan.finish)
      if(finishes.has(id))assert.deepEqual(plan.finish,finishes.get(id))
      finishes.set(id,plan.finish)
      const {colour,skin}=plan.finish,points=[]
      if(plan.rise)skyline(plan,room.top,origin,(...v)=>points.push(v)-1,[])
      else for(const q of f.p)points.push([q[0]-origin[0],room.top,q[1]-origin[1],colour])
      const upper=points.filter(v=>v[3]===colour&&v[1]>=room.top+plan.rise-.001)
      assert(upper.length,id)
      const {data}=block.base
      for(const [x,y,z] of upper){
        let found=false
        for(let i=0;i<data.length;i+=STRIDE){
          if(data[i+8]!==skin||data[i+9]!==colour)continue
          if(Math.abs(x-data[i])+Math.abs(y-data[i+1])+Math.abs(z-data[i+2])<.001){found=true;break}
        }
        assert(found,id)
      }
    }
  }
})
