import assert from 'node:assert/strict'
import test from 'node:test'
import {NodeIO} from '@gltf-transform/core'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {dir,dot,normal,random,sub} from '../src/geo.js'
import {planRoom,roomBatch,roomStock} from '../src/interior.js'
import {furniture,surfaces} from '../src/furnishings.js'
import {dressFurniture} from '../src/interior-props.js'
import {furnishingHeight,hangPictures,interiorStyle,pictureSpots} from '../src/interior-art.js'
import {shelves} from '../src/interior-stock.js'
import {homeStory,placeKind} from '../src/places.js'

const stories=['meal','traveller','letters','garden','radio','medic','birdwatch','sewingRoom',
  'clocks','cards','lateShow','bottling','pieDay','departure','painter','seedlings']
const businesses=['cafe','pub','restaurant','greengrocer','bakery','butcher','pharmacy','tailor','beauty','electronics','garage',
  'hardware','office','townhall','library','school','florist','gift','farm','station','hotel','bank']
function example(business,n=0){
  const room={id:'parcel/'+n,type:'home',store:business!=='house',business,y:31.704,
    p:[[-6,-8],[6,-8],[6,8],[-6,8]],box:[-6,-8,6,8],u:[1,0],door:[0,-8]}
  const objects={fixtures:[],containers:[],colliders:[]}
  planRoom({seed:2286,fixtures:objects.fixtures,loot(...v){objects.containers.push(v)},obstacle(...v){objects.colliders.push(v)}},
    room,room,{wall:0,w:12,p:room.door,out:[0,-1],u:room.u})
  room.walls[0].holes=[{x:1,w:1.15,b:1,h:1.2},{x:6,w:1.45,b:0,h:2.37,door:true},{x:9,w:2.15,b:.91,h:1.15}]
  return {room,...objects}
}

test('visual dressing is deterministic and leaves all walkable space and interactions untouched',()=>{
  const parcel=example('house'),saved=structuredClone(parcel)
  assert(parcel.containers.length>=2&&parcel.fixtures.some(f=>f.type==='water'))
  const a=roomBatch(parcel.room),b=roomBatch(structuredClone(parcel.room))
  assert.deepEqual(parcel,saved)
  assert.deepEqual(a,b)
  assert(parcel.room.display)
  assert(roomBatch(parcel.room,true).indices.length<a.indices.length)
  assert(a.data.every(Number.isFinite))
  assert(a.indices.every(i=>i<a.data.length/STRIDE))
  // Detailed pieces are reserved for the occupied or approaching floor.
  // The street view must still fit the original budget.
  const distant=roomBatch(parcel.room,false,undefined,0,undefined,{coarse:true})
  assert(distant.indices.length/3<8200)
  assert(a.indices.length/3<24000)
  assert(distant.indices.length<a.indices.length*.5)
  assert(distant.data.every(Number.isFinite))
  assert(distant.indices.every(i=>i<distant.data.length/STRIDE))
  assert.deepEqual(parcel,saved)
  const identities=new Set()
  for(let n=0;n<192;n++){
    const {room}=example('house',n)
    const style=interiorStyle(room)
    assert.equal(style.scene,homeStory(room))
    identities.add(style.scene)
  }
  assert.deepEqual(identities,new Set(stories))
  for(const business of businesses){
    const {room}=example(business)
    assert.equal(interiorStyle(room).scene,placeKind(room))
    assert(roomBatch(room).data.every(Number.isFinite))
  }
})

test('only a searched fixture changes state and an empty case stays clear after reload',()=>{
  const shop=example('art')
  const {room,containers}=shop,entrance=room.fittings.find(f=>f.counter)
  assert.equal(entrance.type,'displayCase')
  const keys=room.stockKeys
  assert(keys.length>1)
  assert.equal(keys[entrance.stock],room.id+'/shelf')
  for(const key of keys)assert(containers.some(([id])=>id===key))
  const saved=structuredClone(shop),cache={}
  const untouched=roomStock(room,cache)
  const draw=states=>roomBatch(room,false,undefined,0,states)
  assert.deepEqual(draw(untouched),roomBatch(room))
  cache[room.id+'/shelf']={book:1}
  const opened=roomStock(room,cache,untouched)
  assert.equal(opened[entrance.stock],1)
  assert.equal(roomStock(room,cache,opened),opened)
  assert.notDeepEqual(draw(opened),draw(untouched))
  cache[room.id+'/shelf']={}
  const empty=roomStock(room,cache,opened)
  assert(empty!==opened&&opened[entrance.stock]===1)
  assert.equal(empty[entrance.stock],2)
  assert.equal(empty.reduce((a,b)=>a+b),2)
  assert.deepEqual(roomStock(structuredClone(room),JSON.parse(JSON.stringify(cache))),empty)
  assert(draw(empty).indices.length<draw(opened).indices.length)
  assert.deepEqual(shop,saved)
  for(const key of keys)cache[key]={}
  const stripped=draw(roomStock(room,cache,empty))
  assert(stripped.indices.length<draw(empty).indices.length)
  assert(stripped.data.every(Number.isFinite))
  // A large workplace can have more than 32 searchable shelves.
  const big={stockKeys:Array.from({length:44},(_,i)=>'bay/'+i)}
  const state=roomStock(big,{'bay/43':{}})
  assert.equal(state[43],2)
  assert.equal(state[11],0)
})

test('the Starling Photo counter loses its camera as soon as it is taken, even with other stock left',()=>{
  const {room}=example('art')
  room.company=4
  const key=room.id+'/shelf',cache={[key]:{camera:1,slides:1}}
  const full=roomStock(room,cache)
  delete cache[key].camera
  const remaining=roomStock(room,cache,full)
  assert.notEqual(full,remaining)
  const draw=states=>roomBatch(room,false,undefined,0,states).indices.length
  assert(draw(full)>draw(remaining))
  assert(draw(remaining)>draw(roomStock(room,{[key]:{}})))
})

test('decorated walls use clear piers for either winding and skip cupboards and stair landings',()=>{
  const {room}=example('cafe')
  room.walls.length=1
  const wall=room.walls[0]
  room.fittings=[]
  const {holes}=wall,spots=pictureSpots(room)
  assert(spots.length>=2)
  for(const spot of spots){
    const offset=dot(sub(spot.p,wall.a),wall.u)
    for(const h of holes)assert(Math.abs(offset-h.x)>=(h.w+spot.w)*.5+.22)
  }
  const blocked=spots[0]
  room.fittings.push({p:blocked.p,u:blocked.u,w:1.4,d:.66,h:2.1})
  assert(!pictureSpots(room).some(s=>s.p[0]===blocked.p[0]))
  assert.equal(furnishingHeight(room,blocked.p,blocked.u,.563,.126),2.1)
  room.fittings[0].h=1.12
  room.fittings[0].type='desk'
  assert(furnishingHeight(room,blocked.p,blocked.u,.563,.126)>1.358,'curtains stop above desk monitor')
  assert.equal(furnishingHeight(room,[0,6],blocked.u,.563,.126),0)
  room.fittings=[]
  room.stairs={p:[-6,-7.1],u:[1,0],v:[0,1],length:12,half:1.4}
  assert.equal(pictureSpots(room).length,0)
  room.stairs=null
  wall.a=[6,-8];wall.u=[-1,0]
  wall.holes=holes.map(h=>({...h,x:wall.len-h.x})).reverse()
  const m=new Batch()
  hangPictures(m,room,interiorStyle(room))
  assert(m.n>0)
  for(let i=0;i<m.n*STRIDE;i+=STRIDE){
    const [x,y,z]=m.data.subarray(i,i+3)
    assert(z>-7.92&&z< -7.82&&y>room.y+.818&&y<room.y+2.55)
    for(const h of holes)assert(Math.abs(x+6-h.x)>h.w*.5+.204)
  }
  assert(pictureSpots(room).every(s=>s.u[0]===1))
})

test('regional joinery changes the built window section without moving openings or interaction targets',()=>{
  const {room}=example('house')
  const signatures=new Set()
  for(const architecture of ['brick','stone','timber','glass','panel','lantern','gallery','tile','court','veranda']){
    const r={...room,architecture},saved=structuredClone(r)
    const {data,indices}=roomBatch(r)
    assert.deepEqual(r,saved)
    assert(data.every(Number.isFinite))
    assert(indices.every(i=>i<data.length/STRIDE))
    // Discard colours and texture IDs. The mullions, rails and cornice
    // must still differ for every architecture in the identical opening.
    const section=[]
    for(let i=0;i<data.length;i+=STRIDE)if(data[i+2]<-7.82)
      section.push(...data.subarray(i,i+3))
    signatures.add(section.join(','))
  }
  assert.equal(signatures.size,10)
})

test('the narrow table fallback supports each household scene and its remaining props after pickup',()=>{
  const f={type:'table',w:1.78,d:.76,p:[0,0],u:[1,0]}
  for(const scene of stories)for(const empty of [true,false])for(let salt=0;salt<6;salt++){
    const m=new Batch()
    dressFurniture(m,{type:'home',y:0,salt,fittings:[f]},{scene,ink:0x873b25,spot:0x548888},empty)
    const {data}=m.bake()
    for(let i=0;i<data.length;i+=STRIDE)
      assert(Math.abs(data[i])<=f.w/2&&Math.abs(data[i+2])<=f.d/2,scene)
  }
})

test('seeded tabletop scenes stay on the supporting surface including rotated narrow benches',()=>{
  const room={y:31,id:'crossing',salt:0}
  const scenes=[...stories,...businesses.map(business=>placeKind({business}))]
  const variants=new Set()
  for(const scene of scenes){
    for(let i=0;i<12;i++){
      const u=dir(.311+i*.509)
      const f={type:'bench',w:2.46,d:.74,p:[2184734.896,-9874571.13],u}
      room.salt=i;room.fittings=[f]
      const m=new Batch(f.p)
      dressFurniture(m,room,{scene,ink:0x873b25,spot:0x548888})
      const {indices,data}=m.bake()
      const empty=new Batch(f.p)
      dressFurniture(empty,room,{scene,ink:0x873b25,spot:0x548888},true)
      assert(empty.indices.length<indices.length&&empty.indices.length>0,scene+' loses only the main pickup')
      assert(data.every(Number.isFinite)&&indices.length>0&&indices.length/3<640,scene)
      assert(indices.every(i=>i<m.n))
      for(let j=0;j<data.length;j+=STRIDE){
        const q=[data[j],data[j+2]]
        assert(Math.abs(dot(q,u))<=f.w/2&&Math.abs(dot(q,normal(u)))<=f.d/2,scene+' overhang')
        assert(data[j+1]>=room.y+.8049&&data[j+1]<room.y+1.41,scene+' height')
      }
      if(!i)variants.add(indices.length)
    }
  }
  assert(variants.size>=12)
})

test('shelves have visible low-cost stock within their footprint, with no products on the cornice',()=>{
  for(const scene of ['letters','medical','clothes','office','garden','hardware','meal']){
    for(const type of ['shelf','rack','industrial','bookcase']){
      const [w,h,d]=furniture[type]||({shelf:[1.62,1.92,.47],rack:[2.08,1.86,.67]})[type]
      const f={type,model:furniture[type]?type:null,w,d,h,p:[0,0],u:[1,0]}
      const m=new Batch()
      shelves(m,f,0,{scene,ink:0x346452,spot:0xb84e2f},random(4213),0x654322)
      assert(m.indices.length>0&&m.indices.length/3<1850,scene+' '+type)
      for(let j=0;j<m.n*STRIDE;j+=STRIDE){
        assert(Math.abs(m.data[j])<=w/2+.001)
        assert(Math.abs(m.data[j+2])<=d/2+.005)
        assert(m.data[j+1]<=h+.001&&m.data[j+1]>=0)
        assert(m.data[j+8]!==T.paper)
      }
    }
  }
})

test('the measured GLB support heights match broad upward faces, including the low till platform',async()=>{
  const root=(await new NodeIO().read('assets/scenery.glb')).getRoot()
  for(const [key,heights] of Object.entries(surfaces)){
    const primitive=root.listMeshes().find(m=>m.getName()===key).listPrimitives()[0]
    const positions=primitive.getAttribute('POSITION'),indices=primitive.getIndices().getArray()
    for(const y of [heights].flat()){
      let area=0
      for(let j=0;j<indices.length;j+=3){
        const tri=[0,1,2].map(i=>positions.getElement(indices[j+i],[]))
        if(!tri.every(p=>Math.abs(p[1]+.013-y)<.012))continue
        const [a,b,c]=tri
        area+=Math.max(0,(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]))*.5
      }
      assert(area>.027,key+' does not support props at '+y)
    }
  }
})

test('household fridge details vary, clear the handles and stay on their own door after a revisit',()=>{
  function make(salt,index,h,d){
    const f={type:'fridge',p:[0,0],u:[1,0],w:.66,h,d}
    const room={type:'home',salt,y:0,fittings:[...Array(index).fill({type:'chair'}),f]}
    const m=new Batch()
    dressFurniture(m,room,{scene:'meal',ink:0x873b25,spot:0x548888})
    const {data,indices}=m.bake()
    for(let i=0;i<data.length;i+=STRIDE){
      const [x,y,z]=data.subarray(i,i+3)
      assert(x>-.23&&x<f.w/2-.02,'clear the left handle and right edge')
      assert(y>0&&y<h-.027&&(y<h*.695-.016||y>h*.695+.044),'clear the freezer joint')
      assert(z>d/2+.024&&z<d/2+.055,'attach to the actual face')
    }
    return {data,indices}
  }
  const variants=new Set()
  for(let salt=0;salt<80;salt++){
    const first=make(salt,0,1.36,.63)
    assert.deepEqual(first,make(salt,0,1.36,.63))
    variants.add(first.indices.length)
  }
  assert(variants.has(0)&&variants.size>=6)
  // Viale del Parco 182 (third floor) and 181 (ground floor).
  assert.notDeepEqual(make(130923050,5,1.889,.711).indices,make(250593635,12,1.843,.711).indices)
})
