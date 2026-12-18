import assert from 'node:assert/strict'
import test from 'node:test'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {dist2,segDist2,random} from '../src/geo.js'
import {wallPipe,runoff} from '../src/wall-rain.js'
import {boundary} from '../src/boundaries.js'
import {bush} from '../src/flora.js'
import {plot} from '../src/plots.js'

const face={q:(x,d=0)=>[x,-d],u:[1,0],len:14,top:6,y:0,levels:2,dy:3,front:true,mid:7,dw:1.45}
const fall=p=>-.243+p[0]*.014+p[1]*.084
const surface=(m,material)=>{
  const out=[],{data}=m.bake()
  for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===material)
    out.push({p:[data[i],data[i+2]],y:data[i+1],ink:data[i+9]})
  return out
}

test('a pitched pipe lands above the actual slope with a descending wet trace and dark plinth',()=>{
  for(const mid of [7,1]){
    const near=new Batch()
    wallPipe({h:fall,near},{...face,mid})
    const metal=surface(near,T.metal)
    const marks=surface(near,T.grime)
    const foot=surface(near,T.concrete)
    assert(metal.length>32&&foot.length>=12&&marks.length===12)
    const wet=marks.filter(({p})=>p[1]<-.1)
    assert.equal(wet.length,4)
    assert(wet.every(({p,y})=>Math.abs(y-fall(p)-.015)<.001))
    assert(metal.some(({p,y})=>Math.abs(y-fall(p))<.12&&p[1]<-.31))
    assert(foot.some(({p,y})=>y>=fall(p)+.2))
    assert(foot.every(({ink})=>ink<0x68645c))
    assert(marks.some(({p,y})=>p[1]>-.02&&y>5.6))
    for(const {p} of [...metal,...marks,...foot])assert(mid===1?p[0]>13:p[0]<1)
  }
  const near=new Batch()
  wallPipe({h:fall,near},{...face,mid:1,bay:{offset:11.87,w:2.26}})
  assert.equal(near.n,0)
})

test('a raised house has no floating damp course and a rain barrel intercepts the splash',()=>{
  for(const [foundation,barrel,ground] of [['piers',false,true],['posts',false,true],['raft',true,false]]){
    const near=new Batch()
    runoff({h:fall,near},face,.138,5.6,.207,foundation,barrel)
    assert.equal(surface(near,T.concrete).length,0)
    assert.equal(surface(near,T.grime).some(({p})=>p[1]<-.02),ground)
  }
})

function approach(seed){
  const house={id:'hill',kind:'area',tags:{building:'house'},p:[[-7,0],[7,0],[7,-8],[-7,-8]],box:[-7,-8,7,0]}
  const path={id:'hill/access',kind:'line',tags:{highway:'footway',width:1.6},p:[[0,0],[4,7]],box:[0,0,4,7]}
  const tile={seed,fs:[house,path],blocks:[house],ids:new Map([[house.id,house],[path.id,path]]),
    base:new Batch(),near:new Batch(),h:()=>0,shadows:[],solids:[],loot(){},label(){},
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}}
  const plan=plot(tile,{id:house.id,p:[0,0],u:[1,0],out:[0,1]})
  return {tile,plan}
}

test('low shrubs veil the posts but leave the diagonal gate clear and survive a broken span',()=>{
  let leaves=0
  for(let seed=0;seed<6;seed++){
    const {tile,plan:g}=approach(seed),style={kind:'picket',h:.94,color:0x775533}
    for(const s of [-1,1])boundary(tile,g,g.q(g.gateX+s*(g.corridor+.233),g.front),g.q(s*8.12,g.front),style,true)
    const {data,indices}=tile.base.bake()
    for(const {p,y} of surface(tile.base,T.leaf)){
      leaves++
      assert(tile.solids.some(s=>dist2(p,s.b)<.88**2))
      assert(segDist2(p,...g.access.p)>=.8**2)
      assert(y<style.h+.062)
    }
    for(const s of tile.solids){
      assert(s.garden&&s.span)
      const [,,first,count]=s.span
      for(let i=first;i<first+count;i++)assert.notEqual(data[indices[i]*STRIDE+8],T.leaf)
    }
  }
  assert(leaves>56)
})

test('pruning an overhanging plant preserves all later garden draws',()=>{
  const {tile,plan}=approach(5),a=random(13),b=random(13)
  bush(tile,plan.q(plan.gateX,plan.front),a,1.21,false,plan.canopy)
  assert.equal(tile.base.n,0)
  bush(tile,plan.q(plan.gateX,plan.front),b,1.21)
  assert(tile.base.n>0)
  assert.equal(a(),b())
})
