import test from 'node:test'
import assert from 'node:assert/strict'
import {GRID,SIZE} from '../src/geo.js'
import {ground} from '../src/renderer.js'
import {T} from '../src/mesh.js'
import {sampleWaves,waveCount,waveEnvelope,waveSharpness,writeWavePhases} from '../src/waves.js'

const near=(a,b,error=1e-7)=>assert.ok(Math.abs(a-b)<error,a+' vs '+b)
const squall=()=>({seedInt:8581,time:183.239,localWeather:{wind:[13.5,7],storm:1,rain:.99}})

test('hull samples expose the analytic gradient and vertical velocity',()=>{
  const g=squall(),p=[14.65,275.2],step=1e-4
  const out={}
  assert.equal(sampleWaves(g,p,4,'sea',out),out)
  const h=(x,z,t=0)=>sampleWaves({...g,time:g.time+t},[p[0]+x,p[1]+z],4).height
  near(out.dx,(h(step,0)-h(-step,0))/(2*step))
  near(out.dz,(h(0,step)-h(0,-step))/(2*step))
  near(out.vy,(h(0,0,step)-h(0,0,-step))/(2*step))
  assert.deepEqual(sampleWaves(g,p,4),out)
})

test('rebased shader coefficients agree across a sector seam and a wrap on a distant seed',()=>{
  const g=squall()
  g.time=80032.4
  const uniforms=Array.from({length:waveCount},()=>new Float32Array(4))
  const slots=uniforms.map(v=>({set:(...args)=>v.set(args)}))
  for(const shift of [-(2**39),0,2**39]){
    const p=[shift+16.5,-shift+38.125]
    const boat=sampleWaves(g,p,200)
    for(const x of [-128,0,128]){
      const origin=[shift+x,-shift-128]
      assert.equal(writeWavePhases(g,origin,slots),slots)
      let height=0
      for(const [kx,kz,a,phase] of uniforms){
        const t=Math.fround((p[0]-origin[0])*kx+(p[1]-origin[1])*kz+phase)
        height+=a*(Math.sin(t)-waveSharpness*Math.cos(2*t))
      }
      near(boat.height,height*waveEnvelope(200,'sea'),1e-5)
    }
  }
})

test('storm trains remain bounded at banks and enclosed water stays sheltered',()=>{
  const g=squall(),p=[328.1,-78.2],sea=sampleWaves(g,p,120)
  assert.notEqual(sea.height,0)
  for(const k of Object.keys(sea)){
    near(sampleWaves(g,p,120,'river')[k],sea[k]*.064)
    near(sampleWaves(g,p,120,'lake')[k],sea[k]*.204)
  }
  assert.deepEqual(sampleWaves(g,p,-1),{height:0,dx:0,dz:0,vy:0})
  for(const depth of [.01,.1,.5,1,2,3,45]){
    for(let i=0;i<200;i++){
      g.time+=.081
      assert.ok(Math.abs(sampleWaves(g,p,depth).height)<depth*.45)
    }
  }
})

test('the streamed surface preserves the mean datum, sounding and room for a full crest',()=>{
  const count=(GRID+1)**2
  const heights=new Float32Array(count),seafloor=new Float32Array(count)
  for(let i=0;i<count;i++)seafloor[i]=-Math.pow(2,12*i/count)
  const open=ground({heights,seafloor})
  const {position,surfaceData}=open.attributes
  assert.equal(position.count,count)
  assert.equal(open.index.count,GRID*GRID*6)
  assert.ok(open.boundingBox.min.y< -1.73&&open.boundingBox.max.y>1.73)
  assert.ok(open.boundingSphere.radius>SIZE*Math.SQRT1_2)
  for(let i=0;i<count;i++){
    assert.equal(position.getY(i),0)
    const sounding=2**((surfaceData.getX(i)-T.grass)*16)-1
    near(sounding,-seafloor[i],Math.abs(seafloor[i])*2e-5)
  }
  open.dispose()
  const dry=ground({heights})
  assert.ok(dry.boundingBox.max.y<.04)
  dry.dispose()
})

test('weather redistributes energy without shifting the phase, including inside a paused preview',()=>{
  const g=squall()
  const read=()=>{
    const rows=[]
    writeWavePhases(g,[0,0],Array.from({length:waveCount},()=>({set:(...v)=>rows.push(v)})))
    return rows
  }
  const storm=read()
  g.localWeather={wind:[.03,-.77]}
  const calm=read()
  for(let i=0;i<waveCount;i++){
    assert.deepEqual(storm[i].slice(0,2),calm[i].slice(0,2))
    assert.equal(storm[i][3],calm[i][3])
    assert.ok(storm[i][2]>calm[i][2]*2)
  }
  assert.deepEqual(read(),calm)
  g.seedInt++
  assert.notDeepEqual(read(),calm)
})
