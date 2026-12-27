import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {businesses,baseline,sample,section,repetitions} from '../tools/workplace-study.mjs'
import {roomBatch} from '../src/interior.js'
import {add,normal} from '../src/geo.js'
import {overlap} from '../src/interior-space.js'
import {walkingGrid,needsApproach,insideFloor} from '../src/floor-space.js'
import {STRIDE} from '../src/mesh.js'
import {renderTest,combine} from './render-ranges.mjs'

const expected=JSON.parse(readFileSync(baseline))

renderTest(import.meta.url,fn=>test('2,400 workplace cutaways match the worker geometry and keep routes to gates, taps, hobs and seats',fn),
  businesses.length,(start,end)=>{
  const changes=[]
  let upper=0,rooms=0,visible=0,street=0,seats=0
  for(const business of businesses.slice(start,end)){
    const images=new Set()
    assert.equal(expected[business].length,repetitions)
    for(let i=0;i<repetitions;i++){
      const study=sample(business,i)
      const {parcel,room:r,door,batches:[mesh]}=study
      const name=business+' '+parcel.seed+' floor '+(r.level||0)
      assert.equal(r.business,business,name)
      assert(r.zones?.length&&r.fittings.length&&r.luminaires.length,name)
      assert(r.office||r.workplace,name)
      if(r.level)upper++
      const grid=walkingGrid(r,r.level?r.door:add(r.door,door.out,-.87))
      assert(grid.walk(r.fittings),name+' stair')
      assert(r.switch&&grid.approach(r.switch),name+' light switch')
      for(const z of r.zones)if(z.door){
        rooms++
        assert(grid.approach({p:z.door,u:z.u,w:z.opening,d:.105,entrance:z.door}),name+' '+z.role)
      }
      for(const [j,f] of r.fittings.entries()){
        assert(insideFloor(r,f.p,f.u,f.w-.01,f.d-.01),name+' outside '+f.type)
        if(needsApproach(f))assert(grid.approach(f),name+' '+f.type)
        if(f.hob!=null)assert(grid.approach(f,f.sink)&&grid.approach(f,f.hob),name+' kitchen')
        if(f.seat&&r.workplace){
          seats++
          const pad={p:add(f.p,normal(f.u),f.d/2+.438),u:f.u,w:.79,d:.79}
          assert(!r.fittings.some(g=>g!==f&&overlap(pad,g)),name+' standing room')
        }
        if(f.type==='bed'&&business==='hotel'){
          const foot={p:add(f.p,normal(f.u),f.d/2+.6),u:f.u,w:.79,d:.79}
          assert(!r.fittings.some(g=>g!==f&&overlap(foot,g)),name+' foot of bed')
        }
        for(let k=0;k<j;k++)assert(!overlap(f,r.fittings[k],-.001),name+' '+f.type+' hits '+r.fittings[k].type)
      }
      const coarse=roomBatch(r,false,undefined,0,undefined,{coarse:true})
      visible=Math.max(visible,mesh.indices.length/3)
      street=Math.max(street,coarse.indices.length/3)
      assert(mesh.indices.length<=65000*3&&coarse.indices.length<=10500*3,name+' triangle budget')
      assert(coarse.indices.length<mesh.indices.length,name+' street detail')
      for(const b of [mesh,coarse]){
        for(let j=0;j<b.data.length;j++)if(!Number.isFinite(b.data[j]))assert.fail(name+' non-finite vertex')
        for(const n of b.indices)if(n>=b.data.length/STRIDE)assert.fail(name+' index overflow')
      }
      const digest=section(study)
      images.add(digest)
      if(digest!==expected[business][i])changes.push(name)
    }
    assert.equal(images.size,repetitions,business+' duplicate image')
  }
  return {changes,upper,rooms,visible,street,seats}
},(t,parts)=>{
  const {changes,upper,rooms,visible,street,seats}=combine(parts,{
    lists:['changes'],sums:['upper','rooms','seats'],maxima:['visible','street']
  })
  assert.deepEqual(Object.keys(expected),businesses)
  t.diagnostic([upper+' upper floors',rooms+' enclosed rooms',seats+' seats',
    visible+' near triangles max',street+' street triangles max'].join(' / '))
  assert(upper>180&&rooms>300&&seats>500)
  assert.equal(changes.length,0,changes.length+' changed workplace images. First seeds '+changes.slice(0,10).join(', '))
})
