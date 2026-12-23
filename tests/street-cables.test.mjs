import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {add,at,basis,dist,dot,normal,polygon,rect,sub} from '../src/geo.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {russianMast} from '../src/russian-masts.js'
import {mastPins,wires} from '../src/street-cables.js'
import {Land} from '../src/tiles.js'

const start=[0,0],end=[34,0],v=[0,1],standard=[-.72,-.4,.4,.72]
const grade=([x])=>12+x*.125
function building(left,right,face,levels=5){
  const p=[(left+right)*.5,face+4]
  return polygon('wall',rect(p,[1,0],right-left,8),{
    building:'yes','building:levels':String(levels),'elsewhere:district':'ru/perimeter/market'})
}
function survey(blocks,owns=()=>true){
  const lines=[]
  const tile={blocks,owns,base:{beam:(a,b,r)=>lines.push({a,b,r})},
    relief:{height:x=>grade([x])+.17},
    h:p=>{assert(owns(p));return grade(p)}}
  wires(tile,start,v,end,mastPins(tile,start,v))
  return lines
}

test('the original four sagging wires span a clear pavement or a low shed without new joints',()=>{
  for(const blocks of [[],[building(2,27,.38,1)],[building(-1,36,1.6)]]){
    const lines=survey(blocks)
    assert.equal(lines.length,32)
    for(const [i,k] of standard.entries()){
      const dip=.6+Math.abs(k)*.8
      const point=t=>[34*t,grade([34*t])+7.98-dip*4*t*(1-t),k]
      for(let j=0;j<8;j++){
        const line=lines[i*8+j]
        assert.equal(line.r,.021)
        assert.deepEqual(line.a,point(j/8))
        assert.deepEqual(line.b,point((j+1)/8))
      }
    }
  }
})

test('porcelain skirts, metalwork and wires clear tight returns on joined street blocks',()=>{
  for(const gap of [.66882,.55,.39]){
    const blocks=[building(-9,16,gap),building(16,43,gap)]
    const tile={blocks,district:{lang:'ru'},base:new Batch(),near:new Batch(),h:()=>0}
    const pins=mastPins(tile,start,v)
    assert.deepEqual(mastPins(tile,end,v),pins)
    assert(pins[3]<gap-.25)
    assert(pins.every((k,i)=>Math.abs(k)>.19&&(!i||k-pins[i-1]>.17)))
    russianMast(tile,start,v,0,pins)
    for(const batch of [tile.base,tile.near]){
      const {data}=batch.bake()
      for(let i=0;i<data.length;i+=STRIDE)if(data[i+1]>6.5)assert(data[i+2]<gap-.15)
    }
    const lines=survey(blocks)
    for(const [i,k] of pins.entries()){
      assert.deepEqual(lines[i*8].a,at(add(start,v,k),grade(start)+7.98))
      assert.deepEqual(lines[i*8+7].b,at(add(end,v,k),grade(end)+7.98))
    }
  }
})

test('a corner between masts bends the whole bundle and both sectors meet at the same sag',()=>{
  const blocks=[building(10.72,19.84,.403)]
  const a=survey(blocks,p=>p[0]<16),b=survey(blocks,p=>p[0]>=16)
  assert.equal(a.length,16)
  assert.equal(b.length,16)
  const full=survey(blocks)
  for(const [i,k] of standard.entries()){
    const lines=a.slice(i*4,i*4+4).concat(b.slice(i*4,i*4+4))
    assert.deepEqual(lines[0].a,at(add(start,v,k),grade(start)+7.98))
    assert.deepEqual(lines[7].b,at(add(end,v,k),grade(end)+7.98))
    for(let j=0;j<8;j++){
      const {a,b,r}=lines[j]
      if(j)assert.deepEqual(lines[j-1].b,a)
      if(i)assert(a[2]-full[(i-1)*8+j].a[2]>.31)
      for(let x=Math.max(a[0],10.72);x<=Math.min(19.84,b[0]);x+=.05){
        const z=a[2]+(b[2]-a[2])*(x-a[0])/(b[0]-a[0])
        assert(z+r<.18)
      }
    }
  }
})

test('the Borovitsy corner keeps its surveyed posts and joins the neighbouring sector on all four pins',()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.06}))
  const p=[-8484297.556802928,-12179966.943028871],u=[.9793631620134758,.20210837907164167]
  const v=normal(u),q=basis(p,u)
  const joint=[]
  for(let j=0;j<2;j++){
    const d=land.generate(-66284+j,-95156,0,'explore')
    const post=d.solids.find(s=>s.r===.135&&dist(s.a,q(j*34,0))<.001)
    assert(post&&post.h===8&&post.a===post.b)
    const {data}=d.base,mid=[]
    const pins=[-.72,-.4,.207819,.403819],hits=pins.map(()=>0)
    for(let i=0;i<data.length;i+=STRIDE){
      if(data[i+8]!==T.solid||data[i+9]!==0x272924)continue
      const r=sub([data[i]+d.origin[0],data[i+2]+d.origin[1]],p)
      const x=dot(u,r),z=dot(v,r)
      if(x<-.03||x>34.03||Math.abs(z)>1)continue
      assert(z<.45)
      if(Math.abs(x-17)<.03)mid.push([z,data[i+1]])
      if(Math.abs(x-34*j)>.024||Math.abs(data[i+1]-post.y-7.98)>.024)continue
      const k=pins.findIndex(a=>Math.abs(a-z)<.024)
      if(k>=0)hits[k]++
    }
    assert(hits.every(n=>n>=4))
    assert.equal(mid.length,16)
    joint.push(mid)
  }
  for(const [z,y] of joint[0])assert(joint[1].some(([a,b])=>Math.hypot(a-z,b-y)<.003))
})
