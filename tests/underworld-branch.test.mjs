import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch} from '../src/mesh.js'
import {spawnAttire,restoredAttire} from '../src/wardrobe/encounters.js'
import {Space} from '../src/space.js'
import {GRID,add,basis,centerBox,dir,dist,lerp,rect,sub,tileAt} from '../src/geo.js'
import {buildTunnel} from '../src/underworld-tunnel.js'

function compound(lining,side,depth,type,loop){
  const u=dir(depth*.047),p=[63,62],local=basis(p,u),q=(x,z)=>local(x,z*side)
  const portals=[{p,y:20,t:.25},{p:q(52,0),y:22,t:.75}].slice(0,loop?2:1)
  const branch={id:'U12/bore0/branch',i:1,side,type,depth,code:'G-07',portals}
  const t={id:'U12/bore0',heights:[19,23],lining,line:{colour:'#714181',name:'Park',ref:'U12'},branch}
  const space=new Space(),bags=[],guards=[],doors=[],fixtures=[]
  for(const x of [-128,0,128,256])for(const z of [-128,0,128,256]){
    const origin=[x,z],key=tileAt(origin)
    const d={origin,key,box:centerBox(origin,64),seed:7,heights:new Float32Array((GRID+1)**2).fill(44),
      owns:p=>tileAt(p)===key,solids:[],rooms:[],wrecks:[],features:[],base:new Batch(origin),near:new Batch(origin),
      underground:[],lights:[],spawns:[],metroSites:[],fixtures:[],vehicles:[],label(){},
      solid(a,b,y,h,door=null,r=.055){this.solids.push({a,b,y,h,door,r})},
      obstacle(p,u,w,d,y,h){
        const ps=rect(p,u,w,d)
        for(let i=0;i<4;i++)this.solid(ps[i],ps[(i+1)%4],y,h)
      },
      loot(id,p,y,kind,name,room,info){bags.push({id,p,y,...info})}}
    buildTunnel(d,{p:[q(-26,0),q(78,0)],underworld:t})
    d.doors=d.metroDoors||[]
    doors.push(...d.doors)
    fixtures.push(...d.fixtures)
    guards.push(...d.spawns)
    for(const mesh of [d.base.bake(),d.near.bake()])if(mesh)assert.ok(mesh.data.every(Number.isFinite))
    space.add(d)
  }
  return {space,bags,guards,doors,q,fixtures}
}
for(const [i,type] of ['bunker','drain','lab','military','depot','power'].entries()){
  const depth=16+8*(i%4),side=i%2?1:-1,loop=i!==4
  const lining=['brick','box','bored','rock','concrete','bored'][i]
  test(type+' · walk from the running rail to the deep reserve and back through '+lining,()=>{
    const {space,q,bags,guards,doors}=compound(lining,side,depth,type,loop)
    assert.ok(space.project(q(0,2),21.35,q(0,8),21.35)>.99,'open portal')
    assert.ok(space.project(q(3,2),21.35,q(3,8),21.35)<.6,'solid lining')
    assert.equal(doors.length,type==='bunker'?2:1)
    const door=doors.find(d=>d.id.endsWith('/security')),low=20-depth
    assert.ok(space.project(q(45,30),low+1,q(50,30),low+1)<.6)
    space.open.add(door.id)
    assert.equal(bags.length,4)
    assert.equal(new Set(bags.map(b=>b.id)).size,4)
    assert.ok(guards.length>=30)
    assert.equal(new Set(guards.map(b=>b.id)).size,guards.length)
    for(const g of guards){
      assert.ok(space.metro(g.p,g.y))
      assert.ok(!space.solid(g.p,g.y,.34,1.8),g.id)
    }
    assert.equal(bags.filter(b=>['relic','arsenal'].includes(b.stock)&&Math.abs(b.y-low)<1).length,2)
    let p=q(0,0),y=20
    const path=[[0,0],[0,36],[5,36],[5,56],[26,56]]
    for(let n=0;n<depth/8-1;n++){
      const x=n%2?30:26
      path.push([x,n%2?85:63],[x,n%2?63:85])
    }
    const exit=depth%16===0?85:63
    path.push([-6,exit],[-6,20],[41,20],[41,30],[58,30])
    const follow=points=>{
      for(const [x,z] of points){
        const a=p,b=q(x,z),count=Math.ceil(dist(a,b)/.094)
        for(let k=1;k<=count;k++){
          const target=lerp(a,b,k/count)
          p=space.move(p,sub(target,p),y,.33,1.74)
          assert.ok(dist(p,target)<.002,'obstructed approaching '+[x,z]+' at '+[...p,y])
          const floor=space.metro(p,y)
          assert.ok(floor&&Math.abs(y-floor.y)<.12,'lost support at '+[x,z])
          y=floor.y
        }
      }
    }
    follow(path)
    assert.ok(Math.abs(y-low)<.01)
    for(const b of bags.filter(b=>b.stock==='arsenal'||b.stock==='relic')){
      const near=add(b.p,sub(q(0,0),q(1,0)),1.2)
      assert.ok(!space.solid(near,y,.33,1.74))
      assert.ok(space.project(near,y+1.25,b.p,b.y)>.99)
    }
    if(type==='military'){
      const game={mode:'survival',space,seedInt:7}
      for(const [id,preset] of [['detail5',49],['watch4',48],['black6',60]]){
        const f=guards.find(s=>s.id.endsWith('/'+id)),d=space.get(f.p)
        const attire=spawnAttire(game,d,f.id,f.p,'CIV-04',undefined,f.p,f)
        assert.equal(attire&1023,preset)
        const guard={...f,home:f.p,attire,outfit:'CIV-04'}
        assert.equal(restoredAttire(game,d,guard,f.p),attire)
        const street=spawnAttire(game,d,f.id,f.p,'CIV-04')&1023
        assert(street<41||street>60)
      }
      assert.ok(space.solid(q(61.88,30),low,.33,1.74),'console wall blocks passage')
      assert.ok(!space.solid(q(61.36,30),low,.33,1.74),'inspection aisle')
      assert.ok(space.project(q(58,30),low+1.4,q(62.7,30),low+1.4)<.95)
    }
    if(type==='bunker'){
      const shelter=doors.find(d=>d.id.endsWith('/shelter'))
      const hall=[[41.5,30],[41.5,43]]
      follow(hall)
      assert.ok(space.project(q(41.5,43),low+1,q(41.5,45),low+1)<.6)
      space.open.add(shelter.id)
      follow([[41.5,55],[49,55],[49,57],[53.75,57],[53.75,63.5],[55,63.5],[55,75],[41.5,75],[41.5,77],
        [41.5,69],[55,69],[41.5,69],[41.5,30],[58,30]])
    }
    follow(path.reverse().slice(1,-1))
    follow(loop?[[52,36],[52,0]]:[[0,0]])
    assert.ok(Math.abs(y-(loop?22:20))<.02)
  })
}

for(const depth of [16,24,32,40])test('Bunker sleeping and water fixtures stay on the lower level at '+depth+' m',()=>{
  const {space,fixtures,q}=compound('box',depth%16===0?1:-1,depth,'bunker',true)
  const y=20-depth
  assert.equal(fixtures.filter(f=>f.type==='bed').length,12)
  assert.equal(fixtures.filter(f=>f.type==='water').length,1)
  assert.equal(new Set(fixtures.map(f=>f.id)).size,13)
  for(const f of fixtures){
    const approach=add(f.p,sub(q(0,0),q(0,1)),.912)
    assert.equal(space.metro(approach,y)?.y,y)
    assert.ok(!space.solid(approach,y,.33,1.74))
    assert.ok(space.cast(approach,y+1.2,f.p,f.y+.26,.025)>.85,f.id)
    assert.ok(f.y>y&&f.y<y+1.5)
  }
  for(const [x,z] of [[36,53],[50,53.5],[49.9,66.1],[37.7,78.5]])
    assert.ok(space.solid(q(x,z),y,.33,1.74),'missing collision at '+[x,z])
})
