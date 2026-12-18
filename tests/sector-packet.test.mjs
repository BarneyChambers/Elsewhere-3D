import test from 'node:test'
import assert from 'node:assert/strict'
import {packObstacles,packSectorObstacles,unpackObstacles} from '../src/sector-packet.js'

function block(n,h){
  const x=11945503.376+n,z=-11107917.4+n
  const shape=[[x,z],[x+.04,z-.001],[x+.04,z+.31],[x,z+.311]]
  return shape.map((a,j)=>({
    a,b:shape[(j+1)&3],y:n?311.369:-0,h,door:null,r:.055,entity:'furniture/'+n,
    ...(h<=1.25?{shape}:{})
  }))
}
const batch=()=>Array.from({length:20},(_,i)=>block(i,i%2?1.25:1.250001)).flat()

test('compact sector obstacles retain exact coordinates, side order and shared low-object shapes',()=>{
  const source=batch(),transfer=[]
  const packet=packObstacles(source,transfer)
  assert.equal(packet.rows.length,20)
  assert.equal(packet.boxes.length,200)
  assert.deepEqual(transfer,[packet.boxes.buffer])
  const next=unpackObstacles(structuredClone(packet,{transfer}))
  assert.equal(packet.boxes.byteLength,0)
  assert.deepEqual(next,source)
  for(let i=0;i<next.length;i+=4)for(let j=0;j<4;j++){
    const s=next[i+j]
    assert.equal(s.b,next[i+((j+1)&3)].a)
    if(s.shape){
      assert.equal(s.shape,next[i].shape)
      assert.equal(s.shape[j],s.a)
    }
  }
})

test('doors and extended, tagged or incomplete walls keep their original object graph',()=>{
  const source=batch(),special=[]
  for(const change of [
    s=>s.garden=true,s=>s.loose={id:'cafe'},s=>s.r=.12,s=>s.door='entrance',
    s=>s.entity='other',s=>s.a=s.a.slice(),s=>s.y=0,s=>s.shape=[...s.shape]
  ]){
    const sides=block(0,1)
    change(sides[2])
    source.splice(4,0,...sides)
    special.push(...sides)
  }
  const door={a:[2,3],b:[2,4],y:0,h:2,door:'entry',r:.055}
  source.unshift(door)
  source.push(...block(22,3).slice(0,3))
  const transfer=[]
  const solids=packObstacles(source,transfer)
  assert.equal(solids.boxes.length,200)
  const next=structuredClone({solids,special,door},{transfer})
  const result=unpackObstacles(next.solids)
  assert.deepEqual(result,source)
  assert.equal(result[0],next.door)
  for(const s of next.special)assert.ok(result.includes(s))
})

test('sparse and unmodified packets need no additional transfer',()=>{
  for(const solids of [[],block(0,1),Array(70).fill({door:'a'}),batch().map(s=>({...s,garden:true}))]){
    const transfer=[]
    assert.equal(packObstacles(solids,transfer),solids)
    assert.equal(transfer.length,0)
  }
})

test('truncated, miscounted and partially transferred obstacle groups fail before integration',()=>{
  const packet=packObstacles(batch(),[])
  const cases=[
    {boxes:new Uint8Array(200)},{boxes:new Float64Array(199)},
    {boxes:new Float64Array(190)},{rows:[...packet.rows.slice(1),{}]},
    {rows:[...packet.rows,null]},{rows:[...packet.rows,9]},
    {levels:[[null]]},{panes:new Float64Array(5)},{levels:null,panes:null},
    {levels:[[null]],panes:new Float64Array(4)},
    {levels:[null],panes:new Float64Array(5)}
  ]
  for(const patch of cases)assert.throws(()=>unpackObstacles({...packet,...patch}),/sector/)
})

test('anonymous low props pack without turning adjoining walls into obstacles',()=>{
  const props=Array.from({length:16},(_,i)=>block(i,.52)).flat()
  const walls=block(17,2),garden=block(18,1)
  const solids=[...props,...walls,...garden],transfer=[]
  for(const side of solids)delete side.entity
  garden[2].garden=true
  const packet=packObstacles(solids,transfer)
  assert.equal(packet.boxes.length,160)
  const copy=structuredClone({packet,walls,garden},{transfer})
  const next=unpackObstacles(copy.packet)
  assert.deepEqual(next,solids)
  assert.equal(next[0].shape,next[3].shape)
  assert.equal(next[2].a,next[0].shape[2])
  assert.equal(next[64],copy.walls[0])
  assert.equal(next[68],copy.garden[0])
})

test('worker transfers pane coordinates once, preserving shared floor and collision arrays',()=>{
  const row=n=>Array.from({length:32},(_,i)=>({x:i*1.55,w:1.192,b:.82,h:1.41,slot:n+i*4}))
  const holes=row(0),upper=row(128),mixed=row(256),boarded=row(384)
  mixed[0]={x:0,w:1.1,b:0,h:2.37,door:true}
  boarded[1].boards=[[.91,.15]]
  const levels=[holes,upper]
  levels[3]=mixed
  levels[4]=boarded
  const wall={...block(23,18)[0],glazing:{levels}}
  const room={walls:[{holes}],stairs:{windows:[[],[upper]]}}
  const data={solids:[wall,{...wall},...batch()],rooms:[room]}
  const expected=structuredClone(data),transfer=[]
  packSectorObstacles(data,transfer)
  assert.equal(data.solids.panes.length,64*5)
  assert.equal(data.solids.levels.length,2)
  assert.equal(transfer.length,2)
  const next=structuredClone(data,{transfer})
  assert.equal(data.solids.panes.byteLength,0)
  next.solids=unpackObstacles(next.solids)
  assert.deepEqual(next,expected)
  const cuts=next.solids[0].glazing.levels
  assert.equal(cuts,next.solids[1].glazing.levels)
  assert.equal(cuts[0],next.rooms[0].walls[0].holes)
  assert.equal(cuts[1],next.rooms[0].stairs.windows[1][0])
})
