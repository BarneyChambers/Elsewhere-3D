import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {masonryDetails,masonryConcepts,masonryCatalog} from '../Elsewhere/src/masonry.js'
import {masonryFinish,masonryCourses} from '../src/aat-masonry.js'
import {Batch,STRIDE} from '../src/mesh.js'

const piers=[{x:9,w:1.42,door:true},{x:1.5,w:1.42},{x:4.5,w:1.21},{x:16.5,w:1.68},{x:12.2,w:2.4,door:true}]
const wall={front:true,len:18,q:(x,z)=>[x,z],u:[1,0],y:0,dy:3.19}

function sample(d){
  const tile={seed:57,near:new Batch()}
  const style={c:0}
  masonryFinish(d,style)
  masonryCourses(tile,{id:'masonry'},d,style,wall,piers)
  const m=tile.near
  assert.ok(style.c>0&&m.n>0&&m.n<3200)
  const {data}=m.bake(),position=[]
  assert.ok(data.every(Number.isFinite))
  for(let j=0;j<data.length;j+=STRIDE){
    const x=data[j]
    assert.ok(piers.every(p=>Math.abs(p.x-x)>=p.w/2))
    assert.ok(x>=0&&x<=wall.len&&data[j+1]>0&&data[j+1]<wall.dy)
    position.push(x,data[j+1],data[j+2])
  }
  return createHash('sha256').update(new Float32Array(position)).digest('hex')
}

test('all masonry concepts generate measured courses with clear window and garage openings',()=>{
  const seen=new Set(),bonds=new Set(),stone=new Set(),colours=new Set()
  for(let i=0;i<240;i++){
    const d={wall:i%2?'brick':'stone',year:1740+i,wear:(i*31%97)/100,window:i%3?'plain':'jali'}
    const a=masonryDetails(d),shape=sample(d)
    for(const id of masonryConcepts(d))seen.add(id)
    if(a.bond){bonds.add(a.bond);colours.add(a.material)}
    else stone.add(a.material)
    if(!i)assert.equal(sample(d),shape)
  }
  assert.deepEqual(seen,new Set(Object.values(masonryCatalog).map(String)))
  assert.equal(bonds.size,5)
  assert.equal(stone.size,8)
  assert.equal(colours.size,4)
})

test('each brick bond alters the joint positions at constant brick dimensions',()=>{
  const patterns=new Map()
  for(let year=1720;year<2026;year++){
    const d={wall:'brick',year,wear:.21}
    const {bond,material}=masonryDetails(d)
    if(material==='red'&&!patterns.has(bond))patterns.set(bond,sample(d))
  }
  assert.equal(new Set(patterns.values()).size,5)
  assert.deepEqual(masonryConcepts({wall:'stone',plan:'radial'}),[])
  assert.deepEqual(masonryConcepts({wall:'wood'}),[])
})
