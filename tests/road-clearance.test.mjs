import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector2,Vector3,Vector4} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {Game} from '../src/game.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'
import {View} from '../src/renderer.js'
import {infected} from '../src/horde.js'
import {boatPlan} from '../src/boats/plan.js'
import {boatClearance,boatWater} from '../src/boat-water.js'
import {add,along,centerBox,heading,length,lerp,normal,sub,tile,unit} from '../src/geo.js'
import {flat} from './fixture.mjs'

const close=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<=tol,a+' ≠ '+b)
function site(seed,p){
  const w=new World(seed),land=new Land(w)
  const g=new Game({seed,p,centre:p,town:'Road',yaw:0},{mode:'explore',nonce:37,testKit:false})
  const load=q=>{
    if(!g.space.get(q))g.integrate(land.generate(...q.map(tile),0,'explore'))
    return g.space.get(q)
  }
  return {w,g,load,space:g.space}
}

function camera(g,p,y,u,pitch=.97){
  const v={id:'drive/test',p,y,u,yaw:heading(u),pitch:0,model:0,hp:100,fuel:90,v:15}
  g.p=p;g.y=y;g.camYaw=v.yaw;g.pitch=pitch
  g.driving=v.id;g.vehicles[v.id]=v
  const uniforms={}
  for(const id of ['lampOrigin','lampAxis','beamDirection'])uniforms[id]={value:new Vector3()}
  for(const id of ['beams','rearLamps'])uniforms[id]={value:new Vector4()}
  uniforms.lightOn={value:0}
  const view=Object.assign(Object.create(View.prototype),{
    origin:p,cam:new PerspectiveCamera(65,1.6,.04,1200),settings:{motion:false,fov:65},
    player:{root:{}},uniforms,screen:{focus:{value:0},portraitLens:{value:new Vector2()}},
    particles:{},openLeaves:[],camDistance:10,pressure:0
  })
  view.camera(g,1/60)
  delete g.vehicles[v.id];g.driving=null
  return g.aim
}

test('a sloping road has an underside, a top and open space on either side',()=>{
  const d=flat(),space=new Space()
  const p=[[0,-24],[0,24]],heights=[4.8,7.2]
  d.surfaces=[{p,r:1.95,box:[-1.95,-24,1.95,24],stacked:true,kind:'viaduct',structure:{path:p,heights}}]
  space.add(d)
  const q=[0,0]
  close(space.ceiling(q,0),5.55)
  close(space.cast(q,1.7,q,9.7,0),(5.55-1.7)/8)
  close(space.cast(q,9.7,q,1.7,0),(9.7-6.035)/8)
  close(space.cast([-6,0],5.9,[6,0],5.9,0),(6-1.995)/12)
  close(space.cast(q,2,[0,10],10,0),(5.55-2)/7.5)
  assert.equal(space.ceiling(q,6),Infinity)
  assert.equal(space.cast([-6,0],1,[6,0],1,.14),1)
  assert.equal(space.cast(q,6.9,[0,10],7.4,.2),1)
  assert.equal(space.solid(q,4,.32,1.8),true)
  assert.equal(space.solid(q,6,.32,1.8),false)
  space.remove(d.key)
  assert.equal(space.cast(q,1.7,q,9.7,0),1)
  assert.equal(space.ceiling(q,0),Infinity)
})

test('only a loaded sector owns clearance over the local portion of a long deck',()=>{
  const d=flat(),next=flat(1,0),space=new Space()
  const p=[[-26,0],[116,0]],heights=[2,2]
  d.surfaces=next.surfaces=[{p,r:1.95,stacked:true,kind:'viaduct',structure:{path:p,heights}}]
  space.add(d)
  const e=[64.5,0]
  assert.equal(space.cast(e,1,e,3,0),1)
  assert.equal(space.ceiling(e,0),Infinity)
  space.add(next)
  close(space.cast(e,1,e,3,0),.275)
  close(space.ceiling(e,0),1.55)
  const start=[70,3],delta=[0,-6]
  const blocked=space.move(start,delta,0,.32,1.68)
  assert.ok(blocked[1]>=1.995+.32&&blocked[1]<2.51)
  close(space.move(start,delta,0,.32,1.18)[1],-3)
  // A restored character who was crouching must be able to back out.
  close(space.move(e,[0,3],0,.32,1.68)[1],3)
  space.remove(next.key)
  assert.equal(space.cast(e,1,e,3,0),1)
  assert.equal(space.ceiling(e,0),Infinity)
  close(space.ceiling([62,0],0),1.55)
})

test('the U1 deck separates a chase camera and infected sight from the lower lanes',()=>{
  const {w,g,space,load}=site('Halcyon',[0,0])
  const deck=w.cityLevels().find(f=>f.transit.kind==='viaduct'),u=deck.transit.u
  const p=along(deck.p,length(deck.p)/2)
  load(p);load(add(p,u,-9));load(add(p,u,9))
  const top=structureAt(deck.structure,p),bottom=space.height(p)
  const cam=camera(g,p,bottom,u)
  assert.ok(top-bottom>4.5)
  assert.ok(cam.y<structureAt(deck.structure,cam.p)-.63)
  close(space.ceiling(p,bottom),top-.45)
  const actor=infected('under',add(p,u,1),g.seedInt,true)
  g.y=top
  g.horde.sense(actor,1,g,bottom)
  assert.equal(actor.see,false)
  g.y=bottom
  g.horde.sense(actor,1,g,bottom)
  assert.equal(actor.see,true)
  const above=camera(g,p,top,u)
  assert.ok(above.y>top+4)
})

test('N-297 follows the vault and the sloping underside of a viaduct',()=>{
  const survey=[-498936,198625]
  const {w,g,space,load}=site('Survey-76b9edeb',survey)
  const fs=w.query(centerBox(survey,540),17,{roadsOnly:true}).filter(f=>f.tags.ref==='N-297')
  const tunnel=fs.find(f=>f.tags.tunnel&&f.pass.exit),bridge=fs.find(f=>f.tags.bridge&&f.pass.entrance)
  const a=tunnel.p.at(-5),b=tunnel.p.at(-4),u=unit(sub(b,a)),p=lerp(a,b,.5),y=structureAt(tunnel.structure,p)
  load(p);load(add(p,u,-9));load(add(p,u,9))
  const cam=camera(g,p,y,u)
  const ceiling=space.ceiling(p,y)
  close(ceiling,y+6.26)
  assert.ok(space.ceiling(add(p,normal(u),2.8),y)<ceiling-.3)
  assert.ok(cam.y>y+1.6&&cam.y<ceiling)
  assert.ok(space.cast(p,y+1.4,p,y+10,.21)<.6)
  assert.equal(space.cast(add(p,u,2),y+1.4,add(p,u,-2),y+1.4,.21),1)
  const q=along(bridge.p,86)
  load(q)
  const top=structureAt(bridge.structure,q),ground=space.height(q)
  assert.ok(top-ground>3)
  close(space.ceiling(q,ground),top-.98)
  assert.ok(space.cast(q,ground+1.6,q,top+1,.06)<.99)
})

test('the Northwick Road span blocks vertical sight and keeps the water route beneath open',t=>{
  const p=[-1163.96,-852.8],{space,load}=site('Halcyon',p)
  const d=load(p),s=d.crossings.find(f=>f.id==='p0/-1/0~p0/0/0:188/bridge/933210')
  const deck=space.height(p),water=boatWater(space,p).level
  close(space.ceiling(p,water),deck-s.slab)
  const side=normal(unit(sub(s.p[1],s.p[0])))
  const a=add(p,side,-4),b=add(p,side,4)
  load(a);load(b)
  assert.equal(space.cast(a,water+.86,b,water+.86,.23),1)
  assert.ok(space.cast(p,water+.86,p,deck+1,.23)<.9)
  assert.equal(space.cast(p,deck+.4,p,deck+8,.23),1)
  const boat=boatPlan({key:'skiff',stamp:0,scheme:0})
  const low=boatClearance(space,p,heading(side),boat)
  t.diagnostic(JSON.stringify({deck,water,slab:s.slab,low}))
  assert.equal(low.ok,true)
  assert.equal(boatClearance(space,p,heading(side),{...boat,height:deck-water}).reason,'bridge')
})
