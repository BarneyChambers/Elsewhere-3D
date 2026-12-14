import test from 'node:test'
import assert from 'node:assert/strict'
import {panorama,panoramaOrigin,needsPanorama} from '../src/panorama.js'

test('distant terrain is stable after a sector change at large negative coordinates',()=>{
  const p=[-8388720.13,1180301.21],a=panoramaOrigin(p)
  assert(!needsPanorama(a,p))
  assert(needsPanorama(a,[a[0]+223,a[1]]))
  const b=panoramaOrigin([a[0]+223,a[1]])
  assert.equal(b[0]-a[0],256)
  let calls=0
  const land={w:{terrainAt(x,z){
    calls++
    return {elevation:x*.00003-z*.00002+2323,biome:'alpine'}
  },query(){return []}},relief:{sample:(x,z,t)=>t.elevation}}
  const mesh=panorama(land,a)
  const before=calls,next=panorama(land,b)
  assert(calls-before<before*.35)
  assert(mesh.indices.every(k=>k<mesh.position.length/3))
  const indices=data=>{
    const v=data.position,heights=new Map()
    for(let i=0;i<v.length;i+=3)heights.set([v[i]+data.origin[0],v[i+2]+data.origin[1]].join(),v[i+1])
    return heights
  }
  const lookup=indices(mesh)
  for(const [k,y] of indices(next))if(lookup.has(k))assert.equal(y,lookup.get(k))
})
test('a distant street follows its source footprint and retains courtyard holes',()=>{
  const area={id:'test/7',kind:'area',tags:{building:'office',height:'34'},
    p:[[327,20],[347,20],[347,45],[327,45]],holes:[[[333,26],[333,35],[341,35],[341,26]]]}
  const land={w:{
    terrainAt(){return {biome:'forest',elevation:100}},
    query(box,z){assert.equal(z,14);assert(box[2]>1000);return [area,{...area,p:area.p.map(([x,y])=>[x+1380,y])}]}
  },relief:{sample:()=>100}}
  const m=panorama(land,[0,0])
  assert.equal(m.buildings,1)
  const pos=m.position.slice(-48)
  assert.deepEqual(Array.from({length:8},(_,i)=>[pos[i*6],pos[i*6+2]]),area.p.concat(area.holes[0]))
  assert(m.indices.every(k=>k<m.position.length/3))
  let roof=0
  for(let i=m.indices.length-24;i<m.indices.length;i+=3){
    const [a,b,c]=Array.from(m.indices.slice(i,i+3),k=>[m.position[3*k],m.position[3*k+2]])
    roof+=Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))*.5
  }
  assert.equal(roof,20*25-8*9)
})

