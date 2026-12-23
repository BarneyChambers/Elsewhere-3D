import test from 'node:test'
import assert from 'node:assert/strict'
import {attic,atticPlan} from '../src/attics.js'
import {districtRoof} from '../src/district-roofs.js'
import {add,dot,normal,random,rect} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {roofPlan} from '../src/roofline.js'
import {dormerOutline} from '../src/russian-dormers.js'
import {timberPaint} from '../src/russian-verges.js'

const u=[.8,.6],p=[-14000873.23,9861570.83],seed=14779,top=12
const decor={paint:0xc7a787,stain:0x5c4329}
const tile=(C=Batch,origin=p)=>({base:new C(origin),near:new C(origin),seed})
function home(shape,timber){
  const f={id:'block/'+shape,p:rect(p,u,22,12),tags:{building:'house','roof:shape':shape,'roof:material':'roof_tiles'}}
  const quarter={region:'ru',district:timber?'timber':'estate',form:timber?'cottage':'row'}
  const a={quarter,block:4098,seed,c:0xb38365,trim:0xdac1b3}
  const plan=roofPlan(f)
  plan.finish=districtRoof(f,a,plan)
  if(timber)assert.equal(plan.finish.casework,timberPaint(a.block,a.seed))
  return {f,plan}
}
function paneData(tile,out){
  const {data}=tile.base.bake(),panes=[]
  for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.pane){
    assert(dot([data[i+3],data[i+5]],out)>.999)
    panes.push(...data.subarray(i,i+STRIDE))
  }
  return panes
}

test('the gable cases keep all existing panes, curtain and light seeds, and roof reservations on both pitches',()=>{
  for(const shape of ['hipped','gabled','half-hipped'])for(const timber of [false,true]){
    const {f,plan}=home(shape,timber)
    for(const s of [-1,1]){
      const out=normal(u).map(x=>x*s)
      const draw=finish=>{
        const live=tile(),reserved=[]
        attic(live,f,{...plan,finish},top,out,decor,'birdwatch',T.clay,(...args)=>reserved.push(args))
        return {reserved,panes:paneData(live,out)}
      }
      const prior=draw()
      assert(prior.panes.length)
      assert.deepEqual(draw(plan.finish),prior)
    }
  }
})

test('sheet folds drain down the slope and return inside each light with matching skyline corners',()=>{
  const variants=new Set()
  for(const timber of [false,true])for(const side of [-1,1]){
    const {plan}=home('hipped',timber),{finish}=plan
    for(let k=1;k<25;k++){
      const out=normal(u).map(x=>x*side)
      const [d]=atticPlan(plan,out,random(k))
      if(!d)continue
      const variant=[timber,side,d.wide].join()
      if(variants.has(variant))continue
      variants.add(variant)
      const live=tile(Batch,d.p),layout=tile(BatchLayout,d.p)
      for(const target of [live,layout])finish.dormer(target,d,top,T.clay,finish.colour,decor,plan)
      const keys=new Set(),xyz=(x,y,z)=>[x,y,z].map(Math.fround).join()
      let sheets=0
      for(const key of ['base','near']){
        const {data,indices}=live[key].bake()
        assert.equal(layout[key].n*STRIDE,data.length)
        assert.equal(layout[key].indices.length,indices.length)
        for(let i=0;i<data.length;i+=STRIDE){
          const delta=[data[i],data[i+2]],z=dot(delta,d.out)
          assert(Math.abs(dot(delta,d.u))<=d.half+.09)
          assert(z>=-d.returnAt-.175&&z<=.175)
          assert(data[i+1]<=top+d.y0+d.edge+d.apex+.001)
          if(key==='near')continue
          keys.add(xyz(data[i],data[i+1],data[i+2]))
          if(data[i+8]===T.seam&&data[i+4]>.5){
            assert(Math.abs(data[i+6]*2.72+z-.158)<.0001)
            if(z<0)assert(Math.abs(data[i+1]-top-d.y0+(z+.022)*d.slope)<.0001)
            sheets++
          }
        }
      }
      assert.equal(sheets,8)
      assert(live.base.n+live.near.n<=126)
      for(const distance of [0,740,-740]){
        const points=new Map(),indices=[]
        const put=(q,y,c)=>{
          const key=101+points.size*3
          assert(keys.has(xyz(q[0]-d.p[0],top+y,q[1]-d.p[1])))
          assert(Number.isFinite(c))
          points.set(key,q)
          return key
        }
        dormerOutline(d,finish,put,indices,add(d.p,out,distance))
        assert.equal(points.size,8)
        assert.equal(indices.length,distance<0?18:27)
        assert(indices.every(i=>points.has(i)))
      }
    }
  }
  assert.equal(variants.size,8)
})
