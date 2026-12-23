import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,dot,sub} from '../src/geo.js'
import {STRIDE,T} from '../src/mesh.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const sites=[
  ['Driftwood',-6362,11525,[-814310.536,1475212.613],[
    ['p0/-15/28/bjdcltl~aababa/lot1-5',1,1],
    ['p0/-15/28/bjdcltl~aababa/lot3-0',5,3]
  ]],
  ['Tamarind',35421,-3424,[4533856.394,-438248.877],[
    ['p2/1085/-105/b1h31lls~aaa/lot0-2',1,1]
  ]]
]

for(const [seed,i,j,p,faces] of sites)test(seed+' sees the carved return from the approach road',()=>{
  const land=new Land(new World(seed,{cacheScale:.064})),space=new Space()
  const b=land.generate(i,j,0,'explore')
  space.add(b)
  const eye=space.height(p)+1.665,{data}=b.base
  for(const [id,w,c] of faces){
    const room=b.rooms.find(r=>r.id===id),door=b.doors.find(d=>d.id===id)
    const wall=room.walls[w],pane=room.stairs.windows[1][w][c]
    for(let k=0;k<4;k++)assert.equal(b.glass.data[(pane.slot+k)*STRIDE+8],T.pane)
    let visible=0
    for(let k=0;k<data.length;k+=STRIDE){
      if(data[k+8]!==T.frosted||data[k+1]<room.y+room.stairs.rise)continue
      const q=add(b.origin,[data[k],data[k+2]]),v=sub(q,wall.a),d=-dot(v,wall.inward)
      if(Math.abs(dot(v,wall.u)-pane.x)>1.19||Math.abs(d-.283)>.001)continue
      if(space.cast(p,eye,q,data[k+1],.028)>.998)visible++
    }
    assert(visible>=18,id)
    assert(space.solid(door.p,door.y,.271))
    space.open.add(id)
    const inner=space.move(add(door.p,door.out,.78),door.out.map(x=>x*-1.78),door.y,.271)
    assert.equal(space.room(inner,door.y)?.id,id)
  }
  assertNearReplay(land,i,j,b.near)
})
