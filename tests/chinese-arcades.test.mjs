import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtPalette} from '../src/district-palette.js'
import {arcadePlan,arcadeWall,canBear,seatPiers} from '../src/chinese-arcades.js'
import {shopParapet} from '../src/chinese-shophouses.js'
import {exterior} from '../src/neighbourhood-walls.js'
import {Land} from '../src/tiles.js'
import {segDist2,tile} from '../src/geo.js'

const address={'addr:housenumber':'10',building:'retail'}
const palette=k=>districtPalette({block:k*512,seed:704+k*127,variant:k%4,pattern:{entrance:k%4,crown:k}},
  {district:'arcade',region:'zh',form:'market'},k%2?'brick':'plaster')

function facade(len,gap,mid=len*.5,y=78.6){
  const levels=3,dy=3.18,cols=Math.max(1,Math.floor(len/2.7)),dw=1.83,dx=len/cols
  const w={q:(x,d=0)=>[x,d],u:[1,0],out:[0,1],flip:1,len,y,levels,dy,cols,dw,mid,store:true,front:true,gap,
    door:{},open:gap>.73,title:'高源餐厅',type:'restaurant',number:'10',windows:[],top:y+levels*dy}
  for(let k=0;k<cols;k++)for(let level=0;level<levels;level++){
    const x=dx*(k+.5),width=Math.min(dx-.5,level?2.5:3.5)
    if(!level&&Math.abs(x-mid)<width/2+dw/2+.24)continue
    w.windows.push({k,level,x,w:width,base:y+level*dy+(level?.81:.45),h:level?1.7:1.83,retail:!level})
  }
  return w
}
function block(C,w){
  const labels=[],solids=[]
  return {base:new C(),near:new C(),paths:[],entrances:[],lampPoints:[],vehicles:[],spawns:[],
    h:()=>w.y,fixtures:[],containers:[],solids,labels,label(...args){labels.push(args)},
    solid(a,b,y,h,door,r){solids.push({a,b,y,h,door,r})}}
}

test('arcades fit the surveyed storefront, retain the door gap and keep real window cuts clear',()=>{
  const types=new Set(),surfaces=new Set()
  for(let k=0;k<5;k++)for(const gap of [.22,.42,.571,.912,1.21,1.712,2.15]){
    for(const [len,mid] of [[2.81,1.29],[5.41,3.33],[8.94,4.43],[13.84,8.52],[21.61,3.16]]){
      const a=palette(k),w=facade(len,gap,mid)
      assert.equal(exterior(a),arcadeWall)
      types.add(a.arcade)
      const draw=C=>{
        const t=block(C,w)
        arcadeWall(t,{tags:address},a,w)
        if(t.arcadePiers)seatPiers(t)
        return t
      }
      const render=draw(Batch),layout=draw(BatchLayout)
      if(gap>.49)assert.equal(render.labels[0][5],w.title)
      const cuts=[...w.windows,{x:mid,w:w.dw,h:2.37,base:w.y}]
      for(const mesh of ['base','near']){
        assert.equal(render[mesh].n,layout[mesh].n)
        assert.equal(render[mesh].indices.length,layout[mesh].indices.length)
        const {data}=render[mesh].bake()
        for(let i=0;i<data.length;i+=STRIDE){
          const x=data[i],y=data[i+1],z=data[i+2]
          const bad=()=>[k,gap,len,mid,x,y-w.y,z,data[i+8]].join(' / ')
          if(!Number.isFinite(x+y+z)||z>gap||z<-.004||x<-.004||x>len+.004)assert.fail(bad())
          surfaces.add(data[i+8])
          if(z<.418)for(const c of cuts){
            if(Math.abs(x-c.x)<c.w*.5-.002&&y>c.base+.002&&y<c.base+c.h-.002)assert.fail('aperture '+bad())
          }
          if(z>.3&&Math.abs(x-mid)<w.dw*.5+.135&&y<w.y+2.131)assert.fail('door '+bad())
        }
      }
      if(w.door.awning){
        assert.equal(w.door.awning.p[1],w.door.awning.depth)
        assert.ok(w.door.awning.span<len&&w.door.shopLamp.p[1]<w.door.awning.depth)
      }
    }
  }
  assert.deepEqual([...types],['arch','gallery','streamline','beam'])
  for(const type of [T.frosted,T.ceramic,T.brass,T.iron,T.shopLamp])assert.ok(surfaces.has(type))
})

test('street and horizon read the same stepped parapets and leave existing pitched roofs open',()=>{
  const w=facade(13,2.15)
  for(let k=0;k<5;k++){
    const a=palette(k),t=block(Batch,w)
    arcadeWall(t,{tags:address},a,w)
    const data=t.base.bake().data,corner=(x,y,z)=>[x,y,z].map(v=>v.toFixed(3)).join('/')
    const points=new Set()
    for(let i=0;i<data.length;i+=STRIDE)points.add(corner(data[i],data[i+1],data[i+2]))
    const top=shopParapet(a,w,(a,b,c,d)=>{
      for(const p of [a,b,c,d])assert.ok(points.has(corner(...p)))
    })
    assert.equal(!!top,a.arcade!=='beam')
    assert.equal(shopParapet(a,{...w,pitched:true},()=>assert.fail()),undefined)
  }
})

test('a column gives way to the entrance, public path, loot or vehicle before claiming ground',()=>{
  const w=facade(12.6,2.15),a=palette(0)
  w.bay={offset:-3.7,w:2.73}
  const plan=arcadePlan(a,w)
  const {posts,d}=plan
  assert.ok(posts.length>=2)
  for(const x of posts){
    assert.ok(Math.abs(x-w.mid)>1.54)
    assert.ok(Math.abs(x-w.mid-w.bay.offset)>w.bay.w/2+.76)
  }
  const x=posts[0],z=d-.178,p=w.q(x,z)
  const t=block(Batch,w)
  assert.ok(canBear(t,w,x,z))
  t.paths.push({p:[[0,z+.93],[20,z+.93]],tags:{highway:'footway'}})
  assert.ok(!canBear(t,w,x,z))
  t.paths.length=0
  t.entrances.push({p:[p]})
  assert.ok(!canBear(t,w,x,z))
  t.entrances.length=0
  t.lampPoints.push({p:[p]})
  assert.ok(!canBear(t,w,x,z))
  t.lampPoints.length=0
  arcadeWall(t,{tags:address},a,w)
  t.containers.push({p})
  t.vehicles.push({p:w.q(posts.at(-1),z)})
  seatPiers(t)
  for(const s of t.solids)assert.ok(segDist2(p,s.a,s.b)>1.3)
  assert.equal(t.solids.length,posts.length-2)
})

test('the 高湾 covered walk keeps its travelling trunk and its collision in both detail passes',()=>{
  const land=new Land(new World('Salt-1XQQGTC'))
  const p=[3725788.099,-4977953.585]
  const key=p.map(tile)
  const result=land.generate(...key,0)
  const replay=land.generate(...key,0,'near')
  assert.deepEqual(replay.data,result.near.data)
  assert.deepEqual(replay.indices,result.near.indices)
  const trunk=result.containers.find(x=>x.id==='p0/70/-93/bpoqi1z~bbbabb/s/1/22/4/chest')
  assert.equal(trunk?.name,'Travelling trunk')
  const store=result.doors.filter(d=>d.shopLamp&&d.awning&&d.name?.match(/[\u3400-\u9fff]/))
  assert.ok(store.length)
  for(const door of store)for(const s of result.solids)if(s.r===.157){
    assert.ok(segDist2(door.p,s.a,s.b)>2.47)
    assert.ok(segDist2(trunk.p,s.a,s.b)>1.31)
  }
})
