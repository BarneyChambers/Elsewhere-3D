import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {tile,centerBox} from '../src/geo.js'
import {Relief} from '../src/relief.js'
import {riverDatum,riverSections} from '../src/riverbed.js'
import {inspect} from '../src/inspection.js'

function load(land,space,p){
  if(space.get(p))return
  const src=land.generate(...p.map(tile),0,'coarse')
  space.add(structuredClone(src,{transfer:transferList(src)}))
}

for(const [seed,id] of [['RangeAudit-16','river/-256/-1541'],['Halcyon','river/902/-20'],['RangeAudit-4','river/126/-507']])
  test(seed+' keeps one water level over its pool and a continuous outward flow on the streamed sill',()=>{
    const w=new World(seed),land=new Land(w),space=new Space()
    const section=w.riverProfile(id)
    const {spill}=section
    assert.ok(spill)
    const points=section.points.slice(0,spill.index+5)
    for(const q of points){
      load(land,space,q.p)
      const height=riverDatum(space,q.p)
      assert.ok(space.water(q.p,height),'dry gap at '+q.p)
      assert.ok(Math.abs(height-q.elevation)<.025,'level '+height+' vs '+q.elevation+' at '+q.p)
    }
    const survey=inspect(w,section.points[0].p)
    assert.equal(survey.water.drainage,'overflow')
    assert.equal(survey.water.drainsTo,id)
    assert.equal(survey.water.sillDistance>0,true)
  })

test('the fitted upstream water line cannot climb the last bank to the spill lake',()=>{
  for(const [seed,id] of [['RangeAudit-16','river/-256/-1541'],['Halcyon','river/902/-20'],['RangeAudit-4','river/126/-507']]){
    const w=new World(seed),relief=new Relief(w)
    const profile=w.riverProfile(id),centre=profile.points[0].p
    const box=centerBox(centre,3200)
    const lines=w.riversIn(box,12).filter(f=>f.kind==='line'&&f.drainsTo===id&&f.id.startsWith('river/'))
    assert.ok(lines.length>=3)
    for(const f of lines){
      const rows=riverSections(relief,[f],box)
      for(const {left,right} of rows)
        assert.ok(left.datum>=right.datum-1e-8,f.id+' climbs by '+(right.datum-left.datum))
      assert.equal(rows.at(-1).right.datum,profile.spill.elevation)
    }
  }
})
