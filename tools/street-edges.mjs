// Use the fixed urban survey centres. A centre with no unmarked
// asphalt in its sample still appears as a zero row.
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/index.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,centerBox,lane,segDist2,width,segments} from '../src/geo.js'
import {roadEdge} from '../src/road-edge.js'
import {roadContact} from '../src/road-grip.js'
import assert from 'node:assert/strict'

const centres=readFileSync(new URL('../Elsewhere/docs/street-form.csv',import.meta.url),'utf8')
  .split(/\r?\n/).filter(s=>s.startsWith('293f948,')).map(s=>s.split(',')[1])
const totals={seeds:0,roads:0,metres:0,samples:0,gravel:0,bare:0,hard:0,mixed:0}
for(const seed of process.argv.length>2?process.argv.slice(2):centres){
  const w=new World(seed),land=new Land(w),space=new Space()
  const sector=land.generate(0,-1,0,'survival')
  space.add(sector)
  const box=centerBox(sector.origin,51)
  const mapped=w.query(centerBox(sector.origin,79),19)
  const source=new Map(mapped.map(f=>[f.id,f]))
  const counts={seeds:1,roads:0,metres:0,samples:0,gravel:0,bare:0,hard:0,mixed:0}
  for(const f of sector.features)if(f.kind==='line'&&lane(f.tags)&&roadEdge(f).gravel){
    const map=source.get(f.id)
    assert.ok(map,'missing atlas way '+f.id)
    assert.equal(width(f.tags),width(map.tags))
    const half=width(f.tags)/2
    counts.roads++
    segments(f,box,(p,q,u,v,start,end)=>{
      counts.metres+=end-start
      for(let distance=start;distance<end;distance+=.5){
        const point=add(p,u,distance)
        assert.ok(map.p.some((a,i)=>i&&segDist2(point,map.p[i-1],a)<1e-8),'moved centreline at '+point)
        for(const side of [-1,1]){
          const inside=add(point,v,(half-.03)*side)
          const lane=roadContact(space,inside,false,false)
          assert.equal(lane.name,'asphalt',f.id+' lost its usable width at '+inside)
          const t=add(point,v,(half+.13)*side)
          const surface=roadContact(space,t,false,false)
          counts.samples++
          if(surface.name==='gravel'){
            counts.gravel++
            assert.equal(roadContact(space,t,false,true).name,'mud')
          }
          else if(surface.name==='grass'||surface.name==='sand')counts.bare++
          else if(surface.name==='asphalt')counts.hard++
          else counts.mixed++
        }
      }
    })
  }
  for(const key in counts)totals[key]+=counts[key]
  console.log(seed,counts.roads+' lanes',counts.metres.toFixed(1)+' m',counts.gravel+' gravel',counts.bare+' bare',counts.hard+' hard',counts.mixed+' other')
}
if(process.argv.length===2){
  assert.equal(totals.seeds,12)
  assert.ok(totals.roads>=12&&totals.metres>500&&totals.gravel>50&&totals.bare>50)
}
console.log(JSON.stringify(totals))
