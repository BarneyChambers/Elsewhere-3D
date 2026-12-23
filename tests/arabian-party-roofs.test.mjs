import assert from 'node:assert/strict'
import test from 'node:test'
import {add,dir,dot,normal,polygon,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {roofPlan} from '../src/roofline.js'
import {roofHeight} from '../src/roof-height.js'
import {outsideWall} from '../src/facade-space.js'
import {partyRoof} from '../src/arabian-party-roofs.js'
import {districtRoof} from '../src/district-roofs.js'

const origin=[-3925579.324,1833117.734],top=108.546
const stone={city:{mountain:true},quarter:{region:'ar',district:'hillside',form:'terrace'},
  trim:0xece1cc,c:0xc7b398,ink:0x44362b,seed:928,block:412}

function attached(shape,hand,index,bent=false){
  const u=dir(.916),out=normal(u)
  const ring=bent?[[0,0],[12,0],[12,6],[17,6],[17,13],[0,13]]:[[0,0],[17,0],[17,11],[0,11]]
  const ps=ring.map(([x,z])=>add(add(origin,u,x),out,z*hand))
  const f=polygon('row',ps,{building:'house','roof:height':'3.51','building:levels':'2','roof:shape':shape})
  const {q,len}=outsideWall(f,index,2),roof=roofPlan(f)
  const next=polygon('neighbour',[q(.35),q(.35,7),q(len-.35,7),q(len-.35)],f.tags)
  const w={...outsideWall(f,index,2,[next]),roof,top}
  const room={id:f.id,p:f.p,top,roof:{shape,height:'3.51',building:'house'}}
  return {w,room,f,next}
}

function fittings(f,w,blocks,M=Batch){
  const tile={base:new M(origin),near:new M(origin)}
  partyRoof(stone,f,w,blocks,tile)
  return tile
}

test('stepped fire walls follow the pitch across attached hips, gables and folded wings',()=>{
  for(const shape of ['gabled','hipped','half-hipped'])for(const hand of [-1,1]){
    for(const [index,bent] of [[1,false],[2,false],[1,true],[5,true]]){
      const {f,w,next,room}=attached(shape,hand,index,bent)
      const tile=fittings(f,w,[next]),layout=fittings(f,w,[next],BatchLayout)
      assert(w.gap<.001&&tile.base.n>0)
      let contacts=0
      const check=([x,y,z])=>{
        const p=add(origin,[x,z]),d=dot(sub(p,w.q(0)),w.out),h=roofHeight(room,p)
        assert(d<0&&d>-.122&&Number.isFinite(h))
        assert(y>=h-.001&&y<top+w.roof.rise)
        if(Math.abs(y-h)<.001)contacts++
      }
      for(const key of ['base','near']){
        const {data,indices}=tile[key].bake()
        assert.equal(layout[key].n,tile[key].n)
        assert(data.every(Number.isFinite)&&indices.every(i=>i<tile[key].n))
        const point=i=>[data[i*STRIDE],data[i*STRIDE+1],data[i*STRIDE+2]]
        for(let i=0;i<indices.length;i+=3){
          const p=point(indices[i]),q=point(indices[i+1]),r=point(indices[i+2])
          check(p);check(q);check(r)
          check(p.map((x,k)=>(x+q[k]+r[k])/3))
        }
      }
      assert(contacts>0)
      const far=[],indices=[]
      partyRoof(stone,f,w,[next],null,{origin,indices,vertex:(...v)=>far.push(v)-1})
      assert(far.length&&indices.every(i=>i<far.length))
      for(const p of far)check(p)
    }
  }
})

test('free edges, taller neighbours, non-planar sections and a blocked street do not acquire party walls',()=>{
  const {f,w,next}=attached('gabled',1,1)
  const tall={...next,tags:{...next.tags,'building:levels':'4'}}
  for(const [wall,blocks] of [[w,[]],[w,[tall]],[{...w,streetGap:.64},[next]],
    [{...w,roof:{...w.roof,reservation:{}}},[next]]]){
    assert.equal(fittings(f,wall,blocks).base.n,0)
  }
  for(const shape of ['saltbox','skillion','gambrel']){
    const {f,w,next}=attached(shape,-1,1)
    assert.equal(fittings(f,w,[next]).base.n,0)
  }
})

test('the mineral finish retains the actual skin on cold stone and coastal houses',()=>{
  const {f}=attached('gabled',1,1),plan=roofPlan(f)
  for(const [cover,skin] of [['metal',T.seam],['roof_tiles',T.clay],['slate',T.roof]]){
    const g={...f,tags:{...f.tags,'roof:material':cover}}
    const finishes=[]
    for(const district of ['hillside','coastal']){
      const a={...stone,quarter:{...stone.quarter,district}}
      const finish=districtRoof(g,a,plan)
      assert.equal(finish.skin,skin)
      assert.equal(finish.gable,a.c)
      assert.equal(districtRoof({...g,tags:{...g.tags,'roof:colour':'#465654'}},a,plan),undefined)
      finishes.push(finish.colour)
    }
    assert.notEqual(...finishes)
  }
})
