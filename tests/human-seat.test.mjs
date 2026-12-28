import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Texture,Vector3,ShaderMaterial} from 'three'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {generateAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {createLibrary} from '../src/human/avatar.js'
import {Survivor} from '../src/survivor.js'
import {equipHuman} from '../src/human/persistence.js'
import {sit,stand,restStep} from '../src/seating.js'
import {world,flat,input} from './fixture.mjs'

const read=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
const seats=[{depth:.653,y:.492,span:.49},{depth:.577,y:.713},{depth:.478,y:.493,stand:[-.173,-1.73],level:.786}]

function contacts(a){
  const p=new Vector3(),hip=a.pose.at.pelvis.point,root=a.root.position
  const sole=[Infinity,Infinity],hand=[Infinity,Infinity]
  let bottom=Infinity
  for(const mesh of [a.body,a.outfit.group.getObjectByName('HM08 cloth')]){
    const {index,attributes,drawRange}=mesh.geometry
    for(const i of new Set(index.array.subarray(0,drawRange.count))){
      const name=a.pose.nodes[attributes.skinIndex.getX(i)].name
      if(!/^(pelvis|thigh|foot|ball|hand|index|thumb|pinky|ring|middle)/.test(name))continue
      mesh.getVertexPosition(i,p)
      const h=p.y+root.y,side=attributes.position.getX(i)>0?0:1
      if(/^(foot|ball)/.test(name))sole[side]=Math.min(sole[side],h)
      else if(/^(pelvis|thigh)/.test(name)){
        if(Math.abs(p.z-hip.z)<.15&&Math.abs(p.x-hip.x)<.18)bottom=Math.min(bottom,h)
      }else hand[side]=Math.min(hand[side],h)
    }
  }
  return {bottom,sole,hand}
}

function checkSeat(actor,k,h){
  const terrain=flat()
  const chair={p:[0,-.921],type:'seat',id:'chair',front:[0,1],span:0,floor:0,...seats[k]}
  terrain.fixtures.push(chair)
  const g=world({mode:'explore',outfit:actor.name,testKit:false},terrain)
  g.yaw=g.camYaw=Math.PI
  if(chair.stand)g.p=chair.stand.slice()
  const person=generateAppearance(992,'Builder')
  Object.assign(person.morphs,{height:h,weight:h===0?.95:.5})
  equipHuman(g,encodeAppearance(person))
  actor.reset()
  function tick(){
    if(g.seat)restStep(g,input,1/30)
    g.time+=1/30
    actor.root.position.set(g.p[0]+128,g.y,g.p[1])
    actor.pose(g,g.time,1/30)
    actor.root.updateMatrixWorld(true)
  }
  for(let i=0;i<14;i++)tick()
  assert.ok(sit(g,chair))
  for(let i=0;i<112&&g.seat?.phase!=='idle';i++)tick()
  assert.equal(g.seat.phase,'idle')
  for(let i=0;i<10;i++)tick()
  const {bottom,sole,hand}=contacts(actor.humanAvatar)
  const label=JSON.stringify({rig:actor.name,k,h,bottom,sole,hand})
  assert.ok(Math.abs(bottom-chair.y)<.012,label)
  for(const y of sole)assert.ok(k===1?y>.22&&y<.39:y>-.012&&y<.16,label)
  for(const y of hand)assert.ok(k===2?Math.abs(y-chair.level)<.014:y>chair.y+.07&&y<chair.y+.39,label)
  stand(g)
  for(let i=0;i<90&&g.seat;i++)tick()
  assert.ok(!g.seat)
  for(let i=0;i<10;i++)tick()
  const {pose}=actor.humanAvatar
  assert.ok(Math.abs(pose.at.pelvis.point.z)<.18)
}

test('fitted knees, shoes, seat and palms adapt to benches, foot rails and desks through exit',async()=>{
  const library=await createLibrary(read,async()=>new Texture())
  try{
    for(const [r,rig] of ['hiker','female-mechanic','fisherman'].entries()){
      const {scene:root,mesh,animations}=await motionReference(rig)
      const view={settings:{quality:2},material:uniforms=>new ShaderMaterial({uniforms})}
      const actor=view.player=new Survivor(view,rig,{root,mesh,animations})
      actor.humanAssets=library
      for(let k=0;k<3;k++)checkSeat(actor,k,[0,.5,1][(k+r)%3])
      actor.dispose()
    }
  }finally{library.dispose()}
})
