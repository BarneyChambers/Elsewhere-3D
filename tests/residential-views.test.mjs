import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {residence,homeCount} from '../tools/interior-samples.js'
import {section} from '../tools/workplace-study.mjs'
import {add} from '../src/geo.js'
import {walkingGrid,insideFloor,needsApproach} from '../src/floor-space.js'
import {livingSpace} from '../src/garage-space.js'
import {roomBatch} from '../src/interior.js'
import {STRIDE} from '../src/mesh.js'
import {overlap} from '../src/interior-space.js'
import {unitAt} from '../src/room-power.js'
import {renderTest,combine} from './render-ranges.mjs'

const expected=JSON.parse(readFileSync(new URL('residential-pixels.json',import.meta.url)))

renderTest(import.meta.url,fn=>test('2,048 furnished home sections match their pixels and all essential fixtures remain approachable',fn),
  homeCount,(start,end)=>{
  const images=new Set(),changes=[],crafts=new Set(),layouts=new Set()
  let decks=0,studios=0,upstairs=0,groups=0,chairs=0,near=0,street=0
  for(let i=start;i<end;i++){
    const study=residence(i)
    const {room:r,door,parcel,batches:[mesh]}=study
    const name='seed '+parcel.seed+' floor '+(1+(r.level||0))
    assert.equal(r.type,'home',name)
    assert(!r.store&&!r.unsuitable,name)
    const grid=walkingGrid(livingSpace(r,r.garage),r.level?r.door:add(r.door,door.out,-.87))
    assert(grid.walk(r.fittings),name+' stair')
    assert(r.brief.radial||r.switch&&grid.approach(r.switch),name+' switch')
    for(const z of r.units||[]){
      const landing=z.switch&&grid.approach(z.switch)
      assert(landing&&unitAt(r,landing)===z,name+' light control reachable inside '+z.unit)
    }
    assert(r.fittings.some(f=>f.type==='bed'||f.type==='cot'),name+' sleep')
    assert(r.fittings.some(f=>f.basin||f.type==='bath'),name+' wash')
    assert(r.fittings.some(f=>f.hob!=null||f.type==='hearth'),name+' cook')
    for(const [j,f] of r.fittings.entries()){
      assert(insideFloor(r,f.p,f.u,f.w-.01,f.d-.01),name+' outside '+f.type)
      if(needsApproach(f))assert(grid.approach(f),name+' '+f.type)
      if(f.hob!=null)assert(grid.approach(f,f.sink)&&grid.approach(f,f.hob),name+' kitchen')
      for(let k=0;k<j;k++)assert(!overlap(f,r.fittings[k],-.001),name+' '+f.type+' hits '+r.fittings[k].type)
      chairs+=(f.chairs||0)+(f.stools||0)+(f.chair?1:0)
    }
    if(r.level)upstairs++
    if(r.gallery?.deck)decks++
    else if(r.gallery)studios++
    if(r.zones.some(z=>z.role==='conversation'))groups++
    crafts.add(r.brief.craft)
    layouts.add(r.layout)
    const coarse=roomBatch(r,false,undefined,0,undefined,{coarse:true})
    near=Math.max(near,mesh.indices.length/3)
    street=Math.max(street,coarse.indices.length/3)
    assert(mesh.indices.length<=65000*3&&coarse.indices.length<=17000*3,name+' triangle budget')
    for(const b of [mesh,coarse]){
      for(let j=0;j<b.data.length;j++)if(!Number.isFinite(b.data[j]))assert.fail(name+' non-finite vertex')
      for(const j of b.indices)if(j>=b.data.length/STRIDE)assert.fail(name+' index overflow')
    }
    const actual=section(study)
    images.add(actual)
    if(actual!==expected[i])changes.push(name)
    if(i%127===0)assert.equal(section(residence(i)),actual,name+' unstable on replay')
  }
  return {images,changes,crafts,layouts,decks,studios,upstairs,groups,chairs,near,street}
},(t,parts)=>{
  const {images,changes,crafts,layouts,decks,studios,upstairs,groups,chairs,near,street}=combine(parts,{
    sets:['images','crafts','layouts'],lists:['changes'],sums:['decks','studios','upstairs','groups','chairs'],maxima:['near','street']
  })
  assert.equal(expected.length,homeCount)
  t.diagnostic([upstairs+' upper floors',decks+' galleries',studios+' double height rooms',groups+' facing lounges',
    chairs+' fitted chairs',crafts.size+' crafts',layouts.size+' layouts',near+' near triangles max',street+' street triangles max'].join(' / '))
  assert(upstairs>500&&groups>100&&chairs>2500&&decks>0&&studios>0)
  assert(crafts.size>=10&&layouts.size>=10)
  assert.equal(images.size,homeCount)
  assert.equal(changes.length,0,changes.length+' changed residential images. First changes '+changes.slice(0,12).join(', '))
})
