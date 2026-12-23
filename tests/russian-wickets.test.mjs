import test from 'node:test'
import assert from 'node:assert/strict'
import {boundary} from '../src/boundaries.js'
import {random} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {russianFence} from '../src/russian-fences.js'
import {wicket,wicketPair} from '../src/russian-wickets.js'

const half=1.368,footway={tags:{highway:'footway',access:'private'}}
function garden(){
  const f={id:'home/lot3',tags:{building:'house','addr:housenumber':'41','elsewhere:district':'ru/timber/cottage'}}
  return {id:f.id,f,access:footway,o:[0,-5],u:[1,0],out:[0,1],facing:[-1,0],front:5,gateX:0,aim:0,
    corridor:1.135,q:(x,z)=>[x,z-5],post:[-half,0],clear:()=>true,overlaps:()=>false,r:random(69)}
}
function tile(C=Batch){
  return {seed:55,base:new C(),near:new C(),h:([x])=>x*.038,blocks:[],solids:[],labels:[],shadows:[],stock:[],
    label(...args){this.labels.push(args)},loot(...args){this.stock.push(args)},
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}}
}

test('covered wickets require both permanent piers and an unobstructed private footway',()=>{
  const t=tile(),g=garden(),russian=russianFence(t,g,true)
  assert.ok(russian.pair)
  assert.equal(russianFence(t,g,false).pair,undefined)
  for(const patch of [{drive:true},{access:null},{access:{tags:{highway:'footway'}}},{post:undefined},{post:[-4.8,0]},
    {overlaps:()=>true},{clear:([x])=>x<0},{front:2.6},{aim:.35},{corridor:1.7}]){
    assert.equal(wicketPair({...g,...patch},0),undefined)
  }
  for(const district of ['ru/estate/row','ru/timber/walkup','ru/perimeter/mansion','zh/lilong/row']){
    const a=garden()
    a.f.tags['elsewhere:district']=district
    assert.equal(russianFence(t,a,true)?.pair,undefined)
  }
  const style={h:.92,russian}
  wicket(t,[4.1,0],g.u,style,.03)
  wicket(t,[half,0],g.u,style,.51)
  assert.equal(t.base.n+t.near.n,0)
})

test('painted street beams retain jump headroom under three zinc ridge shapes on a grade',()=>{
  const g=garden(),ridges=new Set()
  for(let series=0;series<3;series++){
    const t=tile(),p=[half,0],y=t.h(p),pair=wicketPair(g,series<<18)
    const style={h:.92,russian:{pair,paint:0x28547b,cap:0xf3e6c5,pattern:2}}
    wicket(t,p,g.u,style,y)
    let ridge=0,panels=0
    for(const batch of [t.base,t.near]){
      const {data,indices}=batch.bake()
      assert.ok(indices.length>0&&indices.length<=336&&indices.every(j=>j<batch.n))
      assert.ok(data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE){
        const x=data[i],h=data[i+1]-y,z=data[i+2]
        assert.ok(Math.abs(x)<1.58&&Math.abs(z)<.411)
        if(Math.abs(x)<1.19)assert.ok(h>=2.36)
        if(data[i+8]===T.seam){
          assert.ok(data[i+4]>.84)
          ridge=Math.max(ridge,h)
          panels++
        }
      }
    }
    assert.equal(panels,8)
    assert.ok(ridge>3.15&&ridge<3.45)
    ridges.add(ridge)
  }
  assert.equal(ridges.size,3)
})

function street(drive,C){
  const t=tile(C),g=garden()
  g.drive=drive
  g.post=undefined
  for(const s of [-1,1]){
    boundary(t,g,[half*s,0],[7.68*s,0],{kind:'picket',h:.92,color:0x6a4322},true)
  }
  return {...t,next:g.r()}
}

test('the covered pedestrian gateway stays outside both breakable runs and leaves the letterbox in place',()=>{
  const t=street(false),bare=street(true),layout=street(false,BatchLayout)
  for(const key of ['next','labels','stock','shadows'])assert.deepEqual(t[key],bare[key])
  assert.equal(t.labels[0][5],'41')
  assert.deepEqual(layout.solids,t.solids)
  const post=({span,...s})=>({...s,damage:span.slice(0,2)})
  assert.deepEqual(t.solids.map(post),bare.solids.map(post))
  for(const [batch,k] of [['base',2],['near',4]]){
    const actual=t[batch].bake(),plain=bare[batch].bake()
    const delta=actual.indices.length-plain.indices.length
    assert.ok(delta>0)
    assert.equal(layout[batch].n,t[batch].n)
    for(let i=0;i<t.solids.length;i++){
      const s=t.solids[i],reference=bare.solids[i]
      assert.equal(s.span[k+1],reference.span[k+1])
      assert.equal(s.span[k]-reference.span[k],s.a[0]<0?0:delta)
    }
  }
})
