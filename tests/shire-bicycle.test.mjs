import test from 'node:test'
import assert from 'node:assert/strict'
import {add,dot,GRID,line,normal,polygon,rect,sub,tileAt} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {villageBicycle} from '../src/shire-bicycle.js'
import {Space} from '../src/space.js'

function garden({direction=1,length=3.45,height=.78,grade=.074,owns=()=>true,Mesh=Batch}={}){
  const u=[.8,.6],v=normal(u).map(x=>direction*x)
  const a=[-2.8,-1.6],point=(x,z=0)=>add(add(a,u,x),v,z)
  const f=line('shire/terrace/gate-1',[a,point(length)],{
    barrier:'wall',wall:'dry_stone',material:'limestone',height:height.toFixed(2),'elsewhere:village':'english'
  },{shire:{kind:'boundary',gate:true,inward:v,bicycle:true}})
  const access=line('shire/terrace/access',[point(length+1.47,-1),point(length+1.47,3)],
    {highway:'footway',width:'1.4'})
  const origin=[0,0],h=p=>4+grade*dot(sub(p,a),u)+.023*dot(sub(p,a),v)
  const tile={seed:674,origin,key:tileAt(origin),h,owns,fs:[f,access],features:[f,access],
    base:new Mesh(origin),near:new Mesh(origin),solids:[],shadows:[],fixtures:[],containers:[],
    wrecks:[],rooms:[],vehicles:[],heights:new Float32Array((GRID+1)**2).fill(4),
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}}
  return {tile,f,point,u,v,a}
}

test('only reserved low garden walls admit a bicycle, with no bank, hedge, rose or path conflict',()=>{
  const cases=[
    ({f})=>delete f.shire.bicycle,
    ({f})=>delete f.shire.gate,
    ({f})=>f.shire.field=true,
    ({f})=>f.tags.height='1.12',
    ({f})=>f.tags.barrier='hedge',
    ({f})=>delete f.tags['elsewhere:village'],
    ({f,point})=>f.p[1]=point(3.24),
    ({tile})=>tile.h=p=>p[0]*.45,
    ({tile})=>tile.riverDepth=new Float32Array((GRID+1)**2).fill(-.16),
    ({tile,point,u})=>tile.fs.push(polygon('roses',rect(point(1.4,.7),u,1.6,.8),{landuse:'flowerbed'})),
    ({tile,point})=>tile.fs.push(line('cut',[point(1,-1),point(1,2)],{highway:'footway'})),
    ({tile,point})=>tile.fs.push(line('hedge',[point(0,1),point(2,1)],{barrier:'hedge'}))
  ]
  for(const change of cases){
    const g=garden()
    change(g)
    assert.equal(villageBicycle(g.tile,g.f),false)
    assert.equal(g.tile.base.n+g.tile.near.n,0)
    assert.deepEqual(g.tile.solids,[])
    assert.deepEqual(g.tile.shadows,[])
  }
})

test('the roadster leans into the wall, with both tyres planted and the gate clear on either slope',()=>{
  for(const direction of [-1,1])for(const grade of [-.108,.102])for(const height of [.61,.92]){
    const {tile,f,u,v,a,point}=garden({direction,grade,height})
    assert.ok(villageBicycle(tile,f))
    const contacts=[Infinity,Infinity],finishes=new Set(),colours=new Set()
    for(const pass of [tile.base,tile.near]){
      const {data,indices}=pass.bake()
      assert.ok(data.every(Number.isFinite))
      assert.ok(indices.every(i=>i<pass.n))
      for(let i=0;i<data.length;i+=STRIDE){
        const p=[data[i],data[i+2]],x=dot(sub(p,a),u),z=dot(sub(p,a),v),lift=data[i+1]-tile.h(p)
        assert.ok(x>.16&&x<2.35&&z>.015&&z<.96)
        assert.ok(lift>-.015&&lift<1.25)
        for(let j=0;j<2;j++)if(Math.abs(x-(.735+j*1.07))<.045)contacts[j]=Math.min(contacts[j],lift)
        finishes.add(data[i+8])
        colours.add(data[i+9])
      }
    }
    assert.ok(contacts.every(y=>Math.abs(y)<.015))
    assert.ok(finishes.has(T.metal)&&finishes.has(T.brass)&&colours.has(0xbf241a))
    assert.equal(tile.solids.length,1)
    assert.equal(tile.solids[0].garden,true)
    assert.equal(tile.shadows.length,1)
    assert.equal(tile.fixtures.length+tile.wrecks.length+tile.containers.length+tile.vehicles.length,0)
    const space=new Space()
    space.add(tile)
    assert.ok(space.solid(point(1.27,.55),4))
    assert.equal(space.solid(point(1.27,-.29),4),false)
    for(let i=0;i<=8;i++)assert.equal(space.solid(point(3.45,i*.18),4),false)
  }
})

test('one sector owns the whole roadster with a bounded and repeatable near pass',()=>{
  const build=opts=>{
    const {tile,f}=garden(opts)
    villageBicycle(tile,f)
    return tile
  }
  const full=build(),again=build(),layout=build({Mesh:BatchLayout}),other=build({owns:()=>false})
  assert.deepEqual(other.shadows,[])
  assert.deepEqual(other.solids,[])
  assert.deepEqual(full.solids,layout.solids)
  assert.deepEqual(full.shadows,layout.shadows)
  assert.ok(full.base.n>0&&full.base.n<1600&&full.near.n>0&&full.near.n<2000)
  for(const pass of ['base','near']){
    assert.equal(other[pass].n,0)
    assert.equal(full[pass].n,layout[pass].n)
    assert.equal(full[pass].indices.length,layout[pass].indices.length)
    assert.deepEqual(full[pass].bake(),again[pass].bake())
  }
})
