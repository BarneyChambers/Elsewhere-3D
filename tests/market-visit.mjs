import assert from 'node:assert/strict'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,centerBox,dist,heading,sub,tile} from '../src/geo.js'
import {walkingGrid} from '../src/floor-space.js'
import {localCounter} from '../src/trade.js'

const same=assert.deepEqual

// Use the already established public household-market selection. The
// entities come from the current world's house and real shop shelf.
export function enter(world,pair,saved,mode=saved?.mode??'survival'){
  const {seed,home,generatorId}=world
  const planKey=JSON.stringify([generatorId,seed,'world',1])
  const rows=world.query(centerBox(home.p,192),19)
  const byId=new Map(rows.map(f=>[f.id,f]))
  const door=f=>byId.get(f.id+'/door')
  const open=f=>f&&!['no','private'].includes(f.tags.access)
  const sites=rows.filter(f=>f.kind==='area'&&f.tags.building&&open(f)&&open(door(f))&&door(f).tags.entrance==='main')
    .sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
  const shops=sites.filter(f=>f.tags.building==='retail')
  const store=shops.find(f=>door(f).p[0].every((v,i)=>Math.abs(v-home.p[i])<55))||shops[0]
  const house=sites.find(f=>['house','apartments','detached','semidetached_house'].includes(f.tags.building))
  assert.ok(house&&store)
  const data=new Land(world).generate(...home.p.map(tile),0)
  const counter=data.containers.find(f=>f.counter&&f.id===store.id+'/shelf')
  const room=data.rooms.find(r=>r.id===store.id),entry=data.doors.find(d=>d.id===store.id)
  assert.ok(counter&&room?.counter&&entry)
  function binding(role,id,site){
    const [x,z]=door(site).p[0]
    return {role,id,siteId:door(site).id,level:0,slot:0,at:[x,world.groundAt(x,z),z],source:site.id}
  }
  const bindings=[binding('buyer',JSON.stringify(['resident',house.id]),house),binding('counter',counter.id,store)]
  const plan={key:planKey,seed,version:1,bindings}
  const [buyer,seller]=bindings.map(({role,id,siteId,source,at})=>{
    const input={schema:1,planKey,role,entity:id,level:0,slot:0,source}
    const hit=resolveRole({planKey},input,{plan,pair,lookup})
    assert.ok(hit.ok,hit.reason)
    same([hit.receipt.entity,hit.receipt.siteId,hit.receipt.at],[id,siteId,at])
    return hit.receipt
  })
  const start=add(room.door,entry.out,-.87)
  const grid=walkingGrid(room,start)
  assert.ok(grid.walk(room.fittings))
  const stand=grid.approach(room.fittings.find(f=>f.counter))
  assert.ok(stand)
  const g=new Game({seed,p:add(room.door,entry.out,1.15),centre:home.p,town:home.name,yaw:0},{testKit:false,mode,nonce:0,saved})
  g.integrate(data)
  g.readyAtSpawn(Boolean(saved))
  if(!saved){
    g.bag={coins:40}
    g.equip={}
    g.reindex()
  }
  return {g,counter,buyer,seller,stand,start,room,entry,planKey}
}

export function approach({g,room,counter,entry,start,stand}){
  const from=g.p.slice(),prior=g.stats.distance
  const outside=localCounter(g)
  assert.equal(outside,null)
  assert.equal(g.space.room(g.p,g.y)?.id===room.id,false)
  const controls={a:false,s:false,d:false,slow:true,run:false,jump:false}
  function tick(w){
    g.time+=1/30
    g.walk({...controls,w},1/30)
  }
  function follow(p){
    for(let n=0;n<180&&dist(g.p,p)>.1;n++){
      g.camYaw=heading(sub(p,g.p))
      tick(true)
    }
    for(let n=0;n<11;n++)tick(false)
    g.updateContext()
    assert.ok(dist(g.p,p)<.2,JSON.stringify({here:g.p,goal:p,room:g.room?.id,open:g.space.open.has(entry.id)}))
  }
  follow(add(room.door,entry.out,1.15))
  g.camYaw=heading(sub(entry.p,g.p))
  g.updateContext()
  same([g.prompt?.action,g.prompt?.item?.id],['door',entry.id])
  g.interact()
  for(let n=0;n<56;n++)tick(false)
  const opened=g.space.open.has(entry.id)
  assert.ok(opened)
  follow(start)
  follow(stand)
  assert.equal(g.room?.id,room.id)
  assert.equal(localCounter(g)?.id,counter.id)
  assert.ok(!g.space.solid(g.p,g.y,.33))
  assert.ok(g.stats.distance>prior)
  return {from,outside,door:entry.p,opened,to:g.p.slice(),inside:localCounter(g).id,distance:g.stats.distance-prior}
}
