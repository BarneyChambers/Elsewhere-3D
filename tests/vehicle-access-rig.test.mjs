import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Quaternion,Vector3} from 'three'
import {Survivor,outfits} from '../src/survivor.js'
import {entryRoute} from '../src/vehicle-access.js'
import {boarding,updateBoard,latchPoint,tickBoard} from '../src/boarding.js'
import {suspension,vehicleFit} from '../src/vehicle-surface.js'
import {visualBoard} from '../src/peer-actions.js'
import {cabins} from '../src/cabin.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan} from '../src/coach/plan.js'
import {aimAt,flat,input,world} from './fixture.mjs'

// The authored skeleton and skinned soles can be measured without a canvas.
globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
async function rig(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=scene.getObjectByProperty('isSkinnedMesh',true)
  return new Survivor({material:()=>({defines:{}})},name,{root:scene,mesh,animations})
}
function scene(name,k,side,rider,tight,exit){
  const d=flat()
  const wall=z=>d.solids.push({a:[-5,z],b:[5,z],r:.055,y:0,h:2.4})
  if(tight)wall(side*1.81)
  if(rider&&side===1)wall(-1.22)
  d.vehicles.push({id:'ride',p:[0,0],y:0,yaw:Math.PI/2,model:k})
  const g=world({mode:'explore',outfit:name},d),v=g.vehicles.ride
  g.p=[0,side*(tight?1.389:1.839)]
  aimAt(g,v.p,1)
  const route=entryRoute(g,v,g,rider)
  assert.equal(route.side,side)
  const b=g.board=boarding(g,v,exit,route,rider)
  if(!exit){g.driving=v.id;g.p=v.p.slice()}
  if(rider)g.passenger=true
  return {g,v,b}
}

test('turning back preserves the skinned hands, boots and head on a local and observed transfer',async()=>{
  for(const name of Object.keys(outfits)){
    const actor=await rig(name)
    const bones=[actor.hips,actor.head,...actor.driver.arms.map(a=>a.hand),...actor.feet.legs.map(l=>l.boot)]
    for(const key of ['estate','convoy','citybike','superbike','sidecar'])for(const side of [-1,1]){
      for(const phase of ['stride','latch','cushion']){
        const d=flat(),car=orderVehicle(buildOrder('handoff',key,2))
        d.vehicles.push({...car,p:[0,0],y:0,yaw:Math.PI/2})
        const g=world({mode:'explore',outfit:name},d),v=g.vehicles[car.id],p=coachPlan(v)
        g.p=[(p.seatX??p.hip[0])-1.55,side*(p.w+1.21)]
        g.yaw=-.57;aimAt(g,v.p,.98)
        g.drive(v)
        const b=g.board
        assert.ok(b)
        tickBoard(g,input,phase==='stride'?b.travel*.42:b.travel+b.duration*(phase==='latch'?.27:.57))
        const sample=()=>{
          suspension(g.space,v,vehicleFit[v.model||0])
          actor.root.position.set(g.p[0],g.y,g.p[1])
          actor.pose(g,g.time,0)
          actor.root.updateMatrixWorld(true)
          return {yaw:actor.root.quaternion.clone(),points:bones.map(x=>x.getWorldPosition(new Vector3()))}
        }
        const original=sample()
        for(const exit of [true,false]){
          g.drive(v)
          assert.equal(g.board?.exit,exit)
          const actual=g.board
          for(const frame of [actual,JSON.parse(JSON.stringify(visualBoard(actual)))]){
            g.board=frame
            const next=sample(),label=[name,key,side,phase,exit].join(' ')
            assert.ok(next.yaw.angleTo(original.yaw)<.001,label+' turned the whole rig')
            for(const [i,point] of next.points.entries())
              assert.ok(point.distanceTo(original.points[i])<.002,label+' moved '+bones[i].name)
          }
          g.board=actual
        }
      }
    }
  }
})
for(const name of Object.keys(outfits)){
  test(name+' braces at the latch, clears both door frames and changes seats under rapid steering',async()=>{
    const actor=await rig(name)
    const {mesh,root}=actor,vertices=mesh.geometry.attributes.position
    const pt=new Vector3(),q=new Quaternion()
    for(let k=0;k<4;k++)for(const side of [-1,1])for(const rider of [false,true])for(const tight of [false,true]){
      const exit=side===(tight?1:-1)
      const {g,v,b}=scene(name,k,side,rider,tight,exit)
      const phases=[.11,.135,.162,.194,.222,.24,.31,.38,.44,.48,.53,.58,.64,.69,.75,.82,.91,.98]
      if(exit)phases.reverse()
      for(const phase of phases){
        b.elapsed=exit?b.duration*(1-phase):b.travel+b.duration*phase
        updateBoard(b,v)
        v.steer=Math.sin(phase*23)
        root.position.set(g.p[0],g.y,g.p[1])
        g.time+=1/30
        actor.pose(g,g.time,1/30)
        root.updateMatrixWorld(true)
        const context=[k,side,rider?'passenger':'driver',tight?'narrow':'wide',phase].join(' ')
        if(phase<=.24){
          const hand=actor.driver.arms.find(a=>a.side===side)
          const palm=hand.palm.clone().applyQuaternion(hand.hand.getWorldQuaternion(q)).add(hand.hand.getWorldPosition(pt))
          const error=palm.distanceTo(new Vector3(...latchPoint(b)))
          assert(error<.043,context+' · handle gap '+error)
        }
        if(phase===.98){
          actor.hips.getWorldPosition(pt)
          assert((rider?-1:1)*pt.z>.28,context+' · wrong cushion')
        }
        for(let i=0;i<vertices.count;i+=43){
          mesh.applyBoneTransform(i,pt.fromBufferAttribute(vertices,i)).applyMatrix4(mesh.matrixWorld)
          assert(pt.y>-.027,context+' · boot below pavement')
          if(Math.abs(pt.z)<.623)assert(pt.y<cabins[k].roof,context+' · roof')
          if(tight)assert(side*pt.z<1.788,context+' · wall')
        }
      }
    }
  })
}

test('all three bodies clear the open sidecar rail one boot at a time in either direction',async()=>{
  for(const name of Object.keys(outfits)){
    const actor=await rig(name)
    for(const key of ['sidecar','outfit'])for(const exit of [false,true]){
      const source=orderVehicle(buildOrder('approach',key))
      const d=flat()
      d.vehicles.push({...source,p:[0,0],yaw:Math.PI/2,y:0})
      const g=world({mode:'explore',outfit:name},d),v=g.vehicles[source.id],p=coachPlan(v)
      g.p=[p.seatX,2.073];aimAt(g,v.p,.67)
      const b=g.board=boarding(g,v,exit,entryRoute(g,v,g,true),true)
      assert(b.sidecar)
      g.passenger=true
      if(!exit){g.driving=v.id;g.p=v.p.slice()}
      const passed=[null,null]
      let previous
      for(let i=0;i<92;i++){
        b.elapsed=g.time=i/60
        updateBoard(b,v)
        actor.root.position.set(g.p[0],g.y,g.p[1])
        actor.pose(g,g.time,1/60)
        actor.root.updateMatrixWorld(true)
        const hip=actor.hips.getWorldPosition(new Vector3())
        if(previous)assert(previous.distanceTo(hip)<.132,name+' · abrupt sidecar movement')
        previous=hip
        if(b.seated===1)assert(Math.abs(hip.z-p.sideZ)<.04,name+' · chair')
        for(const [index,{boot}] of actor.feet.legs.entries()){
          const q=boot.getWorldPosition(new Vector3())
          if(Math.abs(q.z-p.sideZ-.31)>.113)continue
          assert(q.y>.824,name+' · boot at '+q.y)
          passed[index]??=i
        }
      }
      assert(passed.every(Number.isFinite))
      assert((passed[1]-passed[0])*(exit?-1:1)>6)
    }
  }
})
