import assert from 'node:assert/strict'
import test from 'node:test'
import {boundary} from '../src/boundaries.js'
import {gardenFinish} from '../src/chinese-enclosures.js'
import {estateGate,principalEntrance,gatehousePlan} from '../src/chinese-gatehouses.js'
import {add,basis,bounds,dist,dot,normal,random,rect,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'

const origin=[-17146496,5665920],u=[.8,.6],out=normal(u),q=basis(origin,u)
const address='p0/-321/106/b10ceaf1~aaba/lot1-3'
function fixture(bay=11,seed=19,Mesh=Batch){
  const p=rect(q(0,-7),u,30,14)
  const f={id:address,kind:'area',p,box:bounds(p),tags:{building:'apartments',
    'elsewhere:district':'zh/gardens/point','addr:housenumber':'21'}}
  const access={id:address+'/access',kind:'line',tags:{highway:'footway'},p:[q(0,12),origin]}
  const drive={id:address+'/garage-drive',kind:'line',localDrive:true,
    tags:{highway:'service',service:'driveway',width:3.97},p:[q(bay,0),q(bay,12)]}
  const h=p=>25+dot(sub(p,origin),u)*.011
  const planters=[-1,1].map(s=>{
    const p=q(bay*s>0?bay+s*2.973:s*1.947,6.028)
    return {p,y:h(p)}
  })
  const tile={seed,h,fs:[f,access],blocks:[f],base:new Mesh(origin),near:new Mesh(origin),shadows:[],solids:[],
    mail:[],labels:[],loot(...v){this.mail.push(v)},label(...v){this.labels.push(v)},
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}}
  if(bay)tile.fs.push(drive)
  const g={id:address,f,u,out,q,o:origin,facing:u,access,planters,aim:0,front:7,corridor:1.135,
    clear:()=>true,r:random(seed)}
  return {tile,g,door:{bay,tier:1}}
}

test('canopies bridge the actual walk and garage drive, with a matching detail replay',()=>{
  const profiles=new Set()
  for(const bay of [-10,0,12.7])for(let seed=1;seed<=5;seed++){
    const {tile,g,door}=fixture(bay,seed)
    assert(principalEntrance(g,door))
    const plan=gatehousePlan(tile,g,door)
    assert(plan)
    profiles.add(plan.hipped)
    const finish=gardenFinish(g,seed)
    assert(estateGate(tile,g,door,finish))
    const replay=fixture(bay,seed,BatchLayout)
    assert(estateGate(replay.tile,replay.g,replay.door,finish))
    assert.equal(tile.solids.length,0)
    for(const name of ['base','near']){
      const {n,indices}=replay.tile[name]
      const mesh=tile[name].bake()
      assert.equal(mesh.data.length,n*STRIDE)
      assert.equal(mesh.indices.length,indices.length)
      assert(mesh.data.every(Number.isFinite))
      for(let i=0;i<mesh.data.length;i+=STRIDE){
        const {data}=mesh
        const p=[origin[0]+data[i],origin[1]+data[i+2]],y=data[i+1]
        const v=sub(p,plan.q(0,0)),x=dot(v,u),z=dot(v,out)
        assert(Math.abs(x)<=plan.half+1.14&&Math.abs(z)<=1.26)
        if(y<plan.base-.892){
          assert(g.planters.some(a=>dist(a.p,p)<.421))
          assert(Math.abs(x-plan.walk)>g.corridor)
          if(bay)assert(Math.abs(dot(sub(p,origin),u)-bay)>2)
        }
        if(Math.abs(x)<plan.half-1.86)assert(y-tile.h(p)>(bay?4.51:2.99))
        if(Math.abs(x-plan.walk)<g.corridor)assert(y-tile.h(p)>2.69)
        if(bay&&Math.abs(dot(sub(p,origin),u)-bay)<2)assert(y-tile.h(p)>4.01)
      }
    }
  }
  assert.equal(profiles.size,2)
})

test('a missing support, steep crown, crossing road, high structure or lamp keeps the original planters',()=>{
  const line=(x,z)=>[q(x-4,z-6),q(x+4,z+6)]
  for(const alter of [
    (t,g)=>g.planters.pop(),
    (t,g)=>g.planters[0].y-=.7,
    t=>t.h=()=>26.2,
    (t,g)=>g.aim=-.28,
    t=>t.fs.push({kind:'line',p:line(6,6),tags:{highway:'motorway',bridge:'yes'}}),
    t=>t.fs.push({kind:'line',p:line(15.4,6),tags:{railway:'rail'}}),
    t=>t.fs.push({kind:'point',p:[q(3,5)],tags:{highway:'street_lamp'}}),
    t=>t.fs.push({kind:'point',p:[q(4,6)],tags:{natural:'tree'}}),
    t=>t.solids.push({a:q(8,6),b:q(8,6),h:6,y:25,r:.2}),
    t=>t.fs.at(-1).id='other/garage-drive',
    t=>t.fs.at(-1).tags.width=7.4,
    t=>{const p=rect(q(8,8),u,3,2);t.fs.push({kind:'area',p,box:bounds(p),tags:{building:'shed'}})}
  ]){
    const {tile,g,door}=fixture()
    alter(tile,g)
    assert.equal(estateGate(tile,g,door,gardenFinish(g,19)),false,String(alter))
    assert.equal(tile.base.n+tile.near.n,0)
  }
  const {g,door}=fixture()
  assert(!principalEntrance({...g,id:address+'1'},door))
  assert(!principalEntrance(g,{...door,store:true}))
  g.f.tags['elsewhere:district']='ru/estate/slab'
  assert(!principalEntrance(g,door))
  assert.equal(gardenFinish(g,19),undefined)
})

test('the regional screen preserves gaps, letterboxes, breakable spans and vault heights on sloping ground',()=>{
  function build(kind,profile,seed,regional){
    const {tile,g}=fixture(0,seed)
    g.f.tags['elsewhere:district']=profile
    const style={kind,h:kind==='iron'?1.34:.94,color:0x76634e}
    if(regional)style.finish=gardenFinish(g,seed)
    for(const s of [-1,1])boundary(tile,g,q(s*1.373,7),q(s*11.356,7),style,true)
    const physical=tile.solids.map(({a,b,y,h,r,fence,span})=>[a,b,y,h,r,fence,span?.slice(0,2)])
    for(const {span} of tile.solids){
      if(!span)continue
      for(const [mesh,k] of [[tile.base,2],[tile.near,4]]){
        assert(span[k]+span[k+1]<=mesh.indices.length)
        assert.equal(span[k+1]%3,0)
      }
      if(regional&&kind!=='hedge'){
        const {data,indices}=tile.base
        assert(indices.slice(span[2],span[2]+span[3]).some(i=>[T.screen,T.fret].includes(data[i*STRIDE+8])))
      }
    }
    return {physical,mail:tile.mail,labels:tile.labels,shadows:tile.shadows,roll:g.r()}
  }
  let boxes=0
  for(const kind of ['picket','rail','brick','stone','iron','hedge']){
    for(const profile of ['zh/lilong/row','zh/quay/row','zh/workUnits/walkup','zh/gardens/point']){
      for(let seed=0;seed<4;seed++){
        const actual=build(kind,profile,seed,true)
        assert.deepEqual(actual,build(kind,profile,seed,false))
        boxes+=actual.mail.length
      }
    }
  }
  assert(boxes>0)
})

test('a shared wing can borrow the outer row finish only from its own block and must leave its entire walk clear',()=>{
  const {tile,g,door}=fixture(0)
  const block=address.split('/lot')[0],row={...g.f},id=block+'/court/wing'
  g.f={...g.f,id,tags:{building:'apartments'}}
  g.id=id
  g.courtWalk=g.access
  g.access=null
  assert.equal(gardenFinish(g,19,[{...row,id:block+'b/lot1-3'}]),undefined)
  assert(gardenFinish(g,19,[row]).wing)
  assert(principalEntrance(g,door))
  assert(gatehousePlan(tile,g,door)?.hipped)
  g.courtWalk.p.splice(1,0,q(2.18,6.271))
  assert.equal(gatehousePlan(tile,g,door),undefined)
  g.courtWalk.p=[q(0,3),q(0,0)]
  assert.equal(gatehousePlan(tile,g,door),undefined)
})
