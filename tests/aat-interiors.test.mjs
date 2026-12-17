import test from 'node:test'
import assert from 'node:assert/strict'
import {designLot,fabricFor} from '../Elsewhere/src/fabric.js'
import {stairCatalog,stairConcepts} from '../Elsewhere/src/stair-concepts.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {bounds,dir,normal,basis,add,dist,sub,dot,polygon,inShape} from '../src/geo.js'
import {insideFloor,walkingGrid,needsApproach} from '../src/floor-space.js'
import {fitStairs,onStair,stairHeight,stairMesh,wellOpening} from '../src/stairs.js'
import {planRoom} from '../src/interior.js'
import {studyParcel} from '../Elsewhere/tools/fabric-lab.mjs'
import {construct} from '../tools/architecture-study.mjs'

function parcel(seed,levels,small=false){
  const u=dir(seed*.47),v=normal(u),p=[17,92],q=basis(p,u)
  const ctx={heat:seed%4*.27+.16,wet:seed%5*.181+.09,rural:true,craft:.18,
    wealth:.61,historic:seed%3===0,year:1750+seed%9*30,density:.15}
  const w=small?6+seed%7*.299:14,h=small?9:16
  const tags={building:'house','building:levels':String(levels),'building:material':'wood',
    'roof:shape':'gabled','roof:material':'roof_tiles'}
  const ps=designLot(ctx,seed,tags,p,u,v,w,h,false,[q(-w/2,0),q(w/2,0),q(w/2,h),q(-w/2,h)])
  const f=polygon('sample/'+seed,ps,tags),e={p,u,out:[-v[0],-v[1]],wall:0,w:dist(ps[0],ps[1])}
  return {f,e,d:fabricFor(tags),seed}
}

test('compact return stairs vary with construction while preserving the fitted well and landing',()=>{
  const guards=new Set(),runs=new Set(),widths=new Set(),covered=new Set()
  assert.deepEqual(stairConcepts(null),[])
  for(let i=0;i<200;i++){
    const {f,e,d,seed}=parcel(i,4)
    if(!d)continue
    const s=fitStairs(f,e,37,4,3.3,seed)
    assert.ok(s,i+' '+d.plan)
    assert.ok(s.railing)
    assert(['dogleg','well'].includes(s.kind))
    guards.add(s.railing)
    runs.add(s.run)
    widths.add(s.half)
    assert.deepEqual(fitStairs(f,e,37,4,3.3,seed),s)
    assert.ok(wellOpening(s).every(p=>inShape(p,f)))
    assert.ok(s.run/s.steps>=.23&&s.length-s.run>=1.4)
    assert.ok(s.rise/(s.steps*2)<=.194)
    for(let j=0;j<s.steps;j++){
      const a=(j+.5)*s.run/s.steps
      const y=stairHeight(s,onStair(s,a,s.half*.5),s.y,true)
      assert.ok(Math.abs(y-(s.y+(j+1)*s.rise/(2*s.steps)))<1e-6)
      const down=stairHeight(s,onStair(s,a,-s.half*.5),s.y+s.rise,true)
      assert.ok(Math.abs(down-(s.y+(2*s.steps-j)*s.rise/(2*s.steps)))<1e-6)
    }
    const m=new Batch()
    stairMesh(m,{stairs:s,y:s.y})
    assert.ok(m.n>200&&m.bake().data.every(Number.isFinite))
    const ids=stairConcepts(s)
    for(const id of ids)covered.add(id)
    assert.equal(ids.includes(String(stairCatalog.cap)),s.railing==='turned')
    assert.equal(ids.includes(String(stairCatalog.baluster)),s.railing!=='parapet')
    // Inspect tread heights in the rendered mesh against the walking profile.
    const flats=new Set(),data=m.data
    for(let k=0;k<m.n*STRIDE;k+=STRIDE)if(data[k+4]>.99999)flats.add(Math.round(data[k+1]*1000))
    for(let i=1;i<=2*s.steps;i++)assert.ok(flats.has(Math.round((s.y+i*s.rise/(2*s.steps))*1000)))
  }
  assert.ok(guards.size>=3&&runs.size>60&&widths.size>60)
  // Other configurations have their own replay witnesses in stair-construction.
  for(const key of ['stairs','halfTurn','halfpace','dogleg','openNewel','flight','step','riser','tread',
    'string','landing','stairwell','handrail','bracket','baluster','cap','collar','newel','landingNewel'])
    assert(covered.has(String(stairCatalog[key])),key)
})

function furnish({f,e,d,seed}){
  const tile={seed,fixtures:[],containers:[],obstacle(){},loot(id,p,y,kind){this.containers.push({id,kind})}}
  const room={id:f.id,p:f.p,box:bounds(f.p),door:e.p,u:e.u,type:'home',business:'house',y:3.28,fabricPlan:d.plan}
  planRoom(tile,f,room,e)
  const grid=walkingGrid(room,add(e.p,e.out,-.87))
  assert.ok(grid.walk(room.fittings),room.id)
  for(const a of room.fittings){
    assert.ok(insideFloor(room,a.p,a.u,a.w-.01,a.d-.01),a.type)
    if(needsApproach(a))assert.ok(grid.approach(a),a.type+' '+room.id)
  }
  return {room,tile}
}

test('radial homes use chords longer than their facets for reachable sleeping and cooking spaces',()=>{
  let tested=0
  for(let seed=0;seed<400;seed++){
    const site=parcel(seed,1,true)
    if(site.d?.plan!=='radial')continue
    const {tile,room}=furnish(site)
    for(const type of ['water','bed'])assert.ok(tile.fixtures.some(f=>f.type===type),room.id+' '+type)
    assert.ok(tile.containers.some(c=>c.kind==='wash'),room.id)
    tested++
  }
  assert.ok(tested>100)
})

test('rear additions pull sleeping quarters toward the longer side without sacrificing access',()=>{
  let total=0,matched=0
  for(let seed=0;seed<650;seed++){
    const site=parcel(seed,1)
    if(site.d?.plan!=='addition')continue
    const {room}=furnish(site)
    const {p,u,out}=site.e
    const rear=room.p.filter(q=>dot(sub(q,p),out)<-15.9)
    const side=rear.reduce((sum,q)=>sum+dot(sub(q,p),u),0)
    const bed=room.fittings.find(a=>a.type==='bed'||a.type==='cot')
    assert.ok(bed)
    if(dot(sub(bed.p,p),u)*side>0&&dot(sub(bed.p,p),out)<-8)matched++
    total++
  }
  assert.ok(total>=10&&matched/total>.75,`${matched} of ${total} occupy the extension`)
})

test('a narrow cross wing keeps a reachable cot beside the return stair',()=>{
  const {room,door}=construct(studyParcel(1162,{use:'house',levels:2}))
  assert.equal(room.fabricPlan,'cross')
  assert.ok(room.stairs)
  const grid=walkingGrid(room,add(door.p,door.out,-.87))
  assert.ok(grid.walk(room.fittings))
  for(const type of ['cot','kitchenette','washbasin']){
    const item=room.fittings.find(a=>a.type===type)
    assert.ok(item&&grid.approach(item),type)
  }
})
