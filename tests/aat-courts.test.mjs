import test from 'node:test'
import assert from 'node:assert/strict'
import {studyParcel} from '../Elsewhere/tools/fabric-lab.mjs'
import {courtConcepts,courtCatalog} from '../Elsewhere/src/courts.js'
import {construct} from '../tools/architecture-study.mjs'
import {renderBuilding} from '../tools/architecture-render.mjs'
import {enclosedCourt} from '../src/aat-courts.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {contains,dist,middle,segDist2} from '../src/geo.js'

test('shaded courtyard bays, paving and garden fixtures fit the rotated opening',()=>{
  const seen=new Set()
  for(const seed of [439,2187,2924,10,54,13,131]){
    for(const angle of [0,.617,2.48,-1.85]){
      const parcel=studyParcel(seed,{origin:[862704,537127],u:[Math.cos(angle),Math.sin(angle)]})
      const {f,design}=parcel,p=f.holes[0]
      for(const id of courtConcepts(design))seen.add(id)
      const points=[]
      const tile={base:new Batch(parcel.origin),near:new Batch(parcel.origin),
        solid(a,b,y,h){assert(h>0&&contains(a,p)&&contains(b,p));points.push(a)}}
      const {center,w,h}=enclosedCourt(tile,f,design,4)
      assert(w>=4.7&&h>=4.29&&contains(center,p))
      assert(points.length>=4)
      for(const q of points)assert.equal(points.filter(r=>dist(q,r)<.001).length,1)
      for(const batch of [tile.base,tile.near]){
        const {data,indices}=batch.bake()
        assert(data.every(Number.isFinite))
        assert(indices.every(i=>i*STRIDE<data.length))
      }
      const model=construct(parcel)
      const opening=middle(p[2],p[3]),level=model.room.y+.89
      assert(!model.solids.some(s=>s.y<level&&s.y+s.h>level&&segDist2(opening,s.a,s.b)<.32**2))
    }
  }
  assert.deepEqual(seen,new Set(Object.values(courtCatalog).map(String)))
})

test('an overhead view resolves the four beds and the fountain inside the roof cut',()=>{
  const {batches}=construct(studyParcel(439))
  const pixels=renderBuilding(batches,384,0,Math.PI/2)
  const regions=new Set()
  for(let y=140;y<245;y++)for(let x=140;x<245;x++){
    const i=(x+384*y)*4
    if(pixels[i+1]>1.12*pixels[i]&&pixels[i+1]>1.27*pixels[i+2])regions.add((x>192?2:0)+(y>192?1:0))
  }
  assert.equal(regions.size,4)
})
