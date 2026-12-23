import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {add,dir,dot,normal,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {carriageBays,carriageWall} from '../src/arabian-carriage-walls.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[730867.15,-3643792.78],finish={wood:0x784531,glaze:0x206866,stone:0xdab379}
function carriage(hand,material='plaster',district='courts'){
  const f={id:'bay',tags:{building:'house','building:material':material}}
  const a={c:0xe5cba3,trim:0xecd6b7,seed:783,block:462,quarter:{region:'ar',district},city:{lang:'ar'}}
  const u=dir(1.257),out=normal(u),len=11.04,y=278.19
  const q=(x,z=0)=>add(add(origin,u,x),out,z)
  const g={d:7.08,width:4.53,out:u.map(x=>hand*x),door:q(hand===1?len:0,-2.388)}
  const sash={x:hand===1?3.08:len-3.08,w:1.63,level:0}
  const w={u,out,q,len,y,levels:2,dy:3.08,home:true,gap:.741,windows:[sash,{x:5.5,w:2.13,level:1}],holes:[sash]}
  return {a,f,w,g,sash}
}

test('blind arcades and cedar grilles clear both rain pipes and window leaves',()=>{
  const styles=new Set()
  for(const hand of [-1,1])for(const material of ['wood','adobe','plaster'])for(const frozen of [false,true]){
    const {f,a,w,g,sash}=carriage(hand,material,material==='adobe'?'hillside':'villas')
    a.city.frozen=frozen
    a.seed=frozen?128:0
    const plan=carriageWall(f,a,w,g)
    assert(plan)
    styles.add(plan.count)
    const run=M=>{
      const tile={base:new M(origin),near:new M(origin),garages:new Map([[f.id,{g}]])}
      carriageBays(tile,f,a,w,finish)
      return tile
    }
    const art=run(Batch),layout=run(BatchLayout)
    let vents=0
    for(const pass of ['base','near']){
      const {data,indices}=art[pass].bake()
      assert.equal(art[pass].n,layout[pass].n)
      assert.equal(indices.length,layout[pass].indices.length)
      assert(data.every(Number.isFinite)&&indices.every(i=>i<art[pass].n))
      for(let j=0;j<data.length;j+=STRIDE){
        const v=[data[j],data[j+2]],b=data[j+1]-w.y,x=dot(v,w.u),z=dot(v,w.out),tex=data[j+8]
        assert(x>.72&&x<w.len-.72&&z>=-.0001&&z<.30)
        assert(Math.abs(sash.x-x)-sash.w*.5>.57)
        assert(b>0&&b<w.dy-.36)
        if(tex===T.louver){
          assert(b>1.48)
          vents++
        }
        assert(![T.shopLamp,T.tube,T.light,T.pane,T.homeGlass,T.shutter].includes(tex))
      }
    }
    assert.equal(vents,plan.count*4)
    assert(art.base.indices.length/3<100)
  }
  assert.deepEqual([...styles].sort(),[2,3,4])
})

test('parking reservations select the blank wall without covering a side entry or a living room',()=>{
  const {f,a,w,g}=carriage(1)
  assert(carriageWall(f,a,w,g))
  assert(!carriageWall(f,a,w,null))
  for(const change of [{front:true},{store:true},{dock:{}},{bay:g},{home:false},{gap:.74},{levels:3},
    {holes:[{door:true}]},{holes:[{x:7,w:1}]},{windows:[{x:7,w:1,level:0}]}])
    assert(!carriageWall(f,a,{...w,...change},g))
  assert(!carriageWall(f,a,w,{...g,out:w.out}))
  assert(!carriageWall(f,a,w,{...g,door:w.q(w.len,-8)}))
  for(const change of [{city:{lang:'ru'}},{glazed:true},{quarter:{region:'ar',district:'coastal'}}])
    assert(!carriageWall(f,{...a,...change},w,g))
})

const homes=[
  [188553,122374,'p0/452/293/b8jghc8~abababbabb/lot4-1',5],
  [-86677,-122145,'p1/-707/-996/b1ji2lyy~aaaab/lot8-0',7],
  [-55391,194694,'p1/-452/1587/bd6ljqz~aab/lot11-1',3]
]
for(const [i,j,id,index] of homes)test('the original roller and workshop stay accessible at '+id,()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.058})),sector=land.generate(i,j,0,'explore')
  const space=new Space()
  space.add(sector)
  const garage=sector.doors.find(d=>d.id===id+'/garage'),room=sector.rooms.find(r=>r.id===id)
  assert(garage?.roller&&garage.button&&garage.inner)
  assert(space.solid(garage.p,room.y,.31))
  space.open.add(garage.id)
  assert(!space.solid(garage.p,room.y,.31))
  assert(sector.containers.some(c=>c.id===id+'/workbench'&&c.place==='workshop'))
  const w=room.walls[index],start=sub(w.a,sector.origin),{data}=sector.base
  let vents=0
  for(let k=0;k<data.length;k+=STRIDE){
    if(data[k+8]!==T.louver)continue
    const v=sub([data[k],data[k+2]],start)
    if(Math.abs(dot(v,w.inward)+.083)>.001||dot(v,w.u)<.7||dot(v,w.u)>w.len-.7)continue
    assert(w.holes.every(o=>Math.abs(o.x-dot(v,w.u))>o.w/2+.62))
    assert(data[k+1]>room.y+1.45&&data[k+1]<room.y+2.81)
    vents++
  }
  assert(vents>=8&&vents<=16)
  assertNearReplay(land,i,j,sector.near)
})
