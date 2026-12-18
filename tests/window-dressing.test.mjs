import assert from 'node:assert/strict'
import test from 'node:test'
import {installationRecord} from '../Elsewhere/src/installation.js'
import {studyParcel} from '../Elsewhere/tools/fabric-lab.mjs'
import {construct,pixelDigest} from '../tools/architecture-study.mjs'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {dot,sub} from '../src/geo.js'
import {fragment} from '../src/shaders.js'
import {shadeCode,shadeUV,shadeSalt,recess,hangShade,louvres,shadeFinish} from '../src/window-dressing.js'

test('all household codes retain unit UVs for whole and shattered panes',()=>{
  assert(fragment.includes(shadeFinish))
  const cloth=new Set(),state=new Set(),damage=new Set()
  for(let code=0;code<256;code++){
    const offset=shadeUV(code)
    for(const x of [0,.034,.173,.511,.993,1]){
      const uv=offset.map(n=>Math.fround(n+x))
      assert(uv.every(n=>n<-.5&&n>=-32))
      const tag=uv.map(n=>Math.floor(-n*.5-.25))
      assert.equal(tag[0]+16*tag[1],code)
      for(let i=0;i<2;i++)assert(Math.abs(uv[i]+2*(tag[i]+1)-x)<1e-5)
    }
    const salt=shadeSalt('house/'+code,0,123)
    for(const wall of [0,1,2,3]){
      const stamp=shadeCode(salt,wall,2.74,0)
      assert.equal((stamp>>3)&3,salt&3)
      cloth.add((stamp>>3)&3)
      state.add(stamp&7)
      damage.add(stamp>>5)
    }
  }
  assert.equal(cloth.size,4)
  assert.equal(state.size,8)
  assert.equal(damage.size,8)
})

const q=(x,z)=>[x,z],u=[1,0]
test('recess closes four returns behind the outer wall without widening the glass opening',()=>{
  let m,z
  for(let salt=0;salt<15;salt++){
    m=new Batch()
    z=recess(m,q,u,0,1.64,1.7,.81,0xc6aa77,salt)
    if(z<0)break
  }
  assert(z<=-.034&&z>=-.063)
  assert.equal(m.n,16)
  const {data}=m.bake()
  for(let i=0;i<data.length;i+=STRIDE){
    assert(data[i+2]>=z-.005&&data[i+2]<=.005)
    assert(Math.abs(Math.abs(data[i])-.82)<.001)
  }
})

test('a lost shutter slat leaves both rails and a real opening in the mesh',()=>{
  const m=new Batch()
  louvres(m,[0,0],u,0,1,2.2,0xffffff,1,1+32*5)
  const {data,indices}=m.bake()
  const band=(2+2*5+.5)*.1
  let sides=0
  for(let i=0;i<indices.length;i+=3){
    const pts=Array.from(indices.slice(i,i+3),j=>[data[j*STRIDE],data[j*STRIDE+1]])
    if(pts.every(p=>p[1]<band)||pts.every(p=>p[1]>band))continue
    assert(pts.every(p=>Math.abs(p[0])>.41))
    sides++
  }
  assert.equal(sides,4)
})

test('a blind clears furniture and pulls back after a break',()=>{
  const draw=(broken,height)=>{
    const m=new Batch(),seen=[]
    m.observe=(start,key)=>seen.push(installationRecord(key,start,m.n))
    hangShade(m,q,u,{x:0,w:1.6,h:1.68,b:.81},0,7+2*32,broken,()=>height)
    const {data}=m.bake(),rows=[]
    for(let j=0;j<data.length/STRIDE;j+=4)if(data[j*STRIDE+8]===T.wood)rows.push(j)
    if(rows.length){
      assert.deepEqual(seen,[installationRecord('blinds',0,data.length/STRIDE)])
    }else assert.deepEqual(seen,[])
    return {rows,data}
  }
  const whole=draw(false,0),above=draw(false,1.49)
  assert.equal(whole.rows.length,11)
  assert(above.rows.length<whole.rows.length&&above.rows.length>0)
  for(const start of above.rows)for(let j=0;j<4;j++)assert(above.data[(start+j)*STRIDE+1]>1.49)
  assert.equal(draw(true,0).rows.length,0)
  assert.equal(draw(false,3).rows.length,0)
})

test('sampled atlas homes share the same glass cut and household pattern inside and outside',()=>{
  let homes=0,panes=0,recessed=0
  for(let i=0;i<28;i++){
    const parcel=studyParcel(i),{room,batches}=construct(parcel)
    if(room.tier==null||!room.walls)continue
    homes++
    assert.equal(room.salt,shadeSalt(parcel.f.id,0,parcel.seed))
    const data=batches[2].data
    for(const [index,wall] of room.walls.entries())for(const cut of wall.holes){
      if(cut.door)continue
      panes++
      const axis=wall.inward,[s,t]=shadeUV(shadeCode(room.salt,index,cut.x,room.tier))
      for(let i=0;i<4;i++){
        const k=(cut.slot+i)*STRIDE
        assert.equal(data[k+8],T.homeGlass)
        assert.equal(data[k+6],s+(i===1||i===2?1:0))
        assert.equal(data[k+7],t+(i>1?1:0))
        const p=[data[k]+parcel.origin[0],data[k+2]+parcel.origin[1]]
        const depth=dot(sub(p,wall.a),axis)
        assert(Math.abs(depth+.056)<.001||depth>.033&&depth<.064)
        if(depth>0&&!i)recessed++
      }
    }
  }
  assert(homes>=15&&panes>100&&recessed>0&&recessed<panes)
})

const glassBlock=(material,code)=>{
  const m=new Batch()
  const [s,t]=code==null?[0,0]:shadeUV(code)
  m.wall([0,0],[4,0],0,3,0xb6aade,material,1,1,s,t)
  return m.bake()
}

test('the CPU study changes only home glazing for signed UVs',()=>{
  const controls=[T.brick,T.slab,T.iron,T.wood,T.grime,T.store,T.marketGlass,T.glass]
  // Eight control panels rendered before adding household dressing.
  const solid='6970f9d75c8e37debcba6862',glass='143ddca0349f5be557d0ab07'
  assert.deepEqual(controls.map(k=>pixelDigest([glassBlock(k,121)])),
    ['5dad278831f1f8962d448547',solid,solid,solid,'9534ac38a19f99d6372913ae',glass,glass,glass])
  for(const mat of [T.homeGlass,T.pane]){
    const render=code=>pixelDigest([glassBlock(mat,code)])
    assert.equal(render(0),render(null))
    assert.notEqual(render(4),render(0))
    assert.notEqual(render(7),render(7+32))
  }
})
