import test from 'node:test'
import assert from 'node:assert/strict'
import {parishGrounds} from '../Elsewhere/src/shire-church.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {intersection,middle,rect,segDist2} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {roofClear,roofHeight} from '../src/roof-height.js'
import {roofPlan} from '../src/roofline.js'
import {parishChurch,parishGround} from '../src/shire-church.js'
import {parishBays} from '../src/shire-church-bays.js'
import {openPane,paneKey} from '../src/windows.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'

const origin=[4126789.158,-4723663.557],u=[.6,.8]
const tags={
  building:'church',amenity:'place_of_worship',religion:'christian',denomination:'anglican',
  'elsewhere:village':'english','building:levels':'2','building:material':'stone','building:colour':'#bfae8d',
  'roof:shape':'gabled','roof:material':'stone','roof:height':'5.4','roof:colour':'#6b645b'
}
function church(){
  const p=rect(origin,u,31,13)
  p.splice(1,0,middle(p[0],p[1]))
  return {kind:'area',id:'parish/main',p,tags}
}

function valid(mesh){
  const {data,indices}=mesh.bake()
  assert(indices.length&&indices.every(i=>i<mesh.n))
  assert.equal(data.length,mesh.n*STRIDE)
  assert(data.every(Number.isFinite))
  return {data,indices}
}

test('the English bell tower respects the mapped church, its materials and specialist parcels',()=>{
  const skip=f=>{
    const plan=roofPlan(f),original={...plan}
    assert.equal(parishChurch({s:1},f,plan),undefined)
    assert.deepEqual(plan,original)
  }
  for(const t of [{'elsewhere:village':undefined},{'building:material':'brick'},{'roof:material':'copper'},
    {religion:'muslim'},{building:'synagogue'},{denomination:'orthodox'},{amenity:'museum'},{'roof:shape':'hipped'}])
    skip({...church(),tags:{...tags,...t}})
  for(const props of [{holes:[rect(origin,u,2,2)]},{abbey:{}},{ghost:{}},{campus:{}},{p:rect(origin,u,13,13)}])
    skip({...church(),...props})
})

test('both tower profiles share their skyline, clock dials, roof support and late mesh offsets',()=>{
  const profiles=new Set()
  for(let s=0;s<64&&profiles.size<2;s++){
    const f=church(),plan=roofPlan(f),hall=civicBuilding({s},f,null,plan)
    assert.equal(hall.id,'shireChurch')
    if(profiles.has(hall.tower.spire))continue
    profiles.add(hall.tower.spire)
    assert.equal(plan.main,undefined)
    assert.equal(plan.finish.gable,0xbfae8d)
    assert.equal(plan.finish.colour,0x6b645b)
    assert.equal(plan.finish.skin,T.stoneTile)
    assert.equal(hall.finish.tex,T.limestone)
    const top=14
    const generate=C=>{
      const tile={base:new C(origin),near:new C(origin)},roofObstacles=[]
      const room={id:f.id,p:f.p,top,roofObstacles,roof:{shape:'gabled',height:tags['roof:height'],building:'church'}}
      plan.finish.ridge(tile,plan,plan,top)
      buildVenue(tile,hall,top,(p,u,w,d)=>roofObstacles.push([p,u,w/2,d/2]),room)
      return {...tile,room}
    }
    const full=generate(Batch),layout=generate(BatchLayout)
    for(const band of ['base','near']){
      assert.equal(layout[band].n,full[band].n)
      assert.equal(layout[band].indices.length,full[band].indices.length)
    }
    valid(full.near)
    const base=valid(full.base)
    const far=[],indices=[]
    venueSkyline(hall,top,origin,(...v)=>far.push(v)-1,indices)
    assert(indices.length&&indices.every(i=>i>=0&&i<far.length))
    assert(far.every(v=>v.every(Number.isFinite)))
    const peak=Math.max(...far.map(v=>v[1])),tips=[]
    let high=-Infinity,dial=0
    for(let i=0;i<base.data.length;i+=STRIDE){
      const y=base.data[i+1]
      high=Math.max(high,y)
      if(Math.abs(y-peak)<.0001)tips.push(base.data.subarray(i,i+3))
      if(base.data[i+8]===T.clock)dial++
    }
    assert.equal(dial,16)
    assert(Math.abs(high-peak)<.0001)
    assert(far.filter(v=>v[1]===peak).every(v=>tips.some(p=>p.every((k,i)=>Math.abs(k-v[i])<.0001))))
    assert.deepEqual(layout.room.roofObstacles,full.room.roofObstacles)
    assert.equal(full.room.roofObstacles.length,1)
    assert(!roofClear(full.room,full.room.roofObstacles[0][0]))
    assert(roofClear(full.room,origin))
    assert(Math.abs(roofHeight(full.room,origin)-top-plan.rise)<.001)
  }
  assert.equal(profiles.size,2)
})

function buildWall(C=Batch,mid=15.5,length=31,flip=1,upper=true){
  const f=church(),hall=parishChurch({s:814},f,roofPlan(f)),windows=[],labels=[],piers=[]
  const tile={base:new C(),near:new C(),glass:new C(),h:p=>.01*p[1],
    label(...args){labels.push(args[5])},solid(a,b,y,h,door,r){piers.push({a,b,r})},obstacle(){}}
  const wall={q:(x,z=0)=>[x,z*flip],u:[1,0],out:[0,flip],y:0,top:6.6,front:mid!==null,mid:mid||0,dw:1.42,
    cols:11,dy:3.3,levels:2,index:0,flip,len:length,windows}
  const interior={holes:wall.front?[{x:mid,w:wall.dw,b:0,h:2.37,door:true}]:[]}
  const stairs=upper?{windows:[[],[]],ceiling:2.92}:null
  const glazing={room:f.id,wall:0,u:wall.u,a:[0,0],levels:[interior.holes],rise:wall.dy,y:0}
  hall.openings(tile,hall,wall,interior,stairs,glazing)
  hall.front(tile,f,hall,wall,'St Mary’s, Honeycombe')
  return {tile,wall,hall,windows,glazing,labels,piers,stairs,...parishBays(hall,wall)}
}

test('a six-bay nave has paired lancets, full-height stone mullions and real breakable lights on both floors',()=>{
  const {tile,wall,glazing,labels,bays,windows,piers,stairs}=buildWall()
  const layout=buildWall(BatchLayout)
  assert.deepEqual(labels,['St Mary’s, Honeycombe'])
  assert.equal(piers.length,8)
  assert.equal(bays.length,6)
  assert.equal(windows.length,24)
  assert.equal(glazing.levels[1],stairs.windows[1][wall.index])
  assert.equal(tile.glass.n,4*windows.length)
  for(const band of ['base','near','glass']){
    assert.equal(tile[band].n,layout.tile[band].n)
    assert.equal(tile[band].indices.length,layout.tile[band].indices.length)
  }
  assert.ok(tile.base.n+tile.near.n<10500)
  for(const {a,b,r} of piers){
    assert(segDist2([wall.mid,0],a,b)>(r+.75)**2)
    for(const win of windows)assert(segDist2([win.x,0],a,b)>(r+win.w*.5)**2)
  }
  const glass=valid(tile.glass),keys=new Set()
  for(const bay of bays){
    assert.equal(bay.entries.length,2)
    assert(!openPane(glazing,[bay.x,0],1.67))
    for(const [level,cuts] of glazing.levels.entries()){
      for(const x of bay.entries){
        const cut=cuts.find(c=>c.x===x)
        assert(cut.w>1.1&&cut.h>1.1&&cut.h+cut.b<stairs.ceiling)
        const y=level*wall.dy+cut.b+cut.h*.5
        assert(openPane(glazing,[x,0],y,.19))
        keys.add(paneKey(glazing,cut,level))
        for(let i=cut.slot;i<cut.slot+4;i++)assert.equal(glass.data[i*STRIDE+8],T.lancet)
      }
    }
  }
  assert.equal(keys.size,windows.length)
  const openings=[...windows,{x:wall.mid,w:wall.dw,base:0,h:2.37}]
  for(const band of [tile.base,tile.near]){
    const {data,indices}=valid(band)
    for(let i=0;i<indices.length;i+=3){
      const ids=[0,1,2].map(j=>STRIDE*indices[i+j])
      const x=ids.map(j=>data[j]),y=ids.map(j=>data[j+1])
      const l=Math.min(...x),r=Math.max(...x),b=Math.min(...y),t=Math.max(...y)
      for(const pane of openings)
        assert(l>=pane.x+pane.w*.5-.001||r<=pane.x-pane.w*.5+.001||b>=pane.base+pane.h-.001||t<=pane.base+.001)
    }
  }
})

test('a displaced porch and shorter walls preserve the doorway and orient daylight outwards',()=>{
  for(const [mid,len] of [[1.19,31],[19.56,22],[7.28,16.12],[null,9.03]]){
    const {tile,windows,piers,glazing,wall}=buildWall(Batch,mid,len,-1,false)
    const {data}=valid(tile.glass)
    assert.ok(windows.length)
    assert.equal(glazing.levels.length,1)
    assert.equal(tile.glass.n,4*windows.filter(w=>w.level===0).length)
    for(let j=0;j<data.length;j+=STRIDE)assert.equal(data[j+5],-1)
    for(const {x,w} of windows){
      assert(x-w*.5>.4&&x+w*.5<len-.4)
      if(mid!==null)assert(Math.abs(x-mid)>w*.5+wall.dw*.5+.42)
    }
    if(mid!==null)for(const {a,b,r} of piers)
      assert(segDist2([mid,0],a,b)>(r+.75)**2)
  }
})

test('a sloping churchyard streams once across a sector seam and keeps the lychgate passable',()=>{
  const block={id:'parish',s:774,ps:rect(origin,u,96,84)}
  const entry={gate:middle(block.ps[0],block.ps[1]),door:church().p[1]},fs=[]
  parishGrounds(block,{c:origin,u,w:31,h:13,entry,fits:()=>true},fs)
  assert(fs.some(f=>f.parish.covered))
  assert(fs.some(f=>f.parish.kind==='grave'))
  const ground=(owns,C=Batch)=>{
    const tile={
      owns,seed:488,shadows:[],solids:[],base:new C(origin),near:new C(origin),
      h:p=>.008*(p[0]-origin[0])+.005*(p[1]-origin[1]),
      solid(a,b,y,h,door,r=.055){this.solids.push({a,b,y,h,r})},
      obstacle(p,u,w,d,y,h){
        const ps=rect(p,u,w,d)
        ps.forEach((a,i)=>this.solid(a,ps[(i+1)%4],y,h))
      }
    }
    for(const f of fs)parishGround(tile,f)
    return tile
  }
  const full=ground(()=>true),layout=ground(()=>true,BatchLayout)
  const west=ground(p=>p[0]<origin[0]),east=ground(p=>p[0]>=origin[0])
  for(const band of ['base','near']){
    valid(full[band])
    assert.equal(west[band].n+east[band].n,full[band].n)
    assert.equal(west[band].indices.length+east[band].indices.length,full[band].indices.length)
    assert.equal(layout[band].n,full[band].n)
    assert.equal(layout[band].indices.length,full[band].indices.length)
  }
  assert.equal(full.solids.length,west.solids.length+east.solids.length)
  assert(full.shadows.length&&full.shadows.length===fs.filter(f=>f.parish.kind==='yew').length)
  const {gate,door}=entry
  for(const {a,b,r,y,h} of full.solids){
    assert(h>0)
    if(y>2)continue
    assert(!intersection(a,b,gate,door))
    assert(Math.min(segDist2(a,gate,door),segDist2(b,gate,door),
      segDist2(gate,a,b),segDist2(door,a,b))>(r+.5)**2)
  }
})
