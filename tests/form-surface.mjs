// Shared assertions deliberately exercise the real worker output and
// traversal API rather than an ideal surface that the player cannot touch.
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {formPoint} from '../Elsewhere/src/landform-math.js'
import {formationSample} from '../Elsewhere/src/landforms.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {inspect} from '../src/inspection.js'
import {GRID,tile,HALF} from '../src/geo.js'
import {mats,groundInk} from '../src/ground.js'
import {paintFormations} from '../src/geomorphology.js'

const node=(d,i,j)=>d.heights[i+j*(GRID+1)]
export function surveyPair(w,land,card,{replay=false,dry=true}={}){
  const s=w.formation(card.id)
  assert.ok(s&&s.model===card.model)
  const [i,j]=s.p.map(tile)
  const packet=land.generate(i,j,0)
  const main=structuredClone(packet,{transfer:transferList(packet)})
  const right=land.generate(i+1,j,0)
  assert.ok(main.features.some(f=>f.formation?.id===s.id&&f.formation.part==='site'))
  assert.ok(main.formations.some(q=>q.id===s.id))
  assert.ok(main.heights.every(Number.isFinite))
  for(let z=0;z<=GRID;z++)assert.equal(node(main,GRID,z),node(right,0,z))
  const space=new Space()
  space.add(right)
  space.add(main)
  for(let z=0;z<GRID;z+=6)for(let x=0;x<GRID;x+=6){
    const p=[main.origin[0]-HALF+2*HALF*x/GRID,main.origin[1]-HALF+2*HALF*z/GRID]
    const h=node(main,x,z)
    assert.ok(Math.abs(h-w.groundAt(...p))<.003,card.model+' '+p)
    assert.equal(space.ground(p),h)
    if(dry)assert.equal(space.water(p,h),false)
  }
  const report=inspect(w,s.p).formation
  assert.equal(report.id,s.id)
  assert.equal(report.material,w.terrainAt(...s.p).material)
  for(let k=0;k<=96;k+=4){
    const t=.7*(k/48-1)
    const p=formPoint(s,card.cross?0:t*s.a,card.cross?t*s.b:0)
    const q=formationSample(s,...p,s.level)
    assert.ok(Math.abs(card.rows[k][0]-w.groundAt(...p))<.006)
    assert.equal(q.material,w.terrainAt(...p).material)
  }
  space.remove(main.key)
  assert.ok(!space.get(s.p))
  if(replay){
    const cold=new Land(new World(card.seed,{cacheScale:.16})).generate(i,j,0,'coarse')
    assert.deepEqual(cold.heights,main.heights)
    assert.deepEqual(cold.formations,main.formations)
  }
  return {s,main,report}
}

export function surveyMask(s,origin=s.p){
  const stamps=[mats.paving,mats.asphalt,mats.rail,mats.runway,mats.water]
  const pair=[128,256].map(res=>{
    const mask=new Uint8Array(res*res*4)
    for(let k=0;k<mask.length;k+=4)mask.set([groundInk(mats.leaves),157,128,255],k)
    stamps.forEach((m,i)=>{mask[i*4]=groundInk(m)})
    paintFormations(mask,res,{origin,formations:[s]},mats)
    stamps.forEach((m,i)=>assert.equal(mask[i*4],groundInk(m)))
    return mask
  })
  for(let y=1;y<128;y++)for(let x=0;x<128;x++){
    const start=4*(x+y*128),fine=4*(2*x+2*y*256)
    for(let k=0;k<4;k++)assert.equal(pair[0][start+k],pair[1][fine+k])
  }
  return pair[0]
}
