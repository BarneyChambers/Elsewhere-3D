import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,bounds,dir,dot,normal,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {laneWindow} from '../src/arabian-lanes.js'
import {courtFinish} from '../src/arabian-bays.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[-4352489.255,313267.408],y=253.613,dy=3.24
const f={tags:{building:'house'}}
const cases=[
  ['coastal','merchant',{},4,1],['coastal','merchant',{frozen:true},3,2],
  ['courts','homestead',{arid:true},2,5],['courts','row',{},3,3],['courts','walkup',{},5,7],
  ['hillside','terrace',{mountain:true},3,4],['hillside','walkup',{frozen:true},5,5]
]

function wall([district,form,city,levels,cols],hand=1,gap=2.15){
  const a={quarter:{region:'ar',district,form},city,seed:7131,block:129,trim:0xf3e7ce,ink:0x493b24}
  const u=dir(1.57+cols*.324),out=normal(u).map(x=>x*hand),len=cols*2.807
  const q=(x,d=0)=>add(add(origin,u,x),out,d)
  const windows=[]
  for(let level=0;level<levels;level++)for(let k=0;k<cols;k++){
    windows.push({x:(k+.5)*len/cols,w:1.679,h:1.7,k,level,base:y+level*dy+.81})
  }
  const w={q,u,out,index:3,levels,cols,len,windows,home:true,y,dy,top:y+levels*dy,gap,facing:0}
  return {a,w,finish:courtFinish(a)}
}

function mesh(M=Batch){return {base:new M(origin),near:new M(origin)}}

test('splayed screens leave the sash, rain pipe, eave and opposing lane clear on either winding',()=>{
  const materials=new Set()
  for(const item of cases)for(const gap of [1.09,2.15])for(const hand of [-1,1]){
    const {a,w,finish}=wall(item,hand,gap),t=mesh(),layout=mesh(BatchLayout)
    const cut=laneWindow(t,f,a,w,finish)
    assert(w.windows.includes(cut))
    assert.equal(laneWindow(layout,f,a,w,finish),cut)
    assert(t.base.indices.length+t.near.indices.length<=(finish.hill?92:24)*3)
    for(const layer of ['base','near']){
      const {data,indices}=t[layer].bake(),points=[]
      assert.equal(t[layer].n,layout[layer].n)
      assert.equal(indices.length,layout[layer].indices.length)
      assert(indices.every(i=>i>=0&&i<t[layer].n)&&data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE){
        const p=[data[i],data[i+2]],x=dot(p,w.u),d=dot(p,w.out),h=data[i+1],m=data[i+8]
        assert(x>.38&&x<w.len-.38&&d>=-.0001&&d<gap*.5)
        assert(h>y+dy+.17&&h<w.top-.45)
        if(m===T.fret||m===T.arch)assert(data[i+7]>=0&&data[i+7]<=1)
        materials.add(m)
        points.push([x,h])
      }
      for(let i=0;i<indices.length;i+=3){
        const [l,b,r,h]=bounds([points[indices[i]],points[indices[i+1]],points[indices[i+2]]])
        assert(!w.windows.some(o=>l<o.x+o.w*.5-.001&&r>o.x-o.w*.5+.001&&b<o.base+o.h-.001&&h>o.base+.001))
      }
    }
  }
  for(const material of [T.woodwork,T.screen,T.fret,T.azulejo,T.arch,T.louver,T.frosted])assert(materials.has(material))
})

test('privacy bays skip the main gallery, shop awning, blind return and obstructed passage',()=>{
  const {a,w,finish}=wall(cases[1])
  for(const change of [{index:0},{front:true},{facing:.91},{levels:1},{gap:.98},{dock:true},{windows:[]},
    {windows:w.windows.map(o=>({...o,w:2.429}))}]){
    const t=mesh()
    assert.equal(laneWindow(t,f,a,{...w,...change},finish),undefined)
    assert.equal(t.base.n+t.near.n,0)
  }
  const mixed={...w,home:false,store:true}
  assert(!laneWindow(mesh(),{tags:{building:'retail'}},a,mixed,finish))
  assert(laneWindow(mesh(),f,a,mixed,finish).level>0)
})

test('both returns on a merchant house in كفر الضياء read from the road above the working entrance',()=>{
  const land=new Land(new World('Lemon Press',{cacheScale:.064})),space=new Space()
  const i=-34004,j=2447,block=land.generate(i,j,0,'explore')
  space.add(block)
  const id='p1/-277/20/b1p89b0v~a/lot0-8',street=[-4352491.592,313251.741]
  const door=block.doors.find(d=>d.id===id),room=block.rooms.find(r=>r.id===id)
  const eye=space.height(street)+1.665,{data}=block.base
  for(const [index,col] of [[1,0],[2,1]]){
    const wall=room.walls[index],pane=room.stairs.windows[1][index][col]
    for(let k=0;k<4;k++)assert.equal(block.glass.data[(pane.slot+k)*STRIDE+8],T.pane)
    let visible=0
    for(let k=0;k<data.length;k+=STRIDE){
      if(data[k+8]!==T.screen||data[k+1]<room.y+room.stairs.rise)continue
      const p=add(block.origin,[data[k],data[k+2]]),v=sub(p,wall.a),d=-dot(v,wall.inward)
      if(Math.abs(dot(v,wall.u)-pane.x)>1.19||d<.59||d>.82)continue
      if(space.cast(street,eye,p,data[k+1],.028)>.998)visible++
    }
    assert(visible>=4)
  }
  assert(space.solid(door.p,door.y,.271))
  space.open.add(id)
  const inner=space.move(add(door.p,door.out,.78),door.out.map(x=>x*-1.78),door.y,.271)
  assert.equal(space.room(inner,door.y)?.id,id)
  assertNearReplay(land,i,j,block.near)
})
