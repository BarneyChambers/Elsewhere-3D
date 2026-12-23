import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {distantRoof,raisedRoof} from '../src/city-roofs.js'
import {officeHood} from '../src/arabian-office-roofs.js'
import {housingStyle} from '../src/neighbourhood-view.js'
import {windowStyles} from '../src/horizon-windows.js'
import {dot,normal,unit} from '../src/geo.js'

test('the rotated plant deck, overrun and collector all fit the original roof obstacle',()=>{
  const p=[20403858,-8153965],base=357.108
  const styles=[['lift',0,true],['lantern',1,true],['scoop',1,false],['vent',2,false],['shade',3,false]]
  const key=(x,y,z)=>[x,y,z].map(Math.fround).join()
  for(const sides of [4,6,8,12,16])for(const [plant,pick,glazed] of styles){
    for(const short of [true,false]){
      const [levels,variant]=short?[5,0]:[10,3]
      const u=unit(short?[.79,-.25]:[-.27,-.73]),v=normal(u)
      const a={city:{hot:plant!=='vent'},variant,block:0,seed:(pick<<15)+(short?0:768),glazed}
      const r=8.431,aspect=1.248,width=1.492
      const cap=officeHood(a,p,u,r,sides,aspect,width,levels)
      const {bands}=cap
      assert.equal(cap.plant,plant)
      assert.equal(bands[2][2],T.concrete)
      const reserve=r*Math.cos(Math.PI/sides)
      assert.equal(Math.max(...bands.map(row=>row[1]+Math.abs(row[5]||0))),r)
      const inside=(x,z)=>{
        assert(Math.abs(dot([x,z],u))<=reserve*aspect+.001)
        assert(Math.abs(dot([x,z],v))<=reserve*width+.001)
      }
      for(let i=1;i<bands.length;i++){
        const lo=bands[i-1],hi=bands[i]
        assert(hi[0]>lo[0]&&hi[0]+(hi[4]||0)>lo[0]+(lo[4]||0))
      }
      const tile={base:new Batch(p),near:new Batch(p)},wire={base:new BatchLayout(),near:new BatchLayout()}
      for(const t of [tile,wire])raisedRoof(t,cap,base)
      const near=new Set()
      let solar=0
      for(const batch of ['base','near']){
        assert.equal(tile[batch].n,wire[batch].n)
        assert.equal(tile[batch].indices.length,wire[batch].indices.length)
        const {data}=tile[batch].bake()
        for(let k=0;k<data.length;k+=STRIDE){
          inside(data[k],data[k+2])
          if(data[k+8]===T.photovoltaic)solar++
          if(batch==='base')near.add(key(data[k],data[k+1],data[k+2]))
        }
      }
      assert.equal(solar,plant==='lift'?4:0)
      const points=[],indices=[]
      distantRoof(cap,base,p,(...v)=>points.push(v)-1,indices)
      assert(points.length<=sides*6)
      for(const [x,y,z] of points){
        inside(x,z)
        assert(near.has(key(x,y,z)))
      }
      const peak=(2.319+.136*levels+.381*variant)*(short?.792:.96)
      assert.equal(Math.max(...points.map(v=>v[1])),base+peak)
    }
  }
})

test('only solid boulevard offices use the stone horizon window grid',()=>{
  const a={quarter:{region:'ar',district:'boulevard',form:'office'},tex:T.plaster}
  assert.equal(housingStyle(a),windowStyles.stone)
  assert.equal(housingStyle(a,{type:'hotel'}),undefined)
  assert.equal(housingStyle({...a,glazed:true}),undefined)
  assert.equal(housingStyle({...a,tex:T.curtain}),undefined)
  assert.equal(housingStyle({...a,publicHall:true}),undefined)
})
