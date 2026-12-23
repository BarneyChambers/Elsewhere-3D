import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {basis,normal} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {Land} from '../src/tiles.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {farmAwning} from '../src/venues/farm-awning.js'
import {farms} from '../src/venues/farms.js'
import {stations,fieldStore} from '../src/venues/field-stations.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'

const all=[...farms,...stations,...stations.slice(-2).map(fieldStore)]
const p=[-25113934.48,-12141973.39],u=[.8,-.6],v=normal(u),q=basis(p,u)
const venue=model=>({p,u,v,w:18.1,d:12.76,model,rise:0})
const farm={id:'p2/-6007/-2906~p2/-6008/-2905/farm40/house',tags:{building:'farm'}}
const regional={city:{lang:'ru',key:1761}}
const site=model=>civicBuilding(null,farm,regional,{},venue(model))

test('Russian farm and field signs fit their original shelters including both secondary stores',()=>{
  const labels=new Set()
  for(const model of all){
    const hall=site(model),door={},printed=[]
    const tile={base:new Batch(p),near:new Batch(p),h:([x])=>x*.06-p[0]*.06,label:(...args)=>printed.push(args)}
    const wall={q,u,front:true,flip:1,y:7,top:10.42,mid:9.05,len:18.1,dw:1.42,cols:6,dy:3.42,windows:[]}
    const expected=farmAwning(tile,model,wall)
    hall.front(tile,farm,hall,wall,model.title,door)
    if(model.house){
      const cover=tile.porchCovers.get(door)
      cover.depth=1.94
      cover.width=6.79
      cover.draw(tile,cover)
    }
    assert.equal(printed.length,1)
    const [position,,y,w,h,title]=printed[0]
    assert.match(title,/^[А-ЯЁ ]+$/)
    labels.add(title)
    assert.deepEqual(door.awning,expected)
    assert.deepEqual(position,q(wall.mid,(model.house?1.94:expected.depth)+.116))
    assert(w<expected.span&&y>expected.y&&y+h<expected.y+.5)
    assert.equal(hall.model.id,model.id)
    assert.equal(hall.model.storageFor,model.storageFor)
    assert.equal(hall.model.title,model.title)
  }
  assert.equal(labels.size,all.length)
})

test('Russian farmhouse roofs retain each walkable pitch and the original equipment footprints',()=>{
  function project(hall,C){
    const room={},obstacles=[],tile={base:new C(p),near:new C(p)}
    buildVenue(tile,hall,14.8,(...args)=>obstacles.push(args),room)
    return {room,obstacles,...tile}
  }
  function sky(hall){
    const points=[],indices=[]
    venueSkyline(hall,14.8,p,(...v)=>points.push(v)-1,indices)
    assert(points.every(row=>row.every(Number.isFinite)))
    assert(indices.every(i=>i>=0&&i<points.length))
    assert(points.length<800)
    return Math.max(...points.map(v=>v[1]))
  }
  for(const model of all){
    const hall=site(model),original=venue(model)
    const full=project(hall,Batch),stock=project(original,Batch),layout=project(hall,BatchLayout)
    assert.deepEqual(full.room,stock.room)
    assert.deepEqual(full.obstacles,stock.obstacles)
    assert.equal(sky(hall),sky(original))
    for(const name of ['base','near']){
      const {data,indices}=full[name].bake()
      assert.equal(data.length,layout[name].n*STRIDE)
      assert.equal(indices.length,layout[name].indices.length)
      assert(data.every(Number.isFinite))
    }
    if(['solar-power','seed-bank'].includes(model.id)){
      const skin=model.id==='solar-power'?T.photovoltaic:T.curtain
      const panels=m=>m.base.bake().data.filter((x,i)=>i%STRIDE===8&&x===skin)
      assert(panels(full).length>0)
      assert.deepEqual(panels(full),panels(stock))
    }
  }
})

test('Яблоногорье keeps its household, farm machinery and real leaves behind Cyrillic signs',()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.05}))
  const cell=[-196212,-94864,0,'explore']
  const tile=land.generate(...cell),labels=tile.labels.map(l=>l.text)
  for(const [id,title] of [['honey','ПАСЕКА'],['stable','КОНЮШНЯ'],['solar-power','СОЛНЕЧНАЯ СТАНЦИЯ']]){
    const model=all.find(m=>m.id===id),room=tile.rooms.find(r=>r.venue===id)
    assert(room.name.startsWith(model.title))
    assert(labels.includes(title)&&!labels.includes(model.title))
    const door=tile.doors.find(d=>d.id===room.id)
    assert.equal(door.farmLeaf||door.venueLeaf,id)
    assert(door.awning)
    assert(room.roof.bays.length>0)
  }
  assert.deepEqual(land.generate(...cell,'near'),tile.near)
})
