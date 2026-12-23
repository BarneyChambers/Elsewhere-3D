import test from 'node:test'
import assert from 'node:assert/strict'
import {basis,normal} from '../src/geo.js'
import {Batch,T} from '../src/mesh.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {farmExterior} from '../src/farm-buildings.js'
import {buildVenue} from '../src/venues/structure.js'
import {farms} from '../src/venues/farms.js'
import {farmFront} from '../src/venues/farm-front.js'
import {stations,fieldFront,fieldStore} from '../src/venues/field-stations.js'

const all=[...farms,...stations,...stations.slice(-2).map(fieldStore)]
const p=[-7651681.48,734566.64],u=[.8,.6],v=normal(u),q=basis(p,u)
const tile=()=>({h:([x,z])=>8.6+(x-p[0])*.087+(z-p[1])*.132,base:new Batch(p),near:new Batch(p),label(){}})
const site=model=>({model,p,u,v,w:19.2,d:13.5,rise:0})
const wall={q,u,y:8.7,top:12.12,mid:7.99,front:true,flip:1,len:16.02,dw:1.42,cols:5}

test('farm and field doors keep the same shelter on a sloping apron regardless of inscription length',()=>{
  for(const model of all){
    const venue=site(model),t=tile(),original={},door={},faces=[]
    const front=model.field?fieldFront:farmFront
    front(t,venue,wall,original)
    const hall=farmExterior(venue,{front:(tile,f,h,w)=>faces.push(w.awning)})
    hall.front(t,{},hall,{...wall,front:false},'side',door)
    assert.equal(door.awning,undefined)
    hall.front(t,{},hall,{...wall},'台',door)
    const depth=model.field?(model.id==='sawmill'||model.storageFor==='sawmill'?1.261:.821):model.house?1.319:1.767
    const span=model.field?Math.min(5.593,Math.max(2.977,model.title.length*.259+.47)):model.house?5.973:7.378
    const a=door.awning
    assert.equal(a.span,span)
    assert.equal(a.depth,depth)
    assert.equal(a.y,wall.y+(model.field?2.45:2.419))
    assert.deepEqual(a.p,q(wall.mid,depth))
    assert.equal(a.left,t.h(q(wall.mid-span/2,depth)))
    assert.equal(a.right,t.h(q(wall.mid+span/2,depth)))
    assert.notEqual(a.right,a.left)
    assert.deepEqual(faces,[undefined,a])
    assert.deepEqual(a,original.awning)
    assert.equal(hall.model,model)
  }
})

test('a local roof finish can retain all working profiles, storage references and obstacles',()=>{
  const draw=venue=>{
    const t=tile(),obstacles=[],room={}
    buildVenue(t,venue,wall.top,(...o)=>obstacles.push(o),room)
    return {room,obstacles}
  }
  for(const model of all){
    const venue=site(model),old=model.draw
    const hall=farmExterior(venue,{roof(k,original){
      assert.equal(original,model)
      original.draw({...k,cover:(x,z,d,path)=>k.cover(x,z,d,path,0x556666,T.clay)})
    }})
    assert.deepEqual(draw(hall),draw(venue),model.title)
    assert.equal(model.draw,old)
    assert.equal(hall.model.title,model.title)
    assert.equal(hall.model.id,model.id)
    assert.equal(hall.model.storageFor,model.storageFor)
  }
})

test('a venue outside a supported farming region retains its original exterior',()=>{
  for(const model of all){
    const type=model.field?'shed':model.house?'farm':'barn'
    const f={id:'p2/5/2~p2/5/1/farm7/'+type,tags:{building:type}}
    assert.equal(civicBuilding({},f,{city:{lang:'fr'}},{},site(model)),undefined)
    assert.equal(civicBuilding({},f,null,{},site(model)),undefined)
  }
})
