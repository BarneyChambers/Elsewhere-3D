import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {atticSurvey} from '../src/attics.js'
import {cityRoof} from '../src/city-roofs.js'
import {districtRoof} from '../src/district-roofs.js'
import {roofOutlet,outletSurvey} from '../src/aat-foundations.js'
import {add,centerBox,centroid,dist,dot,normal,rect,SIZE,sub} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {roofClear,roofHeight} from '../src/roof-height.js'
import {roofPlan} from '../src/roofline.js'
import {brickOutline,brickStack,flueSite} from '../src/russian-flues.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {tenantIndex} from '../src/venues/sites.js'

const seed='Salt-1XQQGTC'
const u=[.8,.6],v=normal(u),p=[-17084521.47,9643477.31]
const meshes=(C=Batch)=>({base:new C(p),near:new C(p),seed:50177})
const pointKey=(x,y,z)=>[x,y,z].map(Math.fround).join()
function anchors(data,points){
  const keys=new Set(points.map(a=>pointKey(...a)))
  for(let i=0;i<data.length&&keys.size;i+=STRIDE)keys.delete(pointKey(data[i],data[i+1],data[i+2]))
  assert.deepEqual([...keys],[])
}

test('shared hearths preserve each registered footprint, cap height and open gap across the two heads',()=>{
  const plan={u,rise:3.4},y=25
  for(let count=1;count<=3;count++){
    const pots=[.37,.301,.462].slice(0,count),w=.273+count*.301
    const site={p,w,brick:0x965141,height:1.49,pots},live=meshes(),layout=meshes(BatchLayout)
    for(const tile of [live,layout])brickStack(tile,plan,y,site)
    const top=y+plan.rise+site.height+Math.max(...pots)+.096
    const street=live.base.bake()
    for(const key of ['base','near']){
      const {data,indices}=key==='base'?street:live.near.bake()
      assert.equal(layout[key].n*STRIDE,data.length)
      assert.equal(layout[key].indices.length,indices.length)
      for(let i=0;i<data.length;i+=STRIDE){
        const delta=[data[i],data[i+2]]
        assert(Math.abs(dot(delta,u))<w*.5+.06901&&Math.abs(dot(delta,v))<.33751)
        assert(data[i+1]>=y&&data[i+1]<top+.007)
      }
    }
    assert(live.base.n+live.near.n<=200)
    const points=new Map(),indices=[]
    const put=(q,h,c)=>{
      const index=31+points.size*7
      points.set(index,[q[0]-p[0],y+h,q[1]-p[1],c])
      return index
    }
    brickOutline(plan,site,put,indices)
    assert.equal(points.size,count===1?8:24)
    assert(indices.every(i=>points.has(i)))
    const corners=[...points.values()]
    anchors(street.data,corners)
    assert(Math.abs(Math.max(...corners.map(a=>a[1]))-top)<.00001)
    if(count>1){
      const head=(a,b)=>corners.slice(a,b).map(([x,,z])=>dot([x,z],u))
      assert(Math.min(...head(16,24))-Math.max(...head(8,16))>.1)
      points.clear()
      indices.length=0
      brickOutline(plan,site,put,indices,add(p,u,400))
      assert.equal(points.size,8)
      assert.equal(indices.length,30)
      const distant=[...points.values()]
      anchors(street.data,distant)
      assert(Math.abs(distant[4][1]-top)<.00001&&Math.abs(distant[6][1]-top+.184)<.00001)
      points.clear()
      indices.length=0
      brickOutline(plan,site,put,indices,add(add(p,u,800),v,-900))
      assert.equal(indices.length,18)
      assert(indices.every(i=>points.has(i)))
      assert.deepEqual([...points.values()],distant)
    }
  }
})

const a={quarter:{region:'ru',district:'estate',form:'walkup'},block:308,seed:91}
const roof=(shape,span=20,depth=12)=>({
  id:'estate/shape/'+shape,p:rect(p,u,span,depth),
  tags:{building:'apartments','roof:shape':shape,'roof:material':'metal'}
})

test('common stacks meet asymmetric roofs and keep the existing heights, dormer reservations and aerials clear',()=>{
  for(const shape of ['gabled','half-hipped','hipped','skillion','saltbox','gambrel','curved','bonnet','mansard']){
    const f=roof(shape),plan=roofPlan(f),top=41.2
    plan.finish=districtRoof(f,a,plan)
    const {hearth,flues}=plan.finish
    assert(hearth,shape)
    const reservations=[]
    flues(meshes(),plan,top,(q,axis,w,d)=>reservations.push([q,axis,w/2,d/2]))
    const room={...f,top,roof:{shape,building:'apartments',cover:'metal'},roofObstacles:reservations}
    assert.equal(reservations.length,1)
    assert(Math.abs(roofHeight(room,hearth.p)-top-hearth.level)<.001)
    assert(!roofClear(room,hearth.p))
    assert(roofClear(room,add(hearth.p,v,1)))
    assert(roofClear(room,add(hearth.p,u,1.5)))
    if(plan.shell)continue
    for(let seed=1;seed<=26;seed++){
      const loft=atticSurvey(f,plan,v,'radio',seed)
      assert(dist(loft.mast.p,hearth.p)>(hearth.w+.138)/2+1)
      if(loft.chimney)assert(dist(loft.chimney.p,hearth.p)>(hearth.w+loft.chimney.w)/2+.138)
      for(const d of loft.lights){
        const centre=add(d.p,d.out,-d.returnAt/2)
        assert(Math.abs(dot(sub(centre,hearth.p),v))>(d.returnAt+.35+.675)/2)
      }
    }
  }
  for(const f of [roof('gabled',8),roof('hipped',12,7),roof('butterfly'),roof('tiered'),roof('pyramidal')])
    assert(!districtRoof(f,a,roofPlan(f))?.hearth)
  const f=roof('gabled')
  for(const outlet of ['pots','stack','vent','wind','crown'])assert.equal(flueSite(f,a,roofPlan(f),{outlet}),undefined)
})

test('a swept cottage and an apartment mansion carry their real shafts through both lower map surveys',()=>{
  const world=new World(seed,{cacheScale:.07}),land=new Land(world)
  for(const [id,x,z,amount] of [
    ['p1/1183/571/b18sh7oc~ab/lot1-1',145148,70017,8],
    ['p1/1183/571/btwr5xc~aa/lot2-0',145151,70015,32]
  ]){
    const tile=land.generate(x,z,0,'explore'),room=tile.rooms.find(r=>r.id===id)
    let original
    for(const zoom of [19,16,14]){
      const fs=streetFeatures(world,centerBox(tile.origin,150),zoom),f=fs.find(g=>g.id===id)
      const a=architecture(world,f),plan=cityRoof(f,centroid(f.p),a,massing(f).levels)
      const {hearth,outline}=plan.finish
      assert(room.roofObstacles.some(([q,,w,d])=>dist(q,hearth.p)<.0001&&w===(hearth.w+.138)/2&&d===.675/2))
      assert(!roofClear(room,hearth.p))
      const points=[],indices=[]
      outline(f,a,plan,world.s,room.top,tile.origin,(...v)=>points.push(v)-1,indices,tenantIndex(fs).get(id))
      assert.equal(points.length,amount)
      if(original)assert.deepEqual({points,indices},original)
      else{
        original={points,indices}
        anchors(tile.base.data,points)
      }
    }
  }
})

test('market chimneys stay inside the old pot cap and leave other districts on the original clay outlets',()=>{
  const world=new World(seed,{cacheScale:.07})
  const fs=streetFeatures(world,centerBox([-196207*SIZE,-94855*SIZE],126))
  const f=fs.find(g=>g.id==='p2/-6008/-2905/b16t4q5u~abab/lot4-1')
  const fabric=fabricFor(f.tags),plan=roofPlan(f),a=architecture(world,f)
  const site=outletSurvey(f,plan,world.s)
  assert.equal(fabric.outlet,'pots')
  function draw(finish){
    const tile={base:new Batch(site.p),near:new Batch(site.p),seed:world.s}
    roofOutlet(tile,f,fabric,{...plan,finish},9)
    return [tile.base.bake().data,tile.near.bake().data]
  }
  const old=draw(),shop=draw(districtRoof(f,a,plan))
  assert.notDeepEqual(shop,old)
  for(const data of shop)for(let i=0;i<data.length;i+=STRIDE){
    const offset=[data[i],data[i+2]]
    for(const axis of [plan.u,normal(plan.u)])assert(Math.abs(dot(offset,axis))<=site.width*.5+.09101)
    assert(data[i+1]<=9+plan.rise+site.height+.43401)
  }
  assert(old[1].some((v,i)=>i%STRIDE===8&&v===T.clay))
  for(const [region,district] of [['zh','lilong'],['ar','souk'],['en','centre']]){
    const finish=districtRoof(f,{...a,quarter:{region,district,form:'market'}},plan)
    assert.deepEqual(draw(finish),old)
  }
})
