import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Mesh,MeshBasicMaterial,BoxGeometry,Vector3} from 'three'
import {world,flat,aimAt} from './fixture.mjs'
import {campRequest,confirmCamp,matchesCamp,planCamp,refreshCamp} from '../src/camp-plan.js'
import {CampPreview} from '../src/camp-preview.js'
import {action} from '../src/server-actions.js'

function site(t=flat()){
  const g=world({mode:'explore',testKit:false},t)
  g.readyAtSpawn()
  g.p=[0,0];g.y=0;g.equip={};g.camYaw=0
  g.bag={wall:1,board:1,collector:1,stash:1}
  return g
}
function preview(g,type='wall',turn=0){
  g.placement={type,turn}
  refreshCamp(g)
  return g.placement.plan
}

test('rotating or cancelling a camp footprint is free and only a single confirmation spends an item',()=>{
  const g=site()
  const initial=structuredClone(g.snapshot()),serial=g.serial
  for(let turn=0;turn<24;turn++){
    const plan=preview(g,'wall',turn)
    assert.equal(plan.reason,'')
    assert.ok(Math.abs(plan.u[0]-Math.cos(turn*Math.PI/12))<1e-10)
    assert.ok(Math.abs(plan.u[1]-Math.sin(turn*Math.PI/12))<1e-10)
    assert.deepEqual(g.snapshot(),initial)
  }
  delete g.placement
  assert.deepEqual(g.snapshot(),initial)
  const plan=preview(g,'wall',6)
  assert.ok(confirmCamp(g))
  assert.equal(g.placement,undefined)
  assert.equal(g.bag.wall,undefined)
  assert.equal(g.serial,serial+1)
  assert.equal(confirmCamp(g),false)
  assert.equal(g.structures.length,1)
  for(const k of ['p','u','w','d','h','y'])assert.deepEqual(g.structures[0][k],plan[k])
  assert.match(preview(g,'stash').reason,/space/)
})

test('a thin wall at one corner, uneven ground, water and a missing sector stop the whole footprint',()=>{
  const g=site(flat(0,0,[{a:[.8,-2.8],b:[.8,-1.6],y:0,h:2,r:.04}]))
  assert.match(preview(g).reason,/footprint/)
  assert.equal(confirmCamp(g),false)
  assert.equal(preview(g,'wall',6).reason,'')
  const clear=site(),serial=clear.serial
  clear.space.ground=([x])=>x*.36
  assert.match(preview(clear).reason,/level/)
  clear.space.ground=()=>0
  clear.space.water=([x])=>x>1
  assert.match(preview(clear).reason,/dry/)
  clear.space.get=()=>null
  assert.match(preview(clear).reason,/load/)
  assert.equal(confirmCamp(clear),false)
  assert.equal(clear.bag.wall,1)
  assert.equal(clear.serial,serial)
})

test('open and closed doors stay accessible, and a changed door invalidates a pending board',()=>{
  const t=flat(),id='entry'
  t.doors.push({id,p:[0,-2.11],u:[1,0],out:[0,1],w:1.51,y:0,name:'Hall'})
  const g=site(t)
  aimAt(g,[0,-2.11],1)
  assert.match(preview(g).reason,/doorway/)
  assert.equal(preview(g,'board').door,id)
  g.space.open.add(id)
  assert.equal(confirmCamp(g),false)
  assert.equal(g.bag.board,1)
  assert.match(preview(g).reason,/doorway/)
  assert.match(preview(g,'board').reason,/closed/)
  g.space.open.clear()
  const plan=preview(g,'board')
  assert.ok(confirmCamp(g))
  assert.equal(g.structures[0].door,plan.door)
  assert.ok(g.space.blocked.has(id))
  g.bag.board=1
  assert.match(preview(g,'board').reason,/sealed/)
})

test('moving after a preview refuses the old request and the host independently checks type, position, height and orientation',()=>{
  const g=site(),plan=preview(g),request=campRequest(plan)
  assert.ok(matchesCamp(plan,request))
  g.p=[.6,0]
  assert.equal(confirmCamp(g),false)
  assert.equal(action(g,request),false)
  assert.equal(g.placement.plan.p[0],.6)
  g.p=[0,0]
  for(const change of [{turn:-1},{turn:24},{turn:.5},{turn:1},{height:1},{height:NaN},{axis:[0,1]},
    {point:[Infinity,2]},{point:[0]},{point:null},{target:'entry'},{k:'water'}]){
    assert.equal(action(g,{...request,...change}),false,JSON.stringify(change))
    assert.equal(g.bag.wall,1)
    assert.equal(g.structures.length,0)
  }
  const sent=[]
  const online={dedicated:true,command:m=>{sent.push(m);return sent.length===2}}
  refreshCamp(g)
  assert.equal(confirmCamp(g,online),false)
  assert.ok(g.placement)
  assert.equal(confirmCamp(g,online),true)
  assert.equal(g.placement,undefined)
  assert.deepEqual(sent,[request,request])
  assert.equal(g.bag.wall,1)
  assert.ok(action(g,sent.at(-1)))
  assert.equal(action(g,sent.at(-1)),false)
  assert.equal(g.bag.wall,undefined)
  assert.equal(g.structures.length,1)
})

test('one reusable preview renders exact world dimensions, then hides and releases all resources',()=>{
  const scene=new Scene(),ghost=new CampPreview(scene),g=site()
  const plan=preview(g,'wall',6)
  const view={pos:([x,z],y,target)=>target.set(x-100,y,z+50)}
  assert.equal(ghost.root.visible,false)
  ghost.show(view,plan)
  assert.equal(ghost.root.visible,true)
  assert.equal(ghost.root.castShadow,false)
  assert.deepEqual(ghost.root.scale.toArray(),[plan.w,plan.h,plan.d])
  assert.deepEqual(ghost.root.position.toArray(),[-100,plan.h/2+.012,50-2.11])
  assert.ok(Math.abs(ghost.root.rotation.y+Math.PI/2)<1e-10)
  const good=ghost.outline.color.getHex()
  ghost.show(view,{...plan,reason:'Blocked'})
  assert.notEqual(ghost.outline.color.getHex(),good)
  ghost.hide()
  assert.equal(ghost.root.visible,false)
  let count=0
  for(const res of [ghost.root.geometry,ghost.edges.geometry,ghost.front.geometry,ghost.outline,ghost.fill])
    res.addEventListener('dispose',()=>count++)
  ghost.dispose()
  assert.equal(count,5)
  assert.equal(scene.children.length,0)
})

test('the placement sample keeps world scale, reuses the mesh and leaves world materials and effects alone',()=>{
  const scene=new Scene(),g=site(),material=new MeshBasicMaterial()
  let made=0,freed=0,deleted=0
  material.addEventListener('dispose',()=>deleted++)
  const ghost=new CampPreview(scene,({w,h,d})=>{
    const sample=new Mesh(new BoxGeometry(w,h,d),material)
    sample.layers.enable(1)
    sample.layers.enable(2)
    sample.geometry.addEventListener('dispose',()=>freed++)
    sample.add(new Mesh(sample.geometry,material))
    made++
    return sample
  })
  const view={pos:([x,z],y,target)=>target.set(x,y,z)}
  for(const type of ['markerLamp','workLight','lightMast','lantern','wall','fire']){
    g.bag[type]=1
    for(const turn of [0,1,4,8]){
      const plan=preview(g,type,turn)
      ghost.show(view,plan)
      const body=ghost.sample
      assert.equal(body.layers.mask,1)
      assert.equal(body.children.length,0)
      assert(body.getWorldScale(new Vector3()).distanceTo(new Vector3(1,1,1))<1e-6)
      assert(Math.abs(body.getWorldPosition(new Vector3()).y-plan.y-.012)<1e-6)
    }
    ghost.hide()
    assert.equal(made,freed+1)
  }
  ghost.dispose()
  assert.equal(made,6)
  assert.equal(freed,6)
  assert.equal(deleted,0)
  assert.equal(scene.children.length,0)
  material.dispose()
})
