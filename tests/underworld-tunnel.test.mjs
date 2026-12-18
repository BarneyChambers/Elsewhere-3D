import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,STRIDE} from '../src/mesh.js'
import {Space} from '../src/space.js'
import {GRID,centerBox,tileAt,lerp,rect,sub,dist} from '../src/geo.js'
import {stockAt} from '../src/underworld-train.js'
import {buildTunnel,strandedCar} from '../src/underworld-tunnel.js'

for(const lining of ['bored','rock','concrete','brick','box'])test(lining+' retains its floor, wall and portal at a bent, sloping seam',()=>{
  const f={p:[[-23,-5],[64,0],[169,32]],underworld:{kind:'tunnel',id:'b2',heights:[4,2,0],lining,
    line:{colour:'#995524',ref:'B2',name:'Beacon',year:1914}}}
  const space=new Space()
  for(const origin of [[0,0],[128,0]]){
    const key=tileAt(origin)
    const tile={origin,key,box:centerBox(origin,64),heights:new Float32Array((GRID+1)**2).fill(36),
      owns:p=>tileAt(p)===key,solids:[],rooms:[],wrecks:[],features:[],base:new Batch(origin),near:new Batch(origin),
      underground:[],lights:[],metroSites:[],label(p,u,y,w,h,text,colour,side,style){
        assert.ok(Number.isInteger(colour)&&Number.isInteger(style.ink),'rasterizer requires ink and background')
      },solid(a,b,y,h,door=null,r=.055){this.solids.push({a,b,y,h,door,r})}}
    buildTunnel(tile,f)
    for(const mesh of [tile.base.bake(),tile.near.bake()]){
      assert.ok(mesh.data.length>1000&&mesh.data.every(Number.isFinite))
      assert.ok(mesh.indices.every(i=>i<mesh.data.length/STRIDE))
    }
    assert.ok(tile.lights.length)
    space.add(tile)
  }
  let p=f.p[0],y=4
  for(let i=1;i<f.p.length;i++)for(let n=1;n<=480;n++){
    const q=lerp(f.p[i-1],f.p[i],n/480)
    p=space.move(p,[q[0]-p[0],q[1]-p[1]],y)
    y=space.ground(p,y)
    assert.ok(Math.hypot(q[0]-p[0],q[1]-p[1])<.01)
    assert.ok(Math.abs(y-(6-2*i-2*n/480))<.01)
    assert.equal(space.ground(p),36)
  }
  const wall=space.move([64,0],[0,11],2)
  // Move slides along the angled wall. Check normal clearance, not world z.
  assert.ok(wall[1]>4&&(wall[1]*105-(wall[0]-64)*32)/Math.hypot(105,32)<4.65)
  assert.ok(space.project([64,0],3,[64,15],3)<.4)
})

test('an abandoned service car has walkable doors across a sector boundary and keeps the other track open',()=>{
  const space=new Space(),sites=[]
  const path=[[-100,0],[35,0],[93,0],[251,0]]
  let train
  for(let i=0;i<40&&!train;i++){
    const t={id:'Night/'+i,heights:[-20,-20,-20,-20],lining:'brick',
      line:{id:'night',colour:'#38673e',name:'Night',year:1923,ref:'N1'}}
    if(strandedCar(t,path)?.i===2)train=t
  }
  assert.ok(train)
  const {station,level}=strandedCar(train,path)
  for(const origin of [[0,0],[128,0]]){
    const key=tileAt(origin)
    const tile={origin,key,box:centerBox(origin,64),heights:new Float32Array((GRID+1)**2),
      owns:p=>tileAt(p)===key,solids:[],rooms:[],wrecks:[],features:[],base:new Batch(origin),near:new Batch(origin),
      underground:[],lights:[],metroSites:[],label(){},
      solid(a,b,y,h,door=null,r=.055){this.solids.push({a,b,y,h,door,r})},
      obstacle(p,u,w,d,y,h){
        const ps=rect(p,u,w,d)
        for(let i=0;i<4;i++)this.solid(ps[i],ps[(i+1)%4],y,h)
      }}
    buildTunnel(tile,{p:path,underworld:train})
    space.add(tile)
    sites.push(...tile.metroSites.filter(x=>x.station.id===station.id))
  }
  assert.equal(sites.length,1)
  assert.ok(sites[0].spots.length>=4)
  const sign=stockAt(station,level,2.8).side
  const walk=(from,to,y)=>{
    let p=from
    for(let i=1;i<=90;i++){
      const q=lerp(from,to,i/90)
      p=space.move(p,sub(q,p),y,.33,1.74)
      y=space.ground(p,y)
      assert.ok(dist(p,q)<.01)
    }
    return y
  }
  const z=sign*2.8
  assert.equal(walk([60,0],[60,z],-20),-19.7)
  assert.equal(walk([60,z],[68,z],-19.7),-19.7)
  assert.equal(walk([68,z],[68,0],-19.7),-20)
  assert.equal(walk([48,-z],[80,-z],-20),-20)
  assert.ok(space.project([49,z],-18.7,[79,z],-18.7)<.4)
})
