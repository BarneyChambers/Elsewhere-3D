import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,dist,dot,facing,lerp,normal,right,sub,tile} from '../src/geo.js'
import {shopCamera} from '../src/door-leaf.js'
import {interiorLights} from '../src/interior-services.js'
import {fixtureLights} from '../src/local-lights.js'
import {Batch,STRIDE} from '../src/mesh.js'

const sector=new Land(new World('Birch')).generate(...[9988981.2,11346486.2].map(tile),0,'explore')
const room=sector.rooms.find(r=>r.name==='24 北浜小路'&&r.business==='cafe')
const space=new Space()
space.add(sector)

test('Copper Kettle side window pier clears a full turn from both shoulders',()=>{
  const {a,u,out,piers,levels}=sector.solids.find(s=>s.glazing?.room===room.id&&s.glazing.wall===7).glazing
  const post=piers.find(p=>p.x>levels[0][2].x&&p.x<levels[0][3].x)
  assert(levels[0][2].boards&&!levels[0][3].boards)
  const y=room.y+1.23,high=3.38*Math.sin(8*Math.PI/180)
  for(const side of [-1,1])for(const offset of [-.45,0,.45]){
    const p=add(add(a,u,post.x+offset),out,.385)
    let last
    for(let deg=0;deg<=360;deg++){
      const yaw=deg*Math.PI/180
      const q=add(add(p,right(yaw),side*.46),facing(yaw),-3.38*Math.cos(8*Math.PI/180))
      const trim=shopCamera(space,p,y,q,high)
      const k=Math.max(.016,Math.min(trim,space.cast(p,y,q,y+high,.21)))
      const eye=lerp(p,q,k)
      // Check the entire shortened ray, including any intermediate
      // camera position during the damped recovery from a close wall.
      for(let i=1;i<=24;i++){
        const v=sub(lerp(p,eye,i/24),a)
        if(Math.abs(dot(v,u)-post.x)<post.half+.06)assert(dot(v,out)>.32,`trim at ${deg}°`)
      }
      if(last)assert(dist(last,eye)<.7,`abrupt change at ${deg}°`)
      if(offset===.45&&side===1&&deg===173)assert(dist(p,eye)>2.8)
      last=eye
    }
  }
})

test('the camera can still travel through the open café entrance',()=>{
  const {p,out,id}=sector.doors.find(f=>f.id===room.id)
  const start=add(p,out,.8),end=add(p,out,-.8),q=end.slice(),y=room.y+1.3
  assert(space.cast(start,y,q,y,.21)<1)
  space.open.add(id)
  try{
    assert.equal(shopCamera(space,start,y,q,0),1)
    assert.deepEqual(q,end)
    assert.equal(space.cast(start,y,q,y,.21),1)
  }finally{space.open.delete(id)}
})

test('the café keeps climbable tables, attached shades and working light switches',()=>{
  const tables=room.fittings.filter(f=>f.type==='dining')
  const lamps=room.luminaires.filter(f=>f.kind==='pendant'&&f.group==='dining')
  assert(tables.length>=8&&lamps.length>=4)
  for(const f of tables){
    assert(Math.abs(space.topAt(f.p,room.y+1)-room.y-f.h)<.001)
    for(const l of lamps){
      const d=sub(l.p,f.p)
      // Footprint overhang, player radius, then shade radius.
      const gap=Math.max(Math.abs(dot(d,f.u))-f.w/2,Math.abs(dot(d,normal(f.u)))-f.d/2)
      assert(gap>.385+.3+.289)
    }
  }
  for(const l of lamps){
    const m=new Batch(l.p)
    interiorLights(m,{...room,switch:null,luminaires:[l]},room.finish)
    let low=Infinity,high=-Infinity
    for(let i=1;i<m.n*STRIDE;i+=STRIDE){
      low=Math.min(low,m.data[i]-room.y)
      high=Math.max(high,m.data[i]-room.y)
    }
    assert(low>1.78+4.08**2/(2*12.25),'a standing jump clears the bulb')
    assert(Math.abs(high-room.stairs.ceiling)<.003,'pendant rose meets ceiling')
    const g={p:l.p,mode:'survival',rules:{power:1},clock:90}
    const on=[],off=[]
    fixtureLights(on,g,room)
    assert(on.some(f=>f.p===l.p&&Math.abs(f.y-room.y-l.h+.066)<.001))
    fixtureLights(off,{...g,unlit:{[room.id]:true}},room)
    assert.deepEqual(off,[])
  }
})
