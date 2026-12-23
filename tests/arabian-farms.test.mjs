import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,bounds,dot,normal,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {farmAwning} from '../src/venues/farm-awning.js'
import {farms} from '../src/venues/farms.js'
import {stations,fieldStore} from '../src/venues/field-stations.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'
import {assertNearReplay} from './mesh-replay.mjs'

const catalog=[...farms,...stations,...stations.slice(-2).map(fieldStore)]
const p=[-8331319.46,4734251.63],u=[.8,.6],v=normal(u),y=158.312
const site=model=>({model,p,u,v,w:18.36,d:13.5,rise:0})
function farm(model,climate={}){
  const type=model.field?'shed':model.house?'farm':'barn'
  const f={id:'p2/3/8~p2/4/8/farm3/'+type,tags:{building:type}}
  const city={lang:'ar',key:1376,...climate}
  return {f,hall:civicBuilding({},f,{city},{},site(model))}
}

function tile(Mesh=Batch){
  return {base:new Mesh(p),near:new Mesh(p),doors:[],labels:[],
    h:([x,z])=>y-.033+(x-p[0])*.153+(z-p[1])*.119,
    label(...a){this.labels.push(a)}}
}
function facade(model,flip){
  const q=(x,z=0)=>add(add(p,u,x),v,z*flip),len=18.36,mid=len*.5
  const levels=model.house?2:1,dy=model.house?3.3:3.42,cols=model.house?6:4,dw=1.42
  const windows=[],step=len/cols
  for(let level=0;level<levels;level++)for(let k=0;k<cols;k++){
    const x=(k+.5)*step,w=model.house?step-.5:2.3,h=model.house?1.7:.94
    if(!level&&Math.abs(x-mid)<w*.5+dw*.5+.24)continue
    windows.push({x,w,h,base:y+level*dy+.81,level,k})
  }
  return {q,u,y,dy,levels,cols,len,mid,front:true,dw,flip,top:y+dy*levels,windows}
}

test('one Arabic sign per porch clears the real cuts, even on the wider deck with posts',()=>{
  for(const model of catalog)for(const flip of [-1,1]){
    const {f,hall}=farm(model,flip===1?{frozen:true}:{biome:'savanna'})
    const wall=facade(model,flip),t=tile(),layout=tile(BatchLayout)
    const cuts=[...wall.windows,{x:wall.mid,w:wall.dw,h:2.37,base:y}]
    for(const batch of [t,layout]){
      const door={}
      hall.front(batch,f,hall,{...wall},model.title,door)
      if(model.house){
        assert.equal(batch.labels.length,0)
        const cover=batch.porchCovers.get(door)
        if(flip===1)Object.assign(cover,{width:6.78,depth:2.139})
        cover.draw(batch,cover)
      }
      assert.deepEqual(door,{awning:farmAwning(batch,model,wall)})
      assert.notEqual(door.awning.left,door.awning.right)
      assert.equal(batch.labels.length,1)
    }
    const [q,,bottom,width,height,text,,side,style]=t.labels[0]
    const depth=dot(sub(q,p),v)*flip
    assert.equal(side,flip)
    assert(style.rtl&&/^[\p{Script=Arabic} ]+$/u.test(text))
    assert(Math.abs(dot(sub(q,p),u)-wall.mid)<.001)
    for(const layer of ['base','near']){
      const {data,indices}=t[layer].bake(),local=[]
      assert.equal(t[layer].n,layout[layer].n)
      assert.equal(indices.length,layout[layer].indices.length)
      assert(data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE){
        const a=[data[i],data[i+2]]
        local.push([dot(a,u),data[i+1],dot(a,v)*flip])
        if(data[i+8]===T.fret)assert(data[i+7]>=0&&data[i+7]<=1)
      }
      for(let i=0;i<indices.length;i+=3){
        const pts=[local[indices[i]],local[indices[i+1]],local[indices[i+2]]]
        const [l,b,r,h]=bounds(pts)
        if(h>bottom&&b<bottom+height&&l<wall.mid+width*.5&&r>wall.mid-width*.5)
          assert(pts.every(p=>p[2]<depth),text)
        assert(!cuts.some(o=>r>o.x-o.w*.5+.001&&l<o.x+o.w*.5-.001&&
          b<o.base+o.h-.001&&h>o.base+.001),text)
      }
    }
  }
})

function roof(venue){
  const t=tile(),room={},reserved=[],points=[],indices=[]
  buildVenue(t,venue,y,(...args)=>reserved.push(args),room)
  venueSkyline(venue,y,p,(...pt)=>points.push(pt)-1,indices)
  assert(indices.every(i=>i>=0&&i<points.length))
  assert(points.every(pt=>pt.every(Number.isFinite)))
  for(const m of [t.base,t.near])if(m.n)assert(m.bake().data.every(Number.isFinite))
  return {room,reserved,points:points.map(p=>p.slice(0,3).join())}
}

test('local gable vents keep each pitch, roof obstacle, instrument and skyline point',()=>{
  for(const model of catalog){
    const original=roof(site(model))
    for(const climate of [{frozen:true},{biome:'forest'},{biome:'savanna'}]){
      const {hall}=farm(model,climate),local=roof(hall)
      assert.equal(hall.model.title,model.title)
      assert.equal(hall.model.storageFor,model.storageFor)
      assert.equal(hall.model.id,model.id)
      assert.deepEqual(local.room,original.room)
      assert.deepEqual(local.reserved,original.reserved)
      const positions=new Set(local.points)
      assert(original.points.every(p=>positions.has(p)),model.title)
      assert(local.points.length<=original.points.length+24)
      if(model.field)assert.deepEqual(local.points,original.points)
    }
  }
})

test('a working nursery, stable and turbine retain access and machinery across mesh replay',()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.08}))
  const i=-74455,j=29110,block=land.generate(i,j,0,'explore'),space=new Space()
  space.add(block)
  for(const [part,role,inscription] of [['house','nursery','مشتل'],['barn','stable','إسطبل الخيل'],
    ['shed','wind-power','محطة طاقة الرياح']]){
    const id='p1/-607/237~p1/-607/238/farm36/'+part
    const room=block.rooms.find(r=>r.id===id),door=block.doors.find(d=>d.id===id)
    assert.equal(room.venue,role)
    assert.equal(door.farmLeaf||door.venueLeaf,role)
    assert.equal(room.roofObstacles.length,1)
    assert.equal(block.labels.filter(l=>l.text===inscription&&l.style?.rtl).length,1)
    assert(!block.labels.some(l=>l.text===catalog.find(m=>m.id===role).title))
    assert(space.solid(door.p,door.y,.279))
    space.open.add(id)
    assert(!space.solid(door.p,door.y,.279))
    const inner=space.move(add(door.p,door.out,.71),door.out.map(x=>x*-1.53),door.y,.274)
    assert.equal(space.room(inner,door.y)?.id,id)
  }
  assertNearReplay(land,i,j,block.near)
})
