import test from 'node:test'
import assert from 'node:assert/strict'
import {GRID,HALF,centerBox,dist,nearest,tileAt} from '../src/geo.js'
import {Space} from '../src/space.js'
import {carSpec} from '../src/range.js'
import {bodyContact,moveCar} from '../src/car-impact.js'
import {coveredBridgeSupport,supportPoint} from '../src/levels.js'
import {Batch} from '../src/mesh.js'
import {buildRiverBridge} from '../src/river-bridges.js'
import {shireCrossing} from '../src/shire-bridge.js'
import {fitVault} from '../src/shire-bridge-vault.js'

// Force a steep survey independently of the terrain generator. A long
// bonnet then overlaps a support higher than the vehicle's current axle.
function crossing(vault){
  const path=[-16,-10,-5,0,5,10,16].map(x=>[x,0]),p=[path[0],path.at(-1)]
  const id='lane/bridge/1',r=3.07
  const surface={id,r,p,road:true,slab:.48,overWater:true,box:[-16-r,-r,16+r,r],
    structure:{path,heights:path.map(([x])=>17+x*.27)}}
  const tags={highway:'tertiary',bridge:'yes','elsewhere:village':'english','bridge:material':'stone'}
  const channel={row:{x:0,z:-40,dx:0,dz:80},width:12,level:10}
  const plan={surface,half:2.8,joins:[],length:32,seats:[10,10],shire:shireCrossing({id,p,tags},channel)}
  if(vault){
    fitVault(plan)
    assert.equal(surface.vault.arches.length,3)
  }
  const origin=[0,0],tile={key:tileAt(origin),origin,box:centerBox(origin,HALF),owns:()=>true,
    base:new Batch(origin),near:new Batch(origin),solids:[],features:[],wrecks:[],rooms:[],doors:[],
    shore:null,crossings:[surface],heights:new Float32Array((GRID+1)**2).fill(9),
    solid(a,b,y,h,door,r){this.solids.push({a,b,y,h,door,r})}}
  buildRiverBridge(tile,plan,face=>face)
  const space=new Space()
  space.add(tile)
  return {space,surface,solids:tile.solids}
}

const car=(p,y)=>({id:'van',model:2,p,y,u:[1,0],v:0,spin:0,lateral:0})

test('uphill vehicles pass over arch piers and full-width bearing seats in both lanes',()=>{
  for(const vault of [true,false]){
    const {space,solids}=crossing(vault)
    for(const lane of [-1.31,1.31]){
      const start=[-14,lane],v=car(start,space.height(start)),tune=carSpec(v)
      let overlaps=0
      for(let i=1;i<=140;i++){
        const p=[i/5-14,lane]
        if(solids.some(s=>s.underBridge&&s.y+s.h>=v.y+.142&&
          bodyContact(p,v.u,s,tune.halfLength,tune.halfWidth)))overlaps++
        assert.ok(moveCar({space},v,v.u,p.slice(),tune))
        assert.deepEqual(v.p,p)
        assert.equal(v.y,space.height(p))
      }
      assert.ok(overlaps>0,'fixture must exercise a would-be impact')
    }
  }
})

test('only a vehicle on the matching deck can clear a buried support',()=>{
  const {space,solids,surface}=crossing(true)
  const pier=solids.find(s=>s.underBridge&&s.r>.4)
  const q=nearest([0,0],pier.a,pier.b),p=[q[0]-1.6,0],y=supportPoint(surface,p)
  assert.equal(coveredBridgeSupport(space,pier,p,y,q),true)
  assert.equal(coveredBridgeSupport(space,pier,p,10,q),false)
  assert.equal(coveredBridgeSupport(space,pier,p,y,[q[0],5]),false)
  assert.equal(coveredBridgeSupport(space,{...pier,underBridge:'other'},p,y,q),false)
  assert.equal(coveredBridgeSupport(space,{...pier,h:pier.h+1},p,y,q),false)
  assert.equal(coveredBridgeSupport(space,{...pier,underBridge:null},p,y,q),false)
  assert.equal(space.solid(q,y,.15,.38),true,'ordinary collision probes retain the pier')
  assert.equal(space.solid(q,y,.15,.38,undefined,p),false,'vehicle placement uses its centre height')
  assert.equal(space.solid(q,10,.15,.38,undefined,p),true,'the pier still blocks the river')
  const v=car([q[0]-2.7,0],9)
  const next=[q[0]-2.2,0]
  moveCar({space},v,v.u,next.slice(),carSpec(v))
  assert.ok(dist(v.p,next)>.1,'a body underneath still collides')
})

test('a vehicle on the deck still scrapes the parapet',()=>{
  const {space}=crossing(true)
  const v=car([0,1.8],space.height([0,1.8]))
  const next=[.1,2.17]
  moveCar({space},v,v.u,next.slice(),carSpec(v))
  assert.ok(v.p[1]<next[1]-.1)
})
