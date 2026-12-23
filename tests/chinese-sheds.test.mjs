import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,dir,dist,dot,normal,rect,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {buildVenue,rectangle,venueSkyline} from '../src/venues/structure.js'
import {chineseSheds} from '../src/chinese-sheds.js'
import {gardenShed,blockShed} from '../src/local-sheds.js'
import {districtLeaf} from '../src/neighbourhood-doors.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const origin=[-1832233.877,13933505.076],u=dir(.43832),v=normal(u),y=458.3184
const make=(Type=Batch)=>({base:new Type(origin),near:new Type(origin),h:()=>y-.251,seed:3})
const store={id:'p1/683/-149/b1ilecoa/shed',tags:{building:'shed'},p:rect(origin,u,7,4)}
function points(m){
  const {data,indices}=m.bake(),vertices=[]
  assert.ok(data.every(Number.isFinite))
  for(let i=0;i<data.length;i+=STRIDE){
    const p=[data[i],data[i+2]]
    vertices.push({x:dot(p,u),z:dot(p,v),h:data[i+1]-y,t:data[i+8]})
  }
  return Array.from(indices,i=>vertices[i])
}

test('closed tool houses fit their search and collision volume, with locks on the approach side',()=>{
  const roof=new Set()
  for(const district of ['quay','lilong','gardens','workUnits']){
    const g={id:'lot0-1',f:{tags:{'elsewhere:district':'zh/'+district+'/row'}}}
    const tile=make(),layout=make(BatchLayout)
    for(const t of [tile,layout])assert.equal(gardenShed(t,g,origin,u,y),true)
    for(const key of ['base','near']){
      assert.equal(tile[key].n,layout[key].n)
      assert.equal(tile[key].indices.length,layout[key].indices.length)
      for(const {x,z,h,t} of points(tile[key])){
        assert.ok(Math.abs(x)<=1.315&&Math.abs(z)<=1.21)
        assert.ok(h>=.00194&&h<=2.83)
        if(t===T.greyTile||t===T.seam)roof.add(t)
      }
    }
    const lock=points(tile.near).filter(p=>p.t===T.brass)
    assert.ok(lock.length&&lock.every(p=>p.z< -1.15&&Math.abs(p.x)<.12&&p.h<1.1))
  }
  assert.deepEqual(roof,new Set([T.greyTile,T.seam]))
  assert.equal(gardenShed(make(),{f:{tags:{}}},origin,u,y),false)
})

function hall(chinese){
  const plan={rise:0}
  const site=chineseSheds.block({s:17},store,plan,rectangle(store),{chinese})
  assert.equal(plan.rise,0)
  assert.equal(plan.finish.skin,T.concrete)
  return site
}

test('flat-deck coping and stepped end walls have the same silhouette across the skyline transition',()=>{
  const heights=new Set()
  for(const kind of ['avenue','wharf','lane']){
    const tile=make(),site=hall(kind)
    const room={roofObstacles:[[origin,u,1.175,.85]]}
    buildVenue(tile,site,y,()=>assert.fail('reserved another roof obstruction'),room)
    assert.equal(room.roofObstacles.length,1)
    assert.equal(room.roof,undefined)
    const far=[],indices=[]
    venueSkyline(site,y,origin,(x,h,z)=>far.push({x:dot([x,z],u),h:h-y,z:dot([x,z],v)})-1,indices)
    assert.ok(indices.length&&indices.every(i=>far[i]))
    const rows=points(tile.base)
    assert.ok(rows.every(p=>Math.abs(p.x)>3.351||Math.abs(p.z)>1.92))
    // At this elevation a float32 height has a 30.5 µm step. Compare
    // positions directly, including exact half-millimetre stations.
    const matches=(a,b)=>a.every(p=>b.some(q=>Math.hypot(p.x-q.x,p.z-q.z,p.h-q.h)<.00002))
    assert.ok(matches(rows,far)&&matches(far,rows))
    const high=Math.max(...rows.map(p=>p.h))
    assert.ok(high<=.53)
    heights.add(Math.round(high*100))
  }
  assert.equal(heights.size,3)
})

test('store vents, jambs and eyebrows leave the full door and breakable lights clear',()=>{
  for(const kind of ['avenue','wharf','lane'])for(const [len,front] of [[7,true],[4,false],[7,false]]){
    const tile=make(),site=hall(kind),door={w:1.42,tags:store.tags}
    const mid=len*.5,windows=front?[]:[{x:mid,base:y+.81,w:2.3,h:.94}]
    const w={front,len,y,top:y+3.42,u,q:basis(origin,u),dw:door.w,mid,windows}
    site.front(tile,store,site,w,'',door)
    if(front)assert.ok(['lacquer','ebony','chestnut'].includes(districtLeaf(door)))
    else assert.equal(door.shedLeaf,undefined)
    const span=front?.71:1.15
    for(const m of [tile.base,tile.near]){
      const pts=points(m)
      for(let i=0;i<pts.length;i+=3){
        const tri=pts.slice(i,i+3)
        assert.ok(tri.every(p=>p.x>=-.0001&&p.x<=len+.0001&&p.z>=-.0001&&p.z<.97))
        assert.ok(tri.every(p=>p.h>=2.1||p.z<.291),'a fitting crosses the walking line')
        assert.ok(tri.every(p=>p.x<=mid-span+.0001)||tri.every(p=>p.x>=mid+span-.0001)||
          tri.every(p=>p.h>=(front?2.37:1.75))||!front&&tri.every(p=>p.h<=.81),'masked an opening')
      }
    }
  }
})

test('the real tool room at Qingling and its backyard store retain independent doors and searches',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.07})
  const d=new Land(world).generate(83788,-18271,0,'explore'),space=new Space()
  const id=store.id,door=d.doors.find(row=>row.id===id),room=d.rooms.find(row=>row.id===id)
  assert.equal(districtLeaf(door),'chestnut')
  assert.equal(room.type,'tools')
  assert.equal(room.walls.flatMap(w=>w.holes).filter(o=>!o.door).length,3)
  const found=d.containers.find(c=>c.id==='p1/683/-149/b72o6xt~bbab/lot3-3/shed')
  const model=d.scenery.find(s=>s.key==='shed'&&s.baked)
  assert.equal(found.kind,'tools')
  assert.ok(dist(found.p,add(model.p,normal(dir(Math.PI-model.theta)),-2.42*.52))<.00001)
  space.add(d)
  const from=add(door.p,door.out,1.12),to=add(door.p,door.out,-.885)
  const mismatch=(a,b)=>dist(space.move(a,sub(b,a),door.y,.34),b)
  assert.ok(mismatch(from,to)>1)
  space.open.add(id)
  assert.ok(mismatch(from,to)<.001&&mismatch(to,from)<.001)
  const f={...store,p:room.p}
  assert.ok(blockShed(world,f,{rise:0}))
  assert.equal(blockShed(world,f,{rise:.7}),undefined)
  assert.equal(blockShed(world,{...f,propertyId:'farm'},{rise:0}),undefined)
  assert.equal(blockShed(world,f,{rise:0},{model:{}}),undefined)
})

test('the torn workroom notice is printed locally on either wall winding',()=>{
  for(const flip of [-1,1]){
    const tile=make(),rows=[]
    tile.label=(p,u,y,w,h,text,c,side)=>rows.push({text,side})
    hall('avenue').notice(tile,basis(origin,u),u,flip,2.18,y+.844)
    assert.deepEqual(rows,[{text:'疏散通知',side:flip},{text:'按信号撤离',side:flip}])
    const sheet=points(tile.near)
    assert.ok(sheet.length&&sheet.every(p=>p.t!==T.paper&&p.z>.09&&p.z<.109))
  }
})
