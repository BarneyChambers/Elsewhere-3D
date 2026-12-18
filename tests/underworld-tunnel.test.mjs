import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,STRIDE} from '../src/mesh.js'
import {Space} from '../src/space.js'
import {GRID,centerBox,tileAt,lerp} from '../src/geo.js'
import {buildTunnel} from '../src/underworld-tunnel.js'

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
