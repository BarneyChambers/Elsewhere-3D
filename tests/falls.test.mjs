import test from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land,mapRecords} from '../src/tiles.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {basis,dot,facing,normal,sub,surface,unit,tile,tileAt} from '../src/geo.js'
import {waterfall} from '../src/falls.js'

const world=new World('Halcyon')
const falls=world.waterfallDestinations().map(d=>d.feature)

function vertices(sectors,band,material){
  const result=[]
  for(const sector of sectors){
    const [x,z]=sector.origin,d=sector[band].data
    for(let k=0;k<d.length;k+=STRIDE){
      if(d[k+8]!==material)continue
      const row=[d[k]+x,d[k+1],d[k+2]+z,d[k+6],d[k+7]]
      assert.ok(row.every(Number.isFinite))
      result.push(row)
    }
  }
  return result
}

test('all six sheets meet both edges of every surveyed step and feed a rippled basin',()=>{
  const land=new Land(world)
  assert.deepEqual(falls.map(f=>f.fall.type).sort(),['cascade','curtain','drop','horsetail','plunge','tiered'])
  for(const f of falls){
    const {lip,foot,pool,steps,tail}=f.fall,q=basis(lip,unit(sub(foot,lip)))
    const cells=new Map()
    for(const p of [lip,foot,pool]){
      if(!cells.has(tileAt(p)))cells.set(tileAt(p),land.generate(...p.map(tile),0))
    }
    const sectors=[...cells.values()]
    const face=vertices(sectors,'base',T.fall)
    for(const [s,y,w] of steps)for(const side of [-.5,.5]){
      const [x,z]=q(s,side*w)
      assert.ok(face.some(([a,b,c])=>Math.hypot(a-x,c-z)<.002&&Math.abs(b-y)<.08),f.fall.type)
    }
    assert.ok(vertices(sectors,'glass',T.foam).length)
    const spray=vertices(sectors,'near',T.spray)
    assert.ok(spray.length&&spray.every(v=>v[4]>0))
    const poolMesh=vertices(sectors,'base',T.basin)
    assert.ok(poolMesh.some(v=>Math.abs(v[1]-tail-.027)<.001))
    assert.ok(poolMesh.every(v=>Math.abs(v[1]-tail)<.08))
    const records=cells.get(tileAt(foot)).features
    assert.deepEqual(records.find(g=>g.id===f.id).fall,f.fall)
    assert.equal(records.find(g=>g.id===f.id+'/pool').level,tail)
  }
})

function bake(f,owns=()=>true){
  const {lip,tail}=f.fall
  const base=new Batch(lip),near=new Batch(lip),glass=new Batch(lip)
  waterfall({base,near,glass,seed:world.s,h:()=>tail,owns},f)
  return {origin:lip,base:base.bake(),near:near.bake(),glass:glass.bake()}
}

test('split sectors emit every face, bank and plume once even without the lip',()=>{
  for(const f of falls){
    const {lip,foot,type}=f.fall
    if(type==='plunge')assert.notEqual(tileAt(lip),tileAt(foot))
    const u=unit(sub(foot,lip)),v=normal(u)
    const first=type==='plunge'?p=>tileAt(p)===tileAt(lip):p=>dot(sub(p,lip),v)<0
    const whole=bake(f),left=bake(f,first),right=bake(f,p=>!first(p))
    assert.ok(vertices([left],'base',T.fall).length)
    assert.ok(vertices([right],'base',T.fall).length)
    for(const [band,material] of [['base',T.fall],['base',T.stone],['near',T.stone],['near',T.spray],['glass',T.foam]]){
      const rows=sectors=>vertices(sectors,band,material).map(row=>row.join(',')).sort()
      assert.deepEqual(rows([left,right]),rows([whole]))
    }
  }
})

test('each stepped flight divides around rock and breaks up at the toe',()=>{
  for(const f of falls.filter(f=>['cascade','tiered'].includes(f.fall.type))){
    const {lip,foot,steps}=f.fall,baked=bake(f)
    const u=unit(sub(foot,lip)),v=normal(u)
    const rows=material=>vertices([baked],'base',material).map(([x,y,z,s,t])=>{
      const p=sub([x,z],lip)
      return {along:dot(p,u),across:dot(p,v),y,s,t}
    })
    const water=rows(T.fall),rocks=rows(T.stone)
    for(let i=1;i<steps.length;i+=2){
      const [start,head,width]=steps[i-1],[end,tail]=steps[i]
      assert.ok(rocks.some(r=>Math.abs(r.across)<width*.27&&r.along>start&&r.along<end&&r.y>head-.6))
      // An unsplit sheet has one position per UV. A chute pulls adjacent
      // edges apart in mid-air while retaining their shared flow time.
      const edges=new Map()
      let gap=0
      for(const row of water){
        if(row.y>head-.5||row.y<tail+.5)continue
        const key=row.s+','+row.t
        if(edges.has(key))gap=Math.max(gap,Math.abs(edges.get(key)-row.across))
        edges.set(key,row.across)
      }
      assert.ok(gap>.21,'no separation in '+f.fall.type+' '+i)
      const next=steps[i+1],slope=next?(tail-next[1])/(next[0]-end):0
      const toe=water.filter(r=>r.along>end+.27&&r.along<end+.9)
      assert.ok(toe.some(r=>r.y>tail+.12-(r.along-end)*slope&&r.y<tail+.55))
      assert.ok(toe.some(r=>r.y<tail-(r.along-end)*slope))
    }
  }
})

test('the direct Granite Staircase crossing passes only low gravel on the pool rim',()=>{
  const {p,yaw}=JSON.parse(readFileSync(new URL('../assets/postcards/cascade.json',import.meta.url)))
  const u=facing(yaw),v=normal(u),mesh=new Land(world).generate(...p.map(tile),0,'explore')
  const stones=['near','base'].flatMap(band=>vertices([mesh],band,T.stone))
  const path=stones.filter(([x,,z])=>{
    const d=sub([x,z],p),distance=dot(d,u)
    return distance>0&&distance<8&&Math.abs(dot(d,v))<1
  })
  assert.ok(path.length)
  const relief=path.map(([x,y,z])=>y-surface(mesh.heights,mesh.origin,x,z))
  assert.ok(Math.max(...relief)<.23)
})

test('clipping a widening approach preserves a width at both cut ends and the original station',()=>{
  const stream={id:'brook',kind:'line',tags:{waterway:'stream',width:'2'},
    p:[[-10,0],[0,0],[10,0]],box:[-10,0,10,0],widths:[2,8,4],
    cataract:{steps:[[0,10,8],[10,0,4]]}}
  const [cut]=mapRecords([stream],[-1,2,1,5])
  assert.deepEqual(cut.p,[[-5,0],[0,0],[5,0]])
  assert.deepEqual(cut.widths,[5,8,6])
  assert.equal(cut.cataract,stream.cataract)
})
