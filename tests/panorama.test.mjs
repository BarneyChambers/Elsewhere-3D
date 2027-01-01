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

test('long flights recycle a bounded survey and retain the most recent overlap at large signed coordinates',()=>{
  let calls=0
  const land={w:{terrainAt(x,z){
    calls++
    return {elevation:133+x/65000-z/82000,biome:'upland'}
  },query(){return []}},relief:{sample:(x,z,t)=>t.elevation}}
  const origin=panoramaOrigin([-18_702_433,15_107_371])
  const first=panorama(land,origin),cold=calls
  for(const point of [[0,0],[1_580_544,-1_597_440],[17_040_128,9_482_496],[-18_906_112,14_493_184]]){
    panorama(land,point)
    const before=calls
    panorama(land,[point[0]+256,point[1]-256])
    assert.ok(calls-before<cold*.47)
  }
  const before=calls,again=panorama(land,origin)
  assert.equal(calls-before,cold)
  for(const name of ['position','colour','slope','indices'])assert.deepEqual(first[name],again[name])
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

test('slopes, hollow shelter and ridge lighting follow the same hillside across a rebase',()=>{
  const [x,z]=panoramaOrigin([-12810355,8911885])
  const height=(a,b)=>240+32*Math.sin((a-x)*Math.PI/320)+.08*(b-z)
  const w={s:11,terrainAt:(a,b)=>({biome:'ice',elevation:height(a,b)}),query:()=>[]}
  const land={w,relief:{height,sample:height}}
  function profile(offset){
    const {position,slope,colour}=panorama(land,[x+offset,z],256)
    assert.equal(slope.length,colour.length)
    const samples=new Map()
    for(let i=0;i<position.length/3;i++){
      if(position[3*i+2]!==0)continue
      samples.set(position[3*i]+offset,Array.from(slope.slice(4*i,4*i+4)))
    }
    return [-160,0,160].map(a=>samples.get(a))
  }
  const a=profile(0)
  assert.deepEqual(profile(256),a)
  assert.ok(a[0][3]>80&&a[2][3]<-80)
  const [east,up,south,shelter]=a[1]
  assert.ok(Math.abs(east/up+Math.PI/10)<.01)
  assert.ok(Math.abs(south/up+.08)<.01)
  assert.equal(shelter,0)
})

