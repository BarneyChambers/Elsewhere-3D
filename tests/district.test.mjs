import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {companies,serviceTenant,tenant} from '../src/companies.js'
import {Game} from '../src/game.js'
import {clothingContext} from '../src/wardrobe/encounters.js'
import {T,Batch,STRIDE} from '../src/mesh.js'
import {mural} from '../src/frontage.js'
import {add,dist,centerBox,rect,segDist2,width} from '../src/geo.js'
import {addStock} from '../src/local-stock.js'
import {world} from './fixture.mjs'
import {display} from '../src/shop-display.js'

test('only unnamed units acquire tenants and adjacent lots vary without depending on query order',()=>{
  const frame={id:'unit/lot4-2',tags:{building:'commercial'}}
  const seen=new Set()
  for(let k=0;k<64;k++){
    const f={...frame,id:'unit/lot4-'+k}
    const shop=tenant(f,712)
    if(shop){
      seen.add(shop.index)
      assert.notEqual(tenant({...frame,id:'unit/lot4-'+(k+1)},712)?.index,shop.index)
    }
    for(const override of [{name:'Marble Works'},{shop:'books'},{tourism:'museum'},{building:'house'},{office:'lawyer'}]){
      assert.equal(tenant({...f,tags:{...frame.tags,...override}},712),undefined)
    }
    assert.equal(tenant(f,712,{tags:{shop:'books'}}),undefined)
    assert.equal(tenant(f,712),shop)
  }
  assert.equal(seen.size,8)
})

test('Wrenwall has staffed civic leases, stable across the street and streamed sector boundary',()=>{
  const seed='Hollow-18PWFT0',w=new World(seed),land=new Land(w)
  // Load the adjacent street first. Its police station is still off-screen.
  const west=land.generate(-29072,68540,0)
  const context=clothingContext(west,'visitor',[-3721156,8773106])
  assert.equal(context.nearby,'police')
  assert(context.proximity>.6&&context.proximity<.65)
  const d=land.generate(-29071,68540,0),p=d.origin.slice()
  const fs=w.query(centerBox(p,134),19)
  for(const [kind,name,address] of [['police','Police station','552 Prince Road'],
    ['fire_station','Fire station','22 Garden Street']]){
    const room=d.rooms.find(r=>!r.level&&r.business===kind)
    const parcel=fs.find(f=>f.id===room.id),entrance=fs.find(f=>f.id===room.id+'/door')
    const door=d.doors.find(r=>r.id===room.id)
    assert.equal(parcel.tags['addr:city'],'Wrenwall')
    assert.equal(parcel.tags.name,undefined)
    assert.equal(tenant(parcel,w.s),undefined)
    assert.equal(serviceTenant(parcel,w.s,companies[0]),undefined)
    assert.equal(serviceTenant({...parcel,tags:{...parcel.tags,amenity:'pharmacy'}},w.s),undefined)
    assert.deepEqual(room.p,parcel.p)
    assert(dist(door.p,entrance.p[0])<.1)
    assert.equal(door.name,name)
    assert.equal(door.tags.amenity,kind)
    assert(d.labels.some(l=>l.text===name)&&d.labels.some(l=>l.text===address))
    assert.equal(room.counter,false)
    for(const type of ['counter','desk','files','shelf'])assert(room.fittings.some(f=>f.type===type))
    assert.equal(clothingContext(d,room.id+'/front',room.door).environment,kind)
    if(kind==='police'){
      assert(!west.doors.some(a=>a.id===room.id))
      assert.deepEqual(west.nearbySites.find(v=>v.id===room.id).p[0],door.p)
    }
  }
  const g=new Game({seed,town:'Wrenwall',p,centre:p,yaw:0},{mode:'survival'})
  g.integrate(d)
  g.readyAtSpawn()
  for(const [preset,role] of [[31,'CIV-01'],[32,'CIV-02'],[36,'CIV-04'],[37,'MED-03']])
    assert(g.enemies.some(z=>(z.attire&1023)===preset&&z.outfit===role),role)
})

test('the eight ad panels have their own texels and read from the public side of either winding',()=>{
  for(const side of [-1,1])for(const shop of companies){
    const m=new Batch()
    mural(m,[0,0],[1,0],1,2,shop.index,side)
    assert.equal(m.n,4)
    for(let i=0;i<m.n*STRIDE;i+=STRIDE){
      assert.equal(m.data[i+8],T.illustration)
      assert.equal(Math.floor(m.data[i+6]*2),shop.index%2)
      assert.equal(Math.floor((1-m.data[i+7])*4),Math.floor(shop.index/2))
      assert.equal(Math.sign(m.data[i]),Math.sign((m.data[i+6]%0.5)-.25)*side)
    }
  }
})
test('every front display is grounded, bounded and leaves a clear approach to the door',()=>{
  for(const shop of companies){
    const tile={base:new Batch(),near:new Batch(),obstacle(p,u,w,d){
      assert.ok(dist(p,[0,0])-w/2>1.68)
      assert.ok(rect(p,u,w,d).every(a=>a[1]>.1))
      this.placed=true
    },h:()=>4,loot(){},prop(){},fixtures:[],shadows:[]}
    const wall={q:(x,z)=>[x,z],u:[1,0],mid:0,flip:1,len:13}
    const f={id:'test'}
    display(tile,f,wall,shop,()=>false)
    assert.ok(!tile.placed)
    display(tile,f,wall,shop,()=>true)
    assert.ok(tile.placed)
    for(const mesh of [tile.base,tile.near]){
      assert.ok(mesh.bake().data.every(Number.isFinite))
      assert.ok(mesh.n<4200)
    }
    for(let i=0;i<16;i++){
      const stock=addStock({id:'test'+i,fitting:'dispatch',company:shop.index},{},41)
      assert.ok(shop.stock.some(k=>stock[k]))
    }
  }
})
test('Kirkbridge Close retains the Elsewhere walls, entrance and address, with reachable company stock',()=>{
  const w=new World('Hollow-18PWFT0'),land=new Land(w)
  const d=land.generate(-29071,68540,0),g=world({mode:'explore',testKit:false},d)
  const fs=w.query(centerBox(d.origin,134),19)
  const room=d.rooms.find(f=>f.name==='35 Kirkbridge Close')
  assert.equal(companies[room.company].name,'Sunray Motors')
  const parcel=fs.find(f=>f.id===room.id)
  assert.deepEqual(room.p,parcel.p)
  assert.ok(dist(room.door,fs.find(f=>f.id===room.id+'/door').p[0])<.1)
  assert.equal(parcel.tags.name,undefined)
  assert.ok(d.labels.some(a=>a.text==='Sunray Motors'))
  assert.ok(d.labels.some(a=>a.text===room.name))
  const crates=d.containers.filter(c=>c.fitting==='dispatch')
  assert.ok(crates.length>=3)
  for(const c of crates){
    const room=d.rooms.find(r=>c.id===r.id+'/dispatch')
    assert.equal(room.company,c.company)
    assert.ok(g.peekLoot(c)&&companies[c.company].stock.some(k=>g.peekLoot(c)[k]))
    for(const road of fs.filter(f=>f.kind==='line'&&f.tags.highway&&!f.tags.tunnel&&!f.tags.bridge)){
      for(let i=1;i<road.p.length;i++)assert.ok(segDist2(c.p,road.p[i-1],road.p[i])>(width(road.tags)*.5+.32)**2)
    }
    // No visual shutter should leave a glass cut in the wall behind it.
    const wall=room.walls.find(w=>segDist2(c.p,w.a,add(w.a,w.u,w.len))<1.01)
    assert.ok(wall)
    for(const gap of wall.holes)assert.ok(dist(c.p,add(wall.a,wall.u,gap.x))>gap.w*.5+.45)
  }
})

