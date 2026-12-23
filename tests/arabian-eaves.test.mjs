import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,centerBox,dir,dot,line,normal,polygon,rect,sub} from '../src/geo.js'
import {squareEave} from '../src/arabian-eaves.js'
import {outsideWall} from '../src/neighbourhood-view.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const p=[19636701.781,-9470297.142],y=612.937
function block(angle,flip,variant,cold=false){
  const u=dir(angle),out=normal(u).map(v=>v*flip),q=(x,z=0)=>add(add(p,u,x),out,z)
  const windows=Array.from({length:3},(_,k)=>({x:1.5+k*3,level:0,base:y+.81,w:1.65,h:1.7}))
  const w={u,out,q,flip,windows,cols:3,len:9,levels:3,gap:2.15,dy:3.26,plaza:true,store:true,y}
  const a={seed:227,city:{hot:true},pattern:{entrance:variant,windows:variant}}
  const finish={cold,wood:0x7e4633,glaze:0x17576c,stone:0xe7d1ab}
  const court={area:polygon('market',rect(q(4,5),u,42,42),{}),p:q(4,19)}
  const draw=(wall=w,Mesh=Batch,other={})=>{
    const tile={base:new Mesh(p),near:new Mesh(p),courts:[court],h:k=>y+dot(sub(k,p),u)*.011,...other}
    const used=squareEave(tile,a,wall,finish)
    return {tile,used}
  }
  return {w,draw}
}

test('both wall orientations cover a pedestrian path above the window heads and within the measured gap',()=>{
  const found=new Set()
  for(const flip of [-1,1])for(const variant of [0,1,3])for(const cold of [true,false]){
    const {w,draw}=block(.571+variant,flip,variant,cold)
    const paths=[line('walk',[w.q(-1,1),w.q(11,1)],{highway:'footway'})]
    const {tile,used}=draw(w,Batch,{paths}),layout=draw(w,BatchLayout,{paths}).tile
    assert(used)
    for(const k of ['base','near']){
      assert.equal(tile[k].indices.length,layout[k].indices.length)
      assert.equal(tile[k].n,layout[k].n)
      const {data}=tile[k].bake()
      assert(data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE){
        const d=[data[i],data[i+2]],x=dot(d,w.u),z=dot(d,w.out),t=data[i+8]
        assert(x>0&&x<w.len&&z>=-.001&&z<w.gap)
        assert(data[i+1]>y+2.51&&data[i+1]>tile.h(add(p,d))+2.41)
        if(t===T.arch||t===T.fret)assert(data[i+7]<=1)
        if(k==='base'&&[T.boards,T.seam,T.cloth,T.screen].includes(t)){
          found.add(t)
          assert(data[i+4]>.95)
        }
      }
    }
  }
  assert.deepEqual(found,new Set([T.boards,T.screen,T.seam,T.cloth]))
})

test('service stairs, angled traffic, loading shutters, doors and steep ground leave the entire elevation clear',()=>{
  const {w,draw}=block(-.23,-1,2)
  const service=line('lane',[w.q(-3,1.8),w.q(1.05,3.05)],{highway:'service',width:'1.8'})
  for(const change of [{plaza:false},{front:true},{holes:[{door:true}]},{dock:{first:1,last:2}},
    {bay:{}},{gap:.837},{cols:4,len:12},{windows:[{level:0,base:y+1,h:1.79}]}]){
    assert(!draw({...w,...change}).used)
  }
  for(const other of [{courts:[]},{paths:[service]},{h:()=>y+.625}]){
    const {tile,used}=draw(w,Batch,other)
    assert(!used&&tile.base.n+tile.near.n===0)
  }
})

test('three real Kafr al-Salam shops face a clear covered walk while retaining their working street doors',()=>{
  const world=new World('Elsewhere',{cacheScale:.12}),space=new Space()
  const sector=new Land(world).generate(153412,-73987,0)
  space.add(sector)
  const fs=world.query(centerBox(sector.origin,147),19)
  for(const lot of ['6-4','6-2','9-1']){
    const id='p0/368/-177/b1k9128j~aaabbb/lot'+lot
    const f=fs.find(f=>f.id===id),door=sector.doors.find(d=>d.id===id)
    const w=outsideWall(f,2,+f.tags['building:levels'],fs)
    for(const key of ['base','near']){
      const {data}=sector[key]
      let tiles=0
      for(let i=0;i<data.length;i+=STRIDE){
        if(data[i+8]!==T.azulejo)continue
        const d=sub(add(sector.origin,[data[i],data[i+2]]),w.q(0))
        const x=dot(d,w.u),z=dot(d,w.out),h=data[i+1]-door.y
        if(x<0||x>w.len)continue
        if(key==='base'?z>1.55&&z<w.gap&&h>2.4&&h<3.23:
          Math.abs(z-.087)<.002&&h>.28&&h<.674)tiles++
      }
      assert(tiles>=4,id+' '+key)
    }
    for(let x=.62;x<w.len-.62;x+=.379){
      const a=w.q(x,1.1)
      assert(!space.solid(a,space.height(a),.32,1.84),id)
    }
    assert(space.solid(door.p,door.y,.29))
    space.open.add(id)
    const inShop=space.move(add(door.p,door.out,.757),door.out.map(v=>-1.55*v),door.y,.27)
    assert.equal(space.room(inShop,door.y)?.id,id)
  }
})
