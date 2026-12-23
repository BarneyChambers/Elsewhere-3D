import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {STRIDE} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {districtOutline} from '../src/neighbourhood-view.js'
import {portOutline} from '../src/arabian-port.js'
import {hillOutline} from '../src/arabian-hills.js'
import {add,centerBox,centroid,polygon} from '../src/geo.js'
import {cityRoof} from '../src/city-roofs.js'

test('a merchant bay and a hillside hall project only over a clear frontage',()=>{
  const a={quarter:{form:'merchant'},seed:83,block:7,variant:3,trim:0xffeac4,pattern:{tier:2}}
  const frame={index:0,q:(x,z=0)=>[x,z],len:17,cols:6,levels:4,gap:2.15,y:0,dy:3.24,top:12.96}
  for(const outline of [portOutline,hillOutline]){
    const result=[],quad=(...args)=>result.push(args)
    for(const change of [{gap:.361},{index:1},{levels:1}])outline(a,{...frame,...change},quad)
    assert.equal(result.length,0)
    outline(a,frame,quad)
    assert(result.length>=4)
    for(const [a,b,bottom,top] of result){
      assert(bottom>frame.dy&&top<=frame.top+(outline===portOutline?.001:2))
      assert([a,b].every(([x,z])=>x>0&&x<frame.len&&z>0&&z<frame.gap))
    }
    if(outline===portOutline)assert(result.some(([,,low,high])=>high-low>frame.dy*2))
    else{
      assert(result.every(([,,low,high])=>high-low<frame.dy))
      const steps=result.filter(([,,low])=>low===frame.top)
      assert(steps.length>=4&&new Set(steps.map(([,,,h])=>h)).size>=3)
    }
  }
})

test('a crowded horizon keeps the same clearance at a clipped corner across a grid boundary',()=>{
  const tags={building:'house'}
  const f=polygon('house',[[15,0],[32,0],[32,11],[15,11]],tags)
  const a={quarter:{region:'ar',district:'coastal',form:'merchant'},seed:83,block:7,variant:3,trim:0xffeac4}
  const remote=Array.from({length:156},(_,i)=>polygon('far'+i,[[0,i+70],[12,i+70],[12,i+71],[0,i+71]],tags))
  const profile=blocks=>{
    const points=[]
    districtOutline(f,a,0,12.96,4,[0,0],(...p)=>points.push(p)-1,[],blocks)
    return points
  }
  assert(profile(remote).length>0)
  for(const d of [.541,1.014]){
    const tip=polygon('neighbour',[[31.94,-d],[42,-d],[42,-12],[31.94,-12]],tags)
    const local=profile([tip])
    assert.equal(local.length>0,d>.796)
    assert.deepEqual(profile([...remote,tip]),local)
  }
})

const visits=[
  {district:'coastal',city:[0,-151,496],sector:[-62985,206882],lots:['b19zslt0~abbaaaa/lot9-1','b19zslt0~abbaaaa/lot9-0']},
  {district:'hillside',city:[1,-706,268],sector:[-86579,32919],lots:['b1n7p975~aa/lot1-10','b1n7p975~aa/lot2-1']}
]
for(const {district,city,sector,lots} of visits)test(district+' galleries fit the same working houses across the horizon',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.12}),town=site(world,...city)
  const box=centerBox(town.p,166),close=streetFeatures(world,box),far=streetFeatures(world,box,16)
  const block=new Land(world).generate(...sector,0),space=new Space()
  space.add(block)
  for(const suffix of lots){
    const id=town.id+'/'+suffix
    const f=close.find(f=>f.id===id),g=far.find(f=>f.id===id)
    const a=architecture(world,f),b=architecture(world,g)
    const {height,levels}=massing(f)
    const room=block.rooms.find(r=>r.id===id),door=block.doors.find(d=>d.id===id)
    assert.equal(a.quarter.district,district)
    assert.deepEqual(a.quarter,b.quarter)
    assert.deepEqual(room.district,a.quarter)
    assert.deepEqual(door.p,close.find(f=>f.id===id+'/door').p[0])
    assert.equal(room.stairs.windows.length,levels)
    assert.equal(room.roof.shape,f.tags['roof:shape'])
    const roof=cityRoof(f,centroid(f.p),a,levels)
    assert(roof.rise>0&&!roof.accent)
    if(door.store)assert(door.shopLamp&&door.awning)
    assert(space.solid(door.p,door.y,.29))
    space.open.add(id)
    const p=space.move(add(door.p,door.out,.757),door.out.map(v=>-1.55*v),door.y,.27)
    assert.equal(space.room(p,door.y)?.id,id)
    const points=[],indices=[]
    districtOutline(g,b,room.y,height,levels,block.origin,(...p)=>points.push(p)-1,indices,far)
    assert(points.length>=16&&indices.every(i=>i>=0&&i<points.length))
    const {data}=block.base
    for(const [x,y,z] of points){
      let found=false
      for(let j=0;j<data.length;j+=STRIDE){
        if(Math.abs(x-data[j])+Math.abs(y-data[j+1])+Math.abs(z-data[j+2])<.001){found=true;break}
      }
      assert(found,id+' has a displaced skyline vertex at '+[x,y,z])
    }
  }
})
