import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {fieldAxis,fieldCode,fieldProfile} from '../src/furrows.js'
import {centerBox,dist2,hash,line,polygon,rect,roll,tile} from '../src/geo.js'
import {harvest} from '../src/harvest.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {Land} from '../src/tiles.js'

const centre=[0,0]
function plot(grain,fs=[]){
  const seed=15,f=polygon('farm',rect(centre,[1,0],120,84),{landuse:'farmland'})
  while((fieldCode(f,seed)<120)!==grain)f.id+='a'
  let id='test'
  while(roll(hash(id+'/crop',seed),38)>.27)id+='a'
  const site={p:centre,f,id}
  return {fs:[f,...fs],harvest:[site],containers:[{p:centre,id}],box:centerBox(centre,64),seed,
    base:new Batch(),near:new Batch(),h:()=>20,shadows:[],riverRows:[],doors:[],fixtures:[],
    solids:[],vehicles:[],wrecks:[],scenery:[],spawns:[],stations:[],junctions:[],
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,r})},
    obstacle(p,u,w,d,y,h){this.solids.push({p,u,w,d,y,h})}}
}

test('the longest plot edge sets the row direction independent of winding and world shift',()=>{
  const seen=new Set()
  for(let i=0;i<8;i++){
    const a=i*Math.PI/8,u=[Math.cos(a),Math.sin(a)]
    const f=polygon('barley',rect(centre,u,52,27),{landuse:'farmland'})
    const code=fieldCode(f,52),[x,z]=fieldAxis(code)
    assert(code>=112&&code<128)
    seen.add(code)
    assert(Math.abs(x*u[0]+z*u[1])<.002)
    assert.equal(fieldCode({...f,p:[...f.p].reverse()},52),code)
    for(const v of [x,z])assert(Math.abs(668*v-Math.round(668*v))<1e-9)
  }
  assert.equal(seen.size,8)
  assert(fieldProfile.includes('furrow('))
})

test('visible crops leave interaction points intact and separate the rolls and canes from the harvest',()=>{
  for(const grain of [true,false]){
    const a=plot(grain),b=plot(grain)
    harvest(a);harvest(b)
    assert.deepEqual(a.solids,b.solids)
    assert.equal(a.solids.length,grain?1:4)
    assert.equal(a.shadows.length,2)
    assert.equal(a.containers.length,1)
    assert(a.solids.every(v=>dist2(v.p??v.a,centre)>2.9**2))
    assert.deepEqual(a.base.bake(),b.base.bake())
    assert.deepEqual(a.near.bake(),b.near.bake())
  }
})

test('reserved or steep ground never gets a new obstacle and covered crops keep their original receipt',()=>{
  for(const f of [
    polygon('water',rect(centre,[1,0],24,16),{natural:'water'}),
    polygon('shed',rect(centre,[1,0],24,16),{building:'shed'}),
    line('path',[[-10,0],[10,0]],{highway:'path',width:2})
  ]){
    const d=plot(true,[f])
    harvest(d)
    assert.equal(d.base.n+d.near.n,0)
    assert.equal(d.containers.length,1)
    assert.equal(d.solids.length,0)
  }
  const slope=plot(true)
  slope.h=([x])=>.19*x
  harvest(slope)
  assert.equal(slope.shadows.length,1)
  assert.equal(slope.solids.length,0)
})

test('real green and grain plots keep their harvest and mesh layout after streaming',()=>{
  for(const [name,x,z,count] of [['Halcyon',6608036,3252608,28],['Snowdrops',6766964,2880172,22]]){
    const land=new Land(new World(name)),i=tile(x),j=tile(z)
    const d=land.generate(i,j,0,'explore')
    const crops=d.containers.filter(c=>c.kind==='crops')
    assert.equal(crops.length,count)
    assert.equal(new Set(crops.map(c=>c.id)).size,count)
    assert.ok(crops.every(c=>c.name==='Gather crops'))
    const coarse=land.generate(i,j,0,'explore','coarse')
    assert.deepEqual(coarse.base,d.base)
    assert.deepEqual(coarse.containers,d.containers)
    assert.deepEqual(coarse.solids,d.solids)
    assert.deepEqual(coarse.detailLayout,[d.near.data.length/STRIDE,d.near.indices.length])
    const restored=new Land(new World(name)).generate(i,j,0,'explore','near')
    assert.deepEqual(restored,d.near)
  }
})

test('long river banks and wide channels stay reserved even when no corner lies in the sector',()=>{
  // The long sides cross this sector but all the end points lie outside.
  const ring=Array.from({length:60},(_,i)=>[-100+i*3.4,i%2?401:402])
  const banks=polygon('reach',[...ring,[100,-400],[-100,-400]],{natural:'water'})
  const channel=line('reach centre',[[-1000,8],[1000,8]],{waterway:'river',width:18})
  for(const f of [banks,channel]){
    const d=plot(false,[f])
    harvest(d)
    assert.equal(d.base.n+d.near.n,0)
    assert.equal(d.containers[0].p,centre)
  }
  const dry=plot(true,[{...banks,holes:[rect(centre,[1,0],36,36)]}])
  harvest(dry)
  assert(dry.base.n>0)
})
