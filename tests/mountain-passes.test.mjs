import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {Game} from '../src/game.js'
import {roadContact,roadSamples} from '../src/road-grip.js'
import {suspension,vehicleFit} from '../src/vehicle-surface.js'
import {tunnelRoof,portalIndices} from '../src/mountain-pass.js'
import {STRIDE,T} from '../src/mesh.js'
import {tile,centerBox,contains,dist,sub,unit,normal,add,along,lerp,GRID,width,nearest,segDist2} from '../src/geo.js'

const seed='Survey-76b9edeb',survey=[-498936,198625]

function crossing(){
  const w=new World(seed),land=new Land(w),space=new Space()
  const fs=w.query(centerBox(survey,540),17,{roadsOnly:true}).filter(f=>f.tags.ref==='N-297')
  const tunnel=fs.find(f=>f.tags.tunnel&&f.pass.exit)
  const bridge=fs.find(f=>f.tags.bridge&&f.pass.entrance)
  const middle=fs.find(f=>dist(f.p[0],tunnel.p.at(-1))<.001)
  const load=p=>{
    if(!space.get(p))space.add(land.generate(...p.map(tile),0,'explore'))
    return space.get(p)
  }
  return {w,space,load,tunnel,middle,bridge}
}

test('N-297 tyres and walkers follow the surveyed grade through a portal and onto the viaduct',()=>{
  const {space,load,tunnel,middle,bridge}=crossing()
  let prev
  for(const f of [tunnel,middle,bridge]){
    const knots=f===tunnel?f.p.slice(-9):f===bridge?f.p.slice(0,9):f.p
    for(let i=1;i<knots.length;i++){
      const a=knots[i-1],b=knots[i],u=unit(sub(b,a)),n=normal(u)
      const steps=Math.ceil(dist(a,b)*1.4)
      for(let k=0;k<=steps;k++){
        const p=lerp(a,b,k/steps),y=structureAt(f.structure,p)
        load(p)
        const road=space.height(p,prev?.y??y)
        assert.ok(Math.abs(road-y)<.03,`${f.id} at ${p} expected ${y}, got ${road}`)
        assert.ok(Math.abs(space.ground(p,y)-y)<.03)
        assert.ok(!space.water(p,y))
        assert.ok(!space.solid(p,y,.9,2.35))
        for(const side of [-1.3,1.3]){
          const q=add(p,n,side)
          load(q)
          assert.equal(roadContact(space,q,false,false,y).name,'asphalt')
          assert.ok(Math.abs(space.height(q,y)-y)<.12)
          assert.ok(!space.solid(q,y,.94,2.05))
        }
        if(prev)assert.ok(Math.abs(road-prev.y)<.0951*dist(prev.p,p)+.001)
        const car={p,u,y,model:0}
        suspension(space,car,vehicleFit[0])
        assert.ok(Math.abs(car.pitch)<.112&&Math.abs(car.bank)<.06)
        prev={p,y:road}
      }
    }
  }
})

test('tyres cross from snow into dry tunnel grip without drying the viaduct or the hillside above',()=>{
  const {load,space,tunnel,bridge}=crossing()
  function wheels(f,p,u){
    const y=structureAt(f.structure,p)
    for(const s of [-2,0,2])load(add(p,u,s))
    const car={p,u,y,model:9}
    return roadSamples({space,packSnow:1,wet:1},car,vehicleFit[9])
  }
  const a=tunnel.p.at(-1),u=unit(sub(tunnel.p.at(-2),a))
  const p=add(a,u,11),y=structureAt(tunnel.structure,p)
  const inside=wheels(tunnel,p,u)
  assert(inside.patch.every(s=>s.name==='asphalt'))
  assert.equal(inside.friction,1)
  assert.equal(roadContact(space,p,true,true,space.height(p)).name,'snow')
  assert(space.height(p)>y+3)
  const outside=wheels(bridge,along(bridge.p,45),unit(sub(bridge.p[1],bridge.p[0])))
  assert(outside.patch.every(s=>s.name==='snow'))
  assert(outside.grip<inside.grip)
  const entering=wheels(tunnel,add(a,u,-4.55),u)
  assert(entering.frontGrip>entering.rearGrip)
})

test('the road mesh, safety barriers and cut through the hillside match the physical lane',()=>{
  const {load,space,tunnel,bridge}=crossing()
  const atPortal=load(tunnel.p.at(-1))
  assert.ok(atPortal.openings?.length,'terrain has a real portal')
  for(const f of [tunnel,bridge]){
    const p=f===tunnel?lerp(tunnel.p.at(-5),tunnel.p.at(-4),.5):along(bridge.p,86)
    const y=structureAt(f.structure,p),d=load(p)
    const v=d.base.data
    let deck=0,light=0
    for(let i=0;i<v.length;i+=STRIDE){
      const q=[d.origin[0]+v[i],d.origin[1]+v[i+2]]
      if(dist(q,p)>29)continue
      if(v[i+8]===T.asphalt&&Math.abs(v[i+1]-structureAt(f.structure,q))<.18)deck++
      if(v[i+8]===T.light)light++
    }
    assert.ok(deck>=4,f.id+' has a graded asphalt deck')
    assert.ok(f===tunnel?space.height(p)>y+6:space.height(p)<y-3)
    if(f===tunnel)assert.ok(light>0,'lit vault')
    const j=f.p.findIndex((a,i)=>i&&segDist2(p,f.p[i-1],a)<1e-6)
    const side=normal(unit(sub(f.p[j],f.p[j-1])))
    for(const s of [-1,1]){
      const edge=add(p,side,s*width(f.tags)*.5)
      load(edge)
      assert.ok(space.solid(edge,y,.48,1.49),f.id+' has a physical barrier')
    }
    const floor=space.publicFloor(p,y)
    assert.equal(floor.kind,f===bridge?'viaduct':'tunnel')
    assert.ok(!space.publicFloor(p,space.height(p)))
  }
})

test('map visits and saves distinguish a bore from its hillside, including the N-12',()=>{
  const w=new World(seed),land=new Land(w)
  const [f]=w.query(centerBox([-417601,176610],180),19,{roadsOnly:true}).filter(f=>f.tags.ref==='N-12'&&f.tags.tunnel)
  const at=[-417601,176610]
  const p=f.p.slice(1).map((q,i)=>nearest(at,f.p[i],q)).sort((a,b)=>dist(a,at)-dist(b,at))[0]
  const y=structureAt(f.structure,p)
  const start={p,centre:p,town:'Alto',seed,yaw:0}
  const launch=saved=>{
    const g=new Game(start,{mode:'explore',saved,testKit:false})
    g.integrate(land.generate(...p.map(tile),0,'explore'))
    g.readyAtSpawn(!!saved)
    return g
  }
  const g=launch()
  assert.ok(g.space.height(p)>y+6)
  assert.ok(Math.abs(g.y-y)<.01,'a visit on the tunnel lands inside')
  const roof=tunnelRoof(g)
  assert.ok(roof.p.length<=16&&contains(p,roof.p))
  const save=JSON.parse(JSON.stringify(g.snapshot()))
  assert.equal(save.floor.id,f.id)
  assert.ok(Math.abs(launch(save).y-y)<.01)
  // Approaching the same point from the summit must not teleport a hiker
  // through hundreds of metres of rock.
  g.y=g.space.height(p)
  assert.equal(g.snapshot().floor,undefined)
  assert.equal(tunnelRoof(g),undefined)
  assert.ok(Math.abs(launch(JSON.parse(JSON.stringify(g.snapshot()))).y-g.y)<.01)
})

test('the N-297 portal opens the terrain without tearing or changing the shared grid',()=>{
  const {load,space,tunnel}=crossing(),p=tunnel.p.at(-1)
  const here=load(p),[x,z]=here.origin,r=GRID+1
  const other=load([x+(p[0]<x?-128:128),z])
  const [a,b]=x<other.origin[0]?[here,other]:[other,here]
  for(let j=0;j<=GRID;j++)assert.equal(a.heights[j*r+GRID],b.heights[j*r])
  const grid=[]
  for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++){
    const k=j*r+i
    grid.push(k,k+r,k+1,k+1,k+r,k+1+r)
  }
  const indices=new Uint16Array(grid)
  const clipped=portalIndices(indices,here.openings)
  assert.ok(clipped.length<indices.length&&clipped.length>indices.length*.95)
  assert.equal(clipped.length%3,0)
  assert.deepEqual(Array.from(indices),grid)
  assert.equal(portalIndices(indices,undefined),indices)
  assert.ok(!space.solid(p,structureAt(tunnel.structure,p),1.44,2.6))
})
