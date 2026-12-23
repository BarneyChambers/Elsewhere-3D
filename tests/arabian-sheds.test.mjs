import test from 'node:test'
import assert from 'node:assert/strict'
import {assertNearReplay} from './mesh-replay.mjs'
import {World} from '../Elsewhere/src/world.js'
import {gardenProps} from '../src/garden-props.js'
import {add,basis,dist,dot,normal,polygon,rect,sub} from '../src/geo.js'
import {blockShed,gardenShed} from '../src/local-sheds.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtLeaf,gateLeaf} from '../src/neighbourhood-doors.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'

const world=new World('Salt-1XQQGTC')
const stores=[
  ['p1/-1248/1122/b1jk61v2~aba/shed','ar/date/grille',T.limewash],
  ['p1/-706/268/bamxv0q~abb/shed','ar/cedar/panel',T.ashlar],
  ['p0/146/-366/b1ld6xwx~aabbabb/shed','ar/teal/louver',T.limewash],
  ['p1/-707/-996/b10qs7p3~aaabba/shed','ar/indigo/louver',T.limewash]
]
const p=[-19594478,17620714],u=[.6,.8],v=normal(u),q=basis(p,u),y=1928.86
const store=id=>polygon(id,rect(p,u,7,4),{building:'shed'})
const tile=(C=Batch)=>({base:new C(p),near:new C(p),seed:1207,labels:[],h:([x])=>y+(x-p[0])*.08,
  label(...args){this.labels.push(args)}})

function vertices(m){
  const {data,indices}=m.bake()
  assert(data.every(Number.isFinite)&&indices.every(i=>i<m.n))
  return Array.from({length:m.n},(_,i)=>Array.from(data.subarray(i*STRIDE,i*STRIDE+3)))
}

test('only ordinary block stores inherit the local finish, keeping the original roof plan',()=>{
  const f=store(stores[0][0]),plan={rise:0,colour:0x835448}
  for(const extra of [{propertyId:'yard'},{tags:{...f.tags,'roof:material':'slate'}},{tags:{...f.tags,name:'مخزن'}},
    {port:true},{id:f.id.replace('/b1jk61v2~aba/','/port/')},{p:rect(p,u,6,4)}])
    assert.equal(blockShed(world,{...f,...extra},plan),undefined)
  assert.equal(blockShed(world,f,plan,{model:{}}),undefined)
  for(const roof of [{rise:.4},{main:{}},{utility:{}},{shell:{}}])assert.equal(blockShed(world,f,roof),undefined)
  assert.deepEqual(plan,{rise:0,colour:0x835448})
  for(const [id,,skin] of stores){
    const plan={rise:0,colour:0x835448},hall=blockShed(world,store(id),plan)
    assert.equal(hall.finish.tex,skin)
    assert.equal(hall.rise,0)
    assert.equal(plan.rise,0)
    assert.equal(plan.colour,0x835448)
    assert.equal(plan.finish.colour,hall.store.cover)
  }
})

test('only the original centred plant takes louvers, and rotated roof edges agree at both distances',()=>{
  for(const [id] of stores){
    const hall=blockShed(world,store(id),{}),far=[],indices=[]
    const render=unit=>{
      const t=tile(),room=unit&&{roofObstacles:[unit]},before=structuredClone(room)
      buildVenue(t,hall,y,()=>assert.fail('unexpected reservation'),room)
      assert.deepEqual(room,before)
      return t
    }
    const empty=render()
    for(const unit of [[p,u,1.174,.85],[p,v,1.175,.85],[q(0,.2),u,1.175,.85]]){
      const other=render(unit)
      assert.deepEqual(other.base.bake(),empty.base.bake())
      assert.deepEqual(other.near.bake(),empty.near.bake())
    }
    const live=render([p,u,1.175,.85])
    for(const band of ['base','near']){
      const trim=vertices(live[band]).slice(empty[band].n)
      assert(trim.length>0)
      for(const [x,h,z] of trim){
        const a=Math.abs(dot([x,z],u)),b=Math.abs(dot([x,z],v))
        assert(a<=1.175&&b<=.85&&h>y&&h<y+.71)
        assert(a>1.1||b>.825)
      }
    }
    const corners=new Set(vertices(empty.base).map(c=>c.join()))
    venueSkyline(hall,y,p,(x,h,z)=>far.push([x,h,z].map(Math.fround))-1,indices)
    assert(indices.length&&indices.every(i=>i>=0&&i<far.length))
    for(const c of far)assert(corners.has(c.join()))
  }
})

test('painted surrounds keep each window and the swinging tool-room door clear at mountain height',()=>{
  for(const [id,leaf] of stores){
    const f=store(id),hall=blockShed(world,f,{})
    for(const [index,len] of [7,4,7,4].entries()){
      const front=index===0,mid=len*.5,dw=1.42
      const o=front?{x:mid,w:dw,base:y,h:2.37}:{x:mid,w:2.3,base:y+.81,h:.94,level:0}
      const wall={q,u,index,len,mid,y,top:y+3.42,flip:1,dw,front,windows:front?[]:[o]}
      const t=tile(),door={id,tags:f.tags,w:dw}
      hall.front(t,f,hall,wall,'',door)
      for(const m of [t.base,t.near]){
        const pts=vertices(m).map(([x,h,z])=>[dot([x,z],u),h])
        for(let k=0;k<m.indices.length;k+=3){
          const tri=m.indices.slice(k,k+3).map(i=>pts[i])
          assert(tri.every(([x])=>x<o.x-o.w*.5+.001)||tri.every(([x])=>x>o.x+o.w*.5-.001)||
            tri.every(([,h])=>h<o.base+.001)||tri.every(([,h])=>h>o.base+o.h-.001))
        }
      }
      if(front){
        assert.equal(districtLeaf(door),leaf)
        assert(gateLeaf(leaf).data.every(Number.isFinite))
        assert.equal(t.labels[0][5],'مخزن الأدوات')
        assert(t.labels[0][8].rtl)
      }else assert.equal(door.shedLeaf,undefined)
    }
  }
})

test('garden stores fit the rotated prop, carry the hasp on the search side and preserve the plot draw',()=>{
  const [w,h,d]=gardenProps.shed,peaks=new Set()
  for(const quarter of ['coastal/merchant','hillside/terrace','courts/row','villas/villa']){
    const g={id:'plot',f:{tags:{'elsewhere:district':'ar/'+quarter}},r:()=>assert.fail('extra draw')}
    const t=tile(),layout=tile(BatchLayout)
    for(const target of [t,layout])assert(gardenShed(target,g,p,u,y))
    for(const band of ['base','near']){
      const m=t[band]
      assert.equal(m.n,layout[band].n)
      assert.equal(m.indices.length,layout[band].indices.length)
      const pts=vertices(m)
      assert(pts.length<320)
      if(band==='base')peaks.add(Math.max(...pts.map(c=>c[1])))
      else assert(pts.some(([x,b,z])=>Math.abs(dot([x,z],u))<.08&&dot([x,z],v)<-1.19&&Math.abs(b-y-1.18)<.08))
      for(const [x,b,z] of pts)assert(Math.abs(dot([x,z],u))<w*.5&&Math.abs(dot([x,z],v))<d*.5&&b>y&&b<y+h)
    }
  }
  assert.equal(peaks.size,4)
})

function enter(t,space,id){
  const e=t.doors.find(o=>o.id===id),room=t.rooms.find(o=>o.id===id)
  const start=add(e.p,e.out,1.18),end=add(e.p,e.out,-.84)
  assert.equal(room.walls.flatMap(w=>w.holes).filter(h=>h.slot!==undefined).length,3)
  assert.equal(t.containers.filter(c=>c.room===id&&c.kind==='tools').length,3)
  assert(space.solid(e.p,e.y))
  space.open.add(id)
  assert(dist(space.move(start,sub(end,start),e.y),end)<.02)
  assert.equal(space.room(end,e.y)?.id,id)
  return room
}

test('a courtyard tool room keeps its roof unit and independent garden searches after a late detail load',()=>{
  const land=new Land(world),space=new Space(),id=stores[0][0]
  const t=land.generate(-153082,137662,0,'explore')
  space.add(t)
  assertNearReplay(land,-153082,137662,t.near)
  assert.deepEqual(enter(t,space,id).roofObstacles[0].slice(2),[1.175,.85])
  assert(t.labels.some(l=>l.text==='مخزن الأدوات'&&l.style.rtl))
  const tools=t.containers.find(c=>c.id===id.slice(0,-5)+'/lot0-1/shed')
  const shed=t.scenery.find(m=>m.key==='shed'&&dist(m.p,tools.p)<2)
  assert(shed.baked)
  assert.equal(tools.kind,'tools')
  assert.equal(tools.y,shed.y+1.18)
  assert(Math.abs(dist(shed.p,tools.p)-gardenProps.shed[2]*.52)<.001)
  assert.equal(t.solids.filter(s=>s.garden&&s.y===shed.y&&s.h===gardenProps.shed[1]).length,4)
})

test('a coastal workshop stays accessible through an entrance owned by the next sector',()=>{
  const land=new Land(new World('Elsewhere')),space=new Space()
  const t=land.generate(135146,177210,0,'explore'),id='p1/1102/1445/bgjlbdi~aaaba/shed'
  space.add(t)
  space.add(land.generate(135147,177210,0,'explore'))
  assert.equal(enter(t,space,id).roofObstacles,undefined)
})
