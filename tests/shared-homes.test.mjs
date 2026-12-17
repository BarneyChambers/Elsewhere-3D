import assert from 'node:assert/strict'
import test from 'node:test'
import {studyRoom} from '../tools/occupied-study.js'
import {roomBatch} from '../src/interior.js'
import {walkingGrid,needsApproach,insideFloor} from '../src/floor-space.js'
import {overlap} from '../src/interior-space.js'
import {add,dot,normal,sub} from '../src/geo.js'

const plot=i=>studyRoom(98750+i,{use:'apartments',width:22+i%4,depth:21+i%5,levels:5,
  origin:[4518493.33,-685937.08],u:[Math.cos(i),Math.sin(i)],
  context:{density:.98,wealth:.49,rural:false,year:1995}},i%3+1,true)

test('new private wings have actual windows, clear openings, connected furniture and distinct control keys',t=>{
  const roles=new Set(),widths=new Set(),plans=new Set()
  let flats=0,large=0,added=0,near=0,far=0
  for(let i=0;i<72;i++){
    const {room:r,batches:[mesh],installed}=plot(i)
    if(r.store||r.type!=='home')continue
    large++
    const zones=r.zones.filter(z=>z.wing)
    if(zones.length)added++
    const name=r.id+' seed '+(98750+i)
    const grid=walkingGrid(r,r.door)
    assert(grid.walk(r.fittings),name)
    assert(grid.approach(r.switch),name+' switch')
    const keys=r.fixtures.concat(r.containers).map(item=>item.id)
    assert.equal(new Set(keys).size,keys.length,name+' duplicated keys')
    for(const z of zones){
      roles.add(z.role)
      assert(z.door&&grid.approach({p:z.door,u:z.u,w:z.opening,d:.105,entrance:z.door}),name+' entrance')
      const wall=r.walls[z.wall]
      assert(wall,name+' wall')
      const centre=dot(sub(z.p,wall.a),wall.u)
      for(const cut of wall.holes){
        const separation=Math.abs(centre-cut.x)
        assert(Math.abs(separation-(z.w-.105)/2)>cut.w/2+.05,name+' pier')
      }
      const parts=r.fittings.slice(z.first,z.last)
      assert(parts.every(f=>f.wing===z.wing),name+' sequence')
      assert(installed.some(f=>f.selector==='installed.'+z.role),name+' missing geometry '+z.role)
      const has=type=>parts.some(f=>f.type===type)
      if(z.role==='studioApartment'){
        flats++
        widths.add(z.w.toFixed(2))
        const across=Math.abs(dot(parts.find(f=>f.type==='bed').u,z.u))<.01
        plans.add((across?'side':'end')+(has('desk')?'Study':'Lounge'))
        assert(z.switch&&grid.approach(z.switch),name+' local switch')
        assert(z.unit&&z.glazing>0,name+' unit')
        assert(has('bed')&&has('kitchenette')&&has('bath')&&has('armchair'),name)
        const wet=r.zones.find(b=>b.role==='bathroom'&&b.unit===z.unit)
        assert(wet&&grid.approach({p:wet.door,entrance:wet.door,u:wet.gate,w:wet.opening,d:.105}),name+' bathroom')
        assert(r.finish.fields?.some(f=>f.role==='bathroom'&&overlap(wet,f)),name+' wet floor')
        for(const kind of ['water','stove','seat','bed'])
          assert(r.fixtures.some(f=>f.id.startsWith(z.unit+'/')&&f.type===kind),name+' '+kind)
      }
      if(z.role==='libraryRoom')assert(has('bookcase')&&has('desk'))
      if(z.role==='musicRoom')assert(has('amplifier')&&has('desk'))
      if(z.role==='guestRoom')assert(has('bed')&&has('nightstand'))
      if(z.role==='privateStudy')assert(has('desk'))
      if(z.role==='den')assert(has('armchair'))
    }
    for(const [j,f] of r.fittings.entries()){
      assert(insideFloor(r,f.p,f.u,f.w-.01,f.d-.01),name+' outside '+f.type)
      if(needsApproach(f))assert(grid.approach(f),name+' '+f.type)
      if(f.hob!=null)assert(grid.approach(f,f.hob)&&grid.approach(f,f.sink),name+' kitchen')
      for(let k=0;k<j;k++)assert(!overlap(f,r.fittings[k],-.001),name+' '+f.type+' hits '+r.fittings[k].type)
      if(f.wing&&f.type==='armchair'){
        const landing=add(f.p,normal(f.u),f.d*.5+.438)
        assert(grid.approach({p:landing,u:f.u,w:.8,d:.8,entrance:landing}),name+' chair landing')
      }
    }
    near=Math.max(near,mesh.indices.length/3)
    far=Math.max(far,roomBatch(r,false,null,0,null,{coarse:true}).indices.length/3)
    if(i%19===0)assert.deepEqual(plot(i).room.zones,r.zones)
  }
  t.diagnostic(JSON.stringify({large,flats,added,roles:[...roles],spans:widths.size,plans:[...plans],near,far}))
  assert(large>50&&added>=large*.8&&flats>10,'missing fitted wings on generous blocks')
  assert(roles.size>=6)
  assert(widths.size>15&&plans.size>=3,'vary the sleeping wall and the work or seating plan, not just the finishes')
  assert(near<=65000&&far<=17000)
})
