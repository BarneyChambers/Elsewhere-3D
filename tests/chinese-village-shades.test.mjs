import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {add,basis,centerBox,dir,dot,normal,segDist2,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {outsideWall} from '../src/neighbourhood-view.js'
import {villageShade,villageSide} from '../src/chinese-village-shades.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'

const origin=[-12573184,24135808],u=dir(.493),out=normal(u),q=basis(origin,u)
const f={p:[q(0,0),q(15,0),q(15,-10),q(0,-10)],tags:{building:'house'}}
const a={lane:'village',city:{hot:true},seed:2881967060,block:966361700,variant:3,ink:0x46382d,roof:0x384649}
const holes=Array.from({length:5},(_,i)=>({x:i*3+1.5,w:1.55,b:.81,h:1.7}))
const w={q,u,out,home:true,open:true,front:false,pitched:true,facing:0,index:1,y:7,top:10.42,
  len:15,cols:5,dy:3.42,levels:1,gap:2.15,holes,windows:holes.map((o,k)=>({...o,base:7+o.b,k,level:0}))}
const tile=(C=Batch)=>({base:new C(origin),near:new C(origin),solids:[],fixtures:[],h:()=>7.084})
const finish=t=>{for(const draw of t.exteriorDetails||[])draw(t)}

test('side awnings clear the glass, first and last bays, rain head and walking height',()=>{
  for(const city of [{hot:true},{frozen:true}]){
    const style={...a,city}
    const s=villageShade(f,style,w)
    assert.equal(s.woven,!!city.hot)
    assert.ok(s.harvest)
    const t=tile(),layout=tile(BatchLayout)
    for(const m of [t,layout]){
      villageSide(m,f,style,w)
      assert.equal(m.base.n,0)
      finish(m)
    }
    const materials=new Set()
    for(const part of ['base','near']){
      assert.ok(t[part].n>0)
      assert.equal(layout[part].n,t[part].n)
      assert.equal(layout[part].indices.length,t[part].indices.length)
      const {data}=t[part].bake()
      assert.ok(data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE){
        const p=[data[i],data[i+2]],h=data[i+1],x=dot(p,u),z=dot(p,out)
        materials.add(data[i+8])
        assert.ok(x>=3&&x<=12&&z>=-.021&&z<w.gap*.5)
        assert.ok(h>t.h()+2.12&&h<w.top-.36)
        for(const o of w.windows)if(h<o.base+o.h+.066)assert.ok(Math.abs(x-o.x)>o.w*.5+.063)
      }
    }
    assert.ok(materials.has(s.woven?T.louver:T.greyTile))
    assert.ok(materials.has(T.cloth))
  }
})

test('leave working walls, attached houses, boarded bays and uphill approaches as they were',()=>{
  const boarded=holes.map(c=>({...c,boards:[[1.59,.263]]}))
  for(const change of [{front:true},{home:false},{store:true},{title:'公告'},{posts:[[1,2]]},
    {dock:{}},{bay:{}},{gap:1.66},{windows:w.windows.slice(1)},{holes:boarded}]){
    assert.equal(villageShade(f,a,{...w,...change}),undefined)
  }
  assert.equal(villageShade({...f,tags:{artwork_type:'mural'}},a,w),undefined)
  assert.equal(villageShade(f,{...a,lane:'shikumen'},w),undefined)
  const t=tile()
  t.h=p=>dot(sub(p,origin),out)>.45?7.71:7.084
  villageSide(t,f,a,w)
  assert.equal(t.exteriorDetails,undefined)
})

test('a late tree, utility, sign face or cable takes priority over a proposed shade',()=>{
  const s=villageShade(f,a,w),p=q(s.harvest,.36),sign=q(s.r+1.31,.47)
  for(const use of [
    t=>t.solids.push({a:p,b:p,y:7,h:5.3,r:.21,tree:{}}),
    t=>t.fixtures.push({p,y:8.43,type:'power'}),
    t=>t.solids.push({a:sign,b:sign,y:7,h:2.97,r:.063,sign:'market'}),
    t=>t.solids.push({a:q(8,-.7),b:q(8,2),y:9.67,h:.074,r:.034})
  ]){
    const t=tile()
    villageSide(t,f,a,w)
    assert.ok(t.exteriorDetails.length)
    use(t)
    finish(t)
    assert.equal(t.base.n+t.near.n,0)
  }
})

test('Yongcheng keeps the surveyed tree and puts reed blinds only at the unobstructed house',()=>{
  const world=new World('Elsewhere',{cacheScale:.08}),land=new Land(world)
  const args=[-98228,188561,0,'explore'],d=land.generate(...args),space=new Space()
  space.add(d)
  const fs=streetFeatures(world,centerBox(d.origin,119),19)
  for(const end of ['7-3','2-1']){
    const id='p2/-3008/5774/b1r00v5p~bab/lot'+end
    const room=d.rooms.find(r=>r.id===id),f=fs.find(f=>f.id===id),a=architecture(world,f)
    const {levels,dy}=massing(f),wall=outsideWall(f,1,levels,fs),{holes}=room.walls[1]
    const windows=holes.map((o,k)=>({...o,base:room.y+o.b,k,level:0}))
    Object.assign(wall,{windows,home:true,open:wall.gap>.73,pitched:true,facing:0,holes,top:room.top,y:room.y,dy})
    const s=villageShade(f,a,wall)
    assert.ok(s.woven)
    const blocked=end==='7-3'
    if(blocked)assert.ok(d.solids.some(o=>o.tree&&segDist2(o.a,wall.q(s.l,.41),wall.q(s.r,.41))<.01))
    let reeds=0
    const data=d.base.data
    for(let i=0;i<data.length;i+=STRIDE){
      if(data[i+8]!==T.louver)continue
      const p=sub(add(d.origin,[data[i],data[i+2]]),wall.q(0))
      const x=dot(p,wall.u),z=dot(p,wall.out),h=data[i+1]
      if(x>=s.l-.01&&x<=s.r+.01&&z>=.08&&z<s.depth&&h>=s.h-.281&&h<=s.h)reeds++
    }
    assert.equal(reeds>0,!blocked)
    if(!blocked){
      const p=wall.q(s.l,s.depth-.14),r=wall.q(s.r,s.depth-.14)
      assert.equal(space.cast(p,space.ground(p)+1.61,r,space.ground(r)+1.61,.12),1)
    }
  }
  const coarse=land.generate(...args,'coarse'),near=land.generate(...args,'near')
  assert.deepEqual(near.data,d.near.data)
  assert.deepEqual(near.indices,d.near.indices)
  assert.deepEqual(coarse.detailLayout,[near.data.length/STRIDE,near.indices.length])
})
