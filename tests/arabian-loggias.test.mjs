import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,centerBox,centroid,dir,dot,normal,polygon,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {hillLoggia,loggiaEnd,loggiaFaces} from '../src/arabian-loggias.js'
import {architecture,massing} from '../src/regions.js'
import {cityRoof} from '../src/city-roofs.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {assertNearReplay} from './mesh-replay.mjs'

const origin=[-331299.79,7336412.255],y=1077.347,dy=3.08
function frame(hand,variant,cold,side){
  const u=dir(.841),v=normal(u),levels=variant%2?4:6
  const f=polygon('housing',[[0,0],[17,0],[17,11],[0,11]].map(([x,z])=>add(add(origin,u,x),v,hand*z)),
    {building:'apartments','roof:shape':'flat'})
  const a={quarter:{region:'ar',district:'hillside',form:'walkup'},city:{hot:!cold,frozen:cold},
    trim:0xdbc69b,seed:hand>0?281:18,variant,pattern:{tier:variant}}
  const index=side?loggiaEnd(a,f):0
  const w={...outsideWall(f,index,levels),y,dy,top:y+dy*levels,windows:[],gap:variant%2?1.57:2.15}
  const step=w.len/w.cols
  for(let level=0;level<levels;level++)for(let k=0;k<w.cols;k++)
    w.windows.push({level,k,x:(k+.5)*step,w:step-.5,base:y+level*dy+.81,h:1.7})
  return {a,w,f}
}

test('upper screens clear the widest opening and sit entirely outboard of the roof in either winding',()=>{
  for(const hand of [-1,1])for(const cold of [false,true])for(const side of [false,true])for(let i=0;i<4;i++){
    const {a,w,f}=frame(hand,i,cold,side)
    const bay=hillLoggia(a,w,f)
    const draw=M=>{
      const tile={base:new M(origin),near:new M(origin)},used=new Set()
      const wall=(p,q,b,t,c)=>tile.base.wall(p,q,b,t-b,c,T.ashlar)
      loggiaFaces(a,w,f,wall,null,tile,used,0x653d26)
      assert.equal(used.size,(w.levels-bay.start)*bay.count)
      return tile
    }
    const tile=draw(Batch),layout=draw(BatchLayout),start=sub(w.q(0),origin)
    let arches=0
    for(const part of ['base','near']){
      const {data,indices}=tile[part].bake()
      assert.equal(layout[part].n,tile[part].n)
      assert(data.every(Number.isFinite)&&indices.every(v=>v>=0&&v<tile[part].n))
      const points=[]
      for(let k=0;k<data.length;k+=STRIDE){
        const v=sub([data[k],data[k+2]],start),x=dot(v,w.u),z=dot(v,w.out),h=data[k+1]
        assert(x>2.6&&x<w.len-2.6&&z>=-.001&&z<w.gap*.5)
        assert(h>y+5.6&&h<=w.top+1.53+.188*(i%3))
        if(h>w.top)assert(z>.23)
        if(data[k+8]===T.arch){
          assert(data[k+6]>=0&&data[k+6]<=1&&data[k+7]>=0&&data[k+7]<=1)
          arches++
        }
        points.push({x,h})
      }
      for(let j=0;j<indices.length;j+=3){
        const tri=[points[indices[j]],points[indices[j+1]],points[indices[j+2]]]
        for(const o of w.windows){
          const clear=tri.every(p=>p.x<=o.x-o.w/2)||tri.every(p=>p.x>=o.x+o.w/2)||
            tri.every(p=>p.h<=o.base)||tri.every(p=>p.h>=o.base+o.h)
          assert(clear,'covered sash at '+o.level+' / '+o.k)
        }
      }
    }
    assert.equal(arches,cold?0:4*bay.count*(w.levels-bay.start))
  }
})

test('only a clear chosen flank can turn the arcade and only below an existing roof crest',()=>{
  const {a,w,f}=frame(1,1,true,true)
  assert(hillLoggia(a,w,f))
  for(const change of [{gap:1.569},{streetGap:.872},{index:3},{index:2},{cols:2},{levels:3},{roof:{rise:1.3}}])
    assert(!hillLoggia(a,{...w,...change},f))
  const other={...f,tags:{...f.tags,'roof:shape':'hipped'}}
  assert(!hillLoggia(a,w,other))
  assert(!hillLoggia({...a,quarter:{...a.quarter,form:'terrace'}},w,f))
})

const sites=[
  ['Halcyon',-3770,-93495,'p0/-9/-224/b1cffuw7~bbbbaba/lot5-3'],
  ['Elsewhere',106752,5402,'p0/256/13/b123uyre~baaabbb/lot3-1'],
  ['Halcyon',-182373,-28376,'p0/-437/-68/b15y5yxl~aba/lot5-0']
]
for(const [seed,i,j,id] of sites)test('street and horizon surveys place the same gallery at '+id,()=>{
  const world=new World(seed,{cacheScale:.064}),land=new Land(world),b=land.generate(i,j,0,'explore')
  const box=centerBox(add(b.origin,[64,64]),168),room=b.rooms.find(r=>r.id===id)
  const {data}=b.base
  let source
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,box,zoom),f=fs.find(g=>g.id===id)
    const {height,levels}=massing(f),p=centroid(f.p),a=architecture(world,f,p)
    const roof=cityRoof(f,p,a,levels),wall=outsideWall(f,0,levels,fs)
    assert(!roof.rise)
    const plan=hillLoggia(a,{...wall,y:room.y,top:room.top,dy:height/levels,roof},f)
    const points=[],indices=[]
    districtOutline(f,a,room.y,height,levels,b.origin,(...p)=>points.push(p)-1,indices,fs,roof)
    assert(indices.every(k=>k>=0&&k<points.length))
    assert(points.some(p=>Math.abs(p[1]-plan.height)<.001))
    if(source)assert.deepEqual(points,source)
    else for(const [x,y,z] of points){
      let seen=false
      for(let k=0;k<data.length;k+=STRIDE){
        if(Math.abs(x-data[k])+Math.abs(y-data[k+1])+Math.abs(z-data[k+2])<.001){seen=true;break}
      }
      assert(seen,id+' missing an upper corner '+[x,y,z])
    }
    source=points
  }
  assertNearReplay(land,i,j,b.near)
})
